"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { CLINIC_NAME } from "@/lib/clinic";

const TOOTH_PATH =
  "M32 14.5 C27.2 14.5 24 11.2 18.6 11.2 C11.4 11.2 7.5 17.8 8.4 26.8 C9.2 34.4 12.6 38.6 14.2 46.4 C15.4 52.6 17.8 57.8 21.4 57.8 C24.6 57.8 26.1 52.4 27.4 47.6 C28.6 43.1 29.8 40.6 32 40.6 C34.2 40.6 35.4 43.1 36.6 47.6 C37.9 52.4 39.4 57.8 42.6 57.8 C46.2 57.8 48.6 52.6 49.8 46.4 C51.4 38.6 54.8 34.4 55.6 26.8 C56.5 17.8 52.6 11.2 45.4 11.2 C40 11.2 36.8 14.5 32 14.5 Z";

const SPARKLE_PATH =
  "M44 9 C44.6 18.2 46.2 19.8 55 20.5 C46.2 21.2 44.6 22.8 44 33 C43.4 22.8 41.8 21.2 31.5 20.5 C41.8 19.8 43.4 18.2 44 9 Z";

export function BrightshineLogo({
  className,
  inverted = false,
}: {
  className?: string;
  inverted?: boolean;
}) {
  const maskId = React.useId();

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      role="img"
      aria-label="Brightshine Dental"
      className={cn("h-8 w-8 shrink-0", inverted ? "text-white" : "text-[#0F5C54]", className)}
    >
      <defs>
        <mask id={maskId}>
          <rect width="64" height="64" fill="white" />
          <path d={SPARKLE_PATH} fill="black" />
        </mask>
      </defs>
      <path d={TOOTH_PATH} fill="currentColor" mask={`url(#${maskId})`} />
    </svg>
  );
}

export function BrightshineMark({
  className,
  inverted = false,
}: {
  className?: string;
  inverted?: boolean;
}) {
  return <BrightshineLogo inverted={inverted} className={className} />;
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
      <BrightshineLogo
        inverted={inverted}
        className={size === "lg" ? "h-8 w-8" : "h-7 w-7"}
      />
      <span
        className={cn(
          "font-sans font-semibold tracking-[-0.02em]",
          size === "sm" && "text-base",
          size === "md" && "text-sm sm:text-lg",
          size === "lg" && "text-2xl",
          inverted ? "text-white" : "text-foreground"
        )}
      >
        {CLINIC_NAME}
      </span>
      {staff && (
        <span
          className={cn(
            "rounded-full px-2 py-0.5 text-[12px] font-medium",
            inverted ? "bg-white/15 text-white" : "bg-surface-subtle text-muted-foreground"
          )}
        >
          Staff
        </span>
      )}
    </span>
  );
}
