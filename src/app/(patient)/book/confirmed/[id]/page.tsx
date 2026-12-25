"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import type { AppointmentDto } from "@dental/contracts";
import { apiFetch } from "@/lib/api-client";
import { AppShell } from "@/components/app-shell";
import { BookingConfirmationCard } from "@/components/booking-confirmation-card";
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
          <BookingConfirmationCard
            status={query.data.status}
            startsAt={query.data.startsAt}
            endsAt={query.data.endsAt}
            serviceName={query.data.serviceName}
            dentistName={query.data.dentistName}
            notes={query.data.notes}
            quotedPriceCentavos={query.data.quotedPriceCentavos}
            invoice={query.data.invoice}
            headingRef={headingRef}
          />
        )}
      </div>
    </AppShell>
  );
}
