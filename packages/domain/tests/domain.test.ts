import { describe, expect, it } from "vitest";
import {
  CLINIC_TIMEZONE,
  canTransitionAppointmentStatus,
  clinicMinutesToUtc,
  formatClinicTime,
  generateDaySlots,
  getClinicDayBoundsUtc,
  intervalsOverlap,
  isAlignedToSlotGrid,
  validateBookingLeadAndHorizon,
  validateCancellation,
  validateReschedule,
  validateStatusTransition,
  workingWindowToUtc,
} from "../src/index.js";

describe("timezone helpers (Asia/Manila UTC+8)", () => {
  it("converts clinic day bounds to exact UTC window", () => {
    const bounds = getClinicDayBoundsUtc("2026-12-28", CLINIC_TIMEZONE);
    // 2026-12-28 00:00 +08:00 == 2026-12-27T16:00:00.000Z
    expect(bounds.startUtc.toISOString()).toBe("2026-12-27T16:00:00.000Z");
    expect(bounds.endUtc.toISOString()).toBe("2026-12-28T16:00:00.000Z");
    expect(bounds.dayOfWeek).toBe(1); // Monday
  });

  it("rejects impossible calendar dates", () => {
    expect(() => getClinicDayBoundsUtc("2026-02-30", CLINIC_TIMEZONE)).toThrow();
  });

  it("converts working window minutes to UTC and formats local time", () => {
    const win = workingWindowToUtc("2026-12-28", 540, 1080, CLINIC_TIMEZONE);
    expect(win.startsAt.toISOString()).toBe("2026-12-28T01:00:00.000Z"); // 09:00 PHT
    expect(win.endsAt.toISOString()).toBe("2026-12-28T10:00:00.000Z"); // 18:00 PHT
    expect(formatClinicTime(win.startsAt, CLINIC_TIMEZONE)).toBe("09:00");
    expect(formatClinicTime(win.endsAt, CLINIC_TIMEZONE)).toBe("18:00");
  });

  it("validates 15-minute slot grid alignment", () => {
    expect(isAlignedToSlotGrid(new Date("2026-12-28T01:00:00.000Z"))).toBe(true);
    expect(isAlignedToSlotGrid(new Date("2026-12-28T01:15:00.000Z"))).toBe(true);
    expect(isAlignedToSlotGrid(new Date("2026-12-28T01:10:00.000Z"))).toBe(false);
    expect(isAlignedToSlotGrid(new Date("2026-12-28T01:15:30.000Z"))).toBe(false);
  });
});

describe("intervalsOverlap (half-open [start, end))", () => {
  it("treats touching boundaries as non-overlapping", () => {
    const a1 = new Date("2026-12-28T02:00:00.000Z");
    const a2 = new Date("2026-12-28T02:40:00.000Z");
    const b1 = new Date("2026-12-28T02:40:00.000Z");
    const b2 = new Date("2026-12-28T03:20:00.000Z");
    expect(intervalsOverlap(a1, a2, b1, b2)).toBe(false);
  });

  it("detects strict overlap", () => {
    const a1 = new Date("2026-12-28T02:00:00.000Z");
    const a2 = new Date("2026-12-28T02:40:00.000Z");
    const b1 = new Date("2026-12-28T02:30:00.000Z");
    const b2 = new Date("2026-12-28T03:00:00.000Z");
    expect(intervalsOverlap(a1, a2, b1, b2)).toBe(true);
  });
});

