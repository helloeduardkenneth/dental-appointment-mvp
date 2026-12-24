"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2 } from "lucide-react";
import type { AppointmentDto } from "@dental/contracts";
import { apiFetch } from "@/lib/api-client";
import { formatClinicDateLong, formatClinicTime12h } from "@/lib/clinic-time";
import { DentistAvatar } from "@/components/clinic-art";
import { AppShell } from "@/components/app-shell";
import { StatusBadge } from "@/components/status-badge";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export default function BookingConfirmedPage() {
  const params = useParams<{ id: string }>();
  const appointmentId = params.id;
  const headingRef = React.useRef<HTMLHeadingElement>(null);

  const query = useQuery({
    queryKey: ["appointment", appointmentId],
    queryFn: () =>
      apiFetch<AppointmentDto>(`/api/v1/appointments/${encodeURIComponent(appointmentId)}`),
    enabled: Boolean(appointmentId),
  });

  React.useEffect(() => {
    if (query.data) {
      headingRef.current?.focus();
    }
  }, [query.data]);

  return (
    <AppShell requiredRole="PATIENT">
      <div className="mx-auto max-w-xl">
        {query.isLoading ? (
          <Card>
            <CardHeader>
              <Skeleton className="h-6 w-48" />
            </CardHeader>
            <CardContent className="space-y-3">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-4 w-2/3" />
            </CardContent>
          </Card>
        ) : query.isError || !query.data ? (
          <Alert variant="destructive" className="space-y-3">
            <p className="font-medium">We couldn&apos;t find this appointment.</p>
            <Button asChild variant="outline" size="sm">
              <Link href="/appointments">Go to My Appointments</Link>
            </Button>
          </Alert>
        ) : (
          <Card>
            <CardHeader className="space-y-2">
              <div className="flex items-center gap-3 text-primary">
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-accent">
                  <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
                </span>
                <h1
                  ref={headingRef}
                  tabIndex={-1}
                  className="font-display text-[28px] font-medium tracking-[-0.02em] text-foreground outline-none sm:text-[34px]"
                >
                  {query.data.status === "PENDING"
                    ? "Appointment requested"
                    : "Your appointment"}
                </h1>
              </div>
              {query.data.status === "PENDING" && (
                <p className="text-sm text-muted-foreground">
                  Pending clinic confirmation. You can track its status or make changes anytime in My Appointments.
                </p>
              )}
            </CardHeader>
            <CardContent className="space-y-4">
              <dl className="divide-y border-y border-border text-sm">
                <div className="flex justify-between gap-4 px-4 py-3">
                  <dt className="text-muted-foreground">Service</dt>
                  <dd className="font-medium text-right">{query.data.serviceName}</dd>
                </div>
                <div className="flex justify-between gap-4 px-4 py-3">
                  <dt className="text-muted-foreground">Dentist</dt>
                  <dd className="flex items-center justify-end gap-2 font-medium text-right">
                    <DentistAvatar name={query.data.dentistName} className="h-8 w-8" />
                    {query.data.dentistName}
                  </dd>
                </div>
                <div className="flex justify-between gap-4 px-4 py-3">
                  <dt className="text-muted-foreground">Date</dt>
                  <dd className="font-medium text-right">
                    {formatClinicDateLong(query.data.startsAt)}
                  </dd>
                </div>
                <div className="flex justify-between gap-4 px-4 py-3">
                  <dt className="text-muted-foreground">Time</dt>
                  <dd className="font-medium tabular-nums text-right">
                    {formatClinicTime12h(query.data.startsAt)} –{" "}
                    {formatClinicTime12h(query.data.endsAt)} (Asia/Manila)
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 px-4 py-3">
                  <dt className="text-muted-foreground">Status</dt>
                  <dd>
                    <StatusBadge status={query.data.status} />
                  </dd>
                </div>
                {query.data.notes && (
                  <div className="flex justify-between gap-4 px-4 py-3">
                    <dt className="text-muted-foreground">Notes</dt>
                    <dd className="max-w-xs text-right">{query.data.notes}</dd>
                  </div>
                )}
              </dl>

              <p className="text-sm leading-[1.6] text-muted-foreground">
                Need to adjust later? You can reschedule or cancel up to 12 hours before your visit from My Appointments.
              </p>

              <div className="flex flex-wrap gap-3 pt-2">
                <Button asChild>
                  <Link href="/appointments">View My Appointments</Link>
                </Button>
                <Button asChild variant="outline">
                  <Link href="/book">Book another visit</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </AppShell>
  );
}
