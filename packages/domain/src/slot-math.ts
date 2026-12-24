import { addDays, addMinutes } from "date-fns";
import type { AvailabilitySlotDto, UnavailableReason } from "@dental/contracts";
import {
  CLINIC_TIMEZONE,
  DEFAULT_BUFFER_MIN,
  MAX_ADVANCE_HORIZON_DAYS,
  MIN_LEAD_TIME_MIN,
  SLOT_INTERVAL_MIN,
} from "./constants.js";
import { formatClinicTime, type TimeWindow } from "./timezone.js";

export interface ActiveBookingWindow {
  startsAt: Date;
  endsAt: Date;
  blockedUntil: Date;
}

export interface GenerateDaySlotsInput {
  date: string;
  clinicTimezone?: string;
  nowUtc: Date;
  workingWindowsUtc: readonly TimeWindow[];
  serviceDurationMin: number;
  bufferMin?: number;
  slotIntervalMin?: number;
  minLeadTimeMin?: number;
  maxHorizonDays?: number;
  activeBookings: readonly ActiveBookingWindow[];
  timeBlocks: readonly TimeWindow[];
}

/**
 * Half-open interval overlap: [aStart, aEnd) overlaps [bStart, bEnd) iff aStart < bEnd && aEnd > bStart.
 */
export function intervalsOverlap(
  aStart: Date,
  aEnd: Date,
  bStart: Date,
  bEnd: Date
): boolean {
  return aStart.getTime() < bEnd.getTime() && aEnd.getTime() > bStart.getTime();
}

function alignUpToInterval(date: Date, intervalMin: number): Date {
  const intervalMs = intervalMin * 60_000;
  const ms = date.getTime();
  const remainder = ((ms % intervalMs) + intervalMs) % intervalMs;
  if (remainder === 0) return new Date(ms);
  return new Date(ms + (intervalMs - remainder));
}

export function generateDaySlots(
  input: GenerateDaySlotsInput
): AvailabilitySlotDto[] {
  const clinicTimezone = input.clinicTimezone ?? CLINIC_TIMEZONE;
  const bufferMin = input.bufferMin ?? DEFAULT_BUFFER_MIN;
  const slotIntervalMin = input.slotIntervalMin ?? SLOT_INTERVAL_MIN;
  const minLeadTimeMin = input.minLeadTimeMin ?? MIN_LEAD_TIME_MIN;
  const maxHorizonDays = input.maxHorizonDays ?? MAX_ADVANCE_HORIZON_DAYS;

  if (!Number.isInteger(input.serviceDurationMin) || input.serviceDurationMin <= 0) {
    throw new Error("serviceDurationMin must be a positive integer");
  }
  if (!Number.isInteger(bufferMin) || bufferMin < 0) {
    throw new Error("bufferMin must be a non-negative integer");
  }
  if (!Number.isInteger(slotIntervalMin) || slotIntervalMin <= 0) {
    throw new Error("slotIntervalMin must be a positive integer");
  }

  const minBookableUtc = addMinutes(input.nowUtc, minLeadTimeMin);
  const maxBookableUtc = addDays(input.nowUtc, maxHorizonDays);

  const sortedWindows = [...input.workingWindowsUtc].sort(
    (a, b) => a.startsAt.getTime() - b.startsAt.getTime()
  );

  const slots: AvailabilitySlotDto[] = [];

  for (const window of sortedWindows) {
    if (window.endsAt.getTime() <= window.startsAt.getTime()) {
      continue;
    }

    let cursor = alignUpToInterval(window.startsAt, slotIntervalMin);

    while (true) {
      const startsAt = cursor;
      const endsAt = addMinutes(startsAt, input.serviceDurationMin);

      // Clinical endsAt must fit inside working hours; trailing buffer may extend past closing time.
      if (endsAt.getTime() > window.endsAt.getTime()) {
        break;
      }

      const blockedUntil = addMinutes(endsAt, bufferMin);
      const unavailableReason = evaluateUnavailableReason({
        startsAt,
        endsAt,
        blockedUntil,
        minBookableUtc,
        maxBookableUtc,
        activeBookings: input.activeBookings,
        timeBlocks: input.timeBlocks,
      });

      const slot: AvailabilitySlotDto = {
        startsAt: startsAt.toISOString(),
        endsAt: endsAt.toISOString(),
        blockedUntil: blockedUntil.toISOString(),
        localStart: formatClinicTime(startsAt, clinicTimezone),
        localEnd: formatClinicTime(endsAt, clinicTimezone),
        available: unavailableReason === undefined,
        ...(unavailableReason !== undefined ? { unavailableReason } : {}),
      };

      slots.push(slot);
      cursor = addMinutes(cursor, slotIntervalMin);
    }
  }

  return slots;
}

function evaluateUnavailableReason(params: {
  startsAt: Date;
  endsAt: Date;
  blockedUntil: Date;
  minBookableUtc: Date;
  maxBookableUtc: Date;
  activeBookings: readonly ActiveBookingWindow[];
  timeBlocks: readonly TimeWindow[];
}): UnavailableReason | undefined {
  const {
    startsAt,
    endsAt,
    blockedUntil,
    minBookableUtc,
    maxBookableUtc,
    activeBookings,
    timeBlocks,
  } = params;

  if (startsAt.getTime() < minBookableUtc.getTime()) {
    return "PAST";
  }

  if (startsAt.getTime() > maxBookableUtc.getTime()) {
    return "OUTSIDE_HOURS";
  }

  for (const block of timeBlocks) {
    if (intervalsOverlap(startsAt, endsAt, block.startsAt, block.endsAt)) {
      return "TIME_BLOCK";
    }
  }

  let hasBufferConflict = false;
  for (const booking of activeBookings) {
    if (intervalsOverlap(startsAt, endsAt, booking.startsAt, booking.endsAt)) {
      return "BOOKED";
    }
    if (
      intervalsOverlap(
        startsAt,
        blockedUntil,
        booking.startsAt,
        booking.blockedUntil
      )
    ) {
      hasBufferConflict = true;
    }
  }

  if (hasBufferConflict) {
    return "BUFFER";
  }

  return undefined;
}
