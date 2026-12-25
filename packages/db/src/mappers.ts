import type {
  AppointmentDto,
  DentistDto,
  InvoiceDto,
  InvoiceSummaryDto,
  ServiceDto,
  TimeBlockDto,
  UserDto,
  WorkingHourDto,
} from "@dental/contracts";
import type {
  Appointment,
  DentistProfile,
  Invoice,
  Service,
  TimeBlock,
  User,
  WorkingHours,
} from "@prisma/client";

export type UserWithDentistProfile = Pick<
  User,
  "id" | "fullName" | "email" | "phone" | "role"
> & {
  dentistProfile: Pick<DentistProfile, "id"> | null;
};

export function toUserDto(user: UserWithDentistProfile): UserDto {
  return {
    id: user.id,
    name: user.fullName,
    email: user.email,
    phone: user.phone,
    role: user.role,
    dentistProfileId: user.dentistProfile?.id ?? null,
  };
}

export function toServiceDto(
  service: Pick<
    Service,
    | "id"
    | "code"
    | "name"
    | "description"
    | "durationMin"
    | "bufferMin"
    | "priceCentavos"
    | "currency"
  >
): ServiceDto {
  return {
    id: service.id,
    code: service.code,
    name: service.name,
    description: service.description,
    durationMin: service.durationMin,
    bufferMin: service.bufferMin,
    priceCentavos: service.priceCentavos,
    currency: "PHP",
  };
}

export function toWorkingHourDto(
  wh: Pick<WorkingHours, "dayOfWeek" | "startTimeMin" | "endTimeMin">
): WorkingHourDto {
  return {
    dayOfWeek: wh.dayOfWeek,
    startMinute: wh.startTimeMin,
    endMinute: wh.endTimeMin,
  };
}

export type DentistWithRelations = Pick<DentistProfile, "id" | "specialty"> & {
  user: Pick<User, "fullName">;
  workingHours: Array<Pick<WorkingHours, "dayOfWeek" | "startTimeMin" | "endTimeMin">>;
};

export function toDentistDto(dentist: DentistWithRelations): DentistDto {
  return {
    id: dentist.id,
    displayName: dentist.user.fullName,
    specialty: dentist.specialty,
    workingHours: dentist.workingHours.map(toWorkingHourDto),
  };
}

export type InvoiceSummaryRecord = Pick<
  Invoice,
  "id" | "invoiceNumber" | "status" | "amountCentavos" | "currency" | "paymentMethod"
>;

export function toInvoiceSummaryDto(invoice: InvoiceSummaryRecord): InvoiceSummaryDto {
  return {
    id: invoice.id,
    invoiceNumber: invoice.invoiceNumber,
    status: invoice.status,
    amountCentavos: invoice.amountCentavos,
    currency: "PHP",
    paymentMethod: invoice.paymentMethod,
  };
}

export type AppointmentWithRelations = Appointment & {
  patient: Pick<User, "fullName">;
  dentist: { user: Pick<User, "fullName"> };
  service: Pick<Service, "name">;
  invoice: InvoiceSummaryRecord | null;
};

export function toAppointmentDto(appt: AppointmentWithRelations): AppointmentDto {
  return {
    id: appt.id,
    patientId: appt.patientId,
    patientName: appt.patient.fullName,
    dentistId: appt.dentistId,
    dentistName: appt.dentist.user.fullName,
    serviceId: appt.serviceId,
    serviceName: appt.service.name,
    startsAt: appt.startsAt.toISOString(),
    endsAt: appt.endsAt.toISOString(),
    bufferMin: appt.bufferMin,
    blockedUntil: appt.blockedUntil.toISOString(),
    status: appt.status,
    notes: appt.notes,
    cancellationReason: appt.cancellationReason,
    version: appt.version,
    rescheduleCount: appt.rescheduleCount,
    quotedPriceCentavos: appt.quotedPriceCentavos,
    currency: "PHP",
    invoice: appt.invoice ? toInvoiceSummaryDto(appt.invoice) : null,
    createdAt: appt.createdAt.toISOString(),
    updatedAt: appt.updatedAt.toISOString(),
  };
}

export type InvoiceWithAppointment = Invoice & {
  appointment: {
    startsAt: Date;
    endsAt: Date;
    patient: Pick<User, "fullName" | "email" | "phone">;
    dentist: { user: Pick<User, "fullName"> };
    service: Pick<Service, "name" | "durationMin">;
  };
};

export function toInvoiceDto(invoice: InvoiceWithAppointment): InvoiceDto {
  return {
    ...toInvoiceSummaryDto(invoice),
    appointmentId: invoice.appointmentId,
    issuedAt: invoice.issuedAt.toISOString(),
    paidAt: invoice.paidAt?.toISOString() ?? null,
    voidedAt: invoice.voidedAt?.toISOString() ?? null,
    patientName: invoice.appointment.patient.fullName,
    patientEmail: invoice.appointment.patient.email,
    patientPhone: invoice.appointment.patient.phone,
    dentistName: invoice.appointment.dentist.user.fullName,
    serviceName: invoice.appointment.service.name,
    durationMin: invoice.appointment.service.durationMin,
    startsAt: invoice.appointment.startsAt.toISOString(),
    endsAt: invoice.appointment.endsAt.toISOString(),
  };
}

export function toTimeBlockDto(
  block: Pick<TimeBlock, "id" | "dentistId" | "startsAt" | "endsAt" | "type" | "reason" | "createdAt">
): TimeBlockDto {
  return {
    id: block.id,
    dentistId: block.dentistId,
    startsAt: block.startsAt.toISOString(),
    endsAt: block.endsAt.toISOString(),
    type: block.type,
    reason: block.reason,
    createdAt: block.createdAt.toISOString(),
  };
}
