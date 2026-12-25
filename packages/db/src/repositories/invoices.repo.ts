import type {
  InvoiceDto,
  PaymentMethod,
  UserRole,
} from "@dental/contracts";
import { prisma } from "../client.js";
import { toInvoiceDto } from "../mappers.js";
import type { RepoResult } from "./appointments.repo.js";

const INVOICE_INCLUDE = {
  appointment: {
    select: {
      startsAt: true,
      endsAt: true,
      status: true,
      patientId: true,
      dentistId: true,
      patient: { select: { fullName: true, email: true, phone: true } },
      dentist: { select: { user: { select: { fullName: true } } } },
      service: { select: { name: true, durationMin: true } },
    },
  },
} as const;

function ownershipFilter(input: {
  userId: string;
  role: UserRole;
  dentistProfileId: string | null;
}) {
  return input.role === "DENTIST"
    ? { dentistId: input.dentistProfileId ?? "00000000-0000-0000-0000-000000000000" }
    : { patientId: input.userId };
}

export async function getInvoiceByIdForUser(input: {
  invoiceId: string;
  userId: string;
  role: UserRole;
  dentistProfileId: string | null;
}): Promise<InvoiceDto | null> {
  const row = await prisma.invoice.findFirst({
    where: {
      id: input.invoiceId,
      appointment: ownershipFilter(input),
    },
    include: INVOICE_INCLUDE,
  });

  return row ? toInvoiceDto(row) : null;
}

export async function markInvoicePaidTransactional(input: {
  invoiceId: string;
  dentistProfileId: string;
  paymentMethod: PaymentMethod;
  nowUtc: Date;
}): Promise<RepoResult<InvoiceDto>> {
  return prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<
      Array<{
        id: string;
        status: "UNPAID" | "PAID" | "VOID";
        appointment_id: string;
        dentist_id: string;
        appointment_status: "PENDING" | "CONFIRMED" | "CANCELLED" | "COMPLETED" | "NO_SHOW";
      }>
    >`
      SELECT i.id, i.status, i.appointment_id, a.dentist_id, a.status AS appointment_status
      FROM invoices i
      INNER JOIN appointments a ON a.id = i.appointment_id
      WHERE i.id = ${input.invoiceId}::uuid
      FOR UPDATE OF i
    `;

    const invoice = locked[0];
    if (!invoice || invoice.dentist_id !== input.dentistProfileId) {
      return { ok: false, code: "NOT_FOUND", message: "Invoice not found." };
    }

    if (invoice.status === "PAID" || invoice.status === "VOID") {
      return {
        ok: false,
        code: "INVALID_INVOICE_TRANSITION",
        message: "This invoice can no longer be marked paid.",
      };
    }

    if (
      invoice.appointment_status !== "CONFIRMED" &&
      invoice.appointment_status !== "COMPLETED"
    ) {
      return {
        ok: false,
        code: "INVALID_INVOICE_TRANSITION",
        message: "Only confirmed or completed visits can be marked paid.",
      };
    }

    const updated = await tx.invoice.update({
      where: { id: invoice.id },
      data: {
        status: "PAID",
        paymentMethod: input.paymentMethod,
        paidAt: input.nowUtc,
      },
      include: INVOICE_INCLUDE,
    });

    return { ok: true, data: toInvoiceDto(updated) };
  });
}
