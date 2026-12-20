import type { Area, ModuleName } from "@/core/area-names";

// Computerens menu, ét sæt pr. arbejdsområde. `href` er siden; forsiden matcher kun præcist (`exact`).
// Indstillinger har en undermenu. Modulpunkter skjules, når modulet er slået fra på skolen.
export type NavIcon = "calendar" | "check" | "user" | "chart" | "tag" | "sun" | "message" | "list" | "settings" | "room" | "car" | "screen";

export type NavSection = {
  href: string;
  label: string;
  icon: NavIcon;
  badge?: string; // nøgle i badges (antal der venter)
  exact?: boolean;
  children?: NavSection[];
  desktopOnly?: boolean; // vises kun på computer (ikke i telefonens topbar)
  adminOnly?: boolean; // kontoret er som en lærer og ser ikke disse punkter
  module?: ModuleName;
};

const drift: NavSection[] = [
  { href: "/kontor", label: "Kalender", icon: "calendar", exact: true },
  { href: "/kontor/elever", label: "Elever/hold", icon: "user" },
  { href: "/kontor/godkendelser", label: "Godkendelser", icon: "check", badge: "godkendelser", adminOnly: true },
  { href: "/kontor/lokaler", label: "Lokaler", icon: "room" },
  { href: "/kontor/koeretoejer", label: "Køretøjer", icon: "car" },
  { href: "/kontor/loen", label: "Lønoverblik", icon: "chart", adminOnly: true },
  { href: "/kontor/beskeder", label: "Beskeder", icon: "message" },
  // Storskærmen er en fuldskærmsside uden menuen.
  { href: "/storskaerm", label: "Storskærm", icon: "screen", adminOnly: true },
  {
    href: "/kontor/indstillinger",
    label: "Indstillinger",
    icon: "settings",
    adminOnly: true,
    children: [
      { href: "/kontor/indstillinger", label: "Generelt", icon: "settings" },
      { href: "/kontor/undervisere", label: "Undervisere", icon: "user" },
      { href: "/kontor/ydelser", label: "Ydelser og satser", icon: "tag" },
      { href: "/kontor/forloeb", label: "Forløb", icon: "list" },
      { href: "/kontor/ferie", label: "Ferie", icon: "sun", badge: "ferie" },
      { href: "/kontor/moduler", label: "Moduler og adgang", icon: "settings" },
      { href: "/kontor/log", label: "Ændringslog", icon: "list" },
    ],
  },
];

const undervisning: NavSection[] = [
  { href: "/undervisning/kurser", label: "Kurser", icon: "calendar", module: "kurser" },
  { href: "/undervisning/kursister", label: "Kursister", icon: "user", module: "kurser" },
  { href: "/undervisning/materialer", label: "Materialer", icon: "list", module: "vidensbank" },
  { href: "/undervisning/quiz", label: "Quiz", icon: "check", module: "quiz" },
  // Teori til storskærmen, klasseprøver og resultater (trin E12); tilvalg pr. skole (Platform).
  { href: "/undervisning/teori", label: "Teori", icon: "screen", module: "teori" },
];

export const navSections: Record<Area, NavSection[]> = { drift, undervisning };
