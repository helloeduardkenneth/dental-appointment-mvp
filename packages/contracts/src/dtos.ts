import { z } from "zod";

export const UserRoleSchema = z.enum(["PATIENT", "DENTIST"]);
export type UserRole = z.infer<typeof UserRoleSchema>;

export const AppointmentStatusSchema = z.enum([
  "PENDING",
  "CONFIRMED",
  "CANCELLED",
  "COMPLETED",
  "NO_SHOW",
]);
export type AppointmentStatus = z.infer<typeof AppointmentStatusSchema>;

export const TimeBlockTypeSchema = z.enum([
  "BREAK",
  "CHAIR_MAINTENANCE",
  "HOLIDAY",
  "OTHER",
]);
export type TimeBlockType = z.infer<typeof TimeBlockTypeSchema>;

export const UnavailableReasonSchema = z.enum([
  "BOOKED",
  "BUFFER",
  "TIME_BLOCK",
  "PAST",
  "OUTSIDE_HOURS",
]);
export type UnavailableReason = z.infer<typeof UnavailableReasonSchema>;

export const IsoDateTimeSchema = z.string().datetime({ offset: true });
/** True when `YYYY-MM-DD` is a real calendar date (round-trips through UTC). */
export function isRealCalendarDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
}

export const ClinicDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format")
  .refine(isRealCalendarDate, "Date must be a real calendar date");

export const UserDtoSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  email: z.string().email(),
  phone: z.string().nullable(),
  role: UserRoleSchema,
  dentistProfileId: z.string().uuid().nullable(),
});
export type UserDto = z.infer<typeof UserDtoSchema>;

export const AuthUserDataSchema = z.object({
  user: UserDtoSchema,
});
export type AuthUserData = z.infer<typeof AuthUserDataSchema>;

export const ServiceDtoSchema = z.object({
  id: z.string().uuid(),
  code: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  durationMin: z.number().int().positive(),
  bufferMin: z.number().int().min(0),
});
export type ServiceDto = z.infer<typeof ServiceDtoSchema>;

export const WorkingHourDtoSchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6),
  startMinute: z.number().int().min(0).max(1439),
  endMinute: z.number().int().min(1).max(1440),
});
export type WorkingHourDto = z.infer<typeof WorkingHourDtoSchema>;

export const DentistDtoSchema = z.object({
  id: z.string().uuid(),
  displayName: z.string(),
  specialty: z.string().nullable(),
  workingHours: z.array(WorkingHourDtoSchema),
});
export type DentistDto = z.infer<typeof DentistDtoSchema>;

export const AvailabilitySlotDtoSchema = z.object({
  startsAt: IsoDateTimeSchema,
  endsAt: IsoDateTimeSchema,
  blockedUntil: IsoDateTimeSchema,
  localStart: z.string(),
  localEnd: z.string(),
  available: z.boolean(),
  unavailableReason: UnavailableReasonSchema.optional(),
});
export type AvailabilitySlotDto = z.infer<typeof AvailabilitySlotDtoSchema>;

export const AvailabilityResponseDtoSchema = z.object({
  dentistId: z.string().uuid(),
  serviceId: z.string().uuid(),
  date: ClinicDateSchema,
  clinicTimezone: z.string(),
  serviceDurationMin: z.number().int().positive(),
  bufferMin: z.number().int().min(0),
  slotIntervalMin: z.number().int().positive(),
  slots: z.array(AvailabilitySlotDtoSchema),
});
export type AvailabilityResponseDto = z.infer<typeof AvailabilityResponseDtoSchema>;

export const AppointmentDtoSchema = z.object({
  id: z.string().uuid(),
  patientId: z.string().uuid(),
  patientName: z.string(),
  dentistId: z.string().uuid(),
  dentistName: z.string(),
  serviceId: z.string().uuid(),
  serviceName: z.string(),
  startsAt: IsoDateTimeSchema,
  endsAt: IsoDateTimeSchema,
  bufferMin: z.number().int().min(0),
  blockedUntil: IsoDateTimeSchema,
  status: AppointmentStatusSchema,
  notes: z.string().nullable(),
  cancellationReason: z.string().nullable(),
  version: z.number().int().min(1),
  rescheduleCount: z.number().int().min(0),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type AppointmentDto = z.infer<typeof AppointmentDtoSchema>;

export const TimeBlockDtoSchema = z.object({
  id: z.string().uuid(),
  dentistId: z.string().uuid().nullable(),
  startsAt: IsoDateTimeSchema,
  endsAt: IsoDateTimeSchema,
  type: TimeBlockTypeSchema,
  reason: z.string().nullable(),
  createdAt: IsoDateTimeSchema,
});
export type TimeBlockDto = z.infer<typeof TimeBlockDtoSchema>;
