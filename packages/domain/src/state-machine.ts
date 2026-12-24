import { addMinutes, subHours } from "date-fns";
import type { AppointmentStatus, ErrorCode, UserRole } from "@dental/contracts";
import {
  ACTIVE_APPOINTMENT_STATUSES,
  NO_SHOW_GRACE_MIN,
  PATIENT_CUTOFF_HOURS,
  TERMINAL_APPOINTMENT_STATUSES,
} from "./constants.js";

export type DomainValidationResult =
  | { ok: true }
  | { ok: false; code: ErrorCode; message: string };

export function isActiveStatus(status: AppointmentStatus): boolean {
  return ACTIVE_APPOINTMENT_STATUSES.includes(status);
}

export function isTerminalStatus(status: AppointmentStatus): boolean {
  return TERMINAL_APPOINTMENT_STATUSES.includes(status);
}

const ALLOWED_TRANSITIONS: Record<AppointmentStatus, readonly AppointmentStatus[]> = {
  PENDING: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["COMPLETED", "NO_SHOW", "CANCELLED"],
  CANCELLED: [],
  COMPLETED: [],
  NO_SHOW: [],
};

export function canTransitionAppointmentStatus(
  from: AppointmentStatus,
  to: AppointmentStatus
): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export interface StatusTransitionInput {
  currentStatus: AppointmentStatus;
  nextStatus: AppointmentStatus;
  actorRole: UserRole;
  nowUtc: Date;
  startsAt: Date;
  endsAt: Date;
  cutoffHours?: number;
  noShowGraceMin?: number;
}

export function validateStatusTransition(
  input: StatusTransitionInput
): DomainValidationResult {
  const {
    currentStatus,
    nextStatus,
    actorRole,
    nowUtc,
    startsAt,
    endsAt,
    cutoffHours = PATIENT_CUTOFF_HOURS,
    noShowGraceMin = NO_SHOW_GRACE_MIN,
  } = input;

  if (isTerminalStatus(currentStatus)) {
    return {
      ok: false,
      code: "INVALID_STATUS_TRANSITION",
      message: `Cannot transition from terminal status ${currentStatus}.`,
    };
  }

  if (!canTransitionAppointmentStatus(currentStatus, nextStatus)) {
    return {
      ok: false,
      code: "INVALID_STATUS_TRANSITION",
      message: `Transition from ${currentStatus} to ${nextStatus} is not allowed.`,
    };
  }

  if (nextStatus === "CANCELLED") {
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

  // CONFIRMED, COMPLETED, NO_SHOW are DENTIST-only transitions
  if (actorRole !== "DENTIST") {
    return {
      ok: false,
      code: "FORBIDDEN",
      message: `Only dentists can transition an appointment to ${nextStatus}.`,
    };
  }

  if (nextStatus === "CONFIRMED") {
    if (nowUtc.getTime() > endsAt.getTime()) {
      return {
        ok: false,
        code: "INVALID_STATUS_TRANSITION",
        message: "Cannot confirm an appointment whose end time has already passed.",
      };
    }
    return { ok: true };
  }

  if (nextStatus === "COMPLETED") {
    if (nowUtc.getTime() < startsAt.getTime()) {
      return {
        ok: false,
        code: "INVALID_STATUS_TRANSITION",
        message: "Cannot mark an appointment as COMPLETED before its start time.",
      };
    }
    return { ok: true };
  }

  if (nextStatus === "NO_SHOW") {
    const graceCutoff = addMinutes(startsAt, noShowGraceMin);
    if (nowUtc.getTime() < graceCutoff.getTime()) {
      return {
        ok: false,
        code: "INVALID_STATUS_TRANSITION",
        message: `Cannot mark an appointment as NO_SHOW until ${noShowGraceMin} minutes after its start time.`,
      };
    }
    return { ok: true };
  }

  return {
    ok: false,
    code: "INVALID_STATUS_TRANSITION",
    message: `Unsupported transition from ${currentStatus} to ${nextStatus}.`,
  };
}
