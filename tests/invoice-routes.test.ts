import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as DentalDb from "@dental/db";

const requireAuth = vi.fn<(...args: unknown[]) => unknown>();
const requireRole = vi.fn<(...args: unknown[]) => unknown>();
const assertSameOrigin = vi.fn<(...args: unknown[]) => unknown>(() => null);
const getInvoiceByIdForUser = vi.fn<(...args: unknown[]) => unknown>();
const markInvoicePaidTransactional = vi.fn<(...args: unknown[]) => unknown>();

vi.mock("@/lib/auth", () => ({
  requireAuth: () => requireAuth(),
  requireRole: (role: string) => requireRole(role),
  assertSameOrigin: (request: Request) => assertSameOrigin(request),
}));

vi.mock("@dental/db", async (importOriginal) => {
  const actual = await importOriginal<typeof DentalDb>();
  return {
    ...actual,
    getInvoiceByIdForUser: (input: unknown) => getInvoiceByIdForUser(input),
    markInvoicePaidTransactional: (input: unknown) => markInvoicePaidTransactional(input),
  };
});

const invoiceId = "11111111-1111-4111-8111-111111111111";

describe("GET /api/v1/invoices/[id]", () => {
  beforeEach(() => {
    requireAuth.mockReset();
    getInvoiceByIdForUser.mockReset();
  });

  it("returns 401 when the request is unauthenticated", async () => {
    requireAuth.mockResolvedValue({
      ok: false,
      response: new Response(JSON.stringify({ error: { code: "UNAUTHORIZED" } }), {
        status: 401,
      }),
    });

    const { GET } = await import("@/app/api/v1/invoices/[id]/route");
    const response = await GET(new Request(`http://localhost/api/v1/invoices/${invoiceId}`), {
      params: Promise.resolve({ id: invoiceId }),
    });

    expect(response.status).toBe(401);
    expect(getInvoiceByIdForUser).not.toHaveBeenCalled();
  });

  it("returns 404 when the invoice is outside the caller's ownership filter", async () => {
    requireAuth.mockResolvedValue({
      ok: true,
      user: {
        id: "22222222-2222-4222-8222-222222222222",
        role: "PATIENT",
        dentistProfileId: null,
      },
    });
    getInvoiceByIdForUser.mockResolvedValue(null);

    const { GET } = await import("@/app/api/v1/invoices/[id]/route");
    const response = await GET(new Request(`http://localhost/api/v1/invoices/${invoiceId}`), {
      params: Promise.resolve({ id: invoiceId }),
    });

    expect(response.status).toBe(404);
    expect(getInvoiceByIdForUser).toHaveBeenCalledWith({
      invoiceId,
      userId: "22222222-2222-4222-8222-222222222222",
      role: "PATIENT",
      dentistProfileId: null,
    });
  });
});

describe("PATCH /api/v1/invoices/[id]/mark-paid", () => {
  beforeEach(() => {
    requireRole.mockReset();
    assertSameOrigin.mockReset();
    assertSameOrigin.mockReturnValue(null);
    markInvoicePaidTransactional.mockReset();
  });

  it("returns 401 when the request is unauthenticated", async () => {
    requireRole.mockResolvedValue({
      ok: false,
      response: new Response(JSON.stringify({ error: { code: "UNAUTHORIZED" } }), {
        status: 401,
      }),
    });

    const { PATCH } = await import("@/app/api/v1/invoices/[id]/mark-paid/route");
    const response = await PATCH(
      new Request(`http://localhost/api/v1/invoices/${invoiceId}/mark-paid`, {
        method: "PATCH",
        headers: { "content-type": "application/json", origin: "http://localhost" },
        body: JSON.stringify({ paymentMethod: "CASH" }),
      }),
      { params: Promise.resolve({ id: invoiceId }) }
    );

    expect(response.status).toBe(401);
    expect(markInvoicePaidTransactional).not.toHaveBeenCalled();
  });

  it("returns 403 when a patient tries to mark an invoice paid", async () => {
    requireRole.mockResolvedValue({
      ok: false,
      response: new Response(JSON.stringify({ error: { code: "FORBIDDEN" } }), {
        status: 403,
      }),
    });

    const { PATCH } = await import("@/app/api/v1/invoices/[id]/mark-paid/route");
    const response = await PATCH(
      new Request(`http://localhost/api/v1/invoices/${invoiceId}/mark-paid`, {
        method: "PATCH",
        headers: { "content-type": "application/json", origin: "http://localhost" },
        body: JSON.stringify({ paymentMethod: "GCASH" }),
      }),
      { params: Promise.resolve({ id: invoiceId }) }
    );

    expect(requireRole).toHaveBeenCalledWith("DENTIST");
    expect(response.status).toBe(403);
  });

  it("returns 409 INVALID_INVOICE_TRANSITION when the invoice is already PAID or VOID", async () => {
    requireRole.mockResolvedValue({
      ok: true,
      user: {
        id: "33333333-3333-4333-8333-333333333333",
        role: "DENTIST",
        dentistProfileId: "44444444-4444-4444-8444-444444444444",
      },
    });
    markInvoicePaidTransactional.mockResolvedValue({
      ok: false,
      code: "INVALID_INVOICE_TRANSITION",
      message: "This invoice can no longer be marked paid.",
    });

    const { PATCH } = await import("@/app/api/v1/invoices/[id]/mark-paid/route");
    const response = await PATCH(
      new Request(`http://localhost/api/v1/invoices/${invoiceId}/mark-paid`, {
        method: "PATCH",
        headers: { "content-type": "application/json", origin: "http://localhost" },
        body: JSON.stringify({ paymentMethod: "CARD" }),
      }),
      { params: Promise.resolve({ id: invoiceId }) }
    );
    const body = await response.json();

    expect(response.status).toBe(409);
    expect(body.error.code).toBe("INVALID_INVOICE_TRANSITION");
  });
});
