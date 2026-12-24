import { randomBytes, scrypt as scryptCallback } from "node:crypto";
import { promisify } from "node:util";
import { PrismaClient } from "@prisma/client";

const scrypt = promisify(scryptCallback);
const prisma = new PrismaClient();

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const derived = (await scrypt(password, salt, 64)) as Buffer;
  return `scrypt$${salt}$${derived.toString("hex")}`;
}

const DEFAULT_SERVICES = [
  {
    code: "CHECKUP",
    name: "Dental Checkup",
    description: "Comprehensive oral examination and consultation.",
    durationMin: 30,
    bufferMin: 10,
  },
  {
    code: "CLEANING",
    name: "Oral Prophylaxis / Cleaning",
    description: "Professional dental scaling and polishing.",
    durationMin: 45,
    bufferMin: 10,
  },
  {
    code: "FILLING",
    name: "Tooth Filling",
    description: "Composite dental restoration for cavities.",
    durationMin: 60,
    bufferMin: 10,
  },
  {
    code: "EXTRACTION",
    name: "Tooth Extraction",
    description: "Simple tooth extraction with local anesthesia.",
    durationMin: 45,
    bufferMin: 10,
  },
] as const;

const SAMPLE_DENTISTS = [
  {
    email: "dr.santos@dentalmvp.local",
    fullName: "Dr. Maria Santos",
    phone: "+639171000001",
    licenseNumber: "PRC-DENT-10001",
    specialty: "General Dentistry",
    bio: "General and preventive dental care specialist.",
  },
  {
    email: "dr.reyes@dentalmvp.local",
    fullName: "Dr. Carlo Reyes",
    phone: "+639171000002",
    licenseNumber: "PRC-DENT-10002",
    specialty: "Restorative & Oral Surgery",
    bio: "Focused on restorative dentistry and gentle extractions.",
  },
] as const;

// Mon (1) .. Sat (6), 09:00 (540) .. 18:00 (1080) Asia/Manila; Sunday (0) closed
const DEFAULT_WORKING_DAYS = [1, 2, 3, 4, 5, 6] as const;
const DEFAULT_START_MIN = 9 * 60;
const DEFAULT_END_MIN = 18 * 60;

async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to seed demo credentials in production (NODE_ENV=production).");
  }

  console.log("Seeding Dental MVP database (idempotent)...");

  // 1. Services (upsert by natural key: code)
  for (const svc of DEFAULT_SERVICES) {
    await prisma.service.upsert({
      where: { code: svc.code },
      update: {
        name: svc.name,
        description: svc.description,
        durationMin: svc.durationMin,
        bufferMin: svc.bufferMin,
        isActive: true,
      },
      create: {
        code: svc.code,
        name: svc.name,
        description: svc.description,
        durationMin: svc.durationMin,
        bufferMin: svc.bufferMin,
        isActive: true,
      },
    });
  }

  // 2. Sample Dentists + Working Hours (upsert by natural key: email)
  const dentistPasswordHash = await hashPassword("DentistPass123!");
  for (const doc of SAMPLE_DENTISTS) {
    const user = await prisma.user.upsert({
      where: { email: doc.email },
      update: {
        fullName: doc.fullName,
        phone: doc.phone,
        role: "DENTIST",
        timezone: "Asia/Manila",
        isActive: true,
      },
      create: {
        email: doc.email,
        passwordHash: dentistPasswordHash,
        fullName: doc.fullName,
        phone: doc.phone,
        role: "DENTIST",
        timezone: "Asia/Manila",
        isActive: true,
      },
    });

    const profile = await prisma.dentistProfile.upsert({
      where: { userId: user.id },
      update: {
        licenseNumber: doc.licenseNumber,
        specialty: doc.specialty,
        bio: doc.bio,
        clinicTimezone: "Asia/Manila",
        defaultBufferMin: 10,
        isAcceptingBookings: true,
      },
      create: {
        userId: user.id,
        licenseNumber: doc.licenseNumber,
        specialty: doc.specialty,
        bio: doc.bio,
        clinicTimezone: "Asia/Manila",
        defaultBufferMin: 10,
        isAcceptingBookings: true,
      },
    });

    for (const dayOfWeek of DEFAULT_WORKING_DAYS) {
      const existing = await prisma.workingHours.findFirst({
        where: {
          dentistId: profile.id,
          dayOfWeek,
          isActive: true,
        },
        select: { id: true },
      });

      if (!existing) {
        await prisma.workingHours.create({
          data: {
            dentistId: profile.id,
            dayOfWeek,
            startTimeMin: DEFAULT_START_MIN,
            endTimeMin: DEFAULT_END_MIN,
            isActive: true,
          },
        });
      }
    }
  }

  // 3. Sample Patient (upsert by natural key: email)
  const patientPasswordHash = await hashPassword("PatientPass123!");
  await prisma.user.upsert({
    where: { email: "patient@dentalmvp.local" },
    update: {
      fullName: "Juan Dela Cruz",
      phone: "+639171000099",
      role: "PATIENT",
      timezone: "Asia/Manila",
      isActive: true,
    },
    create: {
      email: "patient@dentalmvp.local",
      passwordHash: patientPasswordHash,
      fullName: "Juan Dela Cruz",
      phone: "+639171000099",
      role: "PATIENT",
      timezone: "Asia/Manila",
      isActive: true,
    },
  });

  // 4. Sample clinic-wide Christmas Day 2026 holiday block (Asia/Manila 00:00..24:00)
  const xmasStart = new Date("2026-12-24T16:00:00.000Z");
  const xmasEnd = new Date("2026-12-25T16:00:00.000Z");
  const existingHoliday = await prisma.timeBlock.findFirst({
    where: {
      dentistId: null,
      type: "HOLIDAY",
      startsAt: xmasStart,
      endsAt: xmasEnd,
    },
    select: { id: true },
  });

  if (!existingHoliday) {
    await prisma.timeBlock.create({
      data: {
        dentistId: null,
        startsAt: xmasStart,
        endsAt: xmasEnd,
        type: "HOLIDAY",
        reason: "Christmas Day Clinic Holiday",
      },
    });
  }

  console.log("Seed completed successfully.");
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