describe("generateDaySlots", () => {
  const date = "2026-12-28";
  // 09:00..12:00 PHT
  const morningWindow = workingWindowToUtc(date, 540, 720, CLINIC_TIMEZONE);
  // nowUtc = 2026-12-27T00:00:00Z (well before target day, within 30d)
  const earlyNow = new Date("2026-12-27T00:00:00.000Z");

  it("generates 15-min grid slots and allows trailing buffer past closing time", () => {
    const slots = generateDaySlots({
      date,
      clinicTimezone: CLINIC_TIMEZONE,
      nowUtc: earlyNow,
      workingWindowsUtc: [morningWindow],
      serviceDurationMin: 30,
      bufferMin: 10,
      activeBookings: [],
      timeBlocks: [],
    });

    // 09:00 .. 11:30 inclusive at 15-min increments = 11 slots
    expect(slots).toHaveLength(11);
    expect(slots[0]?.localStart).toBe("09:00");
    expect(slots[0]?.localEnd).toBe("09:30");
    expect(slots[0]?.available).toBe(true);

    // Last slot is 11:30..12:00 with blockedUntil = 12:10 (past 12:00 closing!)
    const last = slots[slots.length - 1]!;
    expect(last.localStart).toBe("11:30");
    expect(last.localEnd).toBe("12:00");
    expect(formatClinicTime(new Date(last.blockedUntil), CLINIC_TIMEZONE)).toBe("12:10");
    expect(last.available).toBe(true);
  });

  it("enforces buffer boundaries: 10:00-10:30 (+10m buffer -> 10:40) blocks 10:30 as BUFFER and opens 10:45", () => {
    const bookingStart = clinicMinutesToUtc(date, 600, CLINIC_TIMEZONE); // 10:00
    const bookingEnd = clinicMinutesToUtc(date, 630, CLINIC_TIMEZONE); // 10:30
    const bookingBlockedUntil = clinicMinutesToUtc(date, 640, CLINIC_TIMEZONE); // 10:40

    const slots = generateDaySlots({
      date,
      clinicTimezone: CLINIC_TIMEZONE,
      nowUtc: earlyNow,
      workingWindowsUtc: [morningWindow],
      serviceDurationMin: 30,
      bufferMin: 10,
      activeBookings: [
        {
          startsAt: bookingStart,
          endsAt: bookingEnd,
          blockedUntil: bookingBlockedUntil,
        },
      ],
      timeBlocks: [],
    });

    const byLocal = Object.fromEntries(slots.map((s) => [s.localStart, s]));

    // 09:15-09:45 (blockedUntil 09:55) -> available
    expect(byLocal["09:15"]?.available).toBe(true);
    // 09:30-10:00 (blockedUntil 10:10 overlaps 10:00 booking!) -> BUFFER
    expect(byLocal["09:30"]?.available).toBe(false);
    expect(byLocal["09:30"]?.unavailableReason).toBe("BUFFER");
    // 09:45-10:15 overlaps clinical 10:00-10:30 -> BOOKED
    expect(byLocal["09:45"]?.available).toBe(false);
    expect(byLocal["09:45"]?.unavailableReason).toBe("BOOKED");
    // 10:00-10:30 -> BOOKED
    expect(byLocal["10:00"]?.available).toBe(false);
    expect(byLocal["10:00"]?.unavailableReason).toBe("BOOKED");
    // 10:30-11:00 overlaps 10:30-10:40 buffer -> BUFFER
    expect(byLocal["10:30"]?.available).toBe(false);
    expect(byLocal["10:30"]?.unavailableReason).toBe("BUFFER");
    // 10:45-11:15 -> available!
    expect(byLocal["10:45"]?.available).toBe(true);
  });

  it("marks slots overlapping a time block as TIME_BLOCK", () => {
    const breakBlock = workingWindowToUtc(date, 600, 660, CLINIC_TIMEZONE); // 10:00-11:00
    const slots = generateDaySlots({
      date,
      clinicTimezone: CLINIC_TIMEZONE,
      nowUtc: earlyNow,
      workingWindowsUtc: [morningWindow],
      serviceDurationMin: 30,
      bufferMin: 10,
      activeBookings: [],
      timeBlocks: [breakBlock],
    });

    const byLocal = Object.fromEntries(slots.map((s) => [s.localStart, s]));
    expect(byLocal["09:30"]?.available).toBe(true); // 09:30-10:00 ends right at 10:00
    expect(byLocal["09:45"]?.unavailableReason).toBe("TIME_BLOCK");
    expect(byLocal["10:00"]?.unavailableReason).toBe("TIME_BLOCK");
    expect(byLocal["10:45"]?.unavailableReason).toBe("TIME_BLOCK");
    expect(byLocal["11:00"]?.available).toBe(true);
  });

  it("enforces 60m minimum lead time and 30d maximum advance horizon", () => {
    // 09:15 PHT on 2026-12-28 -> min bookable is 10:15 PHT
    const sameDayNow = clinicMinutesToUtc(date, 555, CLINIC_TIMEZONE); // 09:15 PHT
    const slots = generateDaySlots({
      date,
      clinicTimezone: CLINIC_TIMEZONE,
      nowUtc: sameDayNow,
      workingWindowsUtc: [morningWindow],
      serviceDurationMin: 30,
      bufferMin: 10,
      activeBookings: [],
      timeBlocks: [],
    });

    const byLocal = Object.fromEntries(slots.map((s) => [s.localStart, s]));
    expect(byLocal["10:00"]?.available).toBe(false);
    expect(byLocal["10:00"]?.unavailableReason).toBe("PAST");
    expect(byLocal["10:15"]?.available).toBe(true);

    // 31 days in the future -> OUTSIDE_HOURS
    const farPastNow = new Date("2026-11-20T00:00:00.000Z");
    const farSlots = generateDaySlots({
      date,
      clinicTimezone: CLINIC_TIMEZONE,
      nowUtc: farPastNow,
      workingWindowsUtc: [morningWindow],
      serviceDurationMin: 30,
      bufferMin: 10,
      activeBookings: [],
      timeBlocks: [],
    });
    expect(farSlots.every((s) => !s.available && s.unavailableReason === "OUTSIDE_HOURS")).toBe(true);
  });
});

