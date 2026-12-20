"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { icons } from "@/core/ui/icons";

export type StudentTab = "kalender" | "forloeb" | "kurser" | "teori" | "qr" | "mere";

const APP: Record<StudentTab, string> = {
  kalender: "/elev/kalender",
  forloeb: "/elev",
  kurser: "/elev/kurser",
  teori: "/elev/teori",
  qr: "/elev/qr",
  mere: "/elev/mere",
};
const tabs: { key: StudentTab; label: string; icon: React.ReactNode }[] = [
  { key: "kalender", label: "Kalender", icon: icons.calendar },
  { key: "forloeb", label: "Forløb", icon: icons.list },
  { key: "kurser", label: "Kurser", icon: icons.check },
  { key: "teori", label: "Teori", icon: icons.screen },
  { key: "qr", label: "QR-kode", icon: icons.scan },
  { key: "mere", label: "Mere", icon: icons.user },
];
const DEFAULT: StudentTab[] = ["kalender", "forloeb", "qr", "mere"];

// Elevens bundmenu. Demo-eleven i kontoret giver sine egne links og den valgte fane. `show`: elevens faner
// (kursister uden kørekortforløb har kun Kurser og Mere; Kurser vises kun for elever på et kursus).
export function StudentNav({
  links = APP,
  current,
  show = DEFAULT,
  variant = "bottom",
}: {
  links?: Partial<Record<StudentTab, string>>;
  current?: StudentTab;
  show?: StudentTab[];
  variant?: "bottom" | "top"; // "top": vandret menu i topbjælken på en computer (Kurser)
}) {
  const pathname = usePathname();
  const isCurrent = (key: StudentTab) =>
    current ? current === key : key === "forloeb" ? pathname === APP.forloeb : pathname.startsWith(APP[key]);
  return (
    <nav
      aria-label="Elevmenu"
      className={
        variant === "top"
          ? "flex items-center gap-2"
          : "box-content flex h-[70px] shrink-0 items-center justify-around border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]"
      }
    >
      {tabs
        .filter((t) => show.includes(t.key) && links[t.key])
        .map((t) => (
          <Link
            key={t.key}
            href={links[t.key]!}
            aria-current={isCurrent(t.key) ? "page" : undefined}
            className={`${variant === "top" ? "flex items-center gap-2 rounded-full px-4 py-2 text-sm" : "flex min-w-[64px] flex-col items-center gap-1 text-xs"} ${isCurrent(t.key) ? `font-bold text-accent-ink ${variant === "top" ? "bg-accent-bg" : ""}` : "font-semibold text-muted"}`}
          >
            {t.icon}
            {t.label}
          </Link>
        ))}
    </nav>
  );
}
