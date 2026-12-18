"use client";

import Link from "next/link";
import type React from "react";
import { usePathname } from "next/navigation";
import { icons } from "@/components/icons";

const tabs: { href: string; label: string; icon: React.ReactNode; also?: string }[] = [
  { href: "/laerer", label: "Kalender", icon: icons.calendar },
  { href: "/laerer/bagud", label: "Planlæg", icon: icons.clock, also: "/laerer/planlaeg" },
  { href: "/laerer/scan", label: "Scan elev", icon: icons.scan },
  { href: "/laerer/overblik", label: "Overblik", icon: icons.chart },
  { href: "/laerer/beskeder", label: "Mere", icon: icons.list },
];

export function BottomNav({ unread }: { unread: number }) {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Lærermenu"
      className="flex h-[70px] shrink-0 items-center justify-around bg-surface shadow-[0_-1px_0_var(--color-line)] pb-[env(safe-area-inset-bottom)] box-content"
    >
      {tabs.map((t) => {
        const current =
          t.href === "/laerer" ? pathname === t.href : pathname.startsWith(t.href) || (!!t.also && pathname.startsWith(t.also));
        // Scan er hovedhandlingen: en hævet, rund knap midt i menuen.
        if (t.href === "/laerer/scan")
          return (
            <Link
              key={t.href}
              href={t.href}
              aria-current={current ? "page" : undefined}
              className="flex min-w-[60px] flex-col items-center gap-1 text-xs font-bold text-accent-ink"
            >
              <span className="-mt-7 flex size-[58px] items-center justify-center rounded-full bg-accent text-on-accent shadow-[0_6px_16px_rgb(31_111_120/0.35),0_0_0_5px_var(--color-bg)] [&_svg]:size-6">
                {t.icon}
              </span>
              {t.label}
            </Link>
          );
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={current ? "page" : undefined}
            className={`relative flex min-w-[60px] flex-col items-center gap-1 text-xs ${
              current ? "font-bold text-ink" : "font-semibold text-muted"
            }`}
          >
            {t.icon}
            {t.label}
            {t.href === "/laerer/beskeder" && unread > 0 && (
              <span
                aria-label={`${unread} ulæste`}
                className="absolute -top-1 right-3 min-w-[18px] rounded-full bg-accent px-1 text-center text-[11px] leading-[18px] font-bold text-on-accent"
              >
                {unread}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
