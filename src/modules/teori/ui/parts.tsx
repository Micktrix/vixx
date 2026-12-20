import Link from "next/link";
import type { ReactNode } from "react";
import { signOut } from "@/core/auth/actions";
import { LogoMark } from "@/core/ui/logo-mark";
import { TEORI, TEORI_KLASSE, TEORI_UNDERVISNING } from "@/modules/teori/paths";
import { categoryShort } from "@/modules/teori/topics";

export const box = "flex flex-col gap-3 rounded-[20px] bg-surface shadow-card p-[18px]";

export function Field({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={`flex flex-col gap-1.5 text-sm font-bold ${className}`}>
      {label}
      {children}
    </label>
  );
}

export function CategoryTags({ codes }: { codes: string[] }) {
  return (
    <span className="flex flex-wrap gap-1">
      {codes.map((c) => (
        <span key={c} className="rounded-full bg-accent-bg px-2 py-0.5 text-xs font-bold text-accent-ink">
          {categoryShort(c)}
        </span>
      ))}
    </span>
  );
}

// Teoribankens ramme: logo, hvem der er logget ind, og vej tilbage.
export function TheoryShell({
  userName,
  isOwner,
  sub = "Teoribank",
  title,
  back,
  section,
  children,
}: {
  userName: string;
  isOwner: boolean;
  sub?: string;
  title: string;
  back?: { href: string; label: string };
  section?: "undervisning" | "proever" | "klasse"; // teoribankens to afsnit: faner øverst
  children: ReactNode;
}) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[1100px] flex-col gap-5 p-[clamp(16px,4vw,44px)]">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <LogoMark />
          <p className="text-sm text-muted">Platform · {userName}</p>
        </div>
        <nav className="flex flex-wrap items-center gap-4 text-sm font-semibold text-muted">
          {isOwner && (
            <Link href="/platform" className="hover:text-ink">
              Skoler
            </Link>
          )}
          <Link href="/" className="hover:text-ink">
            Til Vixx
          </Link>
          <form action={signOut}>
            <button type="submit" className="hover:text-ink">
              Log ud
            </button>
          </form>
        </nav>
      </header>
      {back && (
        <Link
          href={back.href}
          data-testid="back-button"
          className="inline-flex w-fit items-center gap-2 rounded-full border border-line2 bg-surface px-3.5 py-1.5 text-sm font-semibold hover:border-accent"
        >
          <span aria-hidden>←</span> {back.label}
        </Link>
      )}
      <div>
        <p className="text-sm text-muted">{sub}</p>
        <h1 className="text-[30px] font-bold">{title}</h1>
      </div>
      {section && (
        <nav aria-label="Teoribankens afsnit" className="flex gap-1 border-b border-line" data-testid="theory-sections">
          {(
            [
              ["undervisning", "Undervisning", TEORI_UNDERVISNING],
              ["proever", "Prøvebank", TEORI],
              ["klasse", "Klasseprøver", TEORI_KLASSE],
            ] as const
          ).map(([key, label, href]) => (
            <Link
              key={key}
              href={href}
              aria-current={section === key ? "page" : undefined}
              className={`-mb-px border-b-2 px-4 py-2.5 text-[15px] font-bold ${
                section === key ? "border-accent text-accent-ink" : "border-transparent text-muted hover:text-ink"
              }`}
            >
              {label}
            </Link>
          ))}
        </nav>
      )}
      {children}
    </main>
  );
}
