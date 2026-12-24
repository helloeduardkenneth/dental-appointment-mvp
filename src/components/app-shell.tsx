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
  Stethoscope,
} from "lucide-react";
import type { AuthUserData, UserDto, UserRole } from "@dental/contracts";
import { apiFetch } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/toast-provider";
import { CLINIC_NAME } from "@/lib/clinic";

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
}: {
  requiredRole: UserRole;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data, isLoading, isError } = useCurrentUser();
  const user: UserDto | undefined = data?.user;

  React.useEffect(() => {
    if (isLoading) return;
    if (isError || !user) {
      router.replace(`/login?reason=session_expired&next=${encodeURIComponent(pathname)}`);
      return;
    }
    if (user.role !== requiredRole) {
      router.replace(user.role === "DENTIST" ? "/dentist" : "/book");
    }
  }, [isLoading, isError, user, requiredRole, pathname, router]);

  const logoutMutation = useMutation({
    mutationFn: () => apiFetch<void>("/api/v1/auth/logout", { method: "POST" }),
    onSuccess: () => {
      queryClient.clear();
      toast("You have been logged out.", "info");
      router.replace("/login");
    },
    onError: () => {
      queryClient.clear();
      router.replace("/login");
    },
  });

  if (isLoading || !user || user.role !== requiredRole) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <p className="text-sm text-muted-foreground">Loading your workspace…</p>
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
          { href: "/dentist", label: "Daily Board", mobileLabel: "Schedule", Icon: CalendarDays },
          { href: "/dentist/time-blocks", label: "Time Blocks", mobileLabel: "Time blocks", Icon: Clock },
        ];

  return (
    <div className="min-h-screen bg-background pb-20 md:pb-8">
      <header className="sticky top-0 z-30 border-b bg-card/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <Link
              href={requiredRole === "DENTIST" ? "/dentist" : "/book"}
              className="flex items-center gap-2 font-semibold text-foreground"
            >
              <Stethoscope className="h-5 w-5 text-primary" aria-hidden="true" />
              <span>
                {CLINIC_NAME}{requiredRole === "DENTIST" ? " · Staff" : ""}
              </span>
            </Link>

            <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
              {navItems.map((item) => {
                const active =
                  item.href === "/dentist"
                    ? pathname === "/dentist"
                    : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "rounded-md px-3 py-2 text-sm font-medium transition-colors",
                      active
                        ? "border-b-2 border-primary text-primary"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground"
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
              className="inline-flex items-center gap-1.5 rounded-full border bg-muted/60 px-2.5 py-1 text-xs font-medium text-muted-foreground"
            >
              <Globe className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              <span className="hidden sm:inline">Clinic time · Asia/Manila (UTC+8)</span>
              <span className="sm:hidden">Asia/Manila</span>
            </span>

            <div className="hidden text-right sm:block">
              <p className="text-xs font-medium leading-tight text-foreground">{user.name}</p>
              <p className="text-[11px] leading-tight text-muted-foreground">
                {user.role === "DENTIST" ? "Dentist" : "Patient"}
              </p>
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

      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6">{children}</main>

      {/* Mobile bottom tab bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t bg-card md:hidden"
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
                  "flex h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium",
                  active ? "text-primary" : "text-muted-foreground"
                )}
              >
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
