"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Loader2, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import type { AppointmentDto, TimeBlockDto } from "@dental/contracts";
import { apiFetch } from "@/lib/api-client";
import {
  addDaysToClinicDate,
  clinicDateAndTimeToUtcIso,
  formatClinicDateLong,
  formatClinicTime12h,
  getClinicTodayString,
} from "@/lib/clinic-time";
import { AppShell } from "@/components/app-shell";
import { EmptyStateMark } from "@/components/clinic-art";
import { getTimeBlockTypeLabel, TimeBlockBadge } from "@/components/status-badge";
import { TimeBlockFormDialog } from "@/components/time-block-form-dialog";
import { useToast } from "@/components/toast-provider";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";

function TimeBlocksContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const clinicToday = React.useMemo(() => getClinicTodayString(), []);
  const rawDate = searchParams.get("date");
  const date = rawDate && /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : clinicToday;

  const [formOpen, setFormOpen] = React.useState(false);
  const [editingBlock, setEditingBlock] = React.useState<TimeBlockDto | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<TimeBlockDto | null>(null);

  const setDate = (nextDate: string) => {
    router.replace(`/dentist/time-blocks?date=${encodeURIComponent(nextDate)}`);
  };

  const presetMutation = useMutation({
    mutationFn: (preset: { start: string; end: string; reason: string }) =>
      apiFetch<TimeBlockDto>("/api/v1/time-blocks", {
        method: "POST",
        body: JSON.stringify({
          startsAt: clinicDateAndTimeToUtcIso(date, preset.start),
          endsAt: clinicDateAndTimeToUtcIso(date, preset.end),
          type: "BREAK",
          reason: preset.reason,
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["time-blocks"] });
      queryClient.invalidateQueries({ queryKey: ["availability"] });
      toast("Time block saved.", "success");
    },
    onError: () => toast("Could not save that time block.", "error"),
  });

  const blocksQuery = useQuery({
    queryKey: ["time-blocks", date],
    queryFn: () =>
      apiFetch<TimeBlockDto[]>(
        `/api/v1/time-blocks?date=${encodeURIComponent(date)}`
      ),
  });

  // Load same-day appointments so TIME_BLOCK_CONFLICT displays patient & time context
  const appointmentsQuery = useQuery({
    queryKey: ["appointments", "dentist", date],
    queryFn: () =>
      apiFetch<AppointmentDto[]>(
        `/api/v1/appointments?date=${encodeURIComponent(date)}`
      ),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch<void>(`/api/v1/time-blocks/${encodeURIComponent(id)}`, {
        method: "DELETE",
      }),
    onSuccess: () => {
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ["time-blocks"] });
      queryClient.invalidateQueries({ queryKey: ["availability"] });
      toast("Time block deleted.", "success");
    },
    onError: () => {
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ["time-blocks"] });
      toast("This time block no longer exists.", "error");
    },
  });

  return (
    <AppShell requiredRole="DENTIST">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-[28px] font-medium tracking-[-0.02em] sm:text-[34px]">
              Time Blocks
            </h1>
            <p className="text-sm text-muted-foreground">
              Block breaks, chair maintenance, or holidays on {formatClinicDateLong(date)}.
            </p>
          </div>
          <div className="flex max-w-full flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" aria-label="Previous day" onClick={() => setDate(addDaysToClinicDate(date, -1))}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className={date === clinicToday ? "border-[#0F5C54]/30 bg-[#E7F3F1] text-[#0F5C54]" : undefined}
              onClick={() => setDate(clinicToday)}
            >
              Today
            </Button>
            <Button type="button" variant="outline" size="sm" aria-label="Next day" onClick={() => setDate(addDaysToClinicDate(date, 1))}>
              <ChevronRight className="h-4 w-4" />
            </Button>
            <Input
              type="date"
              aria-label="Filter time blocks by date"
              value={date}
              onChange={(e) => e.target.value && setDate(e.target.value)}
              className="h-10 w-auto"
            />
            <Button
              type="button"
              onClick={() => {
                setEditingBlock(null);
                setFormOpen(true);
              }}
            >
              <Plus className="mr-1.5 h-4 w-4" />
              Block time
            </Button>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,32fr)_minmax(0,68fr)]">
          <Card>
            <CardContent className="space-y-3 p-5 pt-5 sm:pt-5">
              <h2 className="text-sm font-semibold">Quick blocks</h2>
              {[
                { label: "Lunch 12–1 PM", start: "12:00", end: "13:00", reason: "Lunch" },
                { label: "Morning", start: "09:00", end: "12:00", reason: "Morning block" },
                { label: "Afternoon", start: "13:00", end: "18:00", reason: "Afternoon block" },
                { label: "Full Day", start: "09:00", end: "18:00", reason: "Full day" },
              ].map((preset) => (
                <Button
                  key={preset.label}
                  type="button"
                  variant="outline"
                  className="w-full justify-start"
                  disabled={presetMutation.isPending}
                  onClick={() => presetMutation.mutate(preset)}
                >
                  {preset.label}
                </Button>
              ))}
            </CardContent>
          </Card>
          <div>
        {blocksQuery.isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((n) => (
              <Card key={n}>
                <CardContent className="p-4">
                  <Skeleton className="h-5 w-48" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : blocksQuery.isError ? (
          <Alert variant="destructive" className="space-y-2">
            <p>Could not load time blocks. Please try again.</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => blocksQuery.refetch()}
            >
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
              Try again
            </Button>
          </Alert>
        ) : !blocksQuery.data?.length ? (
          <Card>
            <CardContent className="px-5 pb-10 pt-10 text-center sm:px-6 sm:pt-10">
              <EmptyStateMark kind="blocks" />
              <p className="mt-3 text-sm font-medium text-foreground">
                No time blocks on {formatClinicDateLong(date)}.
              </p>
              <Button
                type="button"
                variant="outline"
                className="mt-4"
                onClick={() => {
                  setEditingBlock(null);
                  setFormOpen(true);
                }}
              >
                <Plus className="mr-1.5 h-4 w-4" />
                Block time
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {blocksQuery.data.map((block) => {
              const isClinicWide = block.dentistId === null;
              return (
                <Card key={block.id}>
                  <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-base font-bold tabular-nums text-foreground">
                          {formatClinicTime12h(block.startsAt)} –{" "}
                          {formatClinicTime12h(block.endsAt)}
                        </span>
                        <TimeBlockBadge type={block.type} />
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {block.reason || (isClinicWide ? "Clinic-wide holiday" : "No reason provided")}
                      </p>
                    </div>

                    {!isClinicWide && (
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setEditingBlock(block);
                            setFormOpen(true);
                          }}
                        >
                          <Pencil className="mr-1.5 h-3.5 w-3.5" />
                          Edit
                        </Button>
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          onClick={() => setDeleteTarget(block)}
                        >
                          <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                          Delete
                        </Button>
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
          </div>
        </div>
      </div>

      <TimeBlockFormDialog
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditingBlock(null);
        }}
        defaultDate={date}
        editingBlock={editingBlock}
        knownAppointments={appointmentsQuery.data ?? []}
      />

      <Dialog
        open={Boolean(deleteTarget)}
        onClose={() => !deleteMutation.isPending && setDeleteTarget(null)}
        title="Delete this time block?"
      >
        {deleteTarget && (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              {getTimeBlockTypeLabel(deleteTarget.type)} · {formatClinicDateLong(deleteTarget.startsAt)} ·{" "}
              {formatClinicTime12h(deleteTarget.startsAt)} –{" "}
              {formatClinicTime12h(deleteTarget.endsAt)}
            </p>
            <p className="text-sm text-muted-foreground">
              Patients will be able to book this time again.
            </p>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                autoFocus
                disabled={deleteMutation.isPending}
                onClick={() => setDeleteTarget(null)}
              >
                Keep block
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={deleteMutation.isPending}
                onClick={() => deleteMutation.mutate(deleteTarget.id)}
              >
                {deleteMutation.isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Deleting…
                  </>
                ) : (
                  "Delete block"
                )}
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </AppShell>
  );
}

export default function DentistTimeBlocksPage() {
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-background">
          <p className="text-sm text-muted-foreground">Loading time blocks…</p>
        </div>
      }
    >
      <TimeBlocksContent />
    </React.Suspense>
  );
}
