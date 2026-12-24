"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import type {
  AppointmentDto,
  TimeBlockDto,
  TimeBlockType,
} from "@dental/contracts";
import { ApiClientError, apiFetch } from "@/lib/api-client";
import {
  clinicDateAndTimeToUtcIso,
  formatClinicDateIso,
  formatClinicTime12h,
  formatLocalHHmmTo12h,
  generate15MinTimeOptions,
} from "@/lib/clinic-time";
import { getTimeBlockTypeLabel, StatusBadge } from "@/components/status-badge";
import { useToast } from "@/components/toast-provider";
import { Alert } from "@/components/ui/alert";
import { ClinicDateField } from "@/components/clinic-date-field";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const TIME_OPTIONS = [
  ...generate15MinTimeOptions().filter((t) => t >= "08:00" && t <= "18:00"),
  ...generate15MinTimeOptions().filter((t) => t < "08:00" || t > "18:00"),
];

const BLOCK_TYPES: Array<{ value: TimeBlockType; label: string }> = [
  { value: "BREAK", label: "Break" },
  { value: "CHAIR_MAINTENANCE", label: "Chair maintenance" },
  { value: "HOLIDAY", label: "Holiday" },
  { value: "OTHER", label: "Other" },
];

function extractHHmmInClinicTz(iso: string): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Manila",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date(iso));
  const h = parts.find((p) => p.type === "hour")?.value ?? "12";
  const m = parts.find((p) => p.type === "minute")?.value ?? "00";
  return `${h === "24" ? "00" : h}:${m}`;
}

interface TimeBlockFormDialogProps {
  open: boolean;
  onClose: () => void;
  defaultDate: string;
  defaultStartTime?: string;
  defaultEndTime?: string;
  editingBlock?: TimeBlockDto | null;
  knownAppointments?: AppointmentDto[];
}

