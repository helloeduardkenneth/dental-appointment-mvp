import type {
  ErrorCode,
  TimeBlockConflictDetails,
  TimeBlockDto,
  TimeBlockType,
} from "@dental/contracts";
import {
  CLINIC_TIMEZONE,
  getClinicDayBoundsUtc,
  isAlignedToSlotGrid,
} from "@dental/domain";
import { prisma } from "../client.js";
import { toTimeBlockDto } from "../mappers.js";

const MAX_TIME_BLOCK_MS = 24 * 60 * 60 * 1000;

export type TimeBlockRepoResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      code: ErrorCode;
      message: string;
      details?: Record<string, unknown>;
    };

function validateTimeBlockRange(
  startsAt: Date,
  endsAt: Date,
  clinicTimezone: string
): { ok: true } | { ok: false; code: ErrorCode; message: string } {
  if (endsAt.getTime() <= startsAt.getTime()) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: "End time must be after start time.",
    };
  }
  if (endsAt.getTime() - startsAt.getTime() > MAX_TIME_BLOCK_MS) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: "A time block cannot exceed 24 hours.",
    };
  }
  if (
    !isAlignedToSlotGrid(startsAt, clinicTimezone) ||
    !isAlignedToSlotGrid(endsAt, clinicTimezone)
  ) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: "Time block boundaries must align to 15-minute increments.",
    };
  }
  return { ok: true };
}

export async function listTimeBlocksForDentist(input: {
  dentistProfileId: string;
  date?: string;
  from?: Date;
  to?: Date;
  clinicTimezone?: string;
}): Promise<TimeBlockDto[]> {
  const tz = input.clinicTimezone ?? CLINIC_TIMEZONE;

  let rangeStart: Date | undefined = input.from;
  let rangeEnd: Date | undefined = input.to;
  if (input.date) {
    const bounds = getClinicDayBoundsUtc(input.date, tz);
    rangeStart = bounds.startUtc;
    rangeEnd = bounds.endUtc;
  }

  const rows = await prisma.timeBlock.findMany({
    where: {
      OR: [{ dentistId: input.dentistProfileId }, { dentistId: null }],
      ...(rangeStart ? { endsAt: { gt: rangeStart } } : {}),
      ...(rangeEnd ? { startsAt: { lt: rangeEnd } } : {}),
    },
    orderBy: [{ startsAt: "asc" }],
    select: {
      id: true,
      dentistId: true,
      startsAt: true,
      endsAt: true,
      type: true,
      reason: true,
      createdAt: true,
    },
  });

  return rows.map(toTimeBlockDto);
}

export async function createTimeBlockTransactional(input: {
  dentistProfileId: string;
  createdById: string;
  startsAt: Date;
  endsAt: Date;
  type: TimeBlockType;
  reason?: string;
}): Promise<TimeBlockRepoResult<TimeBlockDto>> {
  return prisma.$transaction(async (tx) => {
    const lockedDentists = await tx.$queryRaw<
      Array<{ id: string; clinic_timezone: string }>
    >`SELECT id, clinic_timezone FROM dentist_profiles WHERE id = ${input.dentistProfileId}::uuid FOR UPDATE`;

    const dentistRow = lockedDentists[0];
    if (!dentistRow) {
      return { ok: false, code: "NOT_FOUND", message: "Dentist profile not found." };
    }

    const tz = dentistRow.clinic_timezone || CLINIC_TIMEZONE;
    const rangeCheck = validateTimeBlockRange(input.startsAt, input.endsAt, tz);
    if (!rangeCheck.ok) {
      return rangeCheck;
    }

    // Check overlapping active appointments [startsAt, blockedUntil)
    const conflicts = await tx.appointment.findMany({
      where: {
        dentistId: input.dentistProfileId,
        status: { in: ["PENDING", "CONFIRMED"] },
        startsAt: { lt: input.endsAt },
        blockedUntil: { gt: input.startsAt },
      },
      orderBy: [{ startsAt: "asc" }],
      select: { id: true },
    });

    if (conflicts.length > 0) {
      const details: TimeBlockConflictDetails = {
        conflictingAppointmentIds: conflicts.map((c) => c.id),
      };
      return {
        ok: false,
        code: "TIME_BLOCK_CONFLICT",
        message: "This time block overlaps one or more active appointments.",
        details,
      };
    }

    const created = await tx.timeBlock.create({
      data: {
        dentistId: input.dentistProfileId,
        createdById: input.createdById,
        startsAt: input.startsAt,
        endsAt: input.endsAt,
        type: input.type,
        reason: input.reason?.trim() || null,
      },
      select: {
        id: true,
        dentistId: true,
        startsAt: true,
        endsAt: true,
        type: true,
        reason: true,
        createdAt: true,
      },
    });

    return { ok: true, data: toTimeBlockDto(created) };
  });
}

