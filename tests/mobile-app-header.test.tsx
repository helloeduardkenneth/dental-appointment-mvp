/** @vitest-environment jsdom */

import type { ReactNode } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { MobileAppHeader } from "@/components/mobile-app-header";

vi.mock("next/navigation", () => ({
  usePathname: () => "/book",
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: ReactNode;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

describe("MobileAppHeader", () => {
  it("opens a drawer with identity, clinic time, and log out", async () => {
    const user = userEvent.setup();
    const onLogout = vi.fn();

    render(
      <MobileAppHeader
        homeHref="/book"
        userName="Clara Mendoza"
        userRole="Patient"
        navItems={[
          { href: "/book", label: "Book Appointment" },
          { href: "/appointments", label: "My Appointments" },
        ]}
        onLogout={onLogout}
      />
    );

    expect(screen.getByText("Brightshine Dental")).toBeInTheDocument();
    expect(screen.queryByText("Manila")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Log out" })).not.toBeInTheDocument();

    const menu = screen.getByRole("button", { name: "Open navigation menu" });
    expect(menu).toHaveAttribute("aria-expanded", "false");
    await user.click(menu);
    expect(menu).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Clara Mendoza")).toBeInTheDocument();
    expect(screen.getByText("Patient")).toBeInTheDocument();
    expect(screen.getByText("Asia/Manila (UTC+8)")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Log out" }));
    expect(onLogout).toHaveBeenCalledTimes(1);
  });
});
