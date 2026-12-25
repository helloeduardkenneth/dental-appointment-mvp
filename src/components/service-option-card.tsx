"use client";

import { Sparkles } from "lucide-react";
import { OptionRadio } from "@/components/option-radio";
import { formatPhpCentavos } from "@/lib/money";
import { cn } from "@/lib/utils";

export function ServiceOptionCard({
  name,
  durationMin,
  priceCentavos,
  description,
  selected,
  onSelect,
  onConfirm,
}: {
  name: string;
  durationMin: number;
  priceCentavos: number;
  description?: string | null;
  selected: boolean;
  onSelect: () => void;
  onConfirm?: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      data-service-card=""
      data-layout-card=""
      onClick={onSelect}
      onDoubleClick={onConfirm}
      className={cn(
        "relative w-full min-w-0 cursor-pointer rounded-2xl bg-white p-4 text-left shadow-[0_2px_12px_rgba(15,23,42,0.04)] transition hover:shadow-[0_6px_20px_rgba(15,23,42,0.07)] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5C54] focus-visible:ring-offset-2",
        selected && "bg-[#F3F8F7] ring-2 ring-[#0F5C54]"
      )}
    >
      <span className="absolute right-3 top-3">
        <OptionRadio selected={selected} />
      </span>
      <span className="flex items-start gap-3 pr-7">
        <span
          data-service-icon=""
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EAF4F2] text-[#0F5C54]"
        >
          <Sparkles className="h-4 w-4" aria-hidden="true" />
        </span>
        <span className="min-w-0">
          <span className="block font-semibold text-slate-900">{name}</span>
          <span className="mt-1 flex flex-wrap items-center gap-2">
            <span className="inline-flex rounded-full bg-[#F3F5F4] px-2 py-0.5 text-xs font-medium text-slate-700">
              {durationMin} min
            </span>
            <span className="text-sm font-semibold tabular-nums text-slate-900">
              {formatPhpCentavos(priceCentavos)}
            </span>
          </span>
          {description ? (
            <span className="mt-1.5 line-clamp-2 block text-xs text-slate-600">{description}</span>
          ) : null}
        </span>
      </span>
    </button>
  );
}
