"use client";

import * as React from "react";
import { CalendarDays, CalendarOff, Clock3 } from "lucide-react";
import { cn } from "@/lib/utils";

const PORTRAITS: Record<string, string> = {
  "Dr. Maria Santos": "/images/dr-maria-santos.jpg",
  "Dr. Carlo Reyes": "/images/dr-carlo-reyes.jpg",
};

export function ClinicHeroPhoto({ className }: { className?: string }) {
  return (
    <img
      src="/images/clinic-hero.jpg"
      alt="Brightshine Dental treatment room"
      className={cn("h-64 w-full rounded-2xl object-cover sm:h-80", className)}
    />
  );
}

export function AuthClinicPhoto({ className }: { className?: string }) {
  return (
    <img
      src="/images/auth-clinic.jpg"
      alt="Dental operatory at Brightshine Dental"
      className={cn("h-56 w-full rounded-2xl object-cover", className)}
    />
  );
}

export function EmptyStateMark({
  kind,
}: {
  kind: "appointments" | "board" | "blocks";
}) {
  const Icon = kind === "appointments" ? CalendarDays : kind === "board" ? CalendarOff : Clock3;
  return (
    <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#E7F3F1] text-[#0F5C54]">
      <Icon className="h-6 w-6" aria-hidden="true" />
    </span>
  );
}

export function DentistPortrait({
  name,
  className,
}: {
  name: string;
  className?: string;
}) {
  const src = PORTRAITS[name];
  const [failed, setFailed] = React.useState(false);
  const initials = name
    .replace(/^Dr\.\s*/, "")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  if (!src || failed) {
    return (
      <span
        className={cn(
          "mx-auto flex h-64 aspect-[4/3] w-auto max-w-full items-center justify-center rounded-2xl bg-[#E7F3F1] text-3xl font-semibold text-[#0F5C54]",
          className
        )}
        aria-hidden="true"
      >
        {initials || "DR"}
      </span>
    );
  }

  return (
    <img
      src={src}
      alt={name}
      onError={() => setFailed(true)}
      className={cn("mx-auto h-64 aspect-[4/3] w-auto max-w-full rounded-2xl object-cover object-top", className)}
    />
  );
}

export function DentistAvatar({
  name,
  className,
}: {
  name: string;
  className?: string;
}) {
  const src = PORTRAITS[name];
  const [failed, setFailed] = React.useState(false);
  const initials = name
    .replace(/^Dr\.\s*/, "")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  if (!src || failed) {
    return (
      <span
        className={cn(
          "inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#E7F3F1] text-sm font-semibold text-[#0F5C54]",
          className
        )}
        aria-hidden="true"
      >
        {initials || "DR"}
      </span>
    );
  }

  return (
    <img
      src={src}
      alt={name}
      onError={() => setFailed(true)}
      className={cn("h-12 w-12 rounded-full object-cover object-top", className)}
    />
  );
}
