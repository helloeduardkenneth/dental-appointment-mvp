"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Globe, Menu, X } from "lucide-react";
import { BrightshineLogo } from "@/components/brightshine-mark";
import { DentistAvatar } from "@/components/clinic-art";
import { cn } from "@/lib/utils";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5C54] focus-visible:ring-offset-2";

export type MobileNavItem = {
  href: string;
  label: string;
};

export function MobileAppHeader({
  homeHref,
  userName,
  userRole,
  navItems,
  onLogout,
  logoutPending = false,
  drawerId = "mobile-nav-drawer",
}: {
  homeHref: string;
  userName: string;
  userRole: string;
  navItems: MobileNavItem[];
  onLogout: () => void;
  logoutPending?: boolean;
  drawerId?: string;
}) {
  const pathname = usePathname();
  const [open, setOpen] = React.useState(false);

  React.useEffect(() => {
    setOpen(false);
  }, [pathname]);

  React.useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  return (
    <>
      <header data-print-hide="" className="sticky top-0 z-40 bg-[#F3F5F4]/90 backdrop-blur-md print:hidden lg:hidden">
        <div className="flex h-16 items-center justify-between gap-3 px-4">
          <Link
            href={homeHref}
            aria-label="Brightshine Dental"
            className={cn("flex min-w-0 items-center gap-2", FOCUS_RING)}
          >
            <BrightshineLogo className="h-[26px] w-[26px]" />
            <span className="truncate text-[15px] font-semibold tracking-[-0.02em] text-foreground">
              Brightshine Dental
            </span>
          </Link>
          <div className="flex items-center gap-1">
            <DentistAvatar
              name={userName}
              className="h-8 w-8 shrink-0 rounded-full object-cover object-top"
            />
            <button
              type="button"
              aria-label="Open navigation menu"
              aria-expanded={open}
              aria-controls={drawerId}
              onClick={() => setOpen((value) => !value)}
              className={cn(
                "inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100",
                FOCUS_RING
              )}
            >
              {open ? (
                <X className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Menu className="h-5 w-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </header>

      {open && (
        <div className="lg:hidden">
          <button
            type="button"
            aria-label="Close navigation menu"
            className="fixed inset-0 top-16 z-40 bg-slate-950/20 backdrop-blur-[2px]"
            onClick={() => setOpen(false)}
          />
          <div
            id={drawerId}
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
            className="fixed right-0 top-16 z-50 flex h-[calc(100dvh-4rem)] w-[min(20rem,88vw)] flex-col bg-white px-4 py-3 shadow-[0_12px_32px_rgba(15,23,42,0.08)]"
          >
            <nav aria-label="Primary" className="flex flex-col">
              {navItems.map((item) => {
                const active =
                  item.href === homeHref
                    ? pathname === item.href
                    : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setOpen(false)}
                    className={cn(
                      "inline-flex min-h-12 items-center text-base font-medium",
                      FOCUS_RING,
                      active ? "text-[#0F5C54]" : "text-slate-900"
                    )}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
            <div className="mt-3 flex items-center gap-3 pt-3">
              <DentistAvatar
                name={userName}
                className="h-10 w-10 shrink-0 rounded-full object-cover object-top"
              />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-slate-900">{userName}</p>
                <p className="text-sm text-slate-600">{userRole}</p>
              </div>
            </div>
            <p className="mt-3 inline-flex min-h-12 items-center gap-2 text-sm text-slate-600">
              <Globe className="h-4 w-4 text-[#0F5C54]" aria-hidden="true" />
              Asia/Manila (UTC+8)
            </p>
            <button
              type="button"
              className={cn(
                "mt-auto inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-[#0F5C54] px-4 text-sm font-medium text-white",
                FOCUS_RING
              )}
              onClick={onLogout}
              disabled={logoutPending}
            >
              Log out
            </button>
          </div>
        </div>
      )}
    </>
  );
}
