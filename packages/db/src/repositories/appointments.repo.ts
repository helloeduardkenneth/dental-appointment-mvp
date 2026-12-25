import type {
  AppointmentDto,
  AppointmentStatus,
  ErrorCode,
  UserRole,
} from "@dental/contracts";
import {
  CLINIC_TIMEZONE,
  formatClinicDate,
  getClinicDayBoundsUtc,
  intervalsOverlap,
  validateBookingLeadAndHorizon,
  validateCancellation,
  validateReschedule,
  validateStatusTransition,
  workingWindowToUtc,
} from "@dental/domain";
import { prisma } from "../client.js";
import { isPgExclusionViolation } from "../errors.js";
import { toAppointmentDto } from "../mappers.js";

export type RepoResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      code: ErrorCode;
      message: string;
      details?: Record<string, unknown>;
    };

const APPOINTMENT_INCLUDE = {
  patient: { select: { fullName: true } },
  dentist: { select: { user: { select: { fullName: true } } } },
  service: { select: { name: true } },
  invoice: {
    select: {
      id: true,
      invoiceNumber: true,
      status: true,
      amountCentavos: true,
      currency: true,
      paymentMethod: true,
    },
  },
} as const;

async function nextInvoiceNumber(
  tx: { $queryRaw: typeof prisma.$queryRaw },
  issuedAt: Date
): Promise<string> {
  const rows = await tx.$queryRaw<Array<{ n: bigint }>>`SELECT nextval('invoice_number_seq') AS n`;
  const year = formatClinicDate(issuedAt, CLINIC_TIMEZONE).slice(0, 4);
  return `INV-${year}-${String(rows[0]?.n ?? 0).padStart(4, "0")}`;
}

async function voidUnpaidInvoice(
  tx: { invoice: typeof prisma.invoice },
  appointmentId: string,
  nowUtc: Date
): Promise<void> {
  await tx.invoice.updateMany({
    where: { appointmentId, status: "UNPAID" },
    data: { status: "VOID", voidedAt: nowUtc },
  });
}

function addMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * 60_000);
}

function getClinicDateString(utcDate: Date, clinicTimezone: string): string {
  return formatClinicDate(utcDate, clinicTimezone);
}

export async function listAppointmentsForUser(input: {
  userId: string;
  role: UserRole;
  dentistProfileId: string | null;
  date?: string;
  from?: Date;
  to?: Date;
  status?: AppointmentStatus;
  clinicTimezone?: string;
}): Promise<AppointmentDto[]> {
  const tz = input.clinicTimezone ?? CLINIC_TIMEZONE;
  const ownerFilter =
    input.role === "DENTIST"
      ? { dentistId: input.dentistProfileId ?? "00000000-0000-0000-0000-000000000000" }
      : { patientId: input.userId };

  let dateFilter: { gte?: Date; lt?: Date; lte?: Date } | undefined;
  if (input.date) {
    const bounds = getClinicDayBoundsUtc(input.date, tz);
    dateFilter = { gte: bounds.startUtc, lt: bounds.endUtc };
  } else if (input.from || input.to) {
    dateFilter = {
      ...(input.from ? { gte: input.from } : {}),
      ...(input.to ? { lte: input.to } : {}),
    };
  }

  const rows = await prisma.appointment.findMany({
    where: {
      ...ownerFilter,
      ...(input.status ? { status: input.status } : {}),
      ...(dateFilter ? { startsAt: dateFilter } : {}),
    },
    orderBy: [{ startsAt: "asc" }],
    include: APPOINTMENT_INCLUDE,
  });

  return rows.map(toAppointmentDto);
}

export async function getAppointmentByIdForUser(input: {
  appointmentId: string;
  userId: string;
  role: UserRole;
  dentistProfileId: string | null;
}): Promise<AppointmentDto | null> {
  const ownerFilter =
    input.role === "DENTIST"
      ? { dentistId: input.dentistProfileId ?? "00000000-0000-0000-0000-000000000000" }
      : { patientId: input.userId };

  const row = await prisma.appointment.findFirst({
    where: {
      id: input.appointmentId,
      ...ownerFilter,
    },
    include: APPOINTMENT_INCLUDE,
  });

  return row ? toAppointmentDto(row) : null;
}