export async function updateTimeBlockTransactional(input: {
  timeBlockId: string;
  dentistProfileId: string;
  startsAt?: Date;
  endsAt?: Date;
  type?: TimeBlockType;
  reason?: string | null;
}): Promise<TimeBlockRepoResult<TimeBlockDto>> {
  return prisma.$transaction(async (tx) => {
    const lockedDentists = await tx.$queryRaw<
      Array<{ id: string; clinic_timezone: string }>
    >`SELECT id, clinic_timezone FROM dentist_profiles WHERE id = ${input.dentistProfileId}::uuid FOR UPDATE`;

    const dentistRow = lockedDentists[0];
    if (!dentistRow) {
      return { ok: false, code: "NOT_FOUND", message: "Dentist profile not found." };
    }

    const existing = await tx.timeBlock.findFirst({
      where: {
        id: input.timeBlockId,
        dentistId: input.dentistProfileId,
      },
    });

    if (!existing) {
      return { ok: false, code: "NOT_FOUND", message: "Time block not found." };
    }

    const nextStartsAt = input.startsAt ?? existing.startsAt;
    const nextEndsAt = input.endsAt ?? existing.endsAt;
    const tz = dentistRow.clinic_timezone || CLINIC_TIMEZONE;

    const rangeCheck = validateTimeBlockRange(nextStartsAt, nextEndsAt, tz);
    if (!rangeCheck.ok) {
      return rangeCheck;
    }

    const conflicts = await tx.appointment.findMany({
      where: {
        dentistId: input.dentistProfileId,
        status: { in: ["PENDING", "CONFIRMED"] },
        startsAt: { lt: nextEndsAt },
        blockedUntil: { gt: nextStartsAt },
      },
      orderBy: [{ startsAt: "asc" }],
      select: { id: true },
    });

    if (conflicts.length > 0) {
      const details: TimeBlockConflictDetails = {
        conflictingAppointmentIds: conflicts.map((c) => c.id),
      };
      return {
        ok: false,
        code: "TIME_BLOCK_CONFLICT",
        message: "This time block overlaps one or more active appointments.",
        details,
      };
    }

    const updated = await tx.timeBlock.update({
      where: { id: existing.id },
      data: {
        startsAt: nextStartsAt,
        endsAt: nextEndsAt,
        type: input.type ?? existing.type,
        reason:
          input.reason === undefined
            ? existing.reason
            : input.reason?.trim() || null,
      },
      select: {
        id: true,
        dentistId: true,
        startsAt: true,
        endsAt: true,
        type: true,
        reason: true,
        createdAt: true,
      },
    });

    return { ok: true, data: toTimeBlockDto(updated) };
  });
}

export async function deleteTimeBlock(input: {
  timeBlockId: string;
  dentistProfileId: string;
}): Promise<boolean> {
  const result = await prisma.timeBlock.deleteMany({
    where: {
      id: input.timeBlockId,
      dentistId: input.dentistProfileId,
    },
  });
  return result.count > 0;
}
