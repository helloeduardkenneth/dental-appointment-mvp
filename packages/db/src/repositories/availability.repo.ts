import type { UserRole, WorkingHourDto } from "@dental/contracts";
import { prisma } from "../client.js";
import { toWorkingHourDto } from "../mappers.js";

export interface AvailabilityScheduleContext {
  workingHours: WorkingHourDto[];
  timeBlocks: Array<{ startsAt: Date; endsAt: Date }>;
  activeBookings: Array<{ startsAt: Date; endsAt: Date; blockedUntil: Date }>;
}

/**
 * Fetches working hours, overlapping time blocks (dentist-specific + clinic-wide),
 * and active appointments in 3 batched queries (zero N+1).
 * If excludeAppointmentId is provided, verifies caller ownership before excluding.
 */
export async function getAvailabilityScheduleContext(input: {
  dentistId: string;
  dayOfWeek: number;
  dayStartUtc: Date;
  dayEndUtc: Date;
  excludeAppointmentId?: string;
  requestingUserId: string;
  requestingRole: UserRole;
  requestingDentistProfileId: string | null;
}): Promise<
  | { ok: true; context: AvailabilityScheduleContext }
  | { ok: false; reason: "EXCLUDE_APPOINTMENT_NOT_FOUND" }
> {
  let verifiedExcludeId: string | undefined;

  if (input.excludeAppointmentId) {
    // Ownership enforced strictly inside the Prisma where clause (IDOR defense)
    const owned = await prisma.appointment.findFirst({
      where:
        input.requestingRole === "DENTIST"
          ? {
              id: input.excludeAppointmentId,
              dentistId: input.requestingDentistProfileId ?? "__none__",
            }
          : {
              id: input.excludeAppointmentId,
              patientId: input.requestingUserId,
            },
      select: { id: true },
    });

    if (!owned) {
      return { ok: false, reason: "EXCLUDE_APPOINTMENT_NOT_FOUND" };
    }
    verifiedExcludeId = owned.id;
  }

  const [workingHoursRows, timeBlockRows, activeBookingRows] = await Promise.all([
    prisma.workingHours.findMany({
      where: {
        dentistId: input.dentistId,
        dayOfWeek: input.dayOfWeek,
        isActive: true,
      },
      orderBy: [{ startTimeMin: "asc" }],
      select: {
        dayOfWeek: true,
        startTimeMin: true,
        endTimeMin: true,
      },
    }),
    prisma.timeBlock.findMany({
      where: {
        OR: [{ dentistId: input.dentistId }, { dentistId: null }],
        startsAt: { lt: input.dayEndUtc },
        endsAt: { gt: input.dayStartUtc },
      },
      orderBy: [{ startsAt: "asc" }],
      select: {
        startsAt: true,
        endsAt: true,
      },
    }),
    prisma.appointment.findMany({
      where: {
        dentistId: input.dentistId,
        status: { in: ["PENDING", "CONFIRMED"] },
        startsAt: { lt: input.dayEndUtc },
        blockedUntil: { gt: input.dayStartUtc },
        ...(verifiedExcludeId ? { id: { not: verifiedExcludeId } } : {}),
      },
      orderBy: [{ startsAt: "asc" }],
      select: {
        startsAt: true,
        endsAt: true,
        blockedUntil: true,
      },
    }),
  ]);

  return {
    ok: true,
    context: {
      workingHours: workingHoursRows.map(toWorkingHourDto),
      timeBlocks: timeBlockRows,
      activeBookings: activeBookingRows,
    },
  };
}