export async function createAppointmentTransactional(input: {
  patientId: string;
  dentistId: string;
  serviceId: string;
  startsAt: Date;
  notes?: string;
  idempotencyKey?: string;
  nowUtc: Date;
}): Promise<
  | { ok: true; data: AppointmentDto; created: boolean }
  | { ok: false; code: ErrorCode; message: string; details?: Record<string, unknown> }
> {
  try {
    return await prisma.$transaction(async (tx) => {
      if (input.idempotencyKey) {
        const existing = await tx.appointment.findFirst({
          where: {
            idempotencyKey: input.idempotencyKey,
            patientId: input.patientId,
          },
          include: APPOINTMENT_INCLUDE,
        });
        if (existing) {
          return { ok: true, data: toAppointmentDto(existing), created: false };
        }
      }

      // Serialize concurrent schedule mutations for this dentist
      const lockedDentists = await tx.$queryRaw<
        Array<{
          id: string;
          clinic_timezone: string;
          is_accepting_bookings: boolean;
        }>
      >`SELECT id, clinic_timezone, is_accepting_bookings FROM dentist_profiles WHERE id = ${input.dentistId}::uuid FOR UPDATE`;

      const dentistRow = lockedDentists[0];
      if (!dentistRow || !dentistRow.is_accepting_bookings) {
        return { ok: false, code: "NOT_FOUND", message: "Dentist not found." };
      }

      const service = await tx.service.findFirst({
        where: { id: input.serviceId, isActive: true },
        select: { id: true, durationMin: true, bufferMin: true, priceCentavos: true },
      });
      if (!service) {
        return { ok: false, code: "NOT_FOUND", message: "Service not found." };
      }

      const clinicTimezone = dentistRow.clinic_timezone || CLINIC_TIMEZONE;
      const leadCheck = validateBookingLeadAndHorizon({
        startsAt: input.startsAt,
        nowUtc: input.nowUtc,
        clinicTimezone,
      });
      if (!leadCheck.ok) {
        return leadCheck;
      }

      const endsAt = addMinutes(input.startsAt, service.durationMin);
      const bufferMin = service.bufferMin;
      const blockedUntil = addMinutes(endsAt, bufferMin);

      // Working hours validation: clinical [startsAt, endsAt) must fit inside an active shift
      const dateStr = getClinicDateString(input.startsAt, clinicTimezone);
      const dayBounds = getClinicDayBoundsUtc(dateStr, clinicTimezone);
      const shifts = await tx.workingHours.findMany({
        where: {
          dentistId: input.dentistId,
          dayOfWeek: dayBounds.dayOfWeek,
          isActive: true,
        },
        select: { startTimeMin: true, endTimeMin: true },
      });

      const fitsShift = shifts.some((shift) => {
        const win = workingWindowToUtc(
          dateStr,
          shift.startTimeMin,
          shift.endTimeMin,
          clinicTimezone
        );
        return (
          input.startsAt.getTime() >= win.startsAt.getTime() &&
          endsAt.getTime() <= win.endsAt.getTime()
        );
      });

      if (!fitsShift) {
        return {
          ok: false,
          code: "OUTSIDE_WORKING_HOURS",
          message: "Requested time falls outside the dentist's working hours.",
        };
      }

      // Check overlapping time blocks (dentist-specific + clinic-wide)
      const overlappingBlocks = await tx.timeBlock.findMany({
        where: {
          OR: [{ dentistId: input.dentistId }, { dentistId: null }],
          startsAt: { lt: endsAt },
          endsAt: { gt: input.startsAt },
        },
        select: { id: true },
        take: 1,
      });

      if (overlappingBlocks.length > 0) {
        return {
          ok: false,
          code: "TIME_BLOCK_CONFLICT",
          message: "This time slot conflicts with a clinic or dentist time block.",
          details: { conflictType: "TIME_BLOCK" },
        };
      }

      // Check overlapping active appointments (distinguish clinical BOOKED vs BUFFER)
      const overlappingAppts = await tx.appointment.findMany({
        where: {
          dentistId: input.dentistId,
          status: { in: ["PENDING", "CONFIRMED"] },
          startsAt: { lt: blockedUntil },
          blockedUntil: { gt: input.startsAt },
        },
        select: { id: true, startsAt: true, endsAt: true, blockedUntil: true },
      });

      if (overlappingAppts.length > 0) {
        const hasClinicalOverlap = overlappingAppts.some((existing) =>
          intervalsOverlap(input.startsAt, endsAt, existing.startsAt, existing.endsAt)
        );
        if (hasClinicalOverlap) {
          return {
            ok: false,
            code: "SLOT_CONFLICT",
            message: "This time slot is no longer available.",
            details: { conflictType: "APPOINTMENT" },
          };
        }
        return {
          ok: false,
          code: "BUFFER_CONFLICT",
          message: "This time slot conflicts with an adjacent appointment's buffer period.",
          details: { conflictType: "BUFFER" },
        };
      }

      const invoiceNumber = await nextInvoiceNumber(tx, input.nowUtc);
      const created = await tx.appointment.create({
        data: {
          patientId: input.patientId,
          dentistId: input.dentistId,
          serviceId: input.serviceId,
          status: "PENDING",
          startsAt: input.startsAt,
          endsAt,
          bufferMin,
          blockedUntil,
          notes: input.notes?.trim() || null,
          idempotencyKey: input.idempotencyKey || null,
          version: 1,
          rescheduleCount: 0,
          quotedPriceCentavos: service.priceCentavos,
          invoice: {
            create: {
              invoiceNumber,
              amountCentavos: service.priceCentavos,
              currency: "PHP",
              status: "UNPAID",
              issuedAt: input.nowUtc,
            },
          },
        },
        include: APPOINTMENT_INCLUDE,
      });

      return { ok: true, data: toAppointmentDto(created), created: true };
    });
  } catch (err) {
    if (isPgExclusionViolation(err)) {
      return {
        ok: false,
        code: "SLOT_CONFLICT",
        message: "This time slot is no longer available.",
        details: { conflictType: "APPOINTMENT" },
      };
    }
    throw err;
  }
}

