import type { InvoiceStatus, PaymentMethod } from "@dental/contracts";
import { cn } from "@/lib/utils";
import { formatPaymentMethod } from "@/lib/money";

const STATUS_META: Record<
  InvoiceStatus,
  { label: string; className: string; dot: string }
> = {
  UNPAID: {
    label: "Unpaid",
    className: "bg-[#FEF3C7] text-[#92400E]",
    dot: "bg-[#D97706]",
  },
  PAID: {
    label: "Paid",
    className: "bg-[#D1FAE5] text-[#065F46]",
    dot: "bg-[#059669]",
  },
  VOID: {
    label: "Void",
    className: "bg-[#E2E8F0] text-[#334155]",
    dot: "bg-[#64748B]",
  },
};

export function InvoiceStatusBadge({
  status,
  paymentMethod,
  payAtClinic = false,
  className,
}: {
  status: InvoiceStatus;
  paymentMethod?: PaymentMethod | null;
  payAtClinic?: boolean;
  className?: string;
}) {
  const meta = STATUS_META[status];
  const label =
    payAtClinic && status === "UNPAID"
      ? "Unpaid · Pay at clinic"
      : status === "PAID" && paymentMethod
        ? `Paid · ${formatPaymentMethod(paymentMethod)}`
        : meta.label;

  return (
    <span
      data-invoice-status=""
      className={cn(
        "inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold",
        meta.className,
        className
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", meta.dot)} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
