"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { icons } from "@/core/ui/icons";
import { LogoMark } from "@/core/ui/logo-mark";
import { AreaSwitch } from "@/core/ui/area-switch";
import { PartSwitch } from "@/core/ui/part-switch";
import { signOut } from "@/core/auth/actions";
import type { Area, ModuleName } from "@/core/area-names";
import { navSections, type NavSection } from "@/core/navigation";

type Props = {
  schoolName: string;
  schoolLogo: string | null;
  userName: string;
  canSwitchSchool: boolean;
  teaches: boolean;
  isAdmin: boolean;
  badges: Record<string, number>; // antal der venter pr. menupunkt (slug)
  isPlatformOwner: boolean;
  isTheoryEditor?: boolean;
  area: Area;
  areas: Record<Area, boolean>; // de områder, brugeren har adgang til
  modules: Record<ModuleName, boolean>; // moduler slået til på skolen
};

const itemClass = (current: boolean) =>
  `flex w-full items-center gap-2 rounded-[12px] px-3 py-2.5 text-[15px] whitespace-nowrap min-[860px]:gap-3.5 ${
    current ? "bg-accent-bg font-bold text-accent-ink" : "font-semibold text-ink/75 hover:bg-soft hover:text-ink"
  }`;

function Badge({ count }: { count: number }) {
  if (!count) return null;
  return (
    <span
      aria-label={`${count} venter`}
      className="ml-auto min-w-[22px] rounded-full bg-accent px-1.5 text-center text-[12px] leading-[22px] font-bold text-on-accent"
    >
      {count}
    </span>
  );
}

// Computerens menu (Drift og Undervisning). Området vælges øverst; hvert område har sin egen menu.
export function AppSidebar({ schoolName, schoolLogo, userName, canSwitchSchool, teaches, isAdmin, badges, isPlatformOwner, isTheoryEditor, area, areas, modules }: Props) {
  const pathname = usePathname();
  const isCurrent = (s: NavSection) => (s.exact ? pathname === s.href : pathname === s.href || pathname.startsWith(`${s.href}/`));
  const visible = (s: NavSection) => (isAdmin || !s.adminOnly) && (!s.module || modules[s.module]);
  // Undermenuen er åben, når man er på en af dens sider, og kan åbnes/lukkes med et klik.
  const inGroup = (s: NavSection) => !!s.children?.some(isCurrent);
  const [open, setOpen] = useState<Record<string, boolean>>({});

  return (
    <nav
      aria-label={area === "drift" ? "Kontormenu" : "Undervisningsmenu"}
      className="bg-surface shadow-[0_1px_0_var(--color-line)] min-[860px]:sticky min-[860px]:top-0 min-[860px]:h-screen min-[860px]:w-62 min-[860px]:shrink-0 min-[860px]:shadow-[1px_0_0_var(--color-line)]"
    >
      <div className="flex flex-row flex-wrap gap-1 p-2.5 min-[860px]:h-full min-[860px]:flex-col min-[860px]:flex-nowrap min-[860px]:overflow-y-auto min-[860px]:px-3 min-[860px]:py-5">
        <div className="hidden items-center gap-3 px-2 pb-5 min-[860px]:flex">
          {schoolLogo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={schoolLogo} alt={schoolName} className="h-10 max-w-[64px] shrink-0 object-contain" />
          ) : (
            <LogoMark />
          )}
          <div className="min-w-0">
            <b className="block font-display text-[19px] leading-tight">Vixx</b>
            <span className="text-[13px] text-muted">{schoolName}</span>
          </div>
        </div>
        {(teaches || isAdmin) && <PartSwitch teaches={teaches} demo={isAdmin} className="w-full min-[860px]:mb-3" />}
        {areas.drift && areas.undervisning && <AreaSwitch current={area} className="w-full min-[860px]:mb-3" />}
        {navSections[area].filter(visible).map((s) => {
          if (!s.children) {
            const current = isCurrent(s);
            return (
              <Link key={s.label} href={s.href} aria-current={current ? "page" : undefined} className={`${itemClass(current)} w-auto min-[860px]:w-full ${s.desktopOnly ? "max-[859px]:hidden" : ""}`}>
                <span className="hidden min-[860px]:inline-flex">{icons[s.icon]}</span>
                {s.label}
                {s.badge && <Badge count={badges[s.badge] ?? 0} />}
              </Link>
            );
          }

          const expanded = open[s.label] ?? inGroup(s);
          const groupBadge = s.children.reduce((n, c) => n + (c.badge ? (badges[c.badge] ?? 0) : 0), 0);
          return (
            <div key={s.label} className="flex flex-col gap-1 max-[859px]:contents">
              <button
                type="button"
                aria-expanded={expanded}
                onClick={() => setOpen((o) => ({ ...o, [s.label]: !expanded }))}
                className={`${itemClass(false)} w-auto min-[860px]:w-full ${inGroup(s) ? "text-ink" : ""}`}
              >
                <span className="hidden min-[860px]:inline-flex">{icons[s.icon]}</span>
                {s.label}
                {!expanded && <Badge count={groupBadge} />}
                <span aria-hidden="true" className={`ml-auto text-[12px] transition-transform ${expanded ? "rotate-90" : ""} ${!expanded && groupBadge ? "ml-1" : ""}`}>
                  ›
                </span>
              </button>
              {expanded &&
                s.children.map((c) => {
                  const current = isCurrent(c);
                  return (
                    <Link
                      key={c.label}
                      href={c.href}
                      aria-current={current ? "page" : undefined}
                      className={`${itemClass(current)} w-auto min-[860px]:w-full min-[860px]:pl-11`}
                    >
                      {c.label}
                      {c.badge && <Badge count={badges[c.badge] ?? 0} />}
                    </Link>
                  );
                })}
            </div>
          );
        })}
        <div className="flex items-center gap-2 px-3 py-2.5 text-[15px] min-[860px]:mt-auto min-[860px]:flex-col min-[860px]:items-start min-[860px]:gap-1 min-[860px]:border-t min-[860px]:border-line min-[860px]:pt-4">
          <span className="hidden text-[13px] text-muted min-[860px]:block">Logget ind som {userName}</span>
          {isPlatformOwner && (
            <Link href="/platform" className="font-medium text-muted hover:text-ink">
              Platform (alle skoler)
            </Link>
          )}
          {isTheoryEditor && (
            <Link href="/platform/teori" className="font-medium text-muted hover:text-ink">
              Teoribank
            </Link>
          )}
          {canSwitchSchool && (
            <Link href="/vaelg-skole" className="font-medium text-muted hover:text-ink">
              Skift skole
            </Link>
          )}
          <form action={signOut}>
            <button type="submit" className="flex items-center gap-2 font-medium text-muted hover:text-ink">
              {icons.logout}
              Log ud
            </button>
          </form>
        </div>
      </div>
    </nav>
  );
}
