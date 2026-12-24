"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Check, Loader2, RefreshCw } from "lucide-react";
import type {
  AppointmentDto,
  AvailabilityResponseDto,
  AvailabilitySlotDto,
  DentistDto,
  ServiceDto,
} from "@dental/contracts";
import { ApiClientError, apiFetch } from "@/lib/api-client";
import {
  addDaysToClinicDate,
  formatClinicDateLong,
  formatLocalHHmmTo12h,
  getClinicTodayString,
  getDayOfWeekForClinicDate,
  isBrowserDifferentFromClinicTz,
} from "@/lib/clinic-time";
import { cn } from "@/lib/utils";
import { AppShell } from "@/components/app-shell";
import { DentistAvatar } from "@/components/clinic-art";
import { SlotGrid } from "@/components/slot-grid";
import { useToast } from "@/components/toast-provider";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";

function BookWizardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const clinicToday = React.useMemo(() => getClinicTodayString(), []);
  const maxDate = React.useMemo(() => addDaysToClinicDate(clinicToday, 30), [clinicToday]);
  const showTzNote = React.useMemo(() => isBrowserDifferentFromClinicTz(), []);

  const serviceId = searchParams.get("service") ?? "";
  const dentistId = searchParams.get("dentist") ?? "";
  const dateParam = searchParams.get("date") ?? clinicToday;
  const stepParam = Number(searchParams.get("step") ?? "1");
  const step = stepParam === 2 || stepParam === 3 ? stepParam : 1;
  const [reviewOpen, setReviewOpen] = React.useState(false);
  const visualStep = reviewOpen ? 4 : step;

  const [selectedSlot, setSelectedSlot] = React.useState<AvailabilitySlotDto | null>(null);
  const [notes, setNotes] = React.useState("");
  const [conflictMessage, setConflictMessage] = React.useState<string | null>(null);
  const [modalError, setModalError] = React.useState<string | null>(null);
  const [idempotencyKey, setIdempotencyKey] = React.useState<string>("");

  const updateParams = React.useCallback(
    (patch: Record<string, string | null>) => {
      const next = new URLSearchParams(searchParams.toString());
      for (const [k, v] of Object.entries(patch)) {
        if (v === null || v === "") next.delete(k);
        else next.set(k, v);
      }
      router.replace(`/book?${next.toString()}`);
    },
    [router, searchParams]
  );

  const servicesQuery = useQuery({
    queryKey: ["services"],
    queryFn: () => apiFetch<ServiceDto[]>("/api/v1/services"),
  });

  const dentistsQuery = useQuery({
    queryKey: ["dentists"],
    queryFn: () => apiFetch<DentistDto[]>("/api/v1/dentists"),
  });

  const selectedService = servicesQuery.data?.find((s) => s.id === serviceId);
  const selectedDentist = dentistsQuery.data?.find((d) => d.id === dentistId);

  const availabilityQuery = useQuery({
    queryKey: ["availability", dentistId, serviceId, dateParam, null],
    queryFn: () =>
      apiFetch<AvailabilityResponseDto>(
        `/api/v1/availability?dentistId=${encodeURIComponent(dentistId)}&serviceId=${encodeURIComponent(serviceId)}&date=${encodeURIComponent(dateParam)}`
      ),
    enabled: Boolean(dentistId && serviceId && dateParam && step === 3),
  });

  const bookMutation = useMutation({
    mutationFn: () => {
      if (!selectedSlot) throw new Error("No slot selected");
      return apiFetch<AppointmentDto>("/api/v1/appointments", {
        method: "POST",
        headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined,
        body: JSON.stringify({
          dentistId,
          serviceId,
          startsAt: selectedSlot.startsAt,
          notes: notes.trim() || undefined,
        }),
      });
    },
    onSuccess: (created) => {
      setReviewOpen(false);
      queryClient.invalidateQueries({ queryKey: ["appointments"] });
      queryClient.invalidateQueries({ queryKey: ["availability"] });
      toast("Appointment requested. Pending clinic confirmation.", "success");
      router.push(`/book/confirmed/${created.id}`);
    },
    onError: (err) => {
      if (err instanceof ApiClientError) {
        if (
          err.code === "SLOT_CONFLICT" ||
          err.code === "BUFFER_CONFLICT" ||
          err.code === "TIME_BLOCK_CONFLICT"
        ) {
          setReviewOpen(false);
          setSelectedSlot(null);
          setConflictMessage(
            "That time slot was just taken or blocked. We've refreshed available slots — please pick another."
          );
          availabilityQuery.refetch();
          return;
        }
        setModalError(err.message);
        return;
      }
      setModalError("Could not submit booking. Please try again.");
    },
  });

  const openReviewModal = () => {
    setModalError(null);
    setIdempotencyKey(crypto.randomUUID());
    setReviewOpen(true);
  };

  const selectedDayOfWeek = getDayOfWeekForClinicDate(dateParam);
  const dentistWorksSelectedDay =
    !selectedDentist ||
    selectedDentist.workingHours.some((wh) => wh.dayOfWeek === selectedDayOfWeek);

  return (
    <AppShell requiredRole="PATIENT">
      <div className="space-y-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-display text-[28px] font-medium tracking-[-0.02em] sm:text-[34px]">
              Book an appointment
            </h1>
            <p className="mt-2 max-w-[65ch] text-sm leading-[1.6] text-muted-foreground">
              Select your treatment, dentist, and preferred Manila time slot.
            </p>
          </div>
          <ol className="flex max-w-full flex-wrap items-center gap-1.5 text-xs font-medium" aria-label="Booking progress">
            {[
              { n: 1, label: "Service" },
              { n: 2, label: "Dentist" },
              { n: 3, label: "Date & time" },
              { n: 4, label: "Confirm" },
            ].map((item) => (
              <li key={item.n}>
                <button
                  type="button"
                  disabled={item.n > visualStep || item.n === 4}
                  onClick={() => {
                    if (item.n < step) updateParams({ step: String(item.n) });
                  }}
                  className={cn(
                    "flex min-h-[40px] items-center gap-1 rounded-full px-2 py-1 sm:gap-1.5 sm:px-3",
                    visualStep === item.n
                      ? "border border-primary bg-primary text-primary-foreground"
                      : visualStep > item.n
                      ? "border-transparent bg-accent text-accent-foreground"
                      : "bg-white text-muted-foreground shadow-[0_2px_12px_rgba(15,23,42,0.04)]"
                  )}
                >
                  {visualStep > item.n ? <Check className="h-3.5 w-3.5" /> : <span>{item.n}</span>}
                  <span>{item.label}</span>
                </button>
              </li>
            ))}
          </ol>
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            {/* Step 1: Service Picker */}
            {step === 1 && (
              <Card className="bg-transparent shadow-none">
                <CardHeader>
                  <CardTitle>Choose a service</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {servicesQuery.isLoading ? (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {[1, 2, 3, 4].map((n) => (
                        <div key={n} className="rounded-2xl bg-[#F3F5F4] p-4">
                          <Skeleton className="h-5 w-2/3" />
                          <Skeleton className="mt-2 h-4 w-16" />
                          <Skeleton className="mt-2 h-4 w-full" />
                        </div>
                      ))}
                    </div>
                  ) : servicesQuery.isError ? (
                    <Alert variant="destructive" className="space-y-2">
                      <p>Could not load services. Please try again.</p>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => servicesQuery.refetch()}
                      >
                        <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                        Try again
                      </Button>
                    </Alert>
                  ) : !servicesQuery.data?.length ? (
                    <p className="text-sm text-muted-foreground">
                      No services are available right now. Please contact the clinic.
                    </p>
                  ) : (
                    <div
                      role="radiogroup"
                      aria-label="Dental services"
                      className="grid gap-3 sm:grid-cols-2"
                    >
                      {servicesQuery.data.map((svc) => {
                        const selected = svc.id === serviceId;
                        return (
                          <button
                            key={svc.id}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            onClick={() => {
                              setSelectedSlot(null);
                              updateParams({ service: svc.id });
                            }}
                            onDoubleClick={() => {
                              setSelectedSlot(null);
                              updateParams({ service: svc.id, step: "2" });
                            }}
                            className={cn(
                              "rounded-2xl bg-white p-4 text-left shadow-[0_2px_12px_rgba(15,23,42,0.04)] transition-all duration-150 hover:-translate-y-0.5 hover:shadow-[0_8px_24px_rgba(15,23,42,0.07)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5C54]",
                              selected
                                ? "bg-[#F0F7F6] ring-2 ring-[#0F5C54]"
                                : "bg-white"
                            )}
                          >
                            <p className="font-semibold text-foreground">{svc.name}</p>
                            <p className="mt-1 text-xs font-medium text-primary">
                              {svc.durationMin} min
                            </p>
                            {svc.description && (
                              <p className="mt-1.5 line-clamp-2 text-xs text-muted-foreground">
                                {svc.description}
                              </p>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="flex justify-end pt-2">
                    <Button
                      type="button"
                      disabled={!serviceId}
                      onClick={() => updateParams({ step: "2" })}
                    >
                      Continue
                      <ArrowRight className="ml-1.5 h-4 w-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Step 2: Dentist Picker (explicit dentistId required; no "Any available" in v1) */}
            {step === 2 && (
              <Card className="bg-transparent shadow-none">
                <CardHeader>
                  <CardTitle>Choose your dentist</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {dentistsQuery.isLoading ? (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {[1, 2].map((n) => (
                        <div key={n} className="rounded-2xl bg-[#F3F5F4] p-4">
                          <Skeleton className="h-5 w-1/2" />
                          <Skeleton className="mt-2 h-4 w-2/3" />
                        </div>
                      ))}
                    </div>
                  ) : dentistsQuery.isError ? (
                    <Alert variant="destructive" className="space-y-2">
                      <p>Could not load dentists. Please try again.</p>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => dentistsQuery.refetch()}
                      >
                        <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                        Try again
                      </Button>
                    </Alert>
                  ) : !dentistsQuery.data?.length ? (
                    <p className="text-sm text-muted-foreground">
                      No dentists are available for booking right now.
                    </p>
                  ) : (
                    <div
                      role="radiogroup"
                      aria-label="Dentists"
                      className="grid gap-3 sm:grid-cols-2"
                    >
                      {dentistsQuery.data.map((doc) => {
                        const selected = doc.id === dentistId;
                        return (
                          <button
                            key={doc.id}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            onClick={() => {
                              setSelectedSlot(null);
                              updateParams({ dentist: doc.id });
                            }}
                            onDoubleClick={() => {
                              setSelectedSlot(null);
                              updateParams({ dentist: doc.id, step: "3" });
                            }}
                            className={cn(
                              "rounded-2xl bg-white p-4 text-left shadow-[0_2px_12px_rgba(15,23,42,0.04)] transition-all duration-150 hover:-translate-y-0.5 hover:shadow-[0_8px_24px_rgba(15,23,42,0.07)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5C54]",
                              selected
                                ? "bg-[#F0F7F6] ring-2 ring-[#0F5C54]"
                                : "bg-white"
                            )}
                          >
                            <div className="flex items-center gap-3">
                              <DentistAvatar name={doc.displayName} className="h-14 w-14 rounded-2xl" />
                              <p className="font-semibold text-foreground">{doc.displayName}</p>
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                              {doc.specialty || "General Dentistry"}
                            </p>
                            <p className="mt-2 text-xs text-muted-foreground">
                              Mon–Sat · 9:00 AM – 6:00 PM
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => updateParams({ step: "1" })}
                    >
                      <ArrowLeft className="mr-1.5 h-4 w-4" />
                      Back
                    </Button>
                    <Button
                      type="button"
                      disabled={!dentistId}
                      onClick={() => updateParams({ step: "3" })}
                    >
                      Continue
                      <ArrowRight className="ml-1.5 h-4 w-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Step 3: Date & 15-min Slot Grid */}
            {step === 3 && (
              <Card>
                <CardHeader>
                  <CardTitle>Choose a date &amp; time</CardTitle>
                  {showTzNote && (
                    <p className="text-xs text-muted-foreground">
                      Times are shown in clinic time (Asia/Manila, UTC+8).
                    </p>
                  )}
                </CardHeader>
                <CardContent className="space-y-5">
                  <div className="max-w-xs space-y-1.5">
                    <Label htmlFor="booking-date">Clinic date (up to 30 days ahead)</Label>
                    <Input
                      id="booking-date"
                      type="date"
                      min={clinicToday}
                      max={maxDate}
                      value={dateParam}
                      onChange={(e) => {
                        setSelectedSlot(null);
                        setConflictMessage(null);
                        updateParams({ date: e.target.value || clinicToday });
                      }}
                    />
                    {!dentistWorksSelectedDay && (
                      <p className="text-xs text-amber-800">
                        {selectedDentist?.displayName} is closed on this day. Please pick another date.
                      </p>
                    )}
                  </div>

                  <SlotGrid
                    slots={availabilityQuery.data?.slots ?? []}
                    selectedStartsAt={selectedSlot?.startsAt ?? null}
                    onSelect={(slot) => {
                      setConflictMessage(null);
                      setSelectedSlot(slot);
                    }}
                    isLoading={availabilityQuery.isLoading}
                    isError={availabilityQuery.isError}
                    errorMessage={
                      availabilityQuery.error instanceof ApiClientError
                        ? availabilityQuery.error.message
                        : undefined
                    }
                    onRetry={() => availabilityQuery.refetch()}
                    conflictMessage={conflictMessage}
                    dateLabel={formatClinicDateLong(dateParam)}
                  />

                  <div className="flex items-center justify-between pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => updateParams({ step: "2" })}
                    >
                      <ArrowLeft className="mr-1.5 h-4 w-4" />
                      Back
                    </Button>
                    <Button
                      type="button"
                      disabled={!selectedSlot}
                      onClick={openReviewModal}
                    >
                      Review & confirm
                      <ArrowRight className="ml-1.5 h-4 w-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>

          {/* Sticky Booking Summary */}
          <aside className="lg:col-span-1">
            <Card className="sticky top-20">
              <CardHeader>
                <CardTitle className="text-base">Your booking</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Service</span>
                  <span className="font-medium text-right">
                    {selectedService
                      ? `${selectedService.name} (${selectedService.durationMin} min)`
                      : "—"}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Dentist</span>
                  <span className="font-medium text-right">
                    {selectedDentist?.displayName ?? "—"}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Date</span>
                  <span className="font-medium text-right">
                    {step === 3 ? formatClinicDateLong(dateParam) : "—"}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-muted-foreground">Time</span>
                  <span className="font-medium tabular-nums text-right">
                    {selectedSlot
                      ? `${formatLocalHHmmTo12h(selectedSlot.localStart)} – ${formatLocalHHmmTo12h(selectedSlot.localEnd)}`
                      : "—"}
                  </span>
                </div>
              </CardContent>
            </Card>
          </aside>
        </div>
      </div>

      {/* Step 4: Review & Confirm Modal */}
      <Dialog
        open={reviewOpen}
        onClose={() => !bookMutation.isPending && setReviewOpen(false)}
        title="Review your appointment"
        description="New bookings start as Pending until confirmed by your dentist."
      >
        <div className="space-y-4">
          {modalError && <Alert variant="destructive">{modalError}</Alert>}

          <div className="rounded-lg border bg-muted/40 p-4 text-sm space-y-1.5">
            <p className="font-semibold text-foreground">{selectedService?.name}</p>
            <p className="text-muted-foreground">
              {selectedDentist?.displayName} · {selectedService?.durationMin} min
            </p>
            <p className="font-medium tabular-nums text-foreground">
              {formatClinicDateLong(dateParam)} ·{" "}
              {selectedSlot
                ? `${formatLocalHHmmTo12h(selectedSlot.localStart)} – ${formatLocalHHmmTo12h(selectedSlot.localEnd)}`
                : ""}{" "}
              (Asia/Manila)
            </p>
          </div>

          <Alert variant="info">
            Free to cancel or reschedule up to 12 hours before your appointment (max 2 reschedules).
          </Alert>

          <div className="space-y-1.5">
            <Label htmlFor="booking-notes">Notes for your dentist (optional)</Label>
            <Textarea
              id="booking-notes"
              maxLength={500}
              value={notes}
              disabled={bookMutation.isPending}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., First visit, tooth sensitivity on upper left…"
            />
            <p className="text-right text-xs text-muted-foreground">{notes.length} / 500</p>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={bookMutation.isPending}
              onClick={() => setReviewOpen(false)}
            >
              Back
            </Button>
            <Button
              type="button"
              disabled={bookMutation.isPending}
              onClick={() => {
                setModalError(null);
                bookMutation.mutate();
              }}
            >
              {bookMutation.isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Requesting…
                </>
              ) : (
                "Confirm booking"
              )}
            </Button>
          </div>
        </div>
      </Dialog>
    </AppShell>
  );
}

export default function PatientBookPage() {
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-background">
          <p className="text-sm text-muted-foreground">Loading booking wizard…</p>
        </div>
      }
    >
      <BookWizardContent />
    </React.Suspense>
  );
}
