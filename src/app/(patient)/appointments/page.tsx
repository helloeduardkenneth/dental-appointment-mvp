"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarPlus, Loader2, RefreshCw } from "lucide-react";
import type {
  AppointmentDto,
  AvailabilityResponseDto,
  AvailabilitySlotDto,
} from "@dental/contracts";
import { ApiClientError, apiFetch } from "@/lib/api-client";
import {
  addDaysToClinicDate,
  formatClinicDateIso,
  formatClinicDateLong,
  formatClinicDateTimeShort,
  formatClinicTime12h,
  getClinicTodayString,
} from "@/lib/clinic-time";
import { cn } from "@/lib/utils";
import { AppShell } from "@/components/app-shell";
import { DentistAvatar, EmptyStateMark } from "@/components/clinic-art";
import { PatientPhotoHeader } from "@/components/patient-photo-header";
import { SlotGrid } from "@/components/slot-grid";
import { InvoiceStatusBadge } from "@/components/invoice-status-badge";
import { StatusBadge } from "@/components/status-badge";
import { useToast } from "@/components/toast-provider";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";

const CUTOFF_MS = 12 * 60 * 60 * 1000;
const MAX_RESCHEDULES = 2;

function PatientAppointmentsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const tab = searchParams.get("tab") === "past" ? "past" : "upcoming";
  const [nowMs, setNowMs] = React.useState(() => Date.now());

  // Tick every 60 seconds so 12h cutoff indicators update live
  React.useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const [rescheduleTarget, setRescheduleTarget] = React.useState<AppointmentDto | null>(null);
  const [rescheduleDate, setRescheduleDate] = React.useState(() => getClinicTodayString());
  const [rescheduleSlot, setRescheduleSlot] = React.useState<AvailabilitySlotDto | null>(null);
  const [rescheduleError, setRescheduleError] = React.useState<string | null>(null);
  const [rescheduleConflict, setRescheduleConflict] = React.useState<string | null>(null);

  const [cancelTarget, setCancelTarget] = React.useState<AppointmentDto | null>(null);
  const [cancelReason, setCancelReason] = React.useState("");
  const [cancelError, setCancelError] = React.useState<string | null>(null);

  const clinicToday = React.useMemo(() => getClinicTodayString(), []);
  const maxDate = React.useMemo(() => addDaysToClinicDate(clinicToday, 30), [clinicToday]);

  const appointmentsQuery = useQuery({
    queryKey: ["appointments", "patient"],
    queryFn: () => apiFetch<AppointmentDto[]>("/api/v1/appointments"),
  });

  const availabilityQuery = useQuery({
    queryKey: [
      "availability",
      rescheduleTarget?.dentistId ?? "",
      rescheduleTarget?.serviceId ?? "",
      rescheduleDate,
      rescheduleTarget?.id ?? null,
    ],
    queryFn: () => {
      if (!rescheduleTarget) throw new Error("No target");
      return apiFetch<AvailabilityResponseDto>(
        `/api/v1/availability?dentistId=${encodeURIComponent(rescheduleTarget.dentistId)}&serviceId=${encodeURIComponent(rescheduleTarget.serviceId)}&date=${encodeURIComponent(rescheduleDate)}&excludeAppointmentId=${encodeURIComponent(rescheduleTarget.id)}`
      );
    },
    enabled: Boolean(rescheduleTarget && rescheduleDate),
  });

  const rescheduleMutation = useMutation({
    mutationFn: () => {
      if (!rescheduleTarget || !rescheduleSlot) throw new Error("Missing reschedule data");
      return apiFetch<AppointmentDto>(
        `/api/v1/appointments/${encodeURIComponent(rescheduleTarget.id)}/reschedule`,
        {
          method: "PATCH",
          body: JSON.stringify({
            startsAt: rescheduleSlot.startsAt,
            version: rescheduleTarget.version,
          }),
        }
      );
    },
    onSuccess: (updated) => {
      setRescheduleTarget(null);
      setRescheduleSlot(null);
      queryClient.invalidateQueries({ queryKey: ["appointments"] });
      queryClient.invalidateQueries({ queryKey: ["availability"] });
      toast(
        `Appointment rescheduled to ${formatClinicDateLong(updated.startsAt)}, ${formatClinicTime12h(updated.startsAt)}. Status: Pending clinic confirmation.`,
        "success"
      );
    },
    onError: (err) => {
      if (err instanceof ApiClientError) {
        if (
          err.code === "SLOT_CONFLICT" ||
          err.code === "BUFFER_CONFLICT" ||
          err.code === "TIME_BLOCK_CONFLICT"
        ) {
          setRescheduleSlot(null);
          setRescheduleConflict(
            "That slot is no longer available. Your current appointment is unchanged."
          );
          availabilityQuery.refetch();
          return;
        }
        if (err.code === "CUTOFF_WINDOW_VIOLATION") {
          setRescheduleError(
            "This appointment can no longer be changed online because it starts in less than 12 hours. Please call the clinic."
          );
          return;
        }
        if (err.code === "RESCHEDULE_LIMIT_EXCEEDED") {
          setRescheduleError(
            "You've used both reschedules for this appointment. Please call the clinic to make changes."
          );
          return;
        }
        if (err.code === "VERSION_CONFLICT") {
          setRescheduleError("This appointment was updated elsewhere. We've refreshed your list.");
          queryClient.invalidateQueries({ queryKey: ["appointments"] });
          return;
        }
        setRescheduleError(err.message);
        return;
      }
      setRescheduleError("Could not reschedule appointment. Please try again.");
    },
  });

  const cancelMutation = useMutation({
    mutationFn: () => {
      if (!cancelTarget) throw new Error("Missing cancel target");
      return apiFetch<AppointmentDto>(
        `/api/v1/appointments/${encodeURIComponent(cancelTarget.id)}/cancel`,
        {
          method: "POST",
          body: JSON.stringify({
            reason: cancelReason.trim() || undefined,
            version: cancelTarget.version,
          }),
        }
      );
    },
    onSuccess: () => {
      setCancelTarget(null);
      setCancelReason("");
      queryClient.invalidateQueries({ queryKey: ["appointments"] });
      queryClient.invalidateQueries({ queryKey: ["availability"] });
      toast("Appointment cancelled.", "success");
    },
    onError: (err) => {
      if (err instanceof ApiClientError) {
        if (err.code === "CUTOFF_WINDOW_VIOLATION") {
          setCancelError(
            "This appointment can no longer be cancelled online because it starts in less than 12 hours. Please call the clinic."
          );
          return;
        }
        if (err.code === "VERSION_CONFLICT") {
          setCancelError("This appointment was updated elsewhere. We've refreshed your list.");
          queryClient.invalidateQueries({ queryKey: ["appointments"] });
          return;
        }
        setCancelError(err.message);
        return;
      }
      setCancelError("Could not cancel appointment. Please try again.");
    },
  });

  const all = appointmentsQuery.data ?? [];
  const upcoming = all
    .filter(
      (a) =>
        (a.status === "PENDING" || a.status === "CONFIRMED") &&
        new Date(a.endsAt).getTime() > nowMs
    )
    .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime());

  const past = all
    .filter(
      (a) =>
        a.status !== "PENDING" && a.status !== "CONFIRMED"
          ? true
          : new Date(a.endsAt).getTime() <= nowMs
    )
    .sort((a, b) => new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime());

  const displayed = tab === "upcoming" ? upcoming : past;

  return (
    <AppShell requiredRole="PATIENT" fullBleed>
      <PatientPhotoHeader
        title="My Appointments"
        subtitle="Upcoming visits and past appointments in Asia/Manila clinic time."
        action={
          <Button asChild className="bg-white text-[#0B2E2A] hover:bg-white/90">
            <Link href="/book">
              <CalendarPlus className="mr-1.5 h-4 w-4" />
              Book appointment
            </Link>
          </Button>
        }
      />
      <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">

        <div className="inline-flex rounded-lg bg-surface-subtle p-1" role="tablist" aria-label="Appointment filter">
          {[
            { id: "upcoming", label: `Upcoming (${upcoming.length})` },
            { id: "past", label: `Past & cancelled (${past.length})` },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => router.replace(`/appointments?tab=${item.id}`)}
              className={cn(
                "min-h-11 rounded-md px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5C54] focus-visible:ring-offset-2",
                tab === item.id
                  ? "bg-card text-foreground shadow-paper-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        {appointmentsQuery.isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((n) => (
              <Card key={n}>
                <CardContent className="space-y-2 p-5">
                  <Skeleton className="h-6 w-32" />
                  <Skeleton className="h-4 w-full max-w-64" />
                  <Skeleton className="h-4 w-48" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : appointmentsQuery.isError ? (
          <Alert variant="destructive" className="space-y-2">
            <p>Could not load your appointments. Please try again.</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => appointmentsQuery.refetch()}
            >
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
              Try again
            </Button>
          </Alert>
        ) : displayed.length === 0 ? (
          <Card>
            <CardContent className="px-5 pb-10 pt-10 text-center sm:px-6 sm:pt-10">
              <EmptyStateMark kind="appointments" />
              <p className="mt-3 text-sm font-medium text-foreground">
                {tab === "upcoming"
                  ? "No upcoming appointments."
                  : "No past appointments yet."}
              </p>
              {tab === "upcoming" && (
                <Button asChild className="mt-4">
                  <Link href="/book">Book appointment</Link>
                </Button>
              )}
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {displayed.map((appt) => {
              const isActive = appt.status === "PENDING" || appt.status === "CONFIRMED";
              const deadlineMs = new Date(appt.startsAt).getTime() - CUTOFF_MS;
              const cutoffPassed = nowMs > deadlineMs;
              const remainingReschedules = Math.max(0, MAX_RESCHEDULES - appt.rescheduleCount);
              const rescheduleDisabled = cutoffPassed || remainingReschedules === 0;
              const policyId = `policy-${appt.id}`;

              return (
                <Card key={appt.id}>
                  <CardContent className="space-y-4 p-5 sm:p-6">
                    <div className="grid gap-4 sm:grid-cols-[9.5rem_minmax(0,1fr)_auto] sm:items-start">
                      <div>
                        <p className="text-[28px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-foreground">
                          {formatClinicTime12h(appt.startsAt)}
                        </p>
                        <p className="mt-2 text-sm text-muted-foreground">
                          {formatClinicDateLong(appt.startsAt)}
                        </p>
                        <p className="mt-1 text-xs tabular-nums text-muted-foreground">
                          {formatClinicTime12h(appt.startsAt)} – {formatClinicTime12h(appt.endsAt)}
                        </p>
                      </div>
                      <div>
                        <p className="text-lg font-semibold tracking-[-0.02em] text-foreground">{appt.serviceName}</p>
                        <p className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
                          <DentistAvatar name={appt.dentistName} className="h-8 w-8" />
                          {appt.dentistName}
                        </p>
                        {appt.notes && (
                          <p className="mt-2 text-xs text-muted-foreground">Notes: {appt.notes}</p>
                        )}
                        {appt.cancellationReason && (
                          <p className="mt-2 text-xs text-muted-foreground">Reason: {appt.cancellationReason}</p>
                        )}
                        {appt.invoice ? (
                          <div className="mt-3 flex flex-wrap items-center gap-3">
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
                      <StatusBadge status={appt.status} />
                    </div>

                    {isActive && tab === "upcoming" && (
                      <>
                        <div id={policyId} className="space-y-1 text-xs text-muted-foreground">
                          {cutoffPassed ? (
                            <p>
                              Changes closed: less than 12 hours before your appointment. Please call the clinic to make changes.
                            </p>
                          ) : (
                            <p>
                              Free to change until{" "}
                              {formatClinicDateTimeShort(new Date(deadlineMs).toISOString())}.
                            </p>
                          )}
                          <p>
                            {remainingReschedules > 0
                              ? `Reschedules left: ${remainingReschedules} of ${MAX_RESCHEDULES}`
                              : "You've used both reschedules for this appointment."}
                          </p>
                        </div>

                        <div className="flex flex-wrap justify-end gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={rescheduleDisabled}
                            aria-describedby={policyId}
                            onClick={() => {
                              setRescheduleTarget(appt);
                              setRescheduleDate(formatClinicDateIso(appt.startsAt));
                              setRescheduleSlot(null);
                              setRescheduleError(null);
                              setRescheduleConflict(null);
                            }}
                          >
                            Reschedule
                          </Button>
                          <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            disabled={cutoffPassed}
                            aria-describedby={policyId}
                            onClick={() => {
                              setCancelTarget(appt);
                              setCancelReason("");
                              setCancelError(null);
                            }}
                          >
                            Cancel
                          </Button>
                        </div>
                      </>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Reschedule Dialog */}
      <Dialog
        open={Boolean(rescheduleTarget)}
        onClose={() => !rescheduleMutation.isPending && setRescheduleTarget(null)}
        title="Reschedule appointment"
        maxWidthClassName="max-w-2xl"
      >
        {rescheduleTarget && (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Current: {formatClinicDateLong(rescheduleTarget.startsAt)},{" "}
              {formatClinicTime12h(rescheduleTarget.startsAt)} –{" "}
              {formatClinicTime12h(rescheduleTarget.endsAt)} · {rescheduleTarget.dentistName}
            </p>

            {rescheduleTarget.status === "CONFIRMED" && (
              <Alert variant="info">
                Rescheduling will return this appointment to Pending until the clinic confirms the new time.
              </Alert>
            )}

            <p className="text-xs text-muted-foreground">
              Reschedules left after this change:{" "}
              {Math.max(0, MAX_RESCHEDULES - rescheduleTarget.rescheduleCount - 1)} of{" "}
              {MAX_RESCHEDULES}
            </p>

            {rescheduleError && <Alert variant="destructive">{rescheduleError}</Alert>}

            <div className="max-w-xs space-y-1.5">
              <Label htmlFor="reschedule-date">New date (Asia/Manila)</Label>
              <Input
                id="reschedule-date"
                type="date"
                min={clinicToday}
                max={maxDate}
                value={rescheduleDate}
                onChange={(e) => {
                  setRescheduleSlot(null);
                  setRescheduleConflict(null);
                  setRescheduleDate(e.target.value || clinicToday);
                }}
              />
            </div>

            <SlotGrid
              slots={availabilityQuery.data?.slots ?? []}
              selectedStartsAt={rescheduleSlot?.startsAt ?? null}
              currentStartsAt={rescheduleTarget.startsAt}
              onSelect={(slot) => {
                setRescheduleConflict(null);
                setRescheduleSlot(slot);
              }}
              isLoading={availabilityQuery.isLoading}
              isError={availabilityQuery.isError}
              onRetry={() => availabilityQuery.refetch()}
              conflictMessage={rescheduleConflict}
              dateLabel={formatClinicDateLong(rescheduleDate)}
            />

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={rescheduleMutation.isPending}
                onClick={() => setRescheduleTarget(null)}
              >
                Keep current time
              </Button>
              <Button
                type="button"
                disabled={!rescheduleSlot || rescheduleMutation.isPending}
                onClick={() => {
                  setRescheduleError(null);
                  rescheduleMutation.mutate();
                }}
              >
                {rescheduleMutation.isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Rescheduling…
                  </>
                ) : (
                  "Confirm new time"
                )}
              </Button>
            </div>
          </div>
        )}
      </Dialog>

      {/* Cancel Dialog */}
      <Dialog
        open={Boolean(cancelTarget)}
        onClose={() => !cancelMutation.isPending && setCancelTarget(null)}
        title="Cancel this appointment?"
      >
        {cancelTarget && (
          <div className="space-y-4">
            {cancelError && <Alert variant="destructive">{cancelError}</Alert>}

            <div className="rounded-lg border bg-muted/40 p-3 text-sm">
              <p className="font-semibold">
                {cancelTarget.serviceName} · {cancelTarget.dentistName}
              </p>
              <p className="text-muted-foreground">
                {formatClinicDateLong(cancelTarget.startsAt)} ·{" "}
                {formatClinicTime12h(cancelTarget.startsAt)} –{" "}
                {formatClinicTime12h(cancelTarget.endsAt)}
              </p>
            </div>

            <p className="text-sm text-muted-foreground">
              This frees your time slot immediately. You can book again later if you need to.
            </p>

            <div className="space-y-1.5">
              <Label htmlFor="cancel-reason">Reason (optional)</Label>
              <Textarea
                id="cancel-reason"
                maxLength={300}
                value={cancelReason}
                disabled={cancelMutation.isPending}
                onChange={(e) => setCancelReason(e.target.value)}
              />
              <p className="text-right text-xs text-muted-foreground">
                {cancelReason.length} / 300
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                autoFocus
                disabled={cancelMutation.isPending}
                onClick={() => setCancelTarget(null)}
              >
                Keep appointment
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={cancelMutation.isPending}
                onClick={() => {
                  setCancelError(null);
                  cancelMutation.mutate();
                }}
              >
                {cancelMutation.isPending ? (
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

export default function PatientAppointmentsPage() {
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-background">
          <p className="text-sm text-muted-foreground">Loading appointments…</p>
        </div>
      }
    >
      <PatientAppointmentsContent />
    </React.Suspense>
  );
}
