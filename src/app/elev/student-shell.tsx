"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { StudentNav, type StudentTab } from "./student-nav";

// Rammen om elevens app. Kørekortdelen er mobil-først og vises som en telefon på en stor skærm.
// Kurser (og alt for kursister uden kørekortforløb) bruges ved en computer: på en stor skærm fylder
// siden hele bredden med menuen øverst; på telefonen er den som resten af appen.
export function StudentShell({
  show,
  logo,
  schoolName,
  children,
}: {
  show: StudentTab[];
  logo: string | null;
  schoolName: string;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const wide = pathname.startsWith("/elev/kurser") || pathname.startsWith("/elev/teori") || !show.includes("kalender");
  // Teorien tages ved en computer som den rigtige prøve og får hele bredden.
  const exam = pathname.startsWith("/elev/teori");
  const logoImg = logo && (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={logo} alt={schoolName} className="h-7 max-w-[140px] object-contain" />
  );

  if (!wide) {
    return (
      <div className="flex h-dvh justify-center sm:p-5">
        <div className="flex w-full flex-col overflow-hidden bg-bg sm:max-h-[844px] sm:max-w-[400px] sm:rounded-[36px] sm:border sm:border-line sm:shadow-[0_20px_50px_-30px_rgba(38,36,34,0.35)]">
          {logoImg && (
            <div className="flex items-center gap-2 px-5 pt-[calc(10px+env(safe-area-inset-top))]" data-testid="school-logo">
              {logoImg}
            </div>
          )}
          <div className="flex min-h-0 flex-1 flex-col">{children}</div>
          <StudentNav show={show} />
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-dvh flex-col bg-bg">
      <header className="hidden h-16 shrink-0 items-center justify-between gap-6 border-b border-line bg-surface px-8 sm:flex">
        {logoImg ?? <b className="text-lg">{schoolName}</b>}
        <StudentNav show={show} variant="top" />
      </header>
      {logoImg && (
        <div className="flex items-center gap-2 px-5 pt-[calc(10px+env(safe-area-inset-top))] sm:hidden" data-testid="school-logo">
          {logoImg}
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-auto">
        <div className={`mx-auto flex min-h-full w-full ${exam ? "max-w-[1280px]" : "max-w-3xl"} flex-col sm:py-4`}>{children}</div>
      </div>
      <div className="sm:hidden">
        <StudentNav show={show} />
      </div>
    </div>
  );
}
