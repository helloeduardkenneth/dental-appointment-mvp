import {
  Ban,
  CalendarOff,
  CheckCheck,
  CheckCircle2,
  Clock,
  Coffee,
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
    className: "bg-[#FEF3C7] text-[#92400E]",
    Icon: Clock,
  },
  CONFIRMED: {
    label: "Confirmed",
    className: "bg-[#E6F4F1] text-[#0D4F49] border-[#B4DCD4]",
    Icon: CheckCircle2,
  },
  COMPLETED: {
    label: "Completed",
    className: "bg-[#EFECE6] text-[#3E3B36] border-[#D8D2C7]",
    Icon: CheckCheck,
  },
  NO_SHOW: {
    label: "No-show",
    className: "bg-[#FCECEF] text-[#8C1D30] border-[#F0BFC8]",
    Icon: UserX,
  },
  CANCELLED: {
    label: "Cancelled",
    className: "bg-[#F2EFE9] text-[#57534C] border-[#DDD7CC]",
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
  const pending = status === "PENDING";
  return (
    <span
      data-status-badge=""
      className={cn(
        "inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full text-xs",
        pending
          ? "bg-[#FEF3C7] px-2.5 py-1 font-semibold text-[#92400E]"
          : "border px-2.5 py-0.5 font-medium",
        pending ? "" : meta.className,
        className
      )}
    >
      {pending ? (
        <span data-status-dot="" className="h-1.5 w-1.5 rounded-full bg-[#D97706]" aria-hidden="true" />
      ) : (
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      )}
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
    className: "bg-[#EEF4F7] text-[#1E495C] border-[#C6DCE6]",
    Icon: Coffee,
  },
  CHAIR_MAINTENANCE: {
    label: "Chair maintenance",
    className: "bg-[#FDF1E8] text-[#7A3D12] border-[#EDCCA9]",
    Icon: Wrench,
  },
  HOLIDAY: {
    label: "Holiday",
    className: "bg-[#F4EFF8] text-[#4C2D6B] border-[#D7C6E6]",
    Icon: CalendarOff,
  },
  OTHER: {
    label: "Other block",
    className: "bg-[#EFECE6] text-[#3E3B36] border-[#D8D2C7]",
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
