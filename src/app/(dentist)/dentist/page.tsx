"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarCheck,
  CalendarClock,
  CheckCircle2,
  Clock3,
  Loader2,
  Plus,
  RefreshCw,
} from "lucide-react";
import type { AppointmentDto, PaymentMethod, TimeBlockDto } from "@dental/contracts";
import { ApiClientError, apiFetch } from "@/lib/api-client";
import {
  addDaysToClinicDate,
  formatClinicDateIso,
  formatClinicDateLong,
  formatClinicTime12h,
  getClinicTodayString,
} from "@/lib/clinic-time";
import { cn } from "@/lib/utils";
import { AppShell } from "@/components/app-shell";
import { StaffDateBar } from "@/components/staff-date-bar";
import { InvoiceStatusBadge } from "@/components/invoice-status-badge";
import { StatusBadge, TimeBlockBadge } from "@/components/status-badge";
import { TimeBlockFormDialog } from "@/components/time-block-form-dialog";
import { useToast } from "@/components/toast-provider";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";

const NO_SHOW_GRACE_MS = 15 * 60 * 1000;
const TIMELINE_HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17];

function clinicHour(iso: string): number {
  const hour = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Manila",
    hour: "2-digit",
    hour12: false,
  }).format(new Date(iso));
  return Number(hour === "24" ? "0" : hour);
}

function clinicMinutesNow(nowMs: number): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Manila",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date(nowMs));
  const hour = Number(parts.find((part) => part.type === "hour")?.value ?? "0");
  const minute = Number(parts.find((part) => part.type === "minute")?.value ?? "0");
  return (hour === 24 ? 0 : hour) * 60 + minute;
}

