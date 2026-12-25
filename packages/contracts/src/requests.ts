import { z } from "zod";
import {
  AppointmentStatusSchema,
  ClinicDateSchema,
  IsoDateTimeSchema,
  PaymentMethodSchema,
  TimeBlockTypeSchema,
} from "./dtos.js";

export const RegisterRequestSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(80, "Name must be at most 80 characters"),
  email: z.string().trim().toLowerCase().email("Valid email is required").max(255),
  password: z.string().min(8, "Password must be at least 8 characters").max(128, "Password must be at most 128 characters"),
  phone: z
    .string()
    .trim()
    .max(32, "Phone number is too long")
    .refine((value) => value.length === 0 || value.length >= 7, {
      message: "Phone number is too short",
    })
    .optional(),
});
export type RegisterRequest = z.infer<typeof RegisterRequestSchema>;

export const LoginRequestSchema = z.object({
  email: z.string().trim().toLowerCase().email("Valid email is required").max(255),
  password: z.string().min(1, "Password is required").max(128),
});
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export const AvailabilityQuerySchema = z.object({
  dentistId: z.string().uuid("dentistId must be a valid UUID"),
  serviceId: z.string().uuid("serviceId must be a valid UUID"),
  date: ClinicDateSchema,
  excludeAppointmentId: z.string().uuid("excludeAppointmentId must be a valid UUID").optional(),
});
export type AvailabilityQuery = z.infer<typeof AvailabilityQuerySchema>;

export const CreateAppointmentRequestSchema = z.object({
  dentistId: z.string().uuid(),
  serviceId: z.string().uuid(),
  startsAt: IsoDateTimeSchema,
  notes: z.string().trim().max(500).optional(),
});
export type CreateAppointmentRequest = z.infer<typeof CreateAppointmentRequestSchema>;

export const RescheduleAppointmentRequestSchema = z.object({
  startsAt: IsoDateTimeSchema,
  version: z.number().int().min(1).optional(),
});
export type RescheduleAppointmentRequest = z.infer<typeof RescheduleAppointmentRequestSchema>;

export const CancelAppointmentRequestSchema = z.object({
  reason: z.string().trim().max(300).optional(),
  version: z.number().int().min(1).optional(),
});
export type CancelAppointmentRequest = z.infer<typeof CancelAppointmentRequestSchema>;

export const UpdateAppointmentStatusRequestSchema = z.object({
  status: z.enum(["CONFIRMED", "COMPLETED", "NO_SHOW", "CANCELLED"]),
  reason: z.string().trim().max(300).optional(),
  version: z.number().int().min(1).optional(),
});
export type UpdateAppointmentStatusRequest = z.infer<typeof UpdateAppointmentStatusRequestSchema>;

export const MarkInvoicePaidRequestSchema = z.object({
  paymentMethod: PaymentMethodSchema,
});
export type MarkInvoicePaidRequest = z.infer<typeof MarkInvoicePaidRequestSchema>;

export const ListAppointmentsQuerySchema = z.object({
  date: ClinicDateSchema.optional(),
  from: IsoDateTimeSchema.optional(),
  to: IsoDateTimeSchema.optional(),
  status: AppointmentStatusSchema.optional(),
});
export type ListAppointmentsQuery = z.infer<typeof ListAppointmentsQuerySchema>;

export const CreateTimeBlockRequestSchema = z.object({
  startsAt: IsoDateTimeSchema,
  endsAt: IsoDateTimeSchema,
  type: TimeBlockTypeSchema,
  reason: z.string().trim().max(300).optional(),
});
export type CreateTimeBlockRequest = z.infer<typeof CreateTimeBlockRequestSchema>;

export const UpdateTimeBlockRequestSchema = z.object({
  startsAt: IsoDateTimeSchema.optional(),
  endsAt: IsoDateTimeSchema.optional(),
  type: TimeBlockTypeSchema.optional(),
  reason: z.string().trim().max(300).nullable().optional(),
});
export type UpdateTimeBlockRequest = z.infer<typeof UpdateTimeBlockRequestSchema>;

export const ListTimeBlocksQuerySchema = z.object({
  date: ClinicDateSchema.optional(),
  from: IsoDateTimeSchema.optional(),
  to: IsoDateTimeSchema.optional(),
});
export type ListTimeBlocksQuery = z.infer<typeof ListTimeBlocksQuerySchema>;
