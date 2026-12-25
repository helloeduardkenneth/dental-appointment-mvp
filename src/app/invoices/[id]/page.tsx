"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import type { InvoiceDto } from "@dental/contracts";
import { apiFetch } from "@/lib/api-client";
import { AppShell } from "@/components/app-shell";
import { BrightshineLogo } from "@/components/brightshine-mark";
import { InvoiceStatusBadge } from "@/components/invoice-status-badge";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { CLINIC_NAME } from "@/lib/clinic";
import { formatClinicDateLong, formatClinicTime12h } from "@/lib/clinic-time";
import { formatPaymentMethod, formatPhpInvoiceAmount } from "@/lib/money";

function shortAppointmentReference(appointmentId: string): string {
  return appointmentId.replace(/-/g, "").slice(0, 8).toUpperCase();
}

function InvoiceDocument({ invoice }: { invoice: InvoiceDto }) {
  const amount = formatPhpInvoiceAmount(invoice.amountCentavos);
  const zero = formatPhpInvoiceAmount(0);
  const balanceDue =
    invoice.status === "VOID" ? zero : amount;
  const totalsLabel = invoice.status === "PAID" ? "Amount Paid" : "Balance Due";
  const totalsValue = invoice.status === "PAID" ? amount : balanceDue;

  return (
    <article
      data-invoice-receipt=""
      data-layout-card=""
      className="mx-auto max-w-3xl space-y-8 rounded-2xl border border-transparent bg-white p-4 shadow-[0_2px_12px_rgba(15,23,42,0.04)] print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none sm:p-8"
    >
      <header className="flex flex-col gap-6 sm:flex-row print:flex-row sm:items-start print:items-start sm:justify-between print:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <BrightshineLogo className="h-11 w-11" />
          <div className="min-w-0">
            <p className="text-base font-semibold tracking-[-0.02em] text-slate-900">{CLINIC_NAME}</p>
            <p className="mt-1 text-sm text-slate-600">Makati City, Metro Manila · Asia/Manila</p>
          </div>
        </div>
        <div className="sm:text-right print:text-right">
          <h1 className="text-2xl font-bold uppercase tracking-wide text-[#0F5C54]">INVOICE</h1>
          <p className="mt-2 text-sm font-semibold tabular-nums text-slate-900">{invoice.invoiceNumber}</p>
          <p className="mt-1 text-sm tabular-nums text-slate-600">
            Issued {formatClinicDateLong(invoice.issuedAt)}
          </p>
          <div className="mt-3 sm:flex sm:justify-end print:flex print:justify-end">
            <InvoiceStatusBadge status={invoice.status} />
          </div>
        </div>
      </header>

      <section className="grid grid-cols-1 gap-6 sm:grid-cols-2 print:grid-cols-2">
        <div>
          <h2 className="text-xs font-semibold tracking-wide text-slate-600">BILL TO</h2>
          <p className="mt-2 font-medium text-slate-900">{invoice.patientName}</p>
          <p className="mt-1 break-words text-sm text-slate-600">{invoice.patientEmail}</p>
          {invoice.patientPhone ? (
            <p className="mt-1 text-sm tabular-nums text-slate-600">{invoice.patientPhone}</p>
          ) : null}
        </div>
        <div>
          <h2 className="text-xs font-semibold tracking-wide text-slate-600">VISIT DETAILS</h2>
          <p className="mt-2 font-medium text-slate-900">{invoice.dentistName}</p>
          <p className="mt-1 text-sm tabular-nums text-slate-600">
            {formatClinicDateLong(invoice.startsAt)} · {formatClinicTime12h(invoice.startsAt)} –{" "}
            {formatClinicTime12h(invoice.endsAt)}
          </p>
          <p className="mt-1 text-sm text-slate-600">
            Appointment {shortAppointmentReference(invoice.appointmentId)}
          </p>
        </div>
      </section>

      <div className="w-full">
        <table className="w-full table-fixed border-collapse text-left text-xs leading-tight sm:text-sm sm:leading-normal print:text-sm print:leading-normal">
          <thead>
            <tr className="bg-[#F3F5F4] text-slate-700">
              <th scope="col" className="w-[26%] px-1 py-2 text-[11px] font-semibold leading-tight sm:px-3 sm:text-sm">
                Description
              </th>
              <th scope="col" className="w-[20%] px-0.5 py-2 text-[11px] font-semibold leading-tight sm:px-3 sm:text-sm">
                Duration
              </th>
              <th scope="col" className="w-[10%] px-0.5 py-2 text-right text-[11px] font-semibold leading-tight sm:px-3 sm:text-sm">
                Qty
              </th>
              <th scope="col" className="w-[22%] px-0.5 py-2 text-right text-[11px] font-semibold leading-tight sm:px-3 sm:text-sm">
                Unit Price
              </th>
              <th scope="col" className="w-[22%] px-1 py-2 text-right text-[11px] font-semibold leading-tight sm:px-3 sm:text-sm">
                Amount
              </th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-slate-200 align-top">
              <td className="px-1 py-3 font-medium text-slate-900 sm:px-3">{invoice.serviceName}</td>
              <td className="whitespace-nowrap px-0.5 py-3 tabular-nums text-slate-700 sm:px-3">
                {invoice.durationMin} min
              </td>
              <td className="px-0.5 py-3 text-right tabular-nums text-slate-700 sm:px-3">1</td>
              <td className="whitespace-nowrap px-0.5 py-3 text-right tabular-nums text-slate-900 sm:px-3">
                {amount}
              </td>
              <td className="whitespace-nowrap px-1 py-3 text-right font-medium tabular-nums text-slate-900 sm:px-3">
                {amount}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="flex justify-end">
        <dl className="w-full max-w-[16rem] space-y-2 text-sm">
          <div className="flex items-center justify-between gap-4">
            <dt className="text-slate-600">Subtotal</dt>
            <dd className="tabular-nums text-slate-900">{amount}</dd>
          </div>
          <div className="flex items-center justify-between gap-4">
            <dt className="text-slate-600">Tax / Fees</dt>
            <dd className="tabular-nums text-slate-900">{zero}</dd>
          </div>
          <div className="flex items-center justify-between gap-4 border-t border-slate-200 pt-2">
            <dt className="font-semibold text-slate-900">{totalsLabel}</dt>
            <dd className="text-base font-bold tabular-nums text-[#0F5C54]">{totalsValue}</dd>
          </div>
        </dl>
      </div>

      <section className="grid grid-cols-1 gap-6 sm:grid-cols-2 print:grid-cols-2">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
            Payment Information
          </h2>
          {invoice.status === "UNPAID" ? (
            <p className="mt-2 text-sm leading-6 text-slate-700">
              Pay at clinic reception — Cash, Credit/Debit Card, GCash, or Bank Transfer accepted.
            </p>
          ) : null}
          {invoice.status === "PAID" && invoice.paymentMethod && invoice.paidAt ? (
            <p className="mt-2 text-sm leading-6 text-slate-700">
              Paid on {formatClinicDateLong(invoice.paidAt)} by {formatPaymentMethod(invoice.paymentMethod)}.
            </p>
          ) : null}
          {invoice.status === "VOID" ? (
            <p className="mt-2 text-sm leading-6 text-slate-700">
              {invoice.voidedAt
                ? `Voided on ${formatClinicDateLong(invoice.voidedAt)}. This invoice is no longer payable.`
                : "This invoice is void and no longer payable."}
            </p>
          ) : null}
        </div>
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600">Policy & Notes</h2>
          <p className="mt-2 text-sm leading-6 text-slate-700">
            Reschedule or cancel online until 12 hours before your visit.
          </p>
          <p className="mt-2 text-sm leading-6 text-slate-700">
            Thank you for choosing Brightshine Dental.
          </p>
        </div>
      </section>

      <div data-print-hide="" className="print:hidden">
        <Button type="button" className="h-11 w-full" onClick={() => window.print()}>
          Print / Save PDF
        </Button>
      </div>
    </article>
  );
}

export default function InvoicePage() {
  const params = useParams<{ id: string }>();
  const invoiceId = params.id;

  const query = useQuery({
    queryKey: ["invoice", invoiceId],
    queryFn: () => apiFetch<InvoiceDto>(`/api/v1/invoices/${encodeURIComponent(invoiceId)}`),
    enabled: Boolean(invoiceId),
  });

  return (
    <AppShell allowedRoles={["PATIENT", "DENTIST"]}>
      <div className="mx-auto w-full max-w-3xl print:max-w-none">
        {query.isLoading ? (
          <div className="space-y-3 rounded-2xl bg-white p-6 shadow-[0_2px_12px_rgba(15,23,42,0.04)] print:rounded-none print:p-0 print:shadow-none">
            <Skeleton className="h-8 w-48" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        ) : query.isError || !query.data ? (
          <Alert variant="destructive" className="space-y-3">
            <p className="font-medium">We couldn&apos;t find this invoice.</p>
            <Button asChild variant="outline" size="sm">
              <Link href="/">Back to Brightshine Dental</Link>
            </Button>
          </Alert>
        ) : (
          <InvoiceDocument invoice={query.data} />
        )}
      </div>
    </AppShell>
  );
}
