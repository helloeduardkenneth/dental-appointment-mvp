import { addDays, addMinutes, subHours } from "date-fns";
import type { AppointmentStatus, ErrorCode, UserRole } from "@dental/contracts";
import {
  CLINIC_TIMEZONE,
  MAX_ADVANCE_HORIZON_DAYS,
  MAX_PATIENT_RESCHEDULES,
  MIN_LEAD_TIME_MIN,
  PATIENT_CUTOFF_HOURS,
  SLOT_INTERVAL_MIN,
} from "./constants.js";
import { isActiveStatus, type DomainValidationResult } from "./state-machine.js";
import { isAlignedToSlotGrid } from "./timezone.js";

export interface BookingTimeValidationInput {
  startsAt: Date;
  nowUtc: Date;
  clinicTimezone?: string;
  slotIntervalMin?: number;
  minLeadTimeMin?: number;
  maxHorizonDays?: number;
}

export function validateBookingLeadAndHorizon(
  input: BookingTimeValidationInput
): DomainValidationResult {
  const {
    startsAt,
    nowUtc,
    clinicTimezone = CLINIC_TIMEZONE,
    slotIntervalMin = SLOT_INTERVAL_MIN,
    minLeadTimeMin = MIN_LEAD_TIME_MIN,
    maxHorizonDays = MAX_ADVANCE_HORIZON_DAYS,
  } = input;

  if (!isAlignedToSlotGrid(startsAt, clinicTimezone, slotIntervalMin)) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: `Appointment start time must align to ${slotIntervalMin}-minute increments.`,
    };
  }

  const minBookableUtc = addMinutes(nowUtc, minLeadTimeMin);
  if (startsAt.getTime() < minBookableUtc.getTime()) {
    return {
      ok: false,
      code: "BOOKING_LEAD_TIME_VIOLATION",
      message: `Appointments must be booked at least ${minLeadTimeMin} minutes in advance.`,
    };
  }

  const maxBookableUtc = addDays(nowUtc, maxHorizonDays);
  if (startsAt.getTime() > maxBookableUtc.getTime()) {
    return {
      ok: false,
      code: "BOOKING_LEAD_TIME_VIOLATION",
      message: `Appointments cannot be booked more than ${maxHorizonDays} days in advance.`,
    };
  }

  return { ok: true };
}

export interface PatientCancelValidationInput {
  currentStatus: AppointmentStatus;
  actorRole: UserRole;
  nowUtc: Date;
  startsAt: Date;
  cutoffHours?: number;
}

export function validateCancellation(
  input: PatientCancelValidationInput
): DomainValidationResult {
  const {
    currentStatus,
    actorRole,
    nowUtc,
    startsAt,
    cutoffHours = PATIENT_CUTOFF_HOURS,
  } = input;

  if (!isActiveStatus(currentStatus)) {
    return {
      ok: false,
      code: "INVALID_STATUS_TRANSITION",
      message: `Cannot cancel appointment in ${currentStatus} status.`,
    };
  }

  if (actorRole === "PATIENT") {
    const cutoffUtc = subHours(startsAt, cutoffHours);
    if (nowUtc.getTime() > cutoffUtc.getTime()) {
      return {
        ok: false,
        code: "CUTOFF_WINDOW_VIOLATION",
        message: `Patients must cancel at least ${cutoffHours} hours before the appointment start time.`,
      };
    }
  }

  return { ok: true };
}

export interface RescheduleValidationInput {
  currentStatus: AppointmentStatus;
  actorRole: UserRole;
  nowUtc: Date;
  currentStartsAt: Date;
  newStartsAt: Date;
  rescheduleCount: number;
  clinicTimezone?: string;
  slotIntervalMin?: number;
  cutoffHours?: number;
  maxPatientReschedules?: number;
  minLeadTimeMin?: number;
  maxHorizonDays?: number;
}

export type RescheduleValidationResult =
  | {
      ok: true;
      nextStatus: AppointmentStatus;
      nextRescheduleCount: number;
    }
  | {
      ok: false;
      code: ErrorCode;
      message: string;
    };

export function validateReschedule(
  input: RescheduleValidationInput
): RescheduleValidationResult {
  const {
    currentStatus,
    actorRole,
    nowUtc,
    currentStartsAt,
    newStartsAt,
    rescheduleCount,
    clinicTimezone = CLINIC_TIMEZONE,
    slotIntervalMin = SLOT_INTERVAL_MIN,
    cutoffHours = PATIENT_CUTOFF_HOURS,
    maxPatientReschedules = MAX_PATIENT_RESCHEDULES,
    minLeadTimeMin = MIN_LEAD_TIME_MIN,
    maxHorizonDays = MAX_ADVANCE_HORIZON_DAYS,
  } = input;

  if (!isActiveStatus(currentStatus)) {
    return {
      ok: false,
      code: "INVALID_STATUS_TRANSITION",
      message: `Cannot reschedule appointment in ${currentStatus} status.`,
    };
  }

  if (actorRole === "PATIENT") {
    const cutoffUtc = subHours(currentStartsAt, cutoffHours);
    if (nowUtc.getTime() > cutoffUtc.getTime()) {
      return {
        ok: false,
        code: "CUTOFF_WINDOW_VIOLATION",
        message: `Patients must reschedule at least ${cutoffHours} hours before the appointment start time.`,
      };
    }

    if (rescheduleCount >= maxPatientReschedules) {
      return {
        ok: false,
        code: "RESCHEDULE_LIMIT_EXCEEDED",
        message: `Patients can reschedule at most ${maxPatientReschedules} times.`,
      };
    }
  }

  const timeCheck = validateBookingLeadAndHorizon({
    startsAt: newStartsAt,
    nowUtc,
    clinicTimezone,
    slotIntervalMin,
    minLeadTimeMin,
    maxHorizonDays,
  });
  if (!timeCheck.ok) {
    return timeCheck;
  }

  // Patient reschedule resets CONFIRMED -> PENDING and increments rescheduleCount; Dentist preserves status & count.
  if (actorRole === "PATIENT") {
    return {
      ok: true,
      nextStatus: "PENDING",
      nextRescheduleCount: rescheduleCount + 1,
    };
  }

  return {
    ok: true,
    nextStatus: currentStatus,
    nextRescheduleCount: rescheduleCount,
  };
}
