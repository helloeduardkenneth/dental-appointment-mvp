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
import { formatPaymentMethod, formatPhpCentavos } from "@/lib/money";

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
      <div className="mx-auto max-w-xl">
        {query.isLoading ? (
          <div className="space-y-3 rounded-2xl bg-white p-6 shadow-[0_2px_12px_rgba(15,23,42,0.04)]">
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
          <article
            data-invoice-receipt=""
            data-layout-card=""
            className="space-y-6 rounded-2xl bg-white p-6 shadow-[0_2px_12px_rgba(15,23,42,0.04)] print:shadow-none sm:p-8"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <BrightshineLogo className="h-10 w-10" />
                <div>
                  <p className="text-sm font-semibold text-slate-900">{CLINIC_NAME}</p>
                  <p className="text-xs text-slate-600">Pay-at-clinic receipt</p>
                </div>
              </div>
              <InvoiceStatusBadge
                status={query.data.status}
                paymentMethod={query.data.paymentMethod}
              />
            </div>

            <div>
              <h1 className="text-2xl font-semibold tracking-[-0.02em] text-slate-900">
                {query.data.invoiceNumber}
              </h1>
              <p className="mt-1 text-sm tabular-nums text-slate-600">
                Issued {formatClinicDateLong(query.data.issuedAt)}
              </p>
            </div>

            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-slate-600">Patient</dt>
                <dd className="font-medium text-slate-900">{query.data.patientName}</dd>
              </div>
              <div>
                <dt className="text-slate-600">Dentist</dt>
                <dd className="font-medium text-slate-900">{query.data.dentistName}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-slate-600">Visit</dt>
                <dd className="font-medium tabular-nums text-slate-900">
                  {formatClinicDateLong(query.data.startsAt)} · {formatClinicTime12h(query.data.startsAt)} –{" "}
                  {formatClinicTime12h(query.data.endsAt)}
                </dd>
              </div>
            </dl>

            <div className="space-y-3 border-t border-slate-200 pt-4">
              <div className="flex items-start justify-between gap-3">
                <p className="font-medium text-slate-900">{query.data.serviceName}</p>
                <p className="font-semibold tabular-nums text-slate-900">
                  {formatPhpCentavos(query.data.amountCentavos)}
                </p>
              </div>
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-semibold text-slate-900">Total</p>
                <p className="text-lg font-semibold tabular-nums text-slate-900">
                  {formatPhpCentavos(query.data.amountCentavos)}
                </p>
              </div>
            </div>

            {query.data.status === "UNPAID" ? (
              <p className="text-sm text-slate-600">Pay at clinic</p>
            ) : null}
            {query.data.status === "PAID" && query.data.paymentMethod ? (
              <p className="text-sm text-slate-600">
                Paid by {formatPaymentMethod(query.data.paymentMethod)}
              </p>
            ) : null}

            <div data-print-hide="" className="print:hidden">
              <Button
                type="button"
                className="h-11 w-full"
                onClick={() => window.print()}
              >
                Print / Save PDF
              </Button>
            </div>
          </article>
        )}
      </div>
    </AppShell>
  );
}
