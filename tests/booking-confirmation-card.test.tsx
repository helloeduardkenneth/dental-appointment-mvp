/** @vitest-environment jsdom */

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BookingConfirmationCard } from "@/components/booking-confirmation-card";
import { StatusBadge } from "@/components/status-badge";

describe("BookingConfirmationCard", () => {
  it("uses the compact confirmation type scale and a single policy line", () => {
    render(
      <BookingConfirmationCard
        status="PENDING"
        startsAt="2026-12-28T01:00:00.000Z"
        endsAt="2026-12-28T01:45:00.000Z"
        serviceName="Dental Checkup"
        dentistName="Dr. Maria Santos"
        quotedPriceCentavos={80000}
        invoice={{
          id: "11111111-1111-4111-8111-111111111111",
          invoiceNumber: "INV-2026-0001",
          status: "UNPAID",
          amountCentavos: 80000,
          currency: "PHP",
          paymentMethod: null,
        }}
      />
    );

    const title = screen.getByRole("heading", { name: "Appointment requested" });
    expect(title.className).toContain("text-xl");
    expect(title.className).toContain("sm:text-2xl");
    expect(title.className).toContain("font-semibold");
    expect(title.className).toContain("tracking-[-0.02em]");

    const icon = document.querySelector("[data-confirmation-check]");
    expect(icon?.className).toContain("h-8");
    expect(icon?.className).toContain("w-8");

    const time = screen.getByText("9:00 AM");
    expect(time.className).toContain("text-xl");
    expect(time.className).toContain("font-semibold");
    expect(time.className).toContain("tabular-nums");

    const when = screen.getByText("Mon, Dec 28, 2026 · 9:00–9:45 AM");
    expect(when.className).toContain("text-xs");
    expect(when.className).toContain("sm:text-sm");
    expect(when.className).toContain("text-slate-500");
    expect(when.className).toContain("tabular-nums");

    expect(screen.getByText("Dental Checkup").className).toContain("text-base");
    expect(screen.getByText("Dental Checkup").className).toContain("font-semibold");
    expect(screen.getByText("Dental Checkup").className).toContain("text-slate-900");
    expect(screen.getByText("₱800").className).toContain("tabular-nums");
    expect(screen.getByText("Unpaid · Pay at clinic")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View Invoice" })).toHaveAttribute(
      "href",
      "/invoices/11111111-1111-4111-8111-111111111111"
    );

    expect(screen.getByText("Dr. Maria Santos").className).toContain("text-sm");
    expect(screen.getByText("Dr. Maria Santos").className).toContain("text-slate-700");

    expect(
      screen.getByText(
        "Pending clinic confirmation. You can reschedule or cancel up to 12h before your visit in My Appointments."
      )
    ).toBeInTheDocument();
    expect(screen.queryByText(/track its status/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Need to adjust later/i)).not.toBeInTheDocument();

    const card = document.querySelector("[data-confirmation-card]");
    expect(card?.className).toContain("px-4");
    expect(card?.className).toContain("py-5");
    expect(card?.className).toContain("sm:p-6");
    expect(card?.className).toContain("space-y-4");

    const summary = document.querySelector("[data-confirmation-summary]");
    expect(summary?.className).toContain("rounded-xl");
    expect(summary?.className).toContain("p-4");
    expect(summary?.className).toContain("space-y-3");
    expect(summary?.className).toContain("bg-[#F7F9F8]");

    const cta = screen.getByRole("link", { name: "View My Appointments" });
    expect(cta.className).toContain("w-full");
    expect(cta.className).toContain("h-11");
  });
});

describe("StatusBadge", () => {
  it("keeps Pending and other statuses compact and never full-width", () => {
    const { rerender, container } = render(<StatusBadge status="PENDING" />);
    const pending = container.querySelector("[data-status-badge]");
    expect(pending?.className).toContain("inline-flex");
    expect(pending?.className).toContain("w-fit");
    expect(pending?.className).toContain("bg-[#FEF3C7]");
    expect(pending?.className).toContain("text-[#92400E]");
    expect(pending?.className).toContain("text-xs");
    expect(pending?.className).toContain("font-semibold");
    expect(pending?.className).toContain("px-2.5");
    expect(pending?.className).toContain("py-1");
    expect(pending?.className).toContain("rounded-full");
    expect(pending?.className).not.toContain("border");
    expect(pending?.className).not.toContain("w-full");
    expect(pending?.querySelector("[data-status-dot]")?.className).toContain("h-1.5");
    expect(pending?.querySelector("[data-status-dot]")?.className).toContain("w-1.5");
    expect(pending?.querySelector("[data-status-dot]")?.className).toContain("bg-[#D97706]");

    rerender(<StatusBadge status="CONFIRMED" />);
    const confirmed = container.querySelector("[data-status-badge]");
    expect(confirmed?.className).toContain("w-fit");
    expect(confirmed?.className).not.toContain("w-full");
  });
});
