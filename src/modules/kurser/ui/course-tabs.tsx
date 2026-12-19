"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BASE } from "@/modules/kurser/paths";

const TABS = [
  { href: BASE, label: "Forløb", match: (p: string) => p === BASE || p.startsWith(`${BASE}/forloeb`) },
  { href: `${BASE}/kursister`, label: "Kursister", match: (p: string) => p.startsWith(`${BASE}/kursister`) },
  { href: `${BASE}/skabeloner`, label: "Skabeloner", match: (p: string) => p.startsWith(`${BASE}/skabeloner`) },
  { href: `${BASE}/kapitler`, label: "Kapitler", match: (p: string) => p.startsWith(`${BASE}/kapitler`) },
];

// Runde faner øverst i Kurser: forløb, kursister, skabeloner og kapitler.
export function CourseTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="Kurser" className="flex flex-wrap gap-1.5">
      {TABS.map((t) => {
        const current = t.match(pathname);
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={current ? "page" : undefined}
            className={`rounded-full px-4 py-2 text-sm font-bold ${current ? "bg-accent text-on-accent" : "bg-surface text-muted shadow-card hover:text-ink"}`}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
