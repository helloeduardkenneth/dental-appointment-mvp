"use client";

import * as React from "react";
import { RefreshCw } from "lucide-react";
import type { AvailabilitySlotDto, UnavailableReason } from "@dental/contracts";
import { formatLocalHHmmTo12h } from "@/lib/clinic-time";
import { cn } from "@/lib/utils";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

const REASON_LABELS: Record<UnavailableReason, string> = {
  BOOKED: "Already booked",
  BUFFER: "Unavailable (buffer)",
  TIME_BLOCK: "Clinic / dentist block",
  PAST: "Inside 60-min lead time or past",
  OUTSIDE_HOURS: "Outside 30-day horizon / hours",
};

interface SlotGridProps {
  slots: AvailabilitySlotDto[];
  selectedStartsAt: string | null;
  currentStartsAt?: string | null;
  onSelect: (slot: AvailabilitySlotDto) => void;
  isLoading: boolean;
  isError: boolean;
  errorMessage?: string;
  onRetry: () => void;
  conflictMessage?: string | null;
  dateLabel: string;
}

export function SlotGrid({
  slots,
  selectedStartsAt,
  currentStartsAt,
  onSelect,
  isLoading,
  isError,
  errorMessage,
  onRetry,
  conflictMessage,
  dateLabel,
}: SlotGridProps) {
  if (isLoading) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading available time slots">
        {[1, 2, 3].map((row) => (
          <div key={row} className="space-y-2">
            <Skeleton className="h-4 w-16" />
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {[1, 2, 3, 4].map((col) => (
                <Skeleton key={col} className="h-11 rounded-lg" />
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (isError) {
    return (
      <Alert variant="destructive" className="space-y-3">
        <p>{errorMessage || "Could not load available times. Please try again."}</p>
        <Button type="button" variant="outline" size="sm" onClick={onRetry}>
          <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
          Try again
        </Button>
      </Alert>
    );
  }

  const availableCount = slots.filter((s) => s.available).length;

  const grouped = new Map<string, AvailabilitySlotDto[]>();
  for (const slot of slots) {
    const hour = Number(slot.localStart.slice(0, 2));
    const period = hour < 12 ? "Morning" : hour < 17 ? "Afternoon" : "Evening";
    const list = grouped.get(period) ?? [];
    list.push(slot);
    grouped.set(period, list);
  }

  return (
    <div className="space-y-4">
      {conflictMessage && (
        <Alert variant="warning" className="space-y-2">
          <p className="font-medium">{conflictMessage}</p>
          <Button type="button" variant="outline" size="sm" onClick={onRetry}>
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
            Refresh available slots
          </Button>
        </Alert>
      )}

      {slots.length === 0 || availableCount === 0 ? (
        <div className="rounded-lg border border-dashed bg-muted/30 p-6 text-center">
          <p className="text-sm font-medium text-foreground">
            No available times on {dateLabel}.
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Try choosing another date (clinic hours are Mon–Sat, 9:00 AM – 6:00 PM Asia/Manila).
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {Array.from(grouped.entries()).map(([period, hourSlots]) => {
            const openCount = hourSlots.filter((slot) => slot.available).length;
            return (
              <div key={period} className="space-y-1.5">
                <p className="text-[13px] font-medium text-muted-foreground">
                  {period} · <span className="tabular-nums">{openCount} open</span>
                </p>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {hourSlots.map((slot) => {
                    const isCurrent =
                      Boolean(currentStartsAt) && slot.startsAt === currentStartsAt;
                    const isSelected = selectedStartsAt === slot.startsAt;
                    const disabled = !slot.available || isCurrent;
                    const reasonText = isCurrent
                      ? "Current appointment time"
                      : slot.unavailableReason
                      ? REASON_LABELS[slot.unavailableReason]
                      : undefined;

                    return (
                      <button
                        key={slot.startsAt}
                        type="button"
                        disabled={disabled}
                        title={reasonText}
                        aria-pressed={isSelected}
                        onClick={() => onSelect(slot)}
                        className={cn(
                          "flex min-h-[44px] flex-col items-center justify-center rounded-lg border px-2 py-1.5 text-sm font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          isSelected
                            ? "border-primary bg-primary text-primary-foreground"
                            : disabled
                            ? "cursor-not-allowed border-border/60 bg-muted/70 text-muted-foreground/60 line-through"
                            : "border-border bg-card text-foreground hover:border-primary hover:bg-accent/60"
                        )}
                      >
                        <span>{formatLocalHHmmTo12h(slot.localStart)}</span>
                        {isCurrent && (
                          <span className="text-[10px] font-normal no-underline">
                            Current
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
