import Link from "next/link";
import type { ReactNode } from "react";
import { BrightshineWordmark } from "@/components/brightshine-mark";

export function AuthFrame({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <main id="main" className="min-h-screen bg-[#F3F5F4] lg:grid lg:grid-cols-12">
      <section className="relative hidden min-h-screen overflow-hidden lg:col-span-5 lg:flex lg:flex-col lg:justify-between lg:px-12 lg:py-12">
        <img
          src="/images/auth-clinic.jpg"
          alt=""
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-[#0B2E2A]/75" />
        <div className="relative">
          <BrightshineWordmark inverted size="lg" />
        </div>
        <div className="relative">
          <p className="max-w-[16ch] text-[34px] font-medium leading-[1.18] tracking-[-0.02em] text-white">
            Calm, punctual dental care starts before you reach the chair.
          </p>
          <ul className="mt-8 space-y-3 text-[15px] leading-[1.65] text-white">
            <li>Real-time 15-min slots</li>
            <li>Direct dentist schedule</li>
            <li>Asia/Manila clinic time</li>
          </ul>
        </div>
        <p className="relative text-sm text-white">Brightshine Dental Clinic</p>
      </section>

      <section className="flex min-h-screen flex-col px-4 py-6 sm:px-8 lg:col-span-7 lg:justify-center lg:px-12">
        <div className="relative mb-6 h-36 overflow-hidden rounded-2xl lg:hidden">
          <img
            src="/images/auth-clinic.jpg"
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-[#0B2E2A]/75" />
          <div className="relative flex h-full flex-col justify-end gap-2 px-4 py-4">
            <BrightshineWordmark inverted size="sm" />
            <Link href="/" className="inline-flex min-h-11 items-center text-sm font-medium text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5C54] focus-visible:ring-offset-2">
              Back to Brightshine Dental
            </Link>
          </div>
        </div>
        <div className="mx-auto w-full max-w-md">
          <Link href="/" className="mb-6 hidden min-h-11 items-center text-sm font-medium text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F5C54] focus-visible:ring-offset-2 lg:inline-flex">
            Back to Brightshine Dental
          </Link>
          <div className="rounded-2xl bg-white p-6 shadow-[0_2px_12px_rgba(15,23,42,0.04)] sm:p-8">
            <h1 className="font-display text-[28px] font-medium tracking-[-0.02em] text-foreground sm:text-[34px]">
              {title}
            </h1>
            <p className="mt-2 text-sm leading-[1.6] text-muted-foreground">{description}</p>
            <div className="mt-6">{children}</div>
          </div>
        </div>
      </section>
    </main>
  );
}
