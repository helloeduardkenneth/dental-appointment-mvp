"use client";

import * as React from "react";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import type { AppointmentStatus, InvoiceSummaryDto } from "@dental/contracts";
import { DentistAvatar } from "@/components/clinic-art";
import { InvoiceStatusBadge } from "@/components/invoice-status-badge";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { formatClinicDateLong } from "@/lib/clinic-time";
import { formatPhpCentavos } from "@/lib/money";

function clinicClock(iso: string): { hour: string; minute: string; period: string } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Manila",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).formatToParts(new Date(iso));
  return {
    hour: parts.find((part) => part.type === "hour")?.value ?? "",
    minute: parts.find((part) => part.type === "minute")?.value ?? "",
    period: parts.find((part) => part.type === "dayPeriod")?.value ?? "",
  };
}

export function formatConfirmationClock(iso: string): string {
  const clock = clinicClock(iso);
  return `${clock.hour}:${clock.minute} ${clock.period}`;
}

export function formatConfirmationRange(startsAt: string, endsAt: string): string {
  const start = clinicClock(startsAt);
  const end = clinicClock(endsAt);
  const startLabel =
    start.period === end.period
      ? `${start.hour}:${start.minute}`
      : `${start.hour}:${start.minute} ${start.period}`;
  return `${startLabel}–${end.hour}:${end.minute} ${end.period}`;
}

export function BookingConfirmationCard({
  status,
  startsAt,
  endsAt,
  serviceName,
  dentistName,
  notes,
  quotedPriceCentavos,
  invoice,
  headingRef,
}: {
  status: AppointmentStatus;
  startsAt: string;
  endsAt: string;
  serviceName: string;
  dentistName: string;
  notes?: string | null;
  quotedPriceCentavos: number;
  invoice: InvoiceSummaryDto | null;
  headingRef?: React.Ref<HTMLHeadingElement>;
}) {
  const pending = status === "PENDING";

  return (
    <div
      data-confirmation-card=""
      data-layout-card=""
      className="space-y-4 rounded-2xl bg-white px-4 py-5 shadow-[0_2px_12px_rgba(15,23,42,0.04)] sm:p-6"
    >
      <div className="flex items-center gap-2">
        <span
          data-confirmation-check=""
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E7F3F1] text-[#0F5C54]"
        >
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
        </span>
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="whitespace-nowrap text-xl font-semibold tracking-[-0.02em] text-slate-900 outline-none sm:text-2xl"
        >
          {pending ? "Appointment requested" : "Your appointment"}
        </h1>
      </div>

      <div
        data-confirmation-summary=""
        className="space-y-3 rounded-xl bg-[#F7F9F8] p-4"
      >
        <div className="flex items-center justify-between gap-3">
          <p className="text-xl font-semibold tabular-nums text-slate-900">
            {formatConfirmationClock(startsAt)}
          </p>
          <StatusBadge status={status} />
        </div>
        <p className="whitespace-nowrap text-xs tabular-nums text-slate-500 sm:text-sm">
          {formatClinicDateLong(startsAt)} · {formatConfirmationRange(startsAt, endsAt)}
        </p>
        <div className="flex items-start justify-between gap-3">
          <p className="text-base font-semibold text-slate-900">{serviceName}</p>
          <p className="text-base font-semibold tabular-nums text-slate-900">
            {formatPhpCentavos(quotedPriceCentavos)}
          </p>
        </div>
        {invoice ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <InvoiceStatusBadge
              status={invoice.status}
              paymentMethod={invoice.paymentMethod}
              payAtClinic
            />
            <Link
              href={`/invoices/${invoice.id}`}
              className="inline-flex min-h-11 items-center text-sm font-medium text-[#0F5C54] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5C54] focus-visible:ring-offset-2"
            >
              View Invoice
            </Link>
          </div>
        ) : null}
        <p className="flex items-center gap-2 text-sm text-slate-700">
          <DentistAvatar name={dentistName} className="h-8 w-8 rounded-full" />
          {dentistName}
        </p>
        {notes ? <p className="text-sm text-slate-500">Notes: {notes}</p> : null}
      </div>

      {pending ? (
        <p className="text-sm text-slate-500">
          Pending clinic confirmation. You can reschedule or cancel up to 12h before your visit in My Appointments.
        </p>
      ) : null}

      <div className="space-y-3">
        <Button asChild className="h-11 w-full">
          <Link href="/appointments">View My Appointments</Link>
        </Button>
        <Button asChild variant="outline" className="h-11 w-full">
          <Link href="/book">Book another visit</Link>
        </Button>
      </div>
    </div>
  );
}
