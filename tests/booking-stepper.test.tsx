/** @vitest-environment jsdom */

import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { BookingStepper } from "@/components/booking-stepper";

describe("BookingStepper", () => {
  it("marks the active step and exposes a compact mobile progress label", () => {
    render(<BookingStepper currentStep={1} onSelectStep={vi.fn()} />);

    expect(screen.getByText("Step 1 of 4 · Service")).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Booking progress" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /1 Service/ })).toHaveAttribute(
      "aria-current",
      "step"
    );
  });
});
