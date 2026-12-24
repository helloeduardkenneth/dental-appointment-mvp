import {
  Ban,
  CalendarOff,
  CheckCircle2,
  Clock,
  Coffee,
  Sparkles,
  UserX,
  Wrench,
  XCircle,
} from "lucide-react";
import type { AppointmentStatus, TimeBlockType } from "@dental/contracts";
import { cn } from "@/lib/utils";

const STATUS_META: Record<
  AppointmentStatus,
  { label: string; className: string; Icon: typeof Clock }
> = {
  PENDING: {
    label: "Pending",
    className: "bg-amber-50 text-amber-900 border-amber-300",
    Icon: Clock,
  },
  CONFIRMED: {
    label: "Confirmed",
    className: "bg-emerald-50 text-emerald-900 border-emerald-300",
    Icon: CheckCircle2,
  },
  COMPLETED: {
    label: "Completed",
    className: "bg-slate-100 text-slate-800 border-slate-300",
    Icon: Sparkles,
  },
  NO_SHOW: {
    label: "No-show",
    className: "bg-rose-50 text-rose-900 border-rose-300",
    Icon: UserX,
  },
  CANCELLED: {
    label: "Cancelled",
    className: "bg-slate-100 text-slate-600 border-slate-300",
    Icon: XCircle,
  },
};

export function StatusBadge({
  status,
  className,
}: {
  status: AppointmentStatus;
  className?: string;
}) {
  const meta = STATUS_META[status];
  const Icon = meta.Icon;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
        meta.className,
        className
      )}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      <span>{meta.label}</span>
    </span>
  );
}

const TIME_BLOCK_META: Record<
  TimeBlockType,
  { label: string; className: string; Icon: typeof Coffee }
> = {
  BREAK: {
    label: "Break",
    className: "bg-sky-50 text-sky-900 border-sky-300",
    Icon: Coffee,
  },
  CHAIR_MAINTENANCE: {
    label: "Chair maintenance",
    className: "bg-orange-50 text-orange-900 border-orange-300",
    Icon: Wrench,
  },
  HOLIDAY: {
    label: "Holiday",
    className: "bg-purple-50 text-purple-900 border-purple-300",
    Icon: CalendarOff,
  },
  OTHER: {
    label: "Other block",
    className: "bg-slate-100 text-slate-800 border-slate-300",
    Icon: Ban,
  },
};

export function TimeBlockBadge({ type }: { type: TimeBlockType }) {
  const meta = TIME_BLOCK_META[type];
  const Icon = meta.Icon;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
        meta.className
      )}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      <span>{meta.label}</span>
    </span>
  );
}

export function getTimeBlockTypeLabel(type: TimeBlockType): string {
  return TIME_BLOCK_META[type].label;
}
