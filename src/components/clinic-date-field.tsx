"use client";

import { formatClinicDateLong } from "@/lib/clinic-time";
import { cn } from "@/lib/utils";

export function ClinicDateField({
  value,
  onChange,
  label,
  className,
}: {
  value: string;
  onChange: (next: string) => void;
  label: string;
  className?: string;
}) {
  return (
    <label
      className={cn(
        "relative inline-flex h-9 cursor-pointer items-center rounded-md border border-input bg-white px-3 text-sm font-medium tabular-nums text-foreground",
        className
      )}
    >
      <span>{formatClinicDateLong(value)}</span>
      <input
        type="date"
        aria-label={label}
        value={value}
        onChange={(event) => event.target.value && onChange(event.target.value)}
        className="absolute inset-0 cursor-pointer opacity-0"
      />
    </label>
  );
}
