import type { DentistDto, ServiceDto } from "@dental/contracts";
import { prisma } from "../client.js";
import { toDentistDto, toServiceDto } from "../mappers.js";

export async function listActiveServices(): Promise<ServiceDto[]> {
  const rows = await prisma.service.findMany({
    where: { isActive: true },
    orderBy: [{ name: "asc" }],
    select: {
      id: true,
      code: true,
      name: true,
      description: true,
      durationMin: true,
      bufferMin: true,
      priceCentavos: true,
      currency: true,
    },
  });

  return rows.map(toServiceDto);
}

export async function findActiveServiceById(
  serviceId: string
): Promise<ServiceDto | null> {
  const row = await prisma.service.findFirst({
    where: {
      id: serviceId,
      isActive: true,
    },
    select: {
      id: true,
      code: true,
      name: true,
      description: true,
      durationMin: true,
      bufferMin: true,
      priceCentavos: true,
      currency: true,
    },
  });

  return row ? toServiceDto(row) : null;
}

export async function listActiveDentists(): Promise<DentistDto[]> {
  const rows = await prisma.dentistProfile.findMany({
    where: {
      isAcceptingBookings: true,
      user: { isActive: true },
    },
    orderBy: [{ user: { fullName: "asc" } }],
    select: {
      id: true,
      specialty: true,
      user: {
        select: { fullName: true },
      },
      workingHours: {
        where: { isActive: true },
        orderBy: [{ dayOfWeek: "asc" }, { startTimeMin: "asc" }],
        select: {
          dayOfWeek: true,
          startTimeMin: true,
          endTimeMin: true,
        },
      },
    },
  });

  return rows.map(toDentistDto);
}

export async function findActiveDentistById(
  dentistId: string
): Promise<(DentistDto & { clinicTimezone: string }) | null> {
  const row = await prisma.dentistProfile.findFirst({
    where: {
      id: dentistId,
      isAcceptingBookings: true,
      user: { isActive: true },
    },
    select: {
      id: true,
      specialty: true,
      clinicTimezone: true,
      user: {
        select: { fullName: true },
      },
      workingHours: {
        where: { isActive: true },
        orderBy: [{ dayOfWeek: "asc" }, { startTimeMin: "asc" }],
        select: {
          dayOfWeek: true,
          startTimeMin: true,
          endTimeMin: true,
        },
      },
    },
  });

  if (!row) {
    return null;
  }

  return {
    ...toDentistDto(row),
    clinicTimezone: row.clinicTimezone,
  };
}