describe("appointment state machine & transition validators", () => {
  const startsAt = new Date("2026-12-28T02:00:00.000Z"); // 10:00 PHT
  const endsAt = new Date("2026-12-28T02:30:00.000Z"); // 10:30 PHT

  it("allows valid transitions and blocks terminal transitions", () => {
    expect(canTransitionAppointmentStatus("PENDING", "CONFIRMED")).toBe(true);
    expect(canTransitionAppointmentStatus("PENDING", "CANCELLED")).toBe(true);
    expect(canTransitionAppointmentStatus("PENDING", "COMPLETED")).toBe(false);
    expect(canTransitionAppointmentStatus("CONFIRMED", "COMPLETED")).toBe(true);
    expect(canTransitionAppointmentStatus("CONFIRMED", "NO_SHOW")).toBe(true);
    expect(canTransitionAppointmentStatus("CANCELLED", "CONFIRMED")).toBe(false);
    expect(canTransitionAppointmentStatus("COMPLETED", "CANCELLED")).toBe(false);
    expect(canTransitionAppointmentStatus("NO_SHOW", "CONFIRMED")).toBe(false);
  });

  it("enforces NO_SHOW 15-minute grace period and COMPLETED start guard", () => {
    // 14 minutes after start -> rejected
    const at14m = new Date("2026-12-28T02:14:00.000Z");
    expect(
      validateStatusTransition({
        currentStatus: "CONFIRMED",
        nextStatus: "NO_SHOW",
        actorRole: "DENTIST",
        nowUtc: at14m,
        startsAt,
        endsAt,
      })
    ).toMatchObject({ ok: false, code: "INVALID_STATUS_TRANSITION" });

    // 15 minutes after start -> allowed
    const at15m = new Date("2026-12-28T02:15:00.000Z");
    expect(
      validateStatusTransition({
        currentStatus: "CONFIRMED",
        nextStatus: "NO_SHOW",
        actorRole: "DENTIST",
        nowUtc: at15m,
        startsAt,
        endsAt,
      })
    ).toEqual({ ok: true });

    // COMPLETED before start -> rejected
    const beforeStart = new Date("2026-12-28T01:59:00.000Z");
    expect(
      validateStatusTransition({
        currentStatus: "CONFIRMED",
        nextStatus: "COMPLETED",
        actorRole: "DENTIST",
        nowUtc: beforeStart,
        startsAt,
        endsAt,
      })
    ).toMatchObject({ ok: false, code: "INVALID_STATUS_TRANSITION" });

    // Patient attempting CONFIRMED -> FORBIDDEN
    expect(
      validateStatusTransition({
        currentStatus: "PENDING",
        nextStatus: "CONFIRMED",
        actorRole: "PATIENT",
        nowUtc: beforeStart,
        startsAt,
        endsAt,
      })
    ).toMatchObject({ ok: false, code: "FORBIDDEN" });
  });
});

