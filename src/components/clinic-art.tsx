import { cn } from "@/lib/utils";

export function ClinicHeroArt({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 480 360"
      className={cn("h-auto w-full", className)}
      role="img"
      aria-label="Brightshine Dental clinic illustration"
    >
      <rect width="480" height="360" rx="28" fill="#E7F3F1" />
      <circle cx="390" cy="70" r="46" fill="#F4E7C8" />
      <rect x="48" y="168" width="250" height="132" rx="18" fill="#FFFFFF" />
      <rect x="72" y="196" width="88" height="12" rx="6" fill="#0F5C54" />
      <rect x="72" y="220" width="160" height="10" rx="5" fill="#D5E4E1" />
      <rect x="72" y="240" width="132" height="10" rx="5" fill="#D5E4E1" />
      <path
        d="M318 92c-28 0-48 20-48 46 0 16 7 28 13 40 5 10 8 22 8 36 0 24 9 44 27 44s27-20 27-44c0-14 3-26 8-36 6-12 13-24 13-40 0-26-20-46-48-46Z"
        fill="#FFFFFF"
        stroke="#0F5C54"
        strokeWidth="8"
      />
      <circle cx="352" cy="118" r="8" fill="#C4A15A" />
    </svg>
  );
}

export function AuthTextureArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 320 220" className={cn("h-auto w-full", className)} aria-hidden="true">
      <rect width="320" height="220" rx="24" fill="#0F5C54" />
      <circle cx="250" cy="48" r="36" fill="#1A7A70" />
      <path
        d="M78 46c-18 0-32 13-32 30 0 11 5 19 9 27 4 7 6 15 6 24 0 16 6 30 17 30s17-14 17-30c0-9 2-17 6-24 4-8 9-16 9-27 0-17-14-30-32-30Z"
        fill="#F7F8F6"
      />
      <rect x="48" y="168" width="140" height="10" rx="5" fill="#D7ECE8" />
    </svg>
  );
}

export function EmptyStateArt({
  kind,
  className,
}: {
  kind: "appointments" | "board" | "blocks";
  className?: string;
}) {
  const label =
    kind === "appointments"
      ? "No appointments illustration"
      : kind === "board"
        ? "Empty daily board illustration"
        : "No time blocks illustration";
  return (
    <svg
      viewBox="0 0 160 120"
      className={cn("mx-auto h-24 w-32", className)}
      role="img"
      aria-label={label}
    >
      <rect x="18" y="22" width="124" height="82" rx="14" fill="#E7F3F1" />
      <rect x="34" y="40" width="92" height="10" rx="5" fill="#0F5C54" opacity="0.85" />
      <rect x="34" y="60" width="68" height="8" rx="4" fill="#B7D4CF" />
      <rect x="34" y="76" width="48" height="8" rx="4" fill="#B7D4CF" />
      {kind === "blocks" && <circle cx="118" cy="78" r="10" fill="#C4A15A" />}
    </svg>
  );
}

const PORTRAITS: Record<string, { skin: string; hair: string; coat: string }> = {
  "Dr. Maria Santos": { skin: "#E8C2A0", hair: "#3B2A22", coat: "#0F5C54" },
  "Dr. Carlo Reyes": { skin: "#D7A57E", hair: "#1F1A17", coat: "#1F4E6B" },
};

export function DentistAvatar({
  name,
  className,
}: {
  name: string;
  className?: string;
}) {
  const portrait = PORTRAITS[name];
  const initials = name
    .replace(/^Dr\.\s*/, "")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  if (!portrait) {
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
    <svg
      viewBox="0 0 64 64"
      className={cn("h-12 w-12 rounded-full", className)}
      role="img"
      aria-label={name}
    >
      <circle cx="32" cy="32" r="32" fill="#E7F3F1" />
      <circle cx="32" cy="26" r="12" fill={portrait.skin} />
      <path d="M16 58c2-14 10-20 16-20s14 6 16 20" fill={portrait.coat} />
      <path d="M20 24c2-10 8-14 12-14s10 4 12 14c-4-2-8-3-12-3s-8 1-12 3Z" fill={portrait.hair} />
    </svg>
  );
}
