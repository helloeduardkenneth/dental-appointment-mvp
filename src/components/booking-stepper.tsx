"use client";

import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

const STEPS = [
  { n: 1, label: "Service" },
  { n: 2, label: "Dentist" },
  { n: 3, label: "Date & time" },
  { n: 4, label: "Confirm" },
] as const;

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5C54] focus-visible:ring-offset-2";

export function BookingStepper({
  currentStep,
  onSelectStep,
}: {
  currentStep: number;
  onSelectStep: (step: number) => void;
}) {
  const active = STEPS.find((step) => step.n === currentStep) ?? STEPS[0];

  return (
    <div className="w-full min-w-0">
      <p className="text-sm font-medium text-slate-700">
        Step {active.n} of 4 · {active.label}
      </p>
      <div
        className="mt-2 h-2 overflow-hidden rounded-full bg-[#E7F3F1] sm:hidden"
        aria-hidden="true"
      >
        <div
          className="h-full rounded-full bg-[#0F5C54]"
          style={{ width: `${(active.n / 4) * 100}%` }}
        />
      </div>
      <ol
        className="mt-3 grid max-w-full grid-cols-4 gap-1.5 text-xs font-medium max-sm:sr-only"
        aria-label="Booking progress"
      >
        {STEPS.map((item) => {
          const isActive = currentStep === item.n;
          const isComplete = currentStep > item.n;
          return (
            <li key={item.n} className="min-w-0">
              <button
                type="button"
                disabled={item.n > currentStep || item.n === 4}
                aria-current={isActive ? "step" : undefined}
                onClick={() => {
                  if (item.n < currentStep) onSelectStep(item.n);
                }}
                className={cn(
                  "flex min-h-11 w-full min-w-0 items-center justify-center gap-1 rounded-full px-2 py-1",
                  FOCUS_RING,
                  isActive
                    ? "bg-[#0F5C54] text-white"
                    : isComplete
                      ? "bg-[#E7F3F1] text-[#0F5C54]"
                      : "bg-white text-slate-600 shadow-[0_2px_12px_rgba(15,23,42,0.04)]"
                )}
              >
                {isComplete ? (
                  <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                ) : null}
                <span className="truncate">
                  {isComplete ? item.label : `${item.n} ${item.label}`}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
