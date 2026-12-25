"use client";

import { DentistPortrait } from "@/components/clinic-art";
import { OptionRadio } from "@/components/option-radio";
import { cn } from "@/lib/utils";

export function DentistOptionCard({
  name,
  specialty,
  hours,
  selected,
  onSelect,
  onConfirm,
}: {
  name: string;
  specialty: string;
  hours: string;
  selected: boolean;
  onSelect: () => void;
  onConfirm?: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      data-dentist-card=""
      data-layout-card=""
      onClick={onSelect}
      onDoubleClick={onConfirm}
      className={cn(
        "flex w-full min-w-0 cursor-pointer flex-row items-stretch overflow-hidden rounded-2xl bg-white p-0 text-left shadow-[0_2px_12px_rgba(15,23,42,0.04)] transition hover:shadow-[0_6px_20px_rgba(15,23,42,0.07)] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5C54] focus-visible:ring-offset-2",
        selected && "bg-[#F3F8F7] ring-2 ring-[#0F5C54]"
      )}
    >
      <span data-dentist-portrait="" className="relative block w-28 shrink-0 self-stretch sm:w-36">
        <DentistPortrait
          name={name}
          className="absolute inset-0 block h-full w-full object-cover object-top"
        />
      </span>
      <span
        data-dentist-details=""
        className="relative flex min-w-0 flex-1 flex-col justify-center gap-1 p-4 pr-10 sm:p-5 sm:pr-11"
      >
        <span className="absolute right-3 top-3">
          <OptionRadio selected={selected} />
        </span>
        <span className="text-base font-semibold text-slate-900 sm:text-lg">{name}</span>
        <span className="text-sm font-medium text-[#0F5C54]">{specialty}</span>
        <span className="mt-1 text-xs text-slate-600 sm:text-sm">{hours}</span>
      </span>
    </button>
  );
}
