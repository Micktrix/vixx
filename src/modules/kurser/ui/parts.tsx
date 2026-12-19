import type { ReactNode } from "react";
import { formatLongDate } from "@/core/dates";
import type { RunStatus } from "@/modules/kurser/training-data";

export const box = "flex flex-col gap-3 rounded-[20px] bg-surface shadow-card p-[18px]";

export const STATUS: Record<RunStatus, { label: string; tone: "accent" | "ok" | "neutral" }> = {
  planned: { label: "Planlagt", tone: "neutral" },
  active: { label: "I gang", tone: "accent" },
  finished: { label: "Færdig", tone: "ok" },
};

export const span = (a: string, b: string) => (a === b ? formatLongDate(a) : `${formatLongDate(a)}–${formatLongDate(b).toLowerCase()}`);
export const time = (iso: string) =>
  new Intl.DateTimeFormat("da-DK", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Copenhagen" }).format(new Date(iso));

export function Field({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={`flex flex-col gap-1.5 text-sm font-bold ${className}`}>
      {label}
      {children}
    </label>
  );
}

export function PageHeader({ title, sub = "Undervisning", children }: { title: string; sub?: string; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <p className="text-sm text-muted">{sub}</p>
        <h1 className="text-[30px] font-bold">{title}</h1>
      </div>
      {children}
    </header>
  );
}

// Tekst med afsnit adskilt af tomme linjer.
export function Paragraphs({ text }: { text: string }) {
  return (
    <>
      {text
        .split(/\n\s*\n/)
        .filter((p) => p.trim())
        .map((p, i) => (
          <p key={i} className="whitespace-pre-line">
            {p}
          </p>
        ))}
    </>
  );
}
