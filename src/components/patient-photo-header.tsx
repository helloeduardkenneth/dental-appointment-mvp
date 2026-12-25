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
    <section className="relative w-full overflow-hidden rounded-none">
      <img
        src="/images/clinic-hero.jpg"
        alt=""
        className="absolute inset-0 h-full w-full object-cover object-[50%_65%] md:object-center"
      />
      <div className="absolute inset-0 bg-[#0B2E2A]/75" />
      <div className="relative mx-auto flex min-h-40 w-full min-w-0 max-w-6xl flex-col justify-end gap-3 px-4 py-6 sm:flex-row sm:items-end sm:justify-between sm:px-6 md:min-h-48 lg:px-8">
        <div className="min-w-0">
          <h1 className="font-display text-[28px] font-medium tracking-[-0.02em] text-white sm:text-[34px]">
            {title}
          </h1>
          <p className="mt-1 max-w-[65ch] break-words text-sm leading-[1.6] text-white">{subtitle}</p>
        </div>
        {action}
      </div>
    </section>
  );
}
