import type { AppointmentStatus } from "@dental/contracts";

export const CLINIC_TIMEZONE = "Asia/Manila";
export const SLOT_INTERVAL_MIN = 15;
export const DEFAULT_BUFFER_MIN = 10;
export const MIN_LEAD_TIME_MIN = 60;
export const MAX_ADVANCE_HORIZON_DAYS = 30;
export const PATIENT_CUTOFF_HOURS = 12;
export const MAX_PATIENT_RESCHEDULES = 2;
export const NO_SHOW_GRACE_MIN = 15;

export const ACTIVE_APPOINTMENT_STATUSES: readonly AppointmentStatus[] = [
  "PENDING",
  "CONFIRMED",
] as const;

export const TERMINAL_APPOINTMENT_STATUSES: readonly AppointmentStatus[] = [
  "CANCELLED",
  "COMPLETED",
  "NO_SHOW",
] as const;
