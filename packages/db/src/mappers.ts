import type {
  AppointmentDto,
  DentistDto,
  ServiceDto,
  TimeBlockDto,
  UserDto,
  WorkingHourDto,
} from "@dental/contracts";
import type {
  Appointment,
  DentistProfile,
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
  service: Pick<Service, "id" | "code" | "name" | "description" | "durationMin" | "bufferMin">
): ServiceDto {
  return {
    id: service.id,
    code: service.code,
    name: service.name,
    description: service.description,
    durationMin: service.durationMin,
    bufferMin: service.bufferMin,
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

export type AppointmentWithRelations = Appointment & {
  patient: Pick<User, "fullName">;
  dentist: { user: Pick<User, "fullName"> };
  service: Pick<Service, "name">;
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
    createdAt: appt.createdAt.toISOString(),
    updatedAt: appt.updatedAt.toISOString(),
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