export async function rescheduleAppointmentTransactional(input: {
  appointmentId: string;
  actorUserId: string;
  actorRole: UserRole;
  actorDentistProfileId: string | null;
  newStartsAt: Date;
  expectedVersion?: number;
  nowUtc: Date;
}): Promise<RepoResult<AppointmentDto>> {
  try {
    return await prisma.$transaction(async (tx) => {
      // Lock appointment row
      const lockedAppts = await tx.$queryRaw<
        Array<{
          id: string;
          patient_id: string;
          dentist_id: string;
          service_id: string;
          status: AppointmentStatus;
          starts_at: Date;
          ends_at: Date;
          buffer_min: number;
          version: number;
          reschedule_count: number;
        }>
      >`SELECT id, patient_id, dentist_id, service_id, status, starts_at, ends_at, buffer_min, version, reschedule_count FROM appointments WHERE id = ${input.appointmentId}::uuid FOR UPDATE`;

      const appt = lockedAppts[0];
      const isOwner =
        appt &&
        (input.actorRole === "DENTIST"
          ? appt.dentist_id === input.actorDentistProfileId
          : appt.patient_id === input.actorUserId);

      if (!appt || !isOwner) {
        return { ok: false, code: "NOT_FOUND", message: "Appointment not found." };
      }

      if (
        input.expectedVersion !== undefined &&
        appt.version !== input.expectedVersion
      ) {
        return {
          ok: false,
          code: "VERSION_CONFLICT",
          message: "This appointment was modified by another request. Please refresh and try again.",
        };
      }

      // Lock dentist profile row
      const lockedDentists = await tx.$queryRaw<
        Array<{
          id: string;
          clinic_timezone: string;
          is_accepting_bookings: boolean;
        }>
      >`SELECT id, clinic_timezone, is_accepting_bookings FROM dentist_profiles WHERE id = ${appt.dentist_id}::uuid FOR UPDATE`;

      const dentistRow = lockedDentists[0];
      if (!dentistRow) {
        return { ok: false, code: "NOT_FOUND", message: "Dentist not found." };
      }

      const clinicTimezone = dentistRow.clinic_timezone || CLINIC_TIMEZONE;
      const rescheduleCheck = validateReschedule({
        currentStatus: appt.status,
        actorRole: input.actorRole,
        nowUtc: input.nowUtc,
        currentStartsAt: appt.starts_at,
        newStartsAt: input.newStartsAt,
        rescheduleCount: appt.reschedule_count,
        clinicTimezone,
      });

      if (!rescheduleCheck.ok) {
        return rescheduleCheck;
      }

      const durationMin = Math.round(
        (appt.ends_at.getTime() - appt.starts_at.getTime()) / 60_000
      );
      const newEndsAt = addMinutes(input.newStartsAt, durationMin);
      const newBlockedUntil = addMinutes(newEndsAt, appt.buffer_min);

      // Working hours validation
      const dateStr = getClinicDateString(input.newStartsAt, clinicTimezone);
      const dayBounds = getClinicDayBoundsUtc(dateStr, clinicTimezone);
      const shifts = await tx.workingHours.findMany({
        where: {
          dentistId: appt.dentist_id,
          dayOfWeek: dayBounds.dayOfWeek,
          isActive: true,
        },
        select: { startTimeMin: true, endTimeMin: true },
      });

      const fitsShift = shifts.some((shift) => {
        const win = workingWindowToUtc(
          dateStr,
          shift.startTimeMin,
          shift.endTimeMin,
          clinicTimezone
        );
        return (
          input.newStartsAt.getTime() >= win.startsAt.getTime() &&
          newEndsAt.getTime() <= win.endsAt.getTime()
        );
      });

      if (!fitsShift) {
        return {
          ok: false,
          code: "OUTSIDE_WORKING_HOURS",
          message: "Requested time falls outside the dentist's working hours.",
        };
      }

      // Time block check
      const overlappingBlocks = await tx.timeBlock.findMany({
        where: {
          OR: [{ dentistId: appt.dentist_id }, { dentistId: null }],
          startsAt: { lt: newEndsAt },
          endsAt: { gt: input.newStartsAt },
        },
        select: { id: true },
        take: 1,
      });

      if (overlappingBlocks.length > 0) {
        return {
          ok: false,
          code: "TIME_BLOCK_CONFLICT",
          message: "This time slot conflicts with a clinic or dentist time block.",
          details: { conflictType: "TIME_BLOCK" },
        };
      }

      // Overlapping active appointments (excluding self)
      const overlappingAppts = await tx.appointment.findMany({
        where: {
          dentistId: appt.dentist_id,
          id: { not: appt.id },
          status: { in: ["PENDING", "CONFIRMED"] },
          startsAt: { lt: newBlockedUntil },
          blockedUntil: { gt: input.newStartsAt },
        },
        select: { id: true, startsAt: true, endsAt: true, blockedUntil: true },
      });

      if (overlappingAppts.length > 0) {
        const hasClinicalOverlap = overlappingAppts.some((existing) =>
          intervalsOverlap(input.newStartsAt, newEndsAt, existing.startsAt, existing.endsAt)
        );
        if (hasClinicalOverlap) {
          return {
            ok: false,
            code: "SLOT_CONFLICT",
            message: "This time slot is no longer available.",
            details: { conflictType: "APPOINTMENT" },
          };
        }
        return {
          ok: false,
          code: "BUFFER_CONFLICT",
          message: "This time slot conflicts with an adjacent appointment's buffer period.",
          details: { conflictType: "BUFFER" },
        };
      }

      const updated = await tx.appointment.update({
        where: { id: appt.id },
        data: {
          startsAt: input.newStartsAt,
          endsAt: newEndsAt,
          blockedUntil: newBlockedUntil,
          status: rescheduleCheck.nextStatus,
          rescheduleCount: rescheduleCheck.nextRescheduleCount,
          version: { increment: 1 },
        },
        include: APPOINTMENT_INCLUDE,
      });

      return { ok: true, data: toAppointmentDto(updated) };
    });
  } catch (err) {
    if (isPgExclusionViolation(err)) {
      return {
        ok: false,
        code: "SLOT_CONFLICT",
        message: "This time slot is no longer available.",
        details: { conflictType: "APPOINTMENT" },
      };
    }
    throw err;
  }
}

