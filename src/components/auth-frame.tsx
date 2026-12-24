import Link from "next/link";
import type { ReactNode } from "react";
import { BrightshineWordmark } from "@/components/brightshine-mark";
import { AuthTextureArt } from "@/components/clinic-art";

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
    <main className="min-h-screen bg-background lg:grid lg:grid-cols-12">
      <section className="hidden bg-primary px-10 py-12 text-primary-foreground lg:col-span-5 lg:flex lg:flex-col lg:justify-between lg:px-12">
        <BrightshineWordmark inverted size="lg" />
        <div>
          <p className="max-w-[16ch] text-[34px] font-medium leading-[1.18] tracking-[-0.02em]">
            Calm, punctual dental care starts before you reach the chair.
          </p>
          <ul className="mt-8 space-y-3 text-[15px] leading-[1.65] text-primary-foreground/90">
            <li>Real-time 15-min slots</li>
            <li>Direct dentist schedule</li>
            <li>Asia/Manila clinic time</li>
          </ul>
        </div>
        <AuthTextureArt className="max-w-xs opacity-90" />
        <p className="text-sm text-primary-foreground/80">Brightshine Dental Clinic</p>
      </section>

      <section className="flex min-h-screen flex-col px-4 py-6 sm:px-8 lg:col-span-7 lg:justify-center lg:px-12">
        <div className="mb-6 flex items-center justify-between lg:hidden">
          <BrightshineWordmark size="sm" />
          <Link href="/" className="text-sm font-medium text-primary">
            Back to Brightshine Dental
          </Link>
        </div>
        <div className="mx-auto w-full max-w-md">
          <Link href="/" className="mb-6 hidden text-sm font-medium text-primary lg:inline-flex">
            Back to Brightshine Dental
          </Link>
          <div className="rounded-xl border border-border bg-card p-6 shadow-paper-sm sm:p-8">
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
