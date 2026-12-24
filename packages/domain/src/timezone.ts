import { TZDate } from "@date-fns/tz";
import { addDays, format } from "date-fns";
import { CLINIC_TIMEZONE, SLOT_INTERVAL_MIN } from "./constants.js";

export interface TimeWindow {
  startsAt: Date;
  endsAt: Date;
}

export interface ClinicDayBounds {
  startUtc: Date;
  endUtc: Date;
  dayOfWeek: number; // 0 = Sunday .. 6 = Saturday
}

export function parseClinicDateParts(dateStr: string): {
  year: number;
  month: number;
  day: number;
} {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) {
    throw new Error(`Invalid clinic date format: ${dateStr}. Expected YYYY-MM-DD.`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  // Verify calendar validity (e.g., reject 2026-02-30)
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    throw new Error(`Invalid calendar date: ${dateStr}`);
  }

  return { year, month, day };
}

export function getClinicDayBoundsUtc(
  dateStr: string,
  clinicTimezone: string = CLINIC_TIMEZONE
): ClinicDayBounds {
  const { year, month, day } = parseClinicDateParts(dateStr);
  const startTz = new TZDate(year, month - 1, day, 0, 0, 0, 0, clinicTimezone);
  const nextDayTz = addDays(startTz, 1);

  return {
    startUtc: new Date(startTz.getTime()),
    endUtc: new Date(nextDayTz.getTime()),
    dayOfWeek: startTz.getDay(),
  };
}

export function clinicMinutesToUtc(
  dateStr: string,
  minutesFromMidnight: number,
  clinicTimezone: string = CLINIC_TIMEZONE
): Date {
  if (
    !Number.isInteger(minutesFromMidnight) ||
    minutesFromMidnight < 0 ||
    minutesFromMidnight > 1440
  ) {
    throw new Error(`Invalid minutesFromMidnight: ${minutesFromMidnight}`);
  }

  const { year, month, day } = parseClinicDateParts(dateStr);
  if (minutesFromMidnight === 1440) {
    const startTz = new TZDate(year, month - 1, day, 0, 0, 0, 0, clinicTimezone);
    return new Date(addDays(startTz, 1).getTime());
  }

  const hours = Math.floor(minutesFromMidnight / 60);
  const minutes = minutesFromMidnight % 60;
  const tzDate = new TZDate(year, month - 1, day, hours, minutes, 0, 0, clinicTimezone);
  return new Date(tzDate.getTime());
}

export function workingWindowToUtc(
  dateStr: string,
  startMinute: number,
  endMinute: number,
  clinicTimezone: string = CLINIC_TIMEZONE
): TimeWindow {
  if (endMinute <= startMinute) {
    throw new Error(`Working window endMinute (${endMinute}) must exceed startMinute (${startMinute})`);
  }
  return {
    startsAt: clinicMinutesToUtc(dateStr, startMinute, clinicTimezone),
    endsAt: clinicMinutesToUtc(dateStr, endMinute, clinicTimezone),
  };
}

export function formatClinicTime(
  utcDate: Date,
  clinicTimezone: string = CLINIC_TIMEZONE
): string {
  const tzDate = new TZDate(utcDate.getTime(), clinicTimezone);
  return format(tzDate, "HH:mm");
}

export function isAlignedToSlotGrid(
  utcDate: Date,
  clinicTimezone: string = CLINIC_TIMEZONE,
  slotIntervalMin: number = SLOT_INTERVAL_MIN
): boolean {
  const tzDate = new TZDate(utcDate.getTime(), clinicTimezone);
  return (
    tzDate.getSeconds() === 0 &&
    tzDate.getMilliseconds() === 0 &&
    tzDate.getMinutes() % slotIntervalMin === 0
  );
}

export function formatClinicDate(
  utcDate: Date,
  clinicTimezone: string = CLINIC_TIMEZONE
): string {
  const tzDate = new TZDate(utcDate.getTime(), clinicTimezone);
  return format(tzDate, "yyyy-MM-dd");
}