export async function cancelAppointmentTransactional(input: {
  appointmentId: string;
  actorUserId: string;
  actorRole: UserRole;
  actorDentistProfileId: string | null;
  reason?: string;
  expectedVersion?: number;
  nowUtc: Date;
}): Promise<RepoResult<AppointmentDto>> {
  return prisma.$transaction(async (tx) => {
    const lockedAppts = await tx.$queryRaw<
      Array<{
        id: string;
        patient_id: string;
        dentist_id: string;
        status: AppointmentStatus;
        starts_at: Date;
        version: number;
      }>
    >`SELECT id, patient_id, dentist_id, status, starts_at, version FROM appointments WHERE id = ${input.appointmentId}::uuid FOR UPDATE`;

    const appt = lockedAppts[0];
    const isOwner =
      appt &&
      (input.actorRole === "DENTIST"
        ? appt.dentist_id === input.actorDentistProfileId
        : appt.patient_id === input.actorUserId);

    if (!appt || !isOwner) {
      return { ok: false, code: "NOT_FOUND", message: "Appointment not found." };
    }

    if (
      input.expectedVersion !== undefined &&
      appt.version !== input.expectedVersion
    ) {
      return {
        ok: false,
        code: "VERSION_CONFLICT",
        message: "This appointment was modified by another request. Please refresh and try again.",
      };
    }

    const cancelCheck = validateCancellation({
      currentStatus: appt.status,
      actorRole: input.actorRole,
      nowUtc: input.nowUtc,
      startsAt: appt.starts_at,
    });
    if (!cancelCheck.ok) {
      return cancelCheck;
    }

    await tx.appointment.update({
      where: { id: appt.id },
      data: {
        status: "CANCELLED",
        cancellationReason: input.reason?.trim() || null,
        cancelledAt: input.nowUtc,
        cancelledById: input.actorUserId,
        version: { increment: 1 },
      },
    });
    await voidUnpaidInvoice(tx, appt.id, input.nowUtc);

    const updated = await tx.appointment.findUniqueOrThrow({
      where: { id: appt.id },
      include: APPOINTMENT_INCLUDE,
    });

    return { ok: true, data: toAppointmentDto(updated) };
  });
}

