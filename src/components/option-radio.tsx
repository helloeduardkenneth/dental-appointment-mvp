import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export function OptionRadio({ selected }: { selected: boolean }) {
  return (
    <span
      data-option-radio=""
      aria-hidden="true"
      className={cn(
        "flex h-5 w-5 shrink-0 items-center justify-center rounded-full",
        selected
          ? "bg-[#0F5C54]"
          : "bg-[#F3F5F4] ring-[1.5px] ring-slate-300"
      )}
    >
      {selected ? <Check className="h-3 w-3 text-white" aria-hidden="true" /> : null}
    </span>
  );
}