function hourLabel(hour: number): string {
  const suffix = hour >= 12 ? "PM" : "AM";
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${hour12}:00 ${suffix}`;
}

function weekdayShort(dateStr: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Manila",
    weekday: "short",
  }).format(new Date(`${dateStr}T12:00:00+08:00`));
}

type BoardRow =
  | { kind: "appointment"; sortMs: number; data: AppointmentDto }
  | { kind: "time_block"; sortMs: number; data: TimeBlockDto };

function DentistDailyBoardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const clinicToday = React.useMemo(() => getClinicTodayString(), []);
  const rawDate = searchParams.get("date");
  const date = rawDate && /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : clinicToday;
  const focusId = searchParams.get("focus");

  const [nowMs, setNowMs] = React.useState(() => Date.now());
  React.useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const [blockModalOpen, setBlockModalOpen] = React.useState(false);
  const [blockStartTime, setBlockStartTime] = React.useState("12:00");
  const [blockEndTime, setBlockEndTime] = React.useState("13:00");
  const [cancelTarget, setCancelTarget] = React.useState<AppointmentDto | null>(null);
  const [cancelReason, setCancelReason] = React.useState("");
  const [payTarget, setPayTarget] = React.useState<AppointmentDto | null>(null);
  const [paymentMethod, setPaymentMethod] = React.useState<PaymentMethod>("CASH");

  const setDate = (nextDate: string) => {
    router.replace(`/dentist?date=${encodeURIComponent(nextDate)}`);
  };

  const appointmentsQuery = useQuery({
    queryKey: ["appointments", "dentist", date],
    queryFn: () =>
      apiFetch<AppointmentDto[]>(
        `/api/v1/appointments?date=${encodeURIComponent(date)}`
      ),
  });

  const timeBlocksQuery = useQuery({
    queryKey: ["time-blocks", date],
    queryFn: () =>
      apiFetch<TimeBlockDto[]>(
        `/api/v1/time-blocks?date=${encodeURIComponent(date)}`
      ),
  });

  const weekFrom = `${addDaysToClinicDate(clinicToday, -6)}T00:00:00+08:00`;
  const weekTo = `${addDaysToClinicDate(clinicToday, 1)}T00:00:00+08:00`;
  const weekQuery = useQuery({
    queryKey: ["appointments", "dentist", "week", weekFrom, weekTo],
    queryFn: () =>
      apiFetch<AppointmentDto[]>(
        `/api/v1/appointments?from=${encodeURIComponent(weekFrom)}&to=${encodeURIComponent(weekTo)}`
      ),
  });

  const markPaidMutation = useMutation({
    mutationFn: (payload: { invoiceId: string; paymentMethod: PaymentMethod }) =>
      apiFetch(`/api/v1/invoices/${encodeURIComponent(payload.invoiceId)}/mark-paid`, {
        method: "PATCH",
        body: JSON.stringify({ paymentMethod: payload.paymentMethod }),
      }),
    onSuccess: () => {
      setPayTarget(null);
      queryClient.invalidateQueries({ queryKey: ["appointments"] });
      toast("Invoice marked paid.", "success");
    },
    onError: (err) => {
      if (err instanceof ApiClientError) {
        toast(err.message, "error");
        return;
      }
      toast("Could not mark this invoice paid.", "error");
    },
  });

  const statusMutation = useMutation({
    mutationFn: (payload: {
      id: string;
      status: "CONFIRMED" | "COMPLETED" | "NO_SHOW" | "CANCELLED";
      version: number;
      reason?: string;
    }) =>
      apiFetch<AppointmentDto>(
        `/api/v1/appointments/${encodeURIComponent(payload.id)}/status`,
        {
          method: "PATCH",
          body: JSON.stringify({
            status: payload.status,
            version: payload.version,
            reason: payload.reason,
          }),
        }
      ),
    onSuccess: (updated) => {
      setCancelTarget(null);
      setCancelReason("");
      queryClient.invalidateQueries({ queryKey: ["appointments"] });
      queryClient.invalidateQueries({ queryKey: ["availability"] });
      toast(`Appointment marked ${updated.status.toLowerCase().replace("_", "-")}.`, "success");
    },
    onError: (err) => {
      if (err instanceof ApiClientError) {
        if (err.code === "VERSION_CONFLICT") {
          toast("This appointment was updated elsewhere. Refreshing board…", "error");
          queryClient.invalidateQueries({ queryKey: ["appointments"] });
          return;
        }
        toast(err.message, "error");
        return;
      }
      toast("Could not update appointment status.", "error");
    },
  });

  const rows: BoardRow[] = React.useMemo(() => {
    const items: BoardRow[] = [];
    for (const appt of appointmentsQuery.data ?? []) {
      items.push({
        kind: "appointment",
        sortMs: new Date(appt.startsAt).getTime(),
        data: appt,
      });
    }
    for (const block of timeBlocksQuery.data ?? []) {
      items.push({
        kind: "time_block",
        sortMs: new Date(block.startsAt).getTime(),
        data: block,
      });
    }
    return items.sort((a, b) => a.sortMs - b.sortMs);
  }, [appointmentsQuery.data, timeBlocksQuery.data]);

  const isLoading = appointmentsQuery.isLoading || timeBlocksQuery.isLoading;
  const isError = appointmentsQuery.isError || timeBlocksQuery.isError;

  return (
    <AppShell requiredRole="DENTIST">
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold tracking-[-0.02em] text-foreground">
            Daily Board
          </h1>
          <button
            type="button"
            className="inline-flex h-11 shrink-0 items-center rounded-full bg-[#0F5C54] px-4 text-sm font-medium text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5C54] focus-visible:ring-offset-2"
            onClick={() => {
              setBlockStartTime("12:00");
              setBlockEndTime("13:00");
              setBlockModalOpen(true);
            }}
          >
            <Plus className="mr-1 h-4 w-4" aria-hidden="true" />
            Block time
          </button>
        </div>

        <StaffDateBar
          date={date}
          today={clinicToday}
          onChange={setDate}
          label="Choose board date"
        />

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {[
            {
              label: "Total Today",
              value: appointmentsQuery.data?.length ?? 0,
              Icon: CalendarClock,
              badge: "bg-[#EAF4F2] text-[#0F5C54]",
            },
            {
              label: "Pending",
              value: (appointmentsQuery.data ?? []).filter((a) => a.status === "PENDING").length,
              Icon: Clock3,
              badge: "bg-[#FEF3C7] text-[#B45309]",
            },
            {
              label: "Confirmed",
              value: (appointmentsQuery.data ?? []).filter((a) => a.status === "CONFIRMED").length,
              Icon: CheckCircle2,
              badge: "bg-[#D1FAE5] text-[#047857]",
            },
            {
              label: "Completed",
              value: (appointmentsQuery.data ?? []).filter((a) => a.status === "COMPLETED").length,
              Icon: CalendarCheck,
              badge: "bg-[#DBEAFE] text-[#1D4ED8]",
            },
            {
              label: "Blocked Hours",
              value: (
                (timeBlocksQuery.data ?? []).reduce(
                  (sum, block) =>
                    sum + (new Date(block.endsAt).getTime() - new Date(block.startsAt).getTime()),
                  0
                ) / 3_600_000
              ).toFixed(1),
              Icon: Clock3,
              badge: "bg-[#FFE4E6] text-[#BE123C]",
              wide: true,
            },
          ].map((item) => (
            <div
              key={item.label}
              className={cn(
                "rounded-2xl bg-white p-5 shadow-[0_2px_12px_rgba(15,23,42,0.04)] sm:p-6",
                item.wide && "col-span-2 lg:col-span-1"
              )}
            >
              <span className={cn("inline-flex h-9 w-9 items-center justify-center rounded-full", item.badge)}>
                <item.Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <p className="mt-4 text-[32px] font-semibold leading-none tabular-nums text-foreground">{item.value}</p>
              <p className="mt-3 text-xs font-medium text-muted-foreground">{item.label}</p>
            </div>
          ))}
        </div>

        <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,68fr)_minmax(0,32fr)]">
        <div className="min-w-0 rounded-2xl bg-white p-4 shadow-[0_2px_12px_rgba(15,23,42,0.04)] sm:p-5">
        {isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3, 4].map((n) => (
              <Card key={n}>
                <CardContent className="space-y-2 p-5">
                  <Skeleton className="h-5 w-32" />
                  <Skeleton className="h-4 w-full max-w-64" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : isError ? (
          <Alert variant="destructive" className="space-y-2">
            <p>Could not load today&apos;s schedule. Please try again.</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                appointmentsQuery.refetch();
                timeBlocksQuery.refetch();
              }}
            >
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
              Try again
            </Button>
          </Alert>
        ) : (
          <div className="space-y-3">
            {(appointmentsQuery.data ?? []).length === 0 && (
              <p className="rounded-xl bg-[#F3F5F4] px-3 py-2 text-sm text-muted-foreground">
                No visits scheduled on {formatClinicDateLong(date)}. Open hours stay available below.
              </p>
            )}
            <div className="relative">
              {TIMELINE_HOURS.map((hour) => {
                const hourRows = rows.filter((row) => clinicHour(row.kind === "appointment" ? row.data.startsAt : row.data.startsAt) === hour);
                return (
                  <div key={hour} className="relative grid grid-cols-[4.5rem_minmax(0,1fr)] gap-3 border-t border-[#F3F5F4] py-2">
                    {date === clinicToday && Math.floor(clinicMinutesNow(nowMs) / 60) === hour && (
                      <div
                        className="pointer-events-none absolute left-0 right-0 z-10 flex items-center gap-2"
                        style={{ top: `${((clinicMinutesNow(nowMs) % 60) / 60) * 100}%` }}
                        aria-hidden="true"
                      >
                        <span className="h-2 w-2 rounded-full bg-[#BE123C]" />
                        <span className="h-0.5 flex-1 bg-[#BE123C]" />
                      </div>
                    )}
                    <p className="pt-2 text-xs font-medium tabular-nums text-muted-foreground">{hourLabel(hour)}</p>
                    <div className="space-y-2">
                      {hourRows.length === 0 ? (
                        <button
                          type="button"
                          className="flex min-h-[52px] w-full items-center rounded-xl bg-[#F3F5F4] px-3 text-left text-sm text-muted-foreground hover:bg-[#EAF4F2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5C54] focus-visible:ring-offset-2"
                          onClick={() => {
                            const start = `${String(hour).padStart(2, "0")}:00`;
                            const endHour = hour + 1;
                            setBlockStartTime(start);
                            setBlockEndTime(`${String(endHour).padStart(2, "0")}:00`);
                            setBlockModalOpen(true);
                          }}
                        >
                          Open · block {hourLabel(hour)}
                        </button>
                      ) : (
                        hourRows.map((row) => {
                          if (row.kind === "time_block") {
                            const b = row.data;
                            return (
                              <Card key={`tb-${b.id}`} className="border-l-4 border-l-[#C4A15A] bg-[#F3F5F4] shadow-none">
                                <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                                  <div>
                                    <p className="text-sm font-bold tabular-nums text-foreground">
                                      {formatClinicTime12h(b.startsAt)} – {formatClinicTime12h(b.endsAt)}
                                    </p>
                                    <p className="text-xs text-muted-foreground">
                                      {b.reason || (b.dentistId === null ? "Clinic-wide closure" : "Blocked time")}
                                    </p>
                                  </div>
                                  <TimeBlockBadge type={b.type} />
                                </CardContent>
                              </Card>
                            );
                          }
                          return null;
                        })
                      )}
                      {hourRows.some((row) => row.kind === "appointment") &&
                        hourRows.map((row) => {
                          if (row.kind !== "appointment") return null;
                          const appt = row.data;
                          const startMs = new Date(appt.startsAt).getTime();
              const noShowAllowed = nowMs >= startMs + NO_SHOW_GRACE_MS;
              const noShowMinsLeft = Math.max(
                1,
                Math.ceil((startMs + NO_SHOW_GRACE_MS - nowMs) / 60_000)
              );
              const completeAllowed = nowMs >= startMs;
              const isFocused = focusId === appt.id;

              return (
                <Card
                  key={`appt-${appt.id}`}
                  data-appointment-card=""
                  data-appointment-id={appt.id}
                  data-layout-card=""
                  className={cn(
                    "border-l-4 bg-[#F3F5F4] shadow-none",
                    appt.status === "PENDING" && "border-l-[#C4A15A]",
                    appt.status === "CONFIRMED" && "border-l-[#0F5C54]",
                    appt.status === "COMPLETED" && "border-l-slate-400",
                    appt.status === "NO_SHOW" && "border-l-[#8C1D30]",
                    appt.status === "CANCELLED" && "border-l-slate-300",
                    isFocused && "ring-2 ring-primary"
                  )}
                >
                  <CardContent className="space-y-3 p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-lg font-bold tabular-nums text-foreground">
                          {formatClinicTime12h(appt.startsAt)} –{" "}
                          {formatClinicTime12h(appt.endsAt)}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Buffer until {formatClinicTime12h(appt.blockedUntil)} ({appt.bufferMin} min)
                        </p>
                      </div>
                      <StatusBadge status={appt.status} />
                    </div>

                    <div className="text-sm">
                      <p className="font-semibold text-foreground">{appt.patientName}</p>
                      <p className="text-muted-foreground">{appt.serviceName}</p>
                      {appt.notes && (
                        <p className="mt-1 text-xs text-muted-foreground">
                          Notes: {appt.notes}
                        </p>
                      )}
                      {appt.cancellationReason && (
                        <p className="mt-1 text-xs text-muted-foreground">
                          Cancellation reason: {appt.cancellationReason}
                        </p>
                      )}
                      {appt.invoice ? (
                        <div className="mt-2 flex flex-wrap items-center gap-3">
                          <InvoiceStatusBadge
                            status={appt.invoice.status}
                            paymentMethod={appt.invoice.paymentMethod}
                          />
                          <Link
                            href={`/invoices/${appt.invoice.id}`}
                            className="inline-flex min-h-11 items-center text-sm font-medium text-[#0F5C54] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5C54] focus-visible:ring-offset-2"
                          >
                            Invoice
                          </Link>
                        </div>
                      ) : null}
                    </div>

                    {appt.status === "PENDING" && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <Button
                          type="button"
                          size="sm"
                          disabled={statusMutation.isPending}
                          onClick={() =>
                            statusMutation.mutate({
                              id: appt.id,
                              status: "CONFIRMED",
                              version: appt.version,
                            })
                          }
                        >
                          Confirm
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={statusMutation.isPending}
                          onClick={() => {
                            setCancelTarget(appt);
                            setCancelReason("");
                          }}
                        >
                          Cancel
                        </Button>
                      </div>
                    )}

                    {appt.status === "CONFIRMED" && (
                      <div className="space-y-1.5 pt-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            disabled={statusMutation.isPending || !completeAllowed}
                            onClick={() =>
                              statusMutation.mutate({
                                id: appt.id,
                                status: "COMPLETED",
                                version: appt.version,
                              })
                            }
                          >
                            Complete
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={statusMutation.isPending || !noShowAllowed}
                            onClick={() =>
                              statusMutation.mutate({
                                id: appt.id,
                                status: "NO_SHOW",
                                version: appt.version,
                              })
                            }
                          >
                            Mark No-Show
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="destructive"
                            disabled={statusMutation.isPending}
                            onClick={() => {
                              setCancelTarget(appt);
                              setCancelReason("");
                            }}
                          >
                            Cancel
                          </Button>
                          {appt.invoice?.status === "UNPAID" ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={markPaidMutation.isPending}
                              onClick={() => {
                                setPayTarget(appt);
                                setPaymentMethod("CASH");
                              }}
                            >
                              Mark as Paid
                            </Button>
                          ) : null}
                        </div>
                        {!noShowAllowed && (
                          <p className="text-xs text-muted-foreground">
                            No-show available in {noShowMinsLeft} min (15-min grace period after start time).
                          </p>
                        )}
                      </div>
                    )}

                    {appt.status === "COMPLETED" && appt.invoice?.status === "UNPAID" ? (
                      <div className="pt-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={markPaidMutation.isPending}
                          onClick={() => {
                            setPayTarget(appt);
                            setPaymentMethod("CASH");
                          }}
                        >
                          Mark as Paid
                        </Button>
                      </div>
                    ) : null}
                  </CardContent>
                </Card>
                          );
                        })}
                    </div>
                  </div>
                );
              })}
              <p className="pt-2 text-xs tabular-nums text-muted-foreground">6:00 PM</p>
            </div>
          </div>
        )}
        </div>
        <aside className="min-w-0 space-y-4">
          <Card>
            <CardContent className="space-y-3 p-5 pt-5 sm:pt-5">
              <h2 className="text-sm font-semibold">Chair utilization</h2>
              {(() => {
                const bookedMin = (appointmentsQuery.data ?? [])
                  .filter((a) => a.status !== "CANCELLED" && a.status !== "NO_SHOW")
                  .reduce((sum, a) => sum + (new Date(a.endsAt).getTime() - new Date(a.startsAt).getTime()) / 60000, 0);
                const blockedMin = (timeBlocksQuery.data ?? []).reduce(
                  (sum, b) => sum + (new Date(b.endsAt).getTime() - new Date(b.startsAt).getTime()) / 60000,
                  0
                );
                const openMin = Math.max(0, 9 * 60 - bookedMin - blockedMin);
                const total = Math.max(1, bookedMin + blockedMin + openMin);
                return (
                  <div className="space-y-2">
                    <div className="flex h-3 overflow-hidden rounded-full bg-muted">
                      <span className="bg-[#0F5C54]" style={{ width: `${(bookedMin / total) * 100}%` }} />
                      <span className="bg-[#C4A15A]" style={{ width: `${(blockedMin / total) * 100}%` }} />
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Booked {Math.round(bookedMin)} min · Blocked {Math.round(blockedMin)} min · Open {Math.round(openMin)} min
                    </p>
                  </div>
                );
              })()}
            </CardContent>
          </Card>
          <Card>
            <CardContent className="space-y-3 p-5 pt-5 sm:pt-5">
              <h2 className="text-sm font-semibold">7-day appointment volume</h2>
              <div className="flex h-28 items-end gap-1">
                {Array.from({ length: 7 }, (_, index) => {
                  const day = addDaysToClinicDate(clinicToday, index - 6);
                  const count = (weekQuery.data ?? []).filter(
                    (appt) => formatClinicDateIso(appt.startsAt) === day
                  ).length;
                  const max = Math.max(
                    1,
                    ...Array.from({ length: 7 }, (_, i) => {
                      const d = addDaysToClinicDate(clinicToday, i - 6);
                      return (weekQuery.data ?? []).filter((appt) => formatClinicDateIso(appt.startsAt) === d).length;
                    })
                  );
                  return (
                    <div key={day} className="flex flex-1 flex-col items-center gap-1">
                      <div
                        className="w-full rounded-t bg-[#0F5C54]/80"
                        style={{ height: `${Math.max(8, (count / max) * 96)}px` }}
                        title={`${formatClinicDateLong(day)}: ${count}`}
                      />
                      <span className="text-[10px] font-medium text-muted-foreground">{weekdayShort(day)}</span>
                      <span className="text-[10px] tabular-nums text-muted-foreground">{count}</span>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="space-y-2 p-5 pt-5 sm:pt-5">
              <h2 className="text-sm font-semibold">Next up</h2>
              {(() => {
                const next = (appointmentsQuery.data ?? [])
                  .filter((a) => a.status === "PENDING" || a.status === "CONFIRMED")
                  .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime())
                  .find((a) => new Date(a.startsAt).getTime() >= nowMs);
                return next ? (
                  <p className="text-sm">
                    <span className="font-semibold tabular-nums">{formatClinicTime12h(next.startsAt)}</span>
                    {" · "}
                    {next.patientName}
                    <span className="mt-1 block text-muted-foreground">{next.serviceName}</span>
                  </p>
                ) : (
                  <p className="text-sm text-muted-foreground">No remaining visits on this day.</p>
                );
              })()}
              <Button type="button" variant="outline" size="sm" onClick={() => setBlockModalOpen(true)}>
                Block lunch 12–1
              </Button>
            </CardContent>
          </Card>
        </aside>
        </div>
      </div>

      <TimeBlockFormDialog
        open={blockModalOpen}
        onClose={() => setBlockModalOpen(false)}
        defaultDate={date}
        defaultStartTime={blockStartTime}
        defaultEndTime={blockEndTime}
        knownAppointments={appointmentsQuery.data ?? []}
      />

      <Dialog
        open={Boolean(cancelTarget)}
        onClose={() => !statusMutation.isPending && setCancelTarget(null)}
        title="Cancel patient appointment?"
      >
        {cancelTarget && (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              {cancelTarget.patientName} · {cancelTarget.serviceName} ·{" "}
              {formatClinicTime12h(cancelTarget.startsAt)} –{" "}
              {formatClinicTime12h(cancelTarget.endsAt)}
            </p>
            <div className="space-y-1.5">
              <Label htmlFor="dentist-cancel-reason">Cancellation reason (optional)</Label>
              <Textarea
                id="dentist-cancel-reason"
                maxLength={300}
                value={cancelReason}
                disabled={statusMutation.isPending}
                onChange={(e) => setCancelReason(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                autoFocus
                disabled={statusMutation.isPending}
                onClick={() => setCancelTarget(null)}
              >
                Keep appointment
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={statusMutation.isPending}
                onClick={() =>
                  statusMutation.mutate({
                    id: cancelTarget.id,
                    status: "CANCELLED",
                    version: cancelTarget.version,
                    reason: cancelReason.trim() || undefined,
                  })
                }
              >
                {statusMutation.isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Cancelling…
                  </>
                ) : (
                  "Cancel appointment"
                )}
              </Button>
            </div>
          </div>
        )}
      </Dialog>

      <Dialog
        open={Boolean(payTarget)}
        onClose={() => !markPaidMutation.isPending && setPayTarget(null)}
        title="Mark invoice as paid"
        description="Record the pay-at-clinic method used for this visit."
      >
        {payTarget?.invoice ? (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              {payTarget.patientName} · {payTarget.invoice.invoiceNumber}
            </p>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium text-foreground">Payment method</legend>
              {(
                [
                  ["CASH", "Cash"],
                  ["CARD", "Card"],
                  ["GCASH", "GCash"],
                  ["BANK_TRANSFER", "Bank Transfer"],
                ] as const
              ).map(([value, label]) => (
                <label
                  key={value}
                  className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl bg-[#F7F9F8] px-3 py-2 text-sm text-slate-900"
                >
                  <input
                    type="radio"
                    name="payment-method"
                    value={value}
                    checked={paymentMethod === value}
                    onChange={() => setPaymentMethod(value)}
                    className="h-4 w-4 accent-[#0F5C54]"
                  />
                  {label}
                </label>
              ))}
            </fieldset>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={markPaidMutation.isPending}
                onClick={() => setPayTarget(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={markPaidMutation.isPending}
                onClick={() =>
                  markPaidMutation.mutate({
                    invoiceId: payTarget.invoice!.id,
                    paymentMethod,
                  })
                }
              >
                {markPaidMutation.isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Saving…
                  </>
                ) : (
                  "Confirm payment"
                )}
              </Button>
            </div>
          </div>
        ) : null}
      </Dialog>
    </AppShell>
  );
}

export default function DentistDailyBoardPage() {
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-background">
          <p className="text-sm text-muted-foreground">Loading daily board…</p>
        </div>
      }
    >
      <DentistDailyBoardContent />
    </React.Suspense>
  );
}
