"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CalendarCheck2, Clock, Globe, Menu, RefreshCw, X } from "lucide-react";
import type { AvailabilityResponseDto, DentistDto, ServiceDto } from "@dental/contracts";
import { DentistAvatar, DentistPortrait } from "@/components/clinic-art";
import { formatClinicDateLong, formatLocalHHmmTo12h, getClinicTodayString, addDaysToClinicDate } from "@/lib/clinic-time";
import { apiFetch } from "@/lib/api-client";
import { CLINIC_NAME } from "@/lib/clinic";
import { formatPhpCentavos } from "@/lib/money";
import { useCurrentUser } from "@/components/app-shell";
import { BrightshineLogo, BrightshineWordmark } from "@/components/brightshine-mark";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export default function HomePage() {
  const { data: me } = useCurrentUser();
  const servicesQuery = useQuery({
    queryKey: ["services"],
    queryFn: () => apiFetch<ServiceDto[]>("/api/v1/services"),
  });
  const dentistsQuery = useQuery({
    queryKey: ["dentists"],
    queryFn: () => apiFetch<DentistDto[]>("/api/v1/dentists"),
  });
  const today = getClinicTodayString();
  const firstService = servicesQuery.data?.[0];
  const firstDentist = dentistsQuery.data?.[0];
  const nextSlotQuery = useQuery({
    queryKey: ["availability", "landing", firstDentist?.id, firstService?.id, today],
    queryFn: async () => {
      for (let offset = 0; offset < 7; offset += 1) {
        const date = addDaysToClinicDate(today, offset);
        const data = await apiFetch<AvailabilityResponseDto>(
          `/api/v1/availability?dentistId=${encodeURIComponent(firstDentist!.id)}&serviceId=${encodeURIComponent(firstService!.id)}&date=${encodeURIComponent(date)}`
        );
        const slot = data.slots.find((item) => item.available);
        if (slot) return { date, slot, dentist: firstDentist!, service: firstService! };
      }
      return null;
    },
    enabled: Boolean(firstDentist && firstService),
  });

  const bookHref = (path: string) =>
    me?.user?.role === "PATIENT" ? path : `/login?next=${encodeURIComponent(path)}`;
  const portalHref =
    me?.user?.role === "DENTIST" ? "/dentist" : me?.user ? "/book" : "/login?next=/book";
  const portalLabel =
    me?.user?.role === "DENTIST"
      ? "Open Daily Board"
      : me?.user
        ? "Go to Patient Portal"
        : "Sign in";
  const signInHref = me?.user ? portalHref : "/login";
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    const onResize = () => {
      if (window.matchMedia("(min-width: 768px)").matches) setMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onResize);
    };
  }, [menuOpen]);

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-40">
        <div className="bg-[#F3F5F4]/90 backdrop-blur-md">
          <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <Link href="/" aria-label={CLINIC_NAME} className="flex min-w-0 items-center gap-2 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5C54] focus-visible:ring-offset-2 md:hidden">
              <BrightshineLogo className="h-7 w-7 shrink-0" />
              <span className="whitespace-nowrap text-[15px] font-semibold tracking-[-0.02em] text-foreground">
                Brightshine Dental
              </span>
            </Link>
            <Link href="/" aria-label={CLINIC_NAME} className="hidden min-w-0 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5C54] focus-visible:ring-offset-2 md:block">
              <BrightshineWordmark />
            </Link>
            <nav aria-label="Clinic sections" className="hidden items-center gap-1 text-sm font-medium text-muted-foreground md:flex">
              <a href="#services" className="inline-flex min-h-11 items-center rounded-md px-3 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5C54] focus-visible:ring-offset-2">
                Services
              </a>
              <a href="#team" className="inline-flex min-h-11 items-center rounded-md px-3 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5C54] focus-visible:ring-offset-2">
                Our Team
              </a>
            </nav>
            <div className="hidden items-center gap-2 md:flex">
              <Button asChild variant="ghost" size="sm">
                <Link href={signInHref}>{portalLabel}</Link>
              </Button>
              <Button asChild size="sm">
                <Link href={bookHref("/book")}>Book</Link>
              </Button>
            </div>
            <div className="flex items-center gap-2 md:hidden">
              <Link
                href={bookHref("/book")}
                className="inline-flex h-11 shrink-0 items-center rounded-xl bg-[#0F5C54] px-3.5 text-sm font-medium text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5C54] focus-visible:ring-offset-2 max-[359px]:hidden"
              >
                Book
              </Link>
              <button
                type="button"
                aria-label="Toggle navigation menu"
                aria-expanded={menuOpen}
                aria-controls="mobile-nav-drawer"
                onClick={() => setMenuOpen((open) => !open)}
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5C54] focus-visible:ring-offset-2"
              >
                {menuOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
              </button>
            </div>
          </div>
        </div>
        {menuOpen && (
          <div className="md:hidden">
            <button
              type="button"
              aria-label="Close navigation menu"
              className="fixed inset-0 top-16 z-40 bg-slate-950/20 backdrop-blur-[2px]"
              onClick={() => setMenuOpen(false)}
            />
            <div
              id="mobile-nav-drawer"
              className="absolute inset-x-0 top-full z-50 bg-white px-4 py-3 shadow-[0_12px_32px_rgba(15,23,42,0.08)]"
            >
              <nav aria-label="Mobile" className="flex flex-col">
                <a
                  href="/#services"
                  className="inline-flex min-h-12 items-center text-base font-medium text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5C54] focus-visible:ring-offset-2"
                  onClick={() => setMenuOpen(false)}
                >
                  Services
                </a>
                <a
                  href="/#team"
                  className="inline-flex min-h-12 items-center text-base font-medium text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5C54] focus-visible:ring-offset-2"
                  onClick={() => setMenuOpen(false)}
                >
                  Our Team
                </a>
                <Link
                  href={signInHref}
                  className="inline-flex min-h-12 items-center text-base font-medium text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5C54] focus-visible:ring-offset-2"
                  onClick={() => setMenuOpen(false)}
                >
                  {portalLabel}
                </Link>
                <Link
                  href={bookHref("/book")}
                  className="mt-2 inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-[#0F5C54] px-4 text-sm font-medium text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5C54] focus-visible:ring-offset-2"
                  onClick={() => setMenuOpen(false)}
                >
                  Book Appointment
                </Link>
              </nav>
            </div>
          </div>
        )}
      </header>

      <main id="main">
        <section className="relative w-full overflow-hidden rounded-none">
            <img
              src="/images/clinic-hero.jpg"
              alt=""
              className="absolute inset-0 h-full w-full object-cover object-[50%_65%] md:object-center"
            />
            <div className="absolute inset-0 bg-[#0B2E2A]/75" />
            <div className="relative mx-auto grid min-h-[480px] w-full min-w-0 max-w-6xl items-center gap-8 px-4 py-12 sm:px-6 md:py-20 lg:min-h-[540px] lg:grid-cols-12 lg:px-8">
          <div className="lg:col-span-7">
            <h1 className="max-w-[16ch] text-balance font-display text-[clamp(2.25rem,4.5vw,3.5rem)] font-medium leading-[1.08] tracking-[-0.025em] text-white">
              Thoughtful dental care, scheduled without the back-and-forth.
            </h1>
            <p className="mt-5 max-w-[54ch] text-pretty text-[15px] leading-[1.6] text-white sm:text-base">
              Book cleanings, checkups, and restorative care in 15-minute real-time slots,
              confirmed directly with your dentist.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Button asChild size="lg" className="min-h-[48px] w-full bg-white text-[#0B2E2A] hover:bg-white/90 sm:w-auto">
                <Link href={me?.user?.role === "PATIENT" ? "/book" : "/login?next=/book"}>
                  Book an appointment
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
              </Button>
              <Button asChild size="lg" className="min-h-[48px] w-full bg-white/15 text-white hover:bg-white/25 hover:text-white backdrop-blur-sm sm:w-auto">
                <Link href="/login">Dentist & staff sign in</Link>
              </Button>
            </div>
          </div>

          <aside className="space-y-4 lg:col-span-5">
            <div className="rounded-2xl bg-white p-6 shadow-[0_2px_12px_rgba(15,23,42,0.04)]">
              <div className="flex items-center gap-2">
                <span className="relative flex h-2.5 w-2.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#0F5C54] opacity-40" />
                  <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#0F5C54]" />
                </span>
                <h2 className="text-sm font-medium text-muted-foreground">Next available visit</h2>
              </div>
              {nextSlotQuery.data ? (
                <div className="mt-4">
                  <p className="text-[32px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-foreground">
                    {formatLocalHHmmTo12h(nextSlotQuery.data.slot.localStart)}
                  </p>
                  <p className="mt-2 text-sm text-muted-foreground">
                    {formatClinicDateLong(nextSlotQuery.data.date)}
                  </p>
                  <div className="mt-4 flex items-center gap-3">
                    <DentistAvatar name={nextSlotQuery.data.dentist.displayName} className="h-10 w-10" />
                    <p className="text-sm text-foreground">
                      {nextSlotQuery.data.service.name}
                      <span className="mt-0.5 block text-muted-foreground">
                        {nextSlotQuery.data.dentist.displayName}
                      </span>
                    </p>
                  </div>
                  <Link
                    href={bookHref(
                      `/book?service=${nextSlotQuery.data.service.id}&dentist=${nextSlotQuery.data.dentist.id}&date=${nextSlotQuery.data.date}&step=3`
                    )}
                    className="mt-5 inline-flex min-h-11 items-center text-sm font-medium text-[#0F5C54]"
                  >
                    Book this slot
                    <ArrowRight className="ml-1.5 h-4 w-4" />
                  </Link>
                </div>
              ) : (
                <p className="mt-4 text-sm text-muted-foreground">
                  {nextSlotQuery.isLoading || servicesQuery.isLoading || dentistsQuery.isLoading
                    ? "Checking open times…"
                    : "No open slot in the next week."}
                </p>
              )}
            </div>
            <div className="rounded-2xl bg-white p-6 shadow-[0_2px_12px_rgba(15,23,42,0.04)]">
              <h2 className="text-sm font-medium text-muted-foreground">Clinic availability</h2>
              <p className="mt-4 text-[28px] font-semibold leading-none tracking-[-0.03em] text-foreground">
                Mon–Sat
              </p>
              <p className="mt-3 text-lg font-medium tabular-nums text-foreground">9:00 AM–6:00 PM</p>
              <p className="mt-2 text-sm text-muted-foreground">Asia/Manila (UTC+8)</p>
              <p className="mt-6 max-w-[32ch] text-sm leading-[1.6] text-muted-foreground">
                Choose a treatment, pick your dentist, and lock a 15-minute slot.
              </p>
            </div>
          </aside>
            </div>
        </section>

        <section className="py-12 md:py-16">
          <div className="mx-auto grid max-w-6xl grid-cols-1 gap-4 px-4 sm:px-6 md:grid-cols-3 md:gap-6 lg:px-8">
            {[
              {
                icon: Clock,
                title: "Real-time 15-min slots",
                metric: "15 min",
                body: "See open times as they change, without calling the front desk.",
              },
              {
                icon: CalendarCheck2,
                title: "Transparent 12h policy",
                metric: "12h policy",
                body: "Reschedule or cancel online until 12 hours before your visit.",
              },
              {
                icon: Globe,
                title: "Manila time",
                metric: "UTC+8",
                body: "Every slot is shown in Asia/Manila clinic time.",
              },
            ].map((item) => (
              <article
                key={item.title}
                className="flex flex-row items-start gap-4 rounded-2xl bg-white p-5 shadow-[0_2px_12px_rgba(15,23,42,0.04)] md:flex-col md:gap-4 md:p-6"
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EAF4F2] text-[#0F5C54]">
                  <item.icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-col items-start gap-1.5 md:flex-row md:flex-wrap md:items-center md:gap-2">
                    <h2 className="text-balance text-base font-semibold tracking-[-0.015em] text-slate-900 md:text-lg">
                      {item.title}
                    </h2>
                    <span className="rounded-full bg-[#F3F8F7] px-2.5 py-1 text-xs font-semibold tabular-nums text-[#0F5C54]">
                      {item.metric}
                    </span>
                  </div>
                  <p className="max-w-[34ch] text-pretty text-sm leading-relaxed text-slate-600">{item.body}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section id="services" className="mx-auto flex max-w-6xl flex-col space-y-6 px-4 py-12 sm:px-6 md:space-y-8 md:py-20 lg:px-8">
          <h2 className="font-display text-[22px] font-medium tracking-[-0.015em] sm:text-[26px]">
            Treatments tailored to every visit
          </h2>
          <div>
            {servicesQuery.isLoading ? (
              <div className="space-y-3">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className="flex items-center justify-between py-5">
                    <Skeleton className="h-5 w-48" />
                    <Skeleton className="h-5 w-16" />
                  </div>
                ))}
              </div>
            ) : servicesQuery.isError ? (
              <Alert variant="destructive" className="space-y-3">
                <p>Could not load clinic services.</p>
                <Button type="button" variant="outline" size="sm" onClick={() => servicesQuery.refetch()}>
                  <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                  Retry
                </Button>
              </Alert>
            ) : !servicesQuery.data?.length ? (
              <p className="rounded-2xl bg-white px-5 py-6 text-sm text-muted-foreground shadow-[0_2px_12px_rgba(15,23,42,0.04)]">
                Clinic schedule is being updated. Sign in or check back shortly.
              </p>
            ) : (
              <ul className="grid gap-4 md:grid-cols-6">
                {servicesQuery.data.map((service, index) => {
                  const featured = index === 0;
                  const span =
                    featured
                      ? "md:col-span-4"
                      : index === 1
                        ? "md:col-span-2"
                        : "md:col-span-3";
                  return (
                    <li
                      key={service.id}
                      className={
                        featured
                          ? `group rounded-2xl bg-[#EEF4F2] p-6 shadow-[0_2px_12px_rgba(15,23,42,0.04)] md:p-8 ${span}`
                          : `group rounded-2xl bg-white p-6 shadow-[0_2px_12px_rgba(15,23,42,0.04)] ${span}`
                      }
                    >
                      <div className="flex flex-wrap items-end justify-between gap-3">
                        <p className="text-[32px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-foreground">
                          {service.durationMin} min
                        </p>
                        <p className="text-lg font-semibold tabular-nums text-foreground">
                          {formatPhpCentavos(service.priceCentavos)}
                        </p>
                      </div>
                      <p className="mt-2 text-xs text-muted-foreground">+ {service.bufferMin} min buffer</p>
                      <h3 className="mt-5 text-xl font-semibold tracking-[-0.02em] text-foreground">{service.name}</h3>
                      {service.description && (
                        <p className="mt-2 text-sm leading-[1.6] text-muted-foreground">{service.description}</p>
                      )}
                      <Link
                        href={bookHref(`/book?service=${service.id}`)}
                        className="mt-5 inline-flex min-h-11 items-center text-sm font-medium text-[#0F5C54] md:opacity-0 md:transition-opacity md:group-hover:opacity-100 md:group-focus-within:opacity-100"
                      >
                        Book
                        <ArrowRight className="ml-1.5 h-4 w-4" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        <section id="team" className="mx-auto flex max-w-6xl flex-col space-y-6 px-4 py-12 sm:px-6 md:space-y-8 md:py-20 lg:px-8">
          <h2 className="font-display text-[22px] font-medium tracking-[-0.015em] sm:text-[26px]">
            Meet our dentists
          </h2>
          <div>
            {dentistsQuery.isLoading ? (
              <div className="grid gap-4 sm:grid-cols-2">
                {[1, 2].map((n) => (
                  <Skeleton key={n} className="h-28 rounded-xl" />
                ))}
              </div>
            ) : dentistsQuery.isError ? (
              <Alert variant="destructive" className="space-y-3">
                <p>Could not load the dental team.</p>
                <Button type="button" variant="outline" size="sm" onClick={() => dentistsQuery.refetch()}>
                  <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                  Retry
                </Button>
              </Alert>
            ) : !dentistsQuery.data?.length ? (
              <p className="rounded-2xl bg-white px-5 py-6 text-sm text-muted-foreground shadow-[0_2px_12px_rgba(15,23,42,0.04)]">
                Clinic schedule is being updated. Sign in or check back shortly.
              </p>
            ) : (
              <ul className="grid gap-6 sm:grid-cols-2">
                {dentistsQuery.data.map((dentist) => (
                  <li
                    key={dentist.id}
                    className="overflow-hidden rounded-2xl bg-white shadow-[0_2px_12px_rgba(15,23,42,0.04)]"
                  >
                    <div className="aspect-[4/3] min-h-64 w-full overflow-hidden">
                      <DentistPortrait name={dentist.displayName} />
                    </div>
                    <div className="p-5 sm:p-6">
                      <p className="text-xl font-semibold tracking-[-0.02em] text-foreground">{dentist.displayName}</p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {dentist.specialty || "General Dentistry"}
                      </p>
                      <Link
                        href={bookHref(`/book?dentist=${dentist.id}&step=2`)}
                        className="mt-4 inline-flex min-h-11 items-center text-sm font-medium text-[#0F5C54]"
                      >
                        Book with {dentist.displayName}
                        <ArrowRight className="ml-1.5 h-4 w-4" />
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <section className="bg-primary text-primary-foreground">
          <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-12 sm:flex-row sm:items-center sm:justify-between sm:px-6 md:py-20 lg:px-8">
            <h2 className="font-display text-[28px] font-medium tracking-[-0.02em] sm:text-[34px]">
              Ready for your next visit?
            </h2>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Button asChild variant="secondary" size="lg">
                <Link href={me?.user?.role === "PATIENT" ? "/book" : "/login?next=/book"}>
                  Book your visit
                </Link>
              </Button>
              <Button
                asChild
                variant="outline"
                size="lg"
                className="border-primary-foreground/40 bg-transparent text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground"
              >
                <Link href="/register">Create account</Link>
              </Button>
            </div>
          </div>
        </section>
      </main>

      <footer className="px-4 py-8 text-sm text-muted-foreground sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <span>{CLINIC_NAME}</span>
          <span>Clinic time Asia/Manila (UTC+8)</span>
        </div>
      </footer>
    </div>
  );
}
