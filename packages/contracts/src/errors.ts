import { z } from "zod";

export const ErrorCode = {
  VALIDATION_ERROR: "VALIDATION_ERROR",
  UNAUTHORIZED: "UNAUTHORIZED",
  FORBIDDEN: "FORBIDDEN",
  NOT_FOUND: "NOT_FOUND",
  SLOT_CONFLICT: "SLOT_CONFLICT",
  BUFFER_CONFLICT: "BUFFER_CONFLICT",
  TIME_BLOCK_CONFLICT: "TIME_BLOCK_CONFLICT",
  INVALID_STATUS_TRANSITION: "INVALID_STATUS_TRANSITION",
  INVALID_INVOICE_TRANSITION: "INVALID_INVOICE_TRANSITION",
  OUTSIDE_WORKING_HOURS: "OUTSIDE_WORKING_HOURS",
  VERSION_CONFLICT: "VERSION_CONFLICT",
  RESCHEDULE_LIMIT_EXCEEDED: "RESCHEDULE_LIMIT_EXCEEDED",
  DUPLICATE_EMAIL: "DUPLICATE_EMAIL",
  CUTOFF_WINDOW_VIOLATION: "CUTOFF_WINDOW_VIOLATION",
  BOOKING_LEAD_TIME_VIOLATION: "BOOKING_LEAD_TIME_VIOLATION",
  RATE_LIMITED: "RATE_LIMITED",
  INTERNAL_ERROR: "INTERNAL_ERROR",
} as const;

export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

export const ErrorCodeSchema = z.nativeEnum(ErrorCode);

export const ERROR_HTTP_STATUS: Record<ErrorCode, number> = {
  VALIDATION_ERROR: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  SLOT_CONFLICT: 409,
  BUFFER_CONFLICT: 409,
  TIME_BLOCK_CONFLICT: 409,
  INVALID_STATUS_TRANSITION: 409,
  INVALID_INVOICE_TRANSITION: 409,
  OUTSIDE_WORKING_HOURS: 409,
  VERSION_CONFLICT: 409,
  RESCHEDULE_LIMIT_EXCEEDED: 409,
  DUPLICATE_EMAIL: 409,
  CUTOFF_WINDOW_VIOLATION: 422,
  BOOKING_LEAD_TIME_VIOLATION: 422,
  RATE_LIMITED: 429,
  INTERNAL_ERROR: 500,
};

/**
 * Canonical `error.details` shape for `TIME_BLOCK_CONFLICT` when a time block
 * overlaps one or more active (PENDING/CONFIRMED) appointments.
 */
export interface TimeBlockConflictDetails extends Record<string, unknown> {
  conflictingAppointmentIds: string[];
}

export const ApiMetaSchema = z.object({
  requestId: z.string().uuid(),
  clinicTimezone: z.string(),
});
export type ApiMeta = z.infer<typeof ApiMetaSchema>;

export const ApiErrorBodySchema = z.object({
  code: ErrorCodeSchema,
  message: z.string(),
  details: z.record(z.unknown()).optional(),
  requestId: z.string().uuid(),
});
export type ApiErrorBody = z.infer<typeof ApiErrorBodySchema>;

export const ApiErrorEnvelopeSchema = z.object({
  error: ApiErrorBodySchema,
});
export type ApiErrorEnvelope = z.infer<typeof ApiErrorEnvelopeSchema>;

export function createSuccessEnvelopeSchema<T extends z.ZodTypeAny>(dataSchema: T) {
  return z.object({
    data: dataSchema,
    meta: ApiMetaSchema,
  });
}

export interface ApiSuccessEnvelope<T> {
  data: T;
  meta: ApiMeta;
}
