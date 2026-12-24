/** @vitest-environment jsdom */

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { StaffDateBar } from "@/components/staff-date-bar";

describe("StaffDateBar", () => {
  it("shows the clinic date and moves by one day", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <StaffDateBar
        date="2026-12-24"
        today="2026-12-24"
        onChange={onChange}
        label="Choose board date"
      />
    );

    expect(screen.getByText("Thu, Dec 24, 2026")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Next day" }));
    expect(onChange).toHaveBeenCalledWith("2026-12-25");
    await user.click(screen.getByRole("button", { name: "Previous day" }));
    expect(onChange).toHaveBeenCalledWith("2026-12-23");
    await user.click(screen.getByRole("button", { name: "Today" }));
    expect(onChange).toHaveBeenCalledWith("2026-12-24");
  });
});
