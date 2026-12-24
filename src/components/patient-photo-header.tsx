import type { ReactNode } from "react";

export function PatientPhotoHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle: string;
  action?: ReactNode;
}) {
  return (
    <div className="relative min-h-40 overflow-hidden rounded-2xl md:min-h-48">
      <img
        src="/images/clinic-hero.jpg"
        alt=""
        className="absolute inset-0 h-full w-full object-cover"
      />
      <div className="absolute inset-0 bg-[#0B2E2A]/70" />
      <div className="relative flex min-h-40 flex-col justify-end gap-3 px-5 py-6 md:min-h-48 sm:flex-row sm:items-end sm:justify-between sm:px-6">
        <div>
          <h1 className="font-display text-[28px] font-medium tracking-[-0.02em] text-white sm:text-[34px]">
            {title}
          </h1>
          <p className="mt-1 max-w-[65ch] text-sm leading-[1.6] text-white/90">{subtitle}</p>
        </div>
        {action}
      </div>
    </div>
  );
}