export async function updateAppointmentStatusTransactional(input: {
  appointmentId: string;
  dentistProfileId: string;
  actorUserId: string;
  nextStatus: "CONFIRMED" | "COMPLETED" | "NO_SHOW" | "CANCELLED";
  reason?: string;
  expectedVersion?: number;
  nowUtc: Date;
}): Promise<RepoResult<AppointmentDto>> {
  return prisma.$transaction(async (tx) => {
    const lockedAppts = await tx.$queryRaw<
      Array<{
        id: string;
        dentist_id: string;
        status: AppointmentStatus;
        starts_at: Date;
        ends_at: Date;
        version: number;
      }>
    >`SELECT id, dentist_id, status, starts_at, ends_at, version FROM appointments WHERE id = ${input.appointmentId}::uuid FOR UPDATE`;

    const appt = lockedAppts[0];
    if (!appt || appt.dentist_id !== input.dentistProfileId) {
      return { ok: false, code: "NOT_FOUND", message: "Appointment not found." };
    }

    if (
      input.expectedVersion !== undefined &&
      appt.version !== input.expectedVersion
    ) {
      return {
        ok: false,
        code: "VERSION_CONFLICT",
        message: "This appointment was modified by another request. Please refresh and try again.",
      };
    }

    const transitionCheck = validateStatusTransition({
      currentStatus: appt.status,
      nextStatus: input.nextStatus,
      actorRole: "DENTIST",
      nowUtc: input.nowUtc,
      startsAt: appt.starts_at,
      endsAt: appt.ends_at,
    });
    if (!transitionCheck.ok) {
      return transitionCheck;
    }

    await tx.appointment.update({
      where: { id: appt.id },
      data: {
        status: input.nextStatus,
        ...(input.nextStatus === "CANCELLED"
          ? {
              cancellationReason: input.reason?.trim() || null,
              cancelledAt: input.nowUtc,
              cancelledById: input.actorUserId,
            }
          : {}),
        version: { increment: 1 },
      },
    });

    if (input.nextStatus === "CANCELLED" || input.nextStatus === "NO_SHOW") {
      await voidUnpaidInvoice(tx, appt.id, input.nowUtc);
    }

    const updated = await tx.appointment.findUniqueOrThrow({
      where: { id: appt.id },
      include: APPOINTMENT_INCLUDE,
    });

    return { ok: true, data: toAppointmentDto(updated) };
  });
}
