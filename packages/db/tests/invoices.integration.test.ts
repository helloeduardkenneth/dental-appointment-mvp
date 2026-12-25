import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../src/client.js";
import {
  cancelAppointmentTransactional,
  createAppointmentTransactional,
  getAppointmentByIdForUser,
  getInvoiceByIdForUser,
  listActiveServices,
  markInvoicePaidTransactional,
  pingDatabase,
  updateAppointmentStatusTransactional,
} from "../src/index.js";

describe("pricing snapshots and pay-at-clinic invoices", () => {
  let dentistProfileId: string;
  let dentistUserId: string;
  let patientAId: string;
  let patientBId: string;
  let checkupServiceId: string;

  const createdAppointmentIds: string[] = [];
  const simNow = new Date("2026-12-27T00:00:00.000Z");

  beforeAll(async () => {
    const alive = await pingDatabase();
    if (!alive) {
      throw new Error("PostgreSQL is not reachable at DATABASE_URL.");
    }

    const dentist = await prisma.dentistProfile.findFirst({
      where: { isAcceptingBookings: true },
      include: { user: true },
    });
    if (!dentist) throw new Error("Seeded dentist profile not found.");
    dentistProfileId = dentist.id;
    dentistUserId = dentist.userId;

    const service = await prisma.service.findUnique({ where: { code: "CHECKUP" } });
    if (!service) throw new Error("Seeded CHECKUP service not found.");
    checkupServiceId = service.id;

    const suffix = Date.now();
    const patientA = await prisma.user.create({
      data: {
        email: `invoice-patient-a-${suffix}@dentalmvp.local`,
        passwordHash: "scrypt$test$00",
        role: "PATIENT",
        fullName: "Invoice Patient A",
      },
    });
    const patientB = await prisma.user.create({
      data: {
        email: `invoice-patient-b-${suffix}@dentalmvp.local`,
        passwordHash: "scrypt$test$00",
        role: "PATIENT",
        fullName: "Invoice Patient B",
      },
    });
    patientAId = patientA.id;
    patientBId = patientB.id;
  });

  afterAll(async () => {
    if (createdAppointmentIds.length > 0) {
      await prisma.invoice.deleteMany({
        where: { appointmentId: { in: createdAppointmentIds } },
      });
      await prisma.appointment.deleteMany({
        where: { id: { in: createdAppointmentIds } },
      });
    }
    if (patientAId || patientBId) {
      await prisma.user.deleteMany({
        where: { id: { in: [patientAId, patientBId].filter(Boolean) } },
      });
    }
    await prisma.$disconnect();
  });

  async function book(startsAt: string, patientId = patientAId) {
    const created = await createAppointmentTransactional({
      patientId,
      dentistId: dentistProfileId,
      serviceId: checkupServiceId,
      startsAt: new Date(startsAt),
      nowUtc: simNow,
    });
    expect(created.ok).toBe(true);
    if (!created.ok) throw new Error(created.message);
    createdAppointmentIds.push(created.data.id);
    return created.data;
  }

  it("exposes integer PHP prices and snapshots the quote onto the appointment and unpaid invoice", async () => {
    const services = await listActiveServices();
    const checkup = services.find((service) => service.code === "CHECKUP");
    expect(checkup?.priceCentavos).toBe(80000);
    expect(checkup?.currency).toBe("PHP");
    expect(Number.isInteger(checkup?.priceCentavos)).toBe(true);

    const appointment = await book("2026-12-29T01:00:00.000Z");
    expect(appointment.quotedPriceCentavos).toBe(80000);
    expect(appointment.invoice).toMatchObject({
      status: "UNPAID",
      amountCentavos: 80000,
      currency: "PHP",
      paymentMethod: null,
    });
    expect(appointment.invoice?.invoiceNumber).toMatch(/^INV-2026-\d{4,}$/);

    await prisma.service.update({
      where: { id: checkupServiceId },
      data: { priceCentavos: 99000 },
    });

    const reloaded = await getAppointmentByIdForUser({
      appointmentId: appointment.id,
      userId: patientAId,
      role: "PATIENT",
      dentistProfileId: null,
    });
    expect(reloaded?.quotedPriceCentavos).toBe(80000);
    expect(reloaded?.invoice?.amountCentavos).toBe(80000);

    await prisma.service.update({
      where: { id: checkupServiceId },
      data: { priceCentavos: 80000 },
    });
  });

  it("lets the owning dentist mark a confirmed unpaid invoice paid and rejects a second transition", async () => {
    const appointment = await book("2026-12-29T02:00:00.000Z");
    const invoiceId = appointment.invoice?.id;
    expect(invoiceId).toBeTruthy();

    const pendingPay = await markInvoicePaidTransactional({
      invoiceId: invoiceId!,
      dentistProfileId,
      paymentMethod: "CASH",
      nowUtc: simNow,
    });
    expect(pendingPay).toMatchObject({
      ok: false,
      code: "INVALID_INVOICE_TRANSITION",
    });

    const confirmed = await updateAppointmentStatusTransactional({
      appointmentId: appointment.id,
      dentistProfileId,
      actorUserId: dentistUserId,
      nextStatus: "CONFIRMED",
      expectedVersion: 1,
      nowUtc: simNow,
    });
    expect(confirmed.ok).toBe(true);

    const paid = await markInvoicePaidTransactional({
      invoiceId: invoiceId!,
      dentistProfileId,
      paymentMethod: "GCASH",
      nowUtc: simNow,
    });
    expect(paid.ok).toBe(true);
    if (paid.ok) {
      expect(paid.data.status).toBe("PAID");
      expect(paid.data.paymentMethod).toBe("GCASH");
    }

    const again = await markInvoicePaidTransactional({
      invoiceId: invoiceId!,
      dentistProfileId,
      paymentMethod: "CARD",
      nowUtc: simNow,
    });
    expect(again).toMatchObject({
      ok: false,
      code: "INVALID_INVOICE_TRANSITION",
    });
  });

  it("voids an unpaid invoice when the appointment is cancelled or marked no-show", async () => {
    const cancelled = await book("2026-12-29T03:00:00.000Z");
    const cancelResult = await cancelAppointmentTransactional({
      appointmentId: cancelled.id,
      actorUserId: patientAId,
      actorRole: "PATIENT",
      actorDentistProfileId: null,
      nowUtc: simNow,
    });
    expect(cancelResult.ok).toBe(true);
    if (cancelResult.ok) {
      expect(cancelResult.data.invoice?.status).toBe("VOID");
    }

    const noShow = await book("2026-12-29T04:00:00.000Z");
    const confirmed = await updateAppointmentStatusTransactional({
      appointmentId: noShow.id,
      dentistProfileId,
      actorUserId: dentistUserId,
      nextStatus: "CONFIRMED",
      expectedVersion: 1,
      nowUtc: simNow,
    });
    expect(confirmed.ok).toBe(true);

    const marked = await updateAppointmentStatusTransactional({
      appointmentId: noShow.id,
      dentistProfileId,
      actorUserId: dentistUserId,
      nextStatus: "NO_SHOW",
      expectedVersion: 2,
      nowUtc: new Date("2026-12-29T04:20:00.000Z"),
    });
    expect(marked.ok).toBe(true);
    if (marked.ok) {
      expect(marked.data.invoice?.status).toBe("VOID");
    }

    const voidPay = await markInvoicePaidTransactional({
      invoiceId: noShow.invoice!.id,
      dentistProfileId,
      paymentMethod: "CASH",
      nowUtc: new Date("2026-12-29T04:20:00.000Z"),
    });
    expect(voidPay).toMatchObject({
      ok: false,
      code: "INVALID_INVOICE_TRANSITION",
    });
  });

  it("hides another patient's invoice behind the ownership where clause", async () => {
    const appointment = await book("2026-12-29T05:00:00.000Z", patientAId);
    const invoiceId = appointment.invoice!.id;

    const owner = await getInvoiceByIdForUser({
      invoiceId,
      userId: patientAId,
      role: "PATIENT",
      dentistProfileId: null,
    });
    expect(owner?.id).toBe(invoiceId);
    expect(owner?.patientEmail).toMatch(/@dentalmvp\.local$/);
    expect(owner?.patientPhone).toBeNull();
    expect(owner?.durationMin).toBe(30);
    expect(owner?.patientName).toBe("Invoice Patient A");

    const stranger = await getInvoiceByIdForUser({
      invoiceId,
      userId: patientBId,
      role: "PATIENT",
      dentistProfileId: null,
    });
    expect(stranger).toBeNull();

    const dentist = await getInvoiceByIdForUser({
      invoiceId,
      userId: dentistUserId,
      role: "DENTIST",
      dentistProfileId,
    });
    expect(dentist?.id).toBe(invoiceId);
  });
});
