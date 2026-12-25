import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../src/client.js";
import {
  cancelAppointmentTransactional,
  createAppointmentTransactional,
  createTimeBlockTransactional,
  deleteTimeBlock,
  getAppointmentByIdForUser,
  pingDatabase,
  rescheduleAppointmentTransactional,
  updateAppointmentStatusTransactional,
  updateTimeBlockTransactional,
} from "../src/index.js";

/**
 * DB-backed integration suite verifying:
 * 1. Booking concurrency & PostgreSQL btree_gist exclusion constraint (409 SLOT_CONFLICT)
 * 2. 10m trailing buffer collision (409 BUFFER_CONFLICT)
 * 3. 12h patient cutoff (422 CUTOFF_WINDOW_VIOLATION), dentist exemption, max-2 patient reschedules (409 RESCHEDULE_LIMIT_EXCEEDED)
 * 4. State machine transitions, 15m NO_SHOW grace, optimistic locking (409 VERSION_CONFLICT), cross-patient IDOR defense (404 NOT_FOUND)
 * 5. Time block overlap checks (409 TIME_BLOCK_CONFLICT with details.conflictingAppointmentIds)
 */
describe("PostgreSQL transactional integration suite", () => {
  let dentistProfileId: string;
  let dentistUserId: string;
  let patientAId: string;
  let patientBId: string;
  let checkupServiceId: string; // 30m + 10m buffer

  const createdAppointmentIds: string[] = [];
  const createdTimeBlockIds: string[] = [];

  // Pick a deterministic Monday well inside the 30d horizon from simulated nowUtc
  // Simulated nowUtc = 2026-12-27T00:00:00Z (Sun 08:00 Asia/Manila)
  // Target booking day = 2026-12-28 (Mon, clinic working day 09:00..18:00 Asia/Manila)
  const simNow = new Date("2026-12-27T00:00:00.000Z");

  beforeAll(async () => {
    const alive = await pingDatabase();
    if (!alive) {
      throw new Error(
        "PostgreSQL is not reachable at DATABASE_URL. Run docker compose up -d db && pnpm db:migrate && pnpm db:seed first."
      );
    }

    const dentist = await prisma.dentistProfile.findFirst({
      where: { isAcceptingBookings: true },
      include: { user: true },
    });
    if (!dentist) {
      throw new Error("Seeded dentist profile not found. Run pnpm db:seed first.");
    }
    dentistProfileId = dentist.id;
    dentistUserId = dentist.userId;

    const service = await prisma.service.findUnique({ where: { code: "CHECKUP" } });
    if (!service) {
      throw new Error("Seeded CHECKUP service not found. Run pnpm db:seed first.");
    }
    checkupServiceId = service.id;

    // Create two isolated test patients
    const suffix = Date.now();
    const pA = await prisma.user.create({
      data: {
        email: `integ-patient-a-${suffix}@dentalmvp.local`,
        passwordHash: "scrypt$test$00",
        role: "PATIENT",
        fullName: "Integration Patient A",
      },
    });
    const pB = await prisma.user.create({
      data: {
        email: `integ-patient-b-${suffix}@dentalmvp.local`,
        passwordHash: "scrypt$test$00",
        role: "PATIENT",
        fullName: "Integration Patient B",
      },
    });
    patientAId = pA.id;
    patientBId = pB.id;
  });

  afterAll(async () => {
    if (createdTimeBlockIds.length > 0) {
      await prisma.timeBlock.deleteMany({ where: { id: { in: createdTimeBlockIds } } });
    }
    if (createdAppointmentIds.length > 0) {
      await prisma.invoice.deleteMany({ where: { appointmentId: { in: createdAppointmentIds } } });
      await prisma.appointment.deleteMany({ where: { id: { in: createdAppointmentIds } } });
    }
    if (patientAId || patientBId) {
      await prisma.user.deleteMany({
        where: { id: { in: [patientAId, patientBId].filter(Boolean) } },
      });
    }
    await prisma.$disconnect();
  });

  it("1. prevents double-booking under parallel race (exactly 1 succeeds, 1 returns SLOT_CONFLICT)", async () => {
    // 2026-12-28 09:00 Asia/Manila == 2026-12-28T01:00:00.000Z
    const slot = new Date("2026-12-28T01:00:00.000Z");

    const [r1, r2] = await Promise.all([
      createAppointmentTransactional({
        patientId: patientAId,
        dentistId: dentistProfileId,
        serviceId: checkupServiceId,
        startsAt: slot,
        nowUtc: simNow,
      }),
      createAppointmentTransactional({
        patientId: patientBId,
        dentistId: dentistProfileId,
        serviceId: checkupServiceId,
        startsAt: slot,
        nowUtc: simNow,
      }),
    ]);

    const successes = [r1, r2].filter((r) => r.ok);
    const failures = [r1, r2].filter((r) => !r.ok);

    expect(successes).toHaveLength(1);
    expect(failures).toHaveLength(1);
    if (successes[0]?.ok) createdAppointmentIds.push(successes[0].data.id);
    if (failures[0] && !failures[0].ok) {
      expect(failures[0].code).toBe("SLOT_CONFLICT");
    }
  });

  it("2. enforces 10-minute trailing buffer: 10:00-10:30 (+10m -> 10:40) rejects 10:30 and accepts 10:45", async () => {
    const t1000 = new Date("2026-12-28T02:00:00.000Z"); // 10:00 PHT
    const t1030 = new Date("2026-12-28T02:30:00.000Z"); // 10:30 PHT (inside buffer)
    const t1045 = new Date("2026-12-28T02:45:00.000Z"); // 10:45 PHT (after 10:40 blockedUntil)

    const first = await createAppointmentTransactional({
      patientId: patientAId,
      dentistId: dentistProfileId,
      serviceId: checkupServiceId,
      startsAt: t1000,
      nowUtc: simNow,
    });
    expect(first.ok).toBe(true);
    if (first.ok) createdAppointmentIds.push(first.data.id);

    const bufferAttempt = await createAppointmentTransactional({
      patientId: patientBId,
      dentistId: dentistProfileId,
      serviceId: checkupServiceId,
      startsAt: t1030,
      nowUtc: simNow,
    });
    expect(bufferAttempt.ok).toBe(false);
    if (!bufferAttempt.ok) {
      expect(["BUFFER_CONFLICT", "SLOT_CONFLICT"]).toContain(bufferAttempt.code);
    }

    const nextClean = await createAppointmentTransactional({
      patientId: patientBId,
      dentistId: dentistProfileId,
      serviceId: checkupServiceId,
      startsAt: t1045,
      nowUtc: simNow,
    });
    expect(nextClean.ok).toBe(true);
    if (nextClean.ok) createdAppointmentIds.push(nextClean.data.id);
  });

  it("3. enforces 12h patient cutoff, CONFIRMED->PENDING reset, max-2 reschedule limit, and dentist exemption", async () => {
    const t1300 = new Date("2026-12-28T05:00:00.000Z"); // 13:00 PHT
    const created = await createAppointmentTransactional({
      patientId: patientAId,
      dentistId: dentistProfileId,
      serviceId: checkupServiceId,
      startsAt: t1300,
      nowUtc: simNow,
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const apptId = created.data.id;
    createdAppointmentIds.push(apptId);

    // Confirm as dentist
    const confirmed = await updateAppointmentStatusTransactional({
      appointmentId: apptId,
      dentistProfileId,
      actorUserId: dentistUserId,
      nextStatus: "CONFIRMED",
      expectedVersion: 1,
      nowUtc: simNow,
    });
    expect(confirmed.ok).toBe(true);

    // Inside 12h cutoff (11h59m before start) -> patient cancel blocked
    const insideCutoff = new Date(t1300.getTime() - (11 * 60 + 59) * 60_000);
    const blockedCancel = await cancelAppointmentTransactional({
      appointmentId: apptId,
      actorUserId: patientAId,
      actorRole: "PATIENT",
      actorDentistProfileId: null,
      nowUtc: insideCutoff,
    });
    expect(blockedCancel).toMatchObject({
      ok: false,
      code: "CUTOFF_WINDOW_VIOLATION",
    });

    // Patient reschedule #1 outside cutoff resets CONFIRMED -> PENDING
    const res1 = await rescheduleAppointmentTransactional({
      appointmentId: apptId,
      actorUserId: patientAId,
      actorRole: "PATIENT",
      actorDentistProfileId: null,
      newStartsAt: new Date("2026-12-28T06:00:00.000Z"), // 14:00 PHT
      expectedVersion: 2,
      nowUtc: simNow,
    });
    expect(res1.ok).toBe(true);
    if (res1.ok) {
      expect(res1.data.status).toBe("PENDING");
      expect(res1.data.rescheduleCount).toBe(1);
    }

    // Patient reschedule #2 succeeds
    const res2 = await rescheduleAppointmentTransactional({
      appointmentId: apptId,
      actorUserId: patientAId,
      actorRole: "PATIENT",
      actorDentistProfileId: null,
      newStartsAt: new Date("2026-12-28T07:00:00.000Z"), // 15:00 PHT
      expectedVersion: 3,
      nowUtc: simNow,
    });
    expect(res2.ok).toBe(true);

    // Patient reschedule #3 rejected (RESCHEDULE_LIMIT_EXCEEDED)
    const res3 = await rescheduleAppointmentTransactional({
      appointmentId: apptId,
      actorUserId: patientAId,
      actorRole: "PATIENT",
      actorDentistProfileId: null,
      newStartsAt: new Date("2026-12-28T08:00:00.000Z"), // 16:00 PHT
      expectedVersion: 4,
      nowUtc: simNow,
    });
    expect(res3).toMatchObject({
      ok: false,
      code: "RESCHEDULE_LIMIT_EXCEEDED",
    });

    // Dentist cancel inside cutoff succeeds
    const dentistCancel = await cancelAppointmentTransactional({
      appointmentId: apptId,
      actorUserId: dentistUserId,
      actorRole: "DENTIST",
      actorDentistProfileId: dentistProfileId,
      reason: "Dentist emergency",
      expectedVersion: 4,
      nowUtc: new Date("2026-12-28T06:30:00.000Z"),
    });
    expect(dentistCancel.ok).toBe(true);
  });

  it("4. enforces state machine, 15m NO_SHOW grace, optimistic locking, and cross-patient 404 ownership", async () => {
    const t1600 = new Date("2026-12-29T08:00:00.000Z"); // Tue 16:00 PHT
    const created = await createAppointmentTransactional({
      patientId: patientAId,
      dentistId: dentistProfileId,
      serviceId: checkupServiceId,
      startsAt: t1600,
      nowUtc: simNow,
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const apptId = created.data.id;
    createdAppointmentIds.push(apptId);

    // Cross-patient GET returns null (IDOR defense -> 404)
    const crossRead = await getAppointmentByIdForUser({
      appointmentId: apptId,
      userId: patientBId,
      role: "PATIENT",
      dentistProfileId: null,
    });
    expect(crossRead).toBeNull();

    // PENDING -> COMPLETED rejected
    const invalidDirect = await updateAppointmentStatusTransactional({
      appointmentId: apptId,
      dentistProfileId,
      actorUserId: dentistUserId,
      nextStatus: "COMPLETED",
      expectedVersion: 1,
      nowUtc: t1600,
    });
    expect(invalidDirect).toMatchObject({
      ok: false,
      code: "INVALID_STATUS_TRANSITION",
    });

    // Confirm (version 1 -> 2)
    const confirmed = await updateAppointmentStatusTransactional({
      appointmentId: apptId,
      dentistProfileId,
      actorUserId: dentistUserId,
      nextStatus: "CONFIRMED",
      expectedVersion: 1,
      nowUtc: simNow,
    });
    expect(confirmed.ok).toBe(true);

    // Stale version 1 -> VERSION_CONFLICT
    const stale = await updateAppointmentStatusTransactional({
      appointmentId: apptId,
      dentistProfileId,
      actorUserId: dentistUserId,
      nextStatus: "NO_SHOW",
      expectedVersion: 1,
      nowUtc: new Date(t1600.getTime() + 20 * 60_000),
    });
    expect(stale).toMatchObject({ ok: false, code: "VERSION_CONFLICT" });

    // NO_SHOW at +14m rejected
    const earlyNoShow = await updateAppointmentStatusTransactional({
      appointmentId: apptId,
      dentistProfileId,
      actorUserId: dentistUserId,
      nextStatus: "NO_SHOW",
      expectedVersion: 2,
      nowUtc: new Date(t1600.getTime() + 14 * 60_000),
    });
    expect(earlyNoShow).toMatchObject({
      ok: false,
      code: "INVALID_STATUS_TRANSITION",
    });

    // NO_SHOW at +15m succeeds
    const validNoShow = await updateAppointmentStatusTransactional({
      appointmentId: apptId,
      dentistProfileId,
      actorUserId: dentistUserId,
      nextStatus: "NO_SHOW",
      expectedVersion: 2,
      nowUtc: new Date(t1600.getTime() + 15 * 60_000),
    });
    expect(validNoShow.ok).toBe(true);

    // Terminal state immutable
    const afterTerminal = await updateAppointmentStatusTransactional({
      appointmentId: apptId,
      dentistProfileId,
      actorUserId: dentistUserId,
      nextStatus: "CANCELLED",
      expectedVersion: 3,
      nowUtc: new Date(t1600.getTime() + 30 * 60_000),
    });
    expect(afterTerminal).toMatchObject({
      ok: false,
      code: "INVALID_STATUS_TRANSITION",
    });
  });

  it("5. rejects overlapping time blocks with conflictingAppointmentIds and allows once appointment is cancelled", async () => {
    const t1130 = new Date("2026-12-30T03:30:00.000Z"); // Wed 11:30 PHT (11:30-12:00 +10m -> 12:10)
    const created = await createAppointmentTransactional({
      patientId: patientAId,
      dentistId: dentistProfileId,
      serviceId: checkupServiceId,
      startsAt: t1130,
      nowUtc: simNow,
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const apptId = created.data.id;
    createdAppointmentIds.push(apptId);

    // Block 12:00-13:00 PHT overlaps 11:30..12:10 blockedUntil
    const conflictBlock = await createTimeBlockTransactional({
      dentistProfileId,
      createdById: dentistUserId,
      startsAt: new Date("2026-12-30T04:00:00.000Z"),
      endsAt: new Date("2026-12-30T05:00:00.000Z"),
      type: "BREAK",
      reason: "Lunch",
    });
    expect(conflictBlock.ok).toBe(false);
    if (!conflictBlock.ok) {
      expect(conflictBlock.code).toBe("TIME_BLOCK_CONFLICT");
      expect(conflictBlock.details?.conflictingAppointmentIds).toContain(apptId);
    }

    // Cancel appointment -> time block creation succeeds
    const cancelled = await cancelAppointmentTransactional({
      appointmentId: apptId,
      actorUserId: dentistUserId,
      actorRole: "DENTIST",
      actorDentistProfileId: dentistProfileId,
      nowUtc: simNow,
    });
    expect(cancelled.ok).toBe(true);

    const createdBlock = await createTimeBlockTransactional({
      dentistProfileId,
      createdById: dentistUserId,
      startsAt: new Date("2026-12-30T04:00:00.000Z"),
      endsAt: new Date("2026-12-30T05:00:00.000Z"),
      type: "BREAK",
      reason: "Lunch",
    });
    expect(createdBlock.ok).toBe(true);
    if (createdBlock.ok) {
      createdTimeBlockIds.push(createdBlock.data.id);

      const updatedBlock = await updateTimeBlockTransactional({
        timeBlockId: createdBlock.data.id,
        dentistProfileId,
        reason: "Extended lunch",
      });
      expect(updatedBlock.ok).toBe(true);

      const deleted = await deleteTimeBlock({
        timeBlockId: createdBlock.data.id,
        dentistProfileId,
      });
      expect(deleted).toBe(true);
    }
  });
});
