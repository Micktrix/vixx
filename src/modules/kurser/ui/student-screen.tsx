import Link from "next/link";
import type { ReactNode } from "react";

// Elevens kursusskærme: en tydelig tilbageknap øverst og indholdet under.
export function BackButton({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="inline-flex w-fit items-center gap-2 rounded-full bg-surface py-2 pr-4 pl-3 text-sm font-bold text-accent-ink shadow-card hover:bg-accent-bg"
      data-testid="back-button"
    >
      <span aria-hidden className="text-lg leading-none">
        ←
      </span>
      {label}
    </Link>
  );
}

export function CourseScreen({
  back,
  title,
  sub,
  children,
}: {
  back?: { href: string; label: string };
  title?: string;
  sub?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-1 flex-col gap-4 px-5 pt-[calc(18px+env(safe-area-inset-top))] pb-8">
      {back && <BackButton {...back} />}
      {title && (
        <header>
          {sub && <p className="text-[13px] text-muted">{sub}</p>}
          <h1 className="text-[28px] leading-tight font-bold">{title}</h1>
        </header>
      )}
      {children}
    </div>
  );
}
