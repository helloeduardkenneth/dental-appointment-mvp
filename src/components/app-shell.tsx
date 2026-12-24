"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  CalendarPlus,
  Clock,
  Globe,
  ListChecks,
  LogOut,
  Menu,
  X,
} from "lucide-react";
import type { AuthUserData, UserDto, UserRole } from "@dental/contracts";
import { apiFetch } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/toast-provider";
import { BrightshineLogo, BrightshineWordmark } from "@/components/brightshine-mark";
import { DentistAvatar } from "@/components/clinic-art";

export function useCurrentUser() {
  return useQuery({
    queryKey: ["me"],
    queryFn: () => apiFetch<AuthUserData>("/api/v1/auth/me"),
    retry: false,
  });
}

export function AppShell({
  requiredRole,
  children,
  fullBleed = false,
}: {
  requiredRole: UserRole;
  children: React.ReactNode;
  fullBleed?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data, isLoading, isError } = useCurrentUser();
  const user: UserDto | undefined = data?.user;
  const loggingOutRef = React.useRef(false);
  const [staffMenuOpen, setStaffMenuOpen] = React.useState(false);

  React.useEffect(() => {
    setStaffMenuOpen(false);
  }, [pathname]);

  React.useEffect(() => {
    if (!staffMenuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setStaffMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [staffMenuOpen]);

  React.useEffect(() => {
    if (isLoading || loggingOutRef.current) return;
    if (isError || !user) {
      const next =
        typeof window !== "undefined"
          ? `${window.location.pathname}${window.location.search}`
          : pathname;
      router.replace(`/login?next=${encodeURIComponent(next)}`);
      return;
    }
    if (user.role !== requiredRole) {
      router.replace(user.role === "DENTIST" ? "/dentist" : "/book");
    }
  }, [isLoading, isError, user, requiredRole, pathname, router]);

  const logoutMutation = useMutation({
    mutationFn: () => apiFetch<void>("/api/v1/auth/logout", { method: "POST" }),
    onMutate: () => {
      loggingOutRef.current = true;
    },
    onSuccess: () => {
      toast("You have been logged out.", "info");
      router.replace("/login");
      queryClient.clear();
    },
    onError: () => {
      router.replace("/login");
      queryClient.clear();
    },
  });

  if (isLoading || !user || user.role !== requiredRole) {
    return (
      <div className="min-h-screen bg-[#F3F5F4]">
        <div className="px-4 py-4 sm:px-6">
          <Skeleton className="h-9 w-56" />
        </div>
        <div className="mx-auto max-w-5xl space-y-4 px-4 py-8 sm:px-6">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-40 w-full rounded-xl" />
          <Skeleton className="h-40 w-full rounded-xl" />
        </div>
      </div>
    );
  }

  const navItems =
    requiredRole === "PATIENT"
      ? [
          { href: "/book", label: "Book Appointment", mobileLabel: "Book", Icon: CalendarPlus },
          { href: "/appointments", label: "My Appointments", mobileLabel: "Appointments", Icon: ListChecks },
        ]
      : [
          { href: "/dentist", label: "Daily Board", mobileLabel: "Daily Board", Icon: CalendarDays },
          { href: "/dentist/time-blocks", label: "Time Blocks", mobileLabel: "Time Blocks", Icon: Clock },
        ];

  const isDentist = requiredRole === "DENTIST";

  return (
    <div className={cn("min-h-screen bg-[#F3F5F4] pb-24", isDentist ? "lg:pb-0" : "md:pb-8")}>
      {isDentist ? (
        <header className="sticky top-0 z-40 bg-[#F3F5F4]/90 backdrop-blur-md lg:hidden">
          <div className="flex h-16 items-center justify-between gap-3 px-4">
            <Link href="/dentist" aria-label="Brightshine Dental" className="flex min-w-0 items-center gap-2">
              <BrightshineLogo className="h-[26px] w-[26px]" />
              <span className="whitespace-nowrap text-[15px] font-semibold tracking-[-0.02em] text-foreground">
                Brightshine Dental
              </span>
            </Link>
            <div className="flex items-center gap-1">
              <DentistAvatar
                name={user.name}
                className="h-8 w-8 shrink-0 rounded-full object-cover object-top"
              />
              <button
                type="button"
                aria-label="Toggle navigation menu"
                aria-expanded={staffMenuOpen}
                aria-controls="staff-nav-drawer"
                onClick={() => setStaffMenuOpen((open) => !open)}
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {staffMenuOpen ? (
                  <X className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <Menu className="h-5 w-5" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
        </header>
      ) : (
        <header className="sticky top-0 z-30 bg-[#F3F5F4]/90 backdrop-blur-md">
          <div className="mx-auto flex min-h-16 max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-2 sm:px-6">
            <div className="flex items-center gap-6">
              <Link href="/" className="flex items-center">
                <BrightshineWordmark staff={false} />
              </Link>

              <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
                {navItems.map((item) => {
                  const active = pathname.startsWith(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "inline-flex min-h-11 items-center rounded-md px-3.5 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        active
                          ? "bg-accent font-semibold text-accent-foreground"
                          : "text-muted-foreground hover:bg-muted/80 hover:text-foreground"
                      )}
                    >
                      {item.label}
                    </Link>
                  );
                })}
              </nav>
            </div>

            <div className="flex items-center gap-3">
              <span
                title="All times are clinic time, Asia/Manila (UTC+8)"
                className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-medium text-muted-foreground shadow-[0_2px_12px_rgba(15,23,42,0.04)]"
              >
                <Globe className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                <span className="hidden md:inline">Clinic · Asia/Manila (UTC+8)</span>
                <span className="md:hidden">Manila</span>
              </span>

              <div className="min-w-0 text-right">
                <p className="truncate text-xs font-medium leading-tight text-foreground">{user.name}</p>
                <p className="text-[12px] leading-tight text-muted-foreground">Patient</p>
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => logoutMutation.mutate()}
                disabled={logoutMutation.isPending}
                aria-label="Log out"
              >
                <LogOut className="h-4 w-4 sm:mr-1.5" aria-hidden="true" />
                <span className="hidden sm:inline">Log out</span>
              </Button>
            </div>
          </div>
        </header>
      )}

      {isDentist && staffMenuOpen && (
        <div className="lg:hidden">
          <button
            type="button"
            aria-label="Close navigation menu"
            className="fixed inset-0 top-16 z-40 bg-slate-950/20 backdrop-blur-[2px]"
            onClick={() => setStaffMenuOpen(false)}
          />
          <div
            id="staff-nav-drawer"
            className="fixed right-0 top-16 z-50 flex h-[calc(100dvh-4rem)] w-[min(20rem,88vw)] flex-col bg-white px-4 py-3 shadow-[0_12px_32px_rgba(15,23,42,0.08)]"
          >
            <nav aria-label="Staff" className="flex flex-col">
              {navItems.map((item) => {
                const active =
                  item.href === "/dentist"
                    ? pathname === "/dentist"
                    : pathname.startsWith(item.href);
                const Icon = item.Icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setStaffMenuOpen(false)}
                    className={cn(
                      "inline-flex min-h-12 items-center gap-2 text-base font-medium",
                      active ? "text-[#0F5C54]" : "text-slate-900"
                    )}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
            <div className="mt-3 flex items-center gap-3 pt-3">
              <DentistAvatar
                name={user.name}
                className="h-10 w-10 shrink-0 rounded-full object-cover object-top"
              />
              <p className="min-w-0 text-sm font-medium text-slate-900">
                {user.name} · Dentist
              </p>
            </div>
            <p className="mt-3 inline-flex min-h-12 items-center gap-2 text-sm text-slate-500">
              <Globe className="h-4 w-4 text-[#0F5C54]" aria-hidden="true" />
              Asia/Manila (UTC+8)
            </p>
            <button
              type="button"
              className="mt-auto inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-[#0F5C54] px-4 text-sm font-medium text-white"
              onClick={() => logoutMutation.mutate()}
              disabled={logoutMutation.isPending}
            >
              Log out
            </button>
          </div>
        </div>
      )}

      <div className={cn(isDentist && "lg:flex lg:min-h-[calc(100vh-4rem)]")}>
        {isDentist && (
          <aside className="hidden w-60 shrink-0 bg-white shadow-[0_2px_12px_rgba(15,23,42,0.04)] lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col">
            <div className="px-4 pb-2 pt-5">
              <Link href="/dentist" className="flex items-center gap-2">
                <BrightshineLogo className="h-7 w-7" />
                <span className="whitespace-nowrap text-[13px] font-semibold tracking-[-0.02em] leading-tight text-foreground">
                  Brightshine Dental · Staff
                </span>
              </Link>
            </div>
            <nav aria-label="Staff" className="flex flex-1 flex-col gap-1 p-4">
              {navItems.map((item) => {
                const active =
                  item.href === "/dentist"
                    ? pathname === "/dentist"
                    : pathname.startsWith(item.href);
                const Icon = item.Icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex min-h-11 items-center gap-2 rounded-lg px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      active
                        ? "bg-[#E7F3F1] font-semibold text-[#0F5C54]"
                        : "text-muted-foreground hover:bg-muted"
                    )}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
            <div className="flex items-center gap-3 p-4">
              <DentistAvatar
                name={user.name}
                className="h-10 w-10 shrink-0 rounded-full object-cover object-top ring-1 ring-slate-200"
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold leading-tight text-foreground">{user.name}</p>
                <p className="text-xs text-muted-foreground">Dentist</p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => logoutMutation.mutate()}
                disabled={logoutMutation.isPending}
                aria-label="Log out"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </aside>
        )}
        <main
          id="main"
          className={cn(
            "w-full",
            fullBleed ? "" : "mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8"
          )}
        >
          {children}
        </main>
      </div>

      <nav
        aria-label="Mobile navigation"
        className={cn(
          "fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md",
          isDentist ? "lg:hidden" : "md:hidden"
        )}
      >
        <div className="grid grid-cols-2">
          {navItems.map((item) => {
            const active =
              item.href === "/dentist"
                ? pathname === "/dentist"
                : pathname.startsWith(item.href);
            const Icon = item.Icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex min-h-[64px] flex-col items-center justify-center gap-1 px-2 py-2 text-xs leading-none",
                  active ? "font-semibold text-primary" : "font-medium text-muted-foreground"
                )}
              >
                {active && (
                  <span className="absolute top-0 h-0.5 w-8 rounded-full bg-primary" />
                )}
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span>{item.mobileLabel}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
