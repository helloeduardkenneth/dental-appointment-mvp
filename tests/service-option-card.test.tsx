/** @vitest-environment jsdom */

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ServiceOptionCard } from "@/components/service-option-card";

describe("ServiceOptionCard", () => {
  it("shows a radio indicator, duration pill, and aria-checked selection", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const { rerender } = render(
      <ServiceOptionCard
        name="Dental Checkup"
        durationMin={30}
        priceCentavos={80000}
        description="Routine exam"
        selected={false}
        onSelect={onSelect}
      />
    );

    const card = screen.getByRole("radio", { name: /Dental Checkup/ });
    expect(card).toHaveAttribute("aria-checked", "false");
    expect(card).not.toHaveAttribute("aria-pressed");
    expect(card.className).toContain("cursor-pointer");
    expect(card.className).toContain("hover:shadow-[0_6px_20px_rgba(15,23,42,0.07)]");
    expect(card.className).toContain("active:scale-[0.99]");

    const badge = card.querySelector("[data-service-icon]");
    expect(badge?.className).toContain("h-9");
    expect(badge?.className).toContain("w-9");
    expect(badge?.className).toContain("bg-[#EAF4F2]");
    expect(badge?.className).toContain("text-[#0F5C54]");
    expect(badge?.className).toContain("rounded-xl");

    const duration = screen.getByText("30 min");
    expect(duration.className).toContain("bg-[#F3F5F4]");
    expect(duration.className).toContain("text-slate-700");
    expect(duration.className).toContain("rounded-full");

    const price = screen.getByText("₱800");
    expect(price.className).toContain("tabular-nums");
    expect(duration.compareDocumentPosition(price) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    const indicator = card.querySelector("[data-option-radio]");
    expect(indicator?.className).toContain("h-5");
    expect(indicator?.className).toContain("w-5");
    expect(indicator?.className).toContain("ring-slate-300");

    await user.click(card);
    expect(onSelect).toHaveBeenCalledTimes(1);

    rerender(
      <ServiceOptionCard
        name="Dental Checkup"
        durationMin={30}
        priceCentavos={80000}
        description="Routine exam"
        selected
        onSelect={onSelect}
      />
    );
    const selectedCard = screen.getByRole("radio", { name: /Dental Checkup/ });
    expect(selectedCard).toHaveAttribute("aria-checked", "true");
    expect(selectedCard.className).toContain("bg-[#F3F8F7]");
    expect(selectedCard.querySelector("[data-option-radio]")?.className).toContain("bg-[#0F5C54]");
  });
});
