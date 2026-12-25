/** @vitest-environment jsdom */

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DentistOptionCard } from "@/components/dentist-option-card";

describe("DentistOptionCard", () => {
  it("renders a horizontal portrait and text card and exposes radio selection", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const { rerender } = render(
      <DentistOptionCard
        name="Dr. Maria Santos"
        specialty="General Dentistry"
        hours="Mon–Sat · 9:00 AM – 6:00 PM"
        selected={false}
        onSelect={onSelect}
      />
    );

    const card = screen.getByRole("radio", { name: /Dr\. Maria Santos/ });
    expect(card).toHaveAttribute("aria-checked", "false");
    expect(card).not.toHaveAttribute("aria-pressed");
    const indicator = card.querySelector("[data-option-radio]");
    expect(indicator).not.toBeNull();
    expect(indicator?.className).toContain("h-5");
    expect(indicator?.className).toContain("w-5");
    expect(indicator?.className).toContain("rounded-full");
    expect(indicator?.className).toContain("bg-[#F3F5F4]");
    expect(indicator?.className).toContain("ring-[1.5px]");
    expect(indicator?.className).toContain("ring-slate-300");
    expect(card.className).toContain("cursor-pointer");
    expect(card.className).toContain("active:scale-[0.99]");
    expect(card.className).toContain("flex");
    expect(card.className).toContain("flex-row");
    expect(card.className).toContain("items-stretch");
    expect(card.className).toContain("overflow-hidden");
    expect(card.className).toContain("p-0");
    expect(card.className).toContain("w-full");
    expect(card.className).toContain("min-w-0");

    const portrait = card.querySelector("[data-dentist-portrait]");
    const details = card.querySelector("[data-dentist-details]");
    const image = card.querySelector("img");
    expect(portrait).not.toBeNull();
    expect(details).not.toBeNull();
    expect(image).not.toBeNull();
    expect(portrait?.className).toContain("w-28");
    expect(portrait?.className).toContain("sm:w-36");
    expect(portrait?.className).toContain("shrink-0");
    expect(image?.className).toContain("h-full");
    expect(image?.className).toContain("w-full");
    expect(image?.className).toContain("object-cover");
    expect(image?.className).toContain("object-top");
    expect(image?.className).toContain("block");
    expect(details?.className).toContain("flex-1");
    expect(details?.className).toContain("min-w-0");
    expect(details?.className).toContain("p-4");
    expect(details?.className).toContain("sm:p-5");
    expect(screen.getByText("Dr. Maria Santos").className).toContain("font-semibold");
    expect(screen.getByText("General Dentistry").className).toContain("text-[#0F5C54]");
    expect(screen.getByText("Mon–Sat · 9:00 AM – 6:00 PM").className).toContain("text-slate-600");

    await user.click(card);
    expect(onSelect).toHaveBeenCalledTimes(1);

    rerender(
      <DentistOptionCard
        name="Dr. Maria Santos"
        specialty="General Dentistry"
        hours="Mon–Sat · 9:00 AM – 6:00 PM"
        selected
        onSelect={onSelect}
      />
    );
    const selectedCard = screen.getByRole("radio", { name: /Dr\. Maria Santos/ });
    expect(selectedCard).toHaveAttribute("aria-checked", "true");
    expect(selectedCard.className).toContain("bg-[#F3F8F7]");
    expect(selectedCard.className).toContain("ring-[#0F5C54]");
    const selectedIndicator = selectedCard.querySelector("[data-option-radio]");
    expect(selectedIndicator?.className).toContain("bg-[#0F5C54]");
    expect(selectedIndicator?.querySelector("svg")).not.toBeNull();
    expect(selectedIndicator?.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });
});
