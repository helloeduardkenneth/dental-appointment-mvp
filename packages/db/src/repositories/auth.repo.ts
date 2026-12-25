import type { UserDto } from "@dental/contracts";
import { prisma } from "../client.js";
import { toUserDto } from "../mappers.js";

export interface UserCredentialsRecord {
  user: UserDto;
  passwordHash: string;
  isActive: boolean;
}

export async function findUserCredentialsByEmail(
  email: string
): Promise<UserCredentialsRecord | null> {
  const normalized = email.trim().toLowerCase();
  const row = await prisma.user.findUnique({
    where: { email: normalized },
    select: {
      id: true,
      fullName: true,
      email: true,
      phone: true,
      role: true,
      passwordHash: true,
      isActive: true,
      dentistProfile: {
        select: { id: true },
      },
    },
  });

  if (!row) {
    return null;
  }

  return {
    user: toUserDto(row),
    passwordHash: row.passwordHash,
    isActive: row.isActive,
  };
}

export const DEMO_PATIENT_EMAIL = "demo.patient@brightshine-dental.example";

export async function ensureDemoPatientUser(): Promise<void> {
  await prisma.user.upsert({
    where: { email: DEMO_PATIENT_EMAIL },
    update: {
      fullName: "Clara Mendoza",
      phone: "+63 917 555 0142",
      role: "PATIENT",
      isActive: true,
    },
    create: {
      email: DEMO_PATIENT_EMAIL,
      passwordHash: "disabled",
      role: "PATIENT",
      fullName: "Clara Mendoza",
      phone: "+63 917 555 0142",
      timezone: "Asia/Manila",
      isActive: true,
    },
  });
}

export async function createPatientUser(input: {
  name: string;
  email: string;
  passwordHash: string;
  phone?: string;
}): Promise<UserDto> {
  const created = await prisma.user.create({
    data: {
      fullName: input.name.trim(),
      email: input.email.trim().toLowerCase(),
      passwordHash: input.passwordHash,
      phone: input.phone?.trim() || null,
      role: "PATIENT",
    },
    select: {
      id: true,
      fullName: true,
      email: true,
      phone: true,
      role: true,
      dentistProfile: {
        select: { id: true },
      },
    },
  });

  return toUserDto(created);
}

export async function createSessionRecord(input: {
  userId: string;
  tokenHash: string;
  expiresAt: Date;
}): Promise<{ id: string; expiresAt: Date }> {
  return prisma.session.create({
    data: {
      userId: input.userId,
      tokenHash: input.tokenHash,
      expiresAt: input.expiresAt,
    },
    select: {
      id: true,
      expiresAt: true,
    },
  });
}

export async function findActiveSessionUserByTokenHash(
  tokenHash: string,
  nowUtc: Date
): Promise<{ sessionId: string; user: UserDto } | null> {
  const session = await prisma.session.findUnique({
    where: { tokenHash },
    select: {
      id: true,
      expiresAt: true,
      revokedAt: true,
      user: {
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
          role: true,
          isActive: true,
          dentistProfile: {
            select: { id: true },
          },
        },
      },
    },
  });

  if (
    !session ||
    session.revokedAt !== null ||
    session.expiresAt.getTime() <= nowUtc.getTime() ||
    !session.user.isActive
  ) {
    return null;
  }

  return {
    sessionId: session.id,
    user: toUserDto(session.user),
  };
}

export async function revokeSessionByTokenHash(
  tokenHash: string,
  revokedAt: Date
): Promise<void> {
  await prisma.session.updateMany({
    where: {
      tokenHash,
      revokedAt: null,
    },
    data: {
      revokedAt,
    },
  });
}
