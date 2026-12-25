"use client";

import { Calendar, ChevronLeft, ChevronRight } from "lucide-react";
import { addDaysToClinicDate, formatClinicDateLong } from "@/lib/clinic-time";
import { cn } from "@/lib/utils";

export function StaffDateBar({
  date,
  today,
  onChange,
  label,
}: {
  date: string;
  today: string;
  onChange: (next: string) => void;
  label: string;
}) {
  const isToday = date === today;

  return (
    <div className="flex w-full flex-col gap-1 rounded-2xl bg-white p-1.5 shadow-[0_2px_12px_rgba(15,23,42,0.04)] sm:inline-flex sm:w-auto sm:flex-row sm:items-center">
      <div className="flex w-full items-center justify-between gap-1 sm:w-auto">
        <button
          type="button"
          aria-label="Previous day"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-700 hover:bg-[#F3F5F4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5C54] focus-visible:ring-offset-2"
          onClick={() => onChange(addDaysToClinicDate(date, -1))}
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </button>

        <label className="relative inline-flex h-11 min-w-0 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl px-2 text-sm font-semibold text-slate-900 hover:bg-[#F3F5F4] focus-within:ring-2 focus-within:ring-[#0F5C54] focus-within:ring-offset-2 sm:flex-none sm:px-3">
          <Calendar className="hidden h-4 w-4 shrink-0 text-[#0F5C54] sm:block" aria-hidden="true" />
          <span className="whitespace-nowrap tabular-nums">{formatClinicDateLong(date)}</span>
          <input
            type="date"
            aria-label={label}
            value={date}
            onChange={(event) => event.target.value && onChange(event.target.value)}
            className="absolute inset-0 cursor-pointer opacity-0"
          />
        </label>

        <button
          type="button"
          aria-label="Next day"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-700 hover:bg-[#F3F5F4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5C54] focus-visible:ring-offset-2"
          onClick={() => onChange(addDaysToClinicDate(date, 1))}
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <button
        type="button"
        className={cn(
          "inline-flex h-11 w-full items-center justify-center rounded-lg px-3 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5C54] focus-visible:ring-offset-2 sm:w-auto",
          isToday
            ? "bg-[#EAF4F2] text-[#0F5C54]"
            : "bg-[#EAF4F2] text-[#0F5C54] hover:bg-[#dceeea]"
        )}
        onClick={() => onChange(today)}
      >
        Today
      </button>
    </div>
  );
}