export function TimeBlockFormDialog({
  open,
  onClose,
  defaultDate,
  defaultStartTime = "12:00",
  defaultEndTime = "13:00",
  editingBlock,
  knownAppointments = [],
}: TimeBlockFormDialogProps) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [date, setDate] = React.useState(defaultDate);
  const [startTime, setStartTime] = React.useState("12:00");
  const [endTime, setEndTime] = React.useState("13:00");
  const [type, setType] = React.useState<TimeBlockType>("BREAK");
  const [reason, setReason] = React.useState("");
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [conflictIds, setConflictIds] = React.useState<string[]>([]);

  React.useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setConflictIds([]);
    if (editingBlock) {
      setDate(formatClinicDateIso(editingBlock.startsAt));
      setStartTime(extractHHmmInClinicTz(editingBlock.startsAt));
      setEndTime(extractHHmmInClinicTz(editingBlock.endsAt));
      setType(editingBlock.type);
      setReason(editingBlock.reason ?? "");
    } else {
      setDate(defaultDate);
      setStartTime(defaultStartTime);
      setEndTime(defaultEndTime);
      setType("BREAK");
      setReason("");
    }
  }, [open, editingBlock, defaultDate, defaultStartTime, defaultEndTime]);

  const mutation = useMutation({
    mutationFn: () => {
      const startsAt = clinicDateAndTimeToUtcIso(date, startTime);
      const endsAt = clinicDateAndTimeToUtcIso(date, endTime);
      if (editingBlock) {
        return apiFetch<TimeBlockDto>(
          `/api/v1/time-blocks/${encodeURIComponent(editingBlock.id)}`,
          {
            method: "PATCH",
            body: JSON.stringify({
              startsAt,
              endsAt,
              type,
              reason: reason.trim() || null,
            }),
          }
        );
      }
      return apiFetch<TimeBlockDto>("/api/v1/time-blocks", {
        method: "POST",
        body: JSON.stringify({
          startsAt,
          endsAt,
          type,
          reason: reason.trim() || undefined,
        }),
      });
    },
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ["time-blocks"] });
      queryClient.invalidateQueries({ queryKey: ["availability"] });
      queryClient.invalidateQueries({ queryKey: ["appointments"] });
      toast(
        `Time blocked: ${getTimeBlockTypeLabel(saved.type)}, ${formatClinicTime12h(saved.startsAt)} – ${formatClinicTime12h(saved.endsAt)}.`,
        "success"
      );
      onClose();
    },
    onError: (err) => {
      if (err instanceof ApiClientError) {
        if (err.code === "TIME_BLOCK_CONFLICT") {
          const ids = Array.isArray(err.details?.conflictingAppointmentIds)
            ? (err.details.conflictingAppointmentIds as string[])
            : [];
          setConflictIds(ids);
          setErrorMsg(
            `This time overlaps ${ids.length || "one or more"} active appointment(s). Move or cancel them first, then try again.`
          );
          return;
        }
        setErrorMsg(err.message);
        return;
      }
      setErrorMsg("Could not save time block. Please try again.");
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setConflictIds([]);
    if (endTime <= startTime) {
      setErrorMsg("End time must be after start time.");
      return;
    }
    mutation.mutate();
  };

  return (
    <Dialog
      open={open}
      onClose={() => !mutation.isPending && onClose()}
      title={editingBlock ? "Edit time block" : "Block time"}
      description="All times are in clinic time (Asia/Manila). Patients cannot book during blocked intervals."
    >
      <form onSubmit={handleSubmit} aria-busy={mutation.isPending} className="space-y-4">
        {errorMsg && (
          <Alert variant="destructive" className="space-y-2">
            <p className="font-medium">{errorMsg}</p>
            {conflictIds.length > 0 && (
              <ul className="space-y-1.5 pt-1">
                {conflictIds.map((id) => {
                  const appt = knownAppointments.find((a) => a.id === id);
                  return (
                    <li
                      key={id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded bg-white/80 px-2.5 py-1.5 text-xs text-slate-900"
                    >
                      {appt ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold tabular-nums">
                            {formatClinicTime12h(appt.startsAt)} – {formatClinicTime12h(appt.endsAt)}
                          </span>
                          <span>{appt.patientName}</span>
                          <StatusBadge status={appt.status} />
                        </div>
                      ) : (
                        <span className="font-mono text-[11px]">Appointment {id}</span>
                      )}
                      <Link
                        href={`/dentist?date=${encodeURIComponent(appt ? formatClinicDateIso(appt.startsAt) : date)}&focus=${encodeURIComponent(id)}`}
                        onClick={onClose}
                        className="font-medium text-primary hover:underline"
                      >
                        View on board →
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Alert>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="tb-date">Date (Asia/Manila)</Label>
            <ClinicDateField
              label="Date (Asia/Manila)"
              value={date}
              onChange={setDate}
              className="h-10 w-full"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="tb-type">Block type</Label>
            <select
              id="tb-type"
              value={type}
              disabled={mutation.isPending}
              onChange={(e) => setType(e.target.value as TimeBlockType)}
              className="flex min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5C54] focus-visible:ring-offset-2"
            >
              {BLOCK_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="tb-start">Start time</Label>
            <select
              id="tb-start"
              value={startTime}
              disabled={mutation.isPending}
              onChange={(e) => setStartTime(e.target.value)}
              className="flex min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5C54] focus-visible:ring-offset-2"
            >
              {TIME_OPTIONS.map((t) => (
                <option key={t} value={t}>
                  {formatLocalHHmmTo12h(t)}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="tb-end">End time</Label>
            <select
              id="tb-end"
              value={endTime}
              disabled={mutation.isPending}
              onChange={(e) => setEndTime(e.target.value)}
              className="flex min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5C54] focus-visible:ring-offset-2"
            >
              {TIME_OPTIONS.map((t) => (
                <option key={t} value={t}>
                  {formatLocalHHmmTo12h(t)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="tb-reason">Reason (optional)</Label>
          <Textarea
            id="tb-reason"
            maxLength={300}
            value={reason}
            disabled={mutation.isPending}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g., Lunch break, chair sterilization, holiday closure…"
          />
          <p className="text-right text-xs text-muted-foreground">{reason.length} / 300</p>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="outline"
            disabled={mutation.isPending}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Saving…
              </>
            ) : editingBlock ? (
              "Save changes"
            ) : (
              "Block time"
            )}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
