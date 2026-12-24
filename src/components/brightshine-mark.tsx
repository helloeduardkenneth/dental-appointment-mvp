import { cn } from "@/lib/utils";
import { CLINIC_NAME } from "@/lib/clinic";

export function BrightshineMark({
  className,
  inverted = false,
}: {
  className?: string;
  inverted?: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-9 w-9 items-center justify-center rounded-lg",
        inverted ? "bg-primary-foreground/15 text-primary-foreground" : "bg-primary text-primary-foreground",
        className
      )}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none">
        <path
          d="M12 3.4c-2.7 0-4.7 1.8-4.7 4.3 0 1.5.6 2.6 1.2 3.8.5 1 .8 2.1.8 3.4 0 2.2.8 4.1 2.7 4.1s2.7-1.9 2.7-4.1c0-1.3.3-2.4.8-3.4.6-1.2 1.2-2.3 1.2-3.8 0-2.5-2-4.3-4.7-4.3Z"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path
          d="M17.6 4.2 18.4 6l1.8.8-1.8.8-.8 1.8-.8-1.8-1.8-.8 1.8-.8.8-1.8Z"
          fill="#9A6B2F"
        />
      </svg>
    </span>
  );
}

export function BrightshineWordmark({
  size = "md",
  inverted = false,
  staff = false,
}: {
  size?: "sm" | "md" | "lg";
  inverted?: boolean;
  staff?: boolean;
}) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <BrightshineMark inverted={inverted} className={size === "lg" ? "h-11 w-11" : undefined} />
      <span
        className={cn(
          "font-display font-medium tracking-[-0.015em]",
          size === "sm" && "text-base",
          size === "md" && "hidden text-lg sm:inline",
          size === "lg" && "text-2xl",
          inverted ? "text-primary-foreground" : "text-foreground"
        )}
      >
        {CLINIC_NAME}
      </span>
      {staff && (
        <span
          className={cn(
            "rounded-full px-2 py-0.5 text-[12px] font-medium",
            inverted
              ? "bg-primary-foreground/15 text-primary-foreground"
              : "bg-surface-subtle text-muted-foreground"
          )}
        >
          Staff
        </span>
      )}
    </span>
  );
}
