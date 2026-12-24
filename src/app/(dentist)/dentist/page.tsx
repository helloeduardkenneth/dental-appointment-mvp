"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  Plus,
  RefreshCw,
} from "lucide-react";
import type { AppointmentDto, TimeBlockDto } from "@dental/contracts";
import { ApiClientError, apiFetch } from "@/lib/api-client";
import {
  addDaysToClinicDate,
  formatClinicDateLong,
  formatClinicTime12h,
  getClinicTodayString,
} from "@/lib/clinic-time";
import { cn } from "@/lib/utils";
import { AppShell } from "@/components/app-shell";
import { StatusBadge, TimeBlockBadge } from "@/components/status-badge";
import { TimeBlockFormDialog } from "@/components/time-block-form-dialog";
import { useToast } from "@/components/toast-provider";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";

const NO_SHOW_GRACE_MS = 15 * 60 * 1000;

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
  const [cancelTarget, setCancelTarget] = React.useState<AppointmentDto | null>(null);
  const [cancelReason, setCancelReason] = React.useState("");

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
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-[28px] font-medium tracking-[-0.02em] sm:text-[34px]">
              Daily Board
            </h1>
            <p className="mt-1 text-sm text-muted-foreground" aria-live="polite">
              {formatClinicDateLong(date)}
            </p>
          </div>

          <Button type="button" onClick={() => setBlockModalOpen(true)}>
            <Plus className="mr-1.5 h-4 w-4" />
            Block time
          </Button>
        </div>

        <div className="rounded-lg border border-border bg-card px-4 py-2.5 text-sm text-muted-foreground">
          <span className="tabular-nums font-semibold text-foreground">
            {appointmentsQuery.data?.length ?? 0}
          </span>{" "}
          Appointments
          <span className="mx-2 text-border-strong">·</span>
          <span className="tabular-nums">
            {(appointmentsQuery.data ?? []).filter((a) => a.status === "PENDING").length}
          </span>{" "}
          Pending
          <span className="mx-2 text-border-strong">·</span>
          <span className="tabular-nums">
            {(appointmentsQuery.data ?? []).filter((a) => a.status === "CONFIRMED").length}
          </span>{" "}
          Confirmed
          <span className="mx-2 text-border-strong">·</span>
          <span className="tabular-nums">
            {(appointmentsQuery.data ?? []).filter((a) => a.status === "COMPLETED").length}
          </span>{" "}
          Completed
          <span className="mx-2 text-border-strong">·</span>
          <span className="tabular-nums">{timeBlocksQuery.data?.length ?? 0}</span> Blocks
        </div>

        {/* Date Switcher */}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label="Previous day"
            onClick={() => setDate(addDaysToClinicDate(date, -1))}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant={date === clinicToday ? "default" : "outline"}
            size="sm"
            onClick={() => setDate(clinicToday)}
          >
            Today
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label="Next day"
            onClick={() => setDate(addDaysToClinicDate(date, 1))}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
          <Input
            type="date"
            aria-label="Choose board date"
            value={date}
            onChange={(e) => e.target.value && setDate(e.target.value)}
            className="h-9 w-auto"
          />
        </div>

        {isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3, 4].map((n) => (
              <Card key={n}>
                <CardContent className="space-y-2 p-5">
                  <Skeleton className="h-5 w-32" />
                  <Skeleton className="h-4 w-64" />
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
        ) : rows.length === 0 ? (
          <Card>
            <CardContent className="py-10 text-center">
              <p className="text-sm font-medium text-foreground">
                No appointments or time blocks on {formatClinicDateLong(date)}.
              </p>
              <Button
                type="button"
                variant="outline"
                className="mt-4"
                onClick={() => setBlockModalOpen(true)}
              >
                <Plus className="mr-1.5 h-4 w-4" />
                Block time
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {rows.map((row) => {
              if (row.kind === "time_block") {
                const b = row.data;
                return (
                  <Card key={`tb-${b.id}`} className="border-dashed bg-muted/40">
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
                  className={cn(isFocused && "ring-2 ring-primary")}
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
                        </div>
                        {!noShowAllowed && (
                          <p className="text-xs text-muted-foreground">
                            No-show available in {noShowMinsLeft} min (15-min grace period after start time).
                          </p>
                        )}
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <TimeBlockFormDialog
        open={blockModalOpen}
        onClose={() => setBlockModalOpen(false)}
        defaultDate={date}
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