describe("cutoff, reschedule & lead/horizon validators", () => {
  const startsAt = new Date("2026-12-28T02:00:00.000Z"); // 10:00 PHT
  const newStartsAt = new Date("2026-12-29T02:00:00.000Z");

  it("rejects patient cancel at startsAt - 11h59m and allows dentist", () => {
    const insideCutoff = new Date(startsAt.getTime() - (11 * 60 + 59) * 60_000);
    expect(
      validateCancellation({
        currentStatus: "CONFIRMED",
        actorRole: "PATIENT",
        nowUtc: insideCutoff,
        startsAt,
      })
    ).toMatchObject({ ok: false, code: "CUTOFF_WINDOW_VIOLATION" });

    expect(
      validateCancellation({
        currentStatus: "CONFIRMED",
        actorRole: "DENTIST",
        nowUtc: insideCutoff,
        startsAt,
      })
    ).toEqual({ ok: true });

    const exactCutoff = new Date(startsAt.getTime() - 12 * 60 * 60_000);
    expect(
      validateCancellation({
        currentStatus: "CONFIRMED",
        actorRole: "PATIENT",
        nowUtc: exactCutoff,
        startsAt,
      })
    ).toEqual({ ok: true });
  });

  it("resets CONFIRMED -> PENDING on patient reschedule and enforces max 2 limit", () => {
    const outsideCutoff = new Date(startsAt.getTime() - 24 * 60 * 60_000);

    const okRes = validateReschedule({
      currentStatus: "CONFIRMED",
      actorRole: "PATIENT",
      nowUtc: outsideCutoff,
      currentStartsAt: startsAt,
      newStartsAt,
      rescheduleCount: 1,
    });
    expect(okRes).toEqual({
      ok: true,
      nextStatus: "PENDING",
      nextRescheduleCount: 2,
    });

    const limitRes = validateReschedule({
      currentStatus: "CONFIRMED",
      actorRole: "PATIENT",
      nowUtc: outsideCutoff,
      currentStartsAt: startsAt,
      newStartsAt,
      rescheduleCount: 2,
    });
    expect(limitRes).toMatchObject({
      ok: false,
      code: "RESCHEDULE_LIMIT_EXCEEDED",
    });

    // Dentist is exempt from limit & cutoff and preserves CONFIRMED status
    const insideCutoff = new Date(startsAt.getTime() - 60 * 60_000);
    expect(
      validateReschedule({
        currentStatus: "CONFIRMED",
        actorRole: "DENTIST",
        nowUtc: insideCutoff,
        currentStartsAt: startsAt,
        newStartsAt,
        rescheduleCount: 5,
      })
    ).toEqual({
      ok: true,
      nextStatus: "CONFIRMED",
      nextRescheduleCount: 5,
    });
  });

  it("validates booking lead time (60m), horizon (30d), and 15m grid", () => {
    const nowUtc = new Date("2026-12-28T01:00:00.000Z");

    expect(
      validateBookingLeadAndHorizon({
        startsAt: new Date("2026-12-28T01:45:00.000Z"),
        nowUtc,
      })
    ).toMatchObject({ ok: false, code: "BOOKING_LEAD_TIME_VIOLATION" });

    expect(
      validateBookingLeadAndHorizon({
        startsAt: new Date("2026-12-28T02:00:00.000Z"),
        nowUtc,
      })
    ).toEqual({ ok: true });

    expect(
      validateBookingLeadAndHorizon({
        startsAt: new Date("2026-12-28T02:05:00.000Z"),
        nowUtc,
      })
    ).toMatchObject({ ok: false, code: "VALIDATION_ERROR" });
  });
});
