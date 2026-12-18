import Link from "next/link";
import { formatDate } from "@/lib/dates";
import type { BehindRow } from "./behind-data";

const num = (n: number) => (Math.round(n * 10) / 10).toLocaleString("da-DK");

// "Elever der skal køres": én linje pr. elev og forløb med, hvor langt eleven er i forhold til holdet, næste planlagte
// lektion og en knap til at planlægge. Bruges på computeren og i lærerens app.
export function BehindList({ rows, planHref, empty }: { rows: BehindRow[]; planHref: (r: BehindRow) => string; empty: string }) {
  if (!rows.length) return <p className="rounded-[16px] border border-line bg-surface px-4 py-3 text-[15px] text-muted">{empty}</p>;
  return (
    <ul className="flex flex-col gap-2" data-testid="behind-list">
      {rows.map((r) => (
        <li
          key={`${r.studentId}:${r.what}`}
          className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-line bg-surface px-4 py-3"
          data-testid="behind-row"
        >
          <span className="flex min-w-0 flex-col">
            <b className="text-[15px]">
              {r.name} <span className="font-normal text-muted">· {r.teamName}</span>
            </b>
            <span className="text-[14px]">
              <span className="font-semibold text-accent-ink">
                {num(r.gap)} {r.unit} efter holdet
              </span>{" "}
              <span className="text-muted">
                ({r.what}: {num(r.mine)} kørt, holdet {num(r.avg)} i snit)
              </span>
            </span>
            <span className={`text-[13px] ${r.nextPlanned ? "text-muted" : "font-semibold text-bad"}`}>
              {r.nextPlanned ? `Næste planlagte: ${formatDate(r.nextPlanned)}` : "Intet planlagt"}
            </span>
          </span>
          <Link
            href={planHref(r)}
            className="inline-flex h-10 shrink-0 items-center rounded-[10px] border border-accent bg-accent px-3 text-sm font-bold text-on-accent"
          >
            Planlæg
          </Link>
        </li>
      ))}
    </ul>
  );
}

// "Mine elever" / "Alle elever" (kun for lærere, der har faste elever).
export function MineToggle({ base, mine }: { base: string; mine: boolean }) {
  const cls = (on: boolean) => `rounded-lg px-3.5 py-1.5 text-sm font-semibold ${on ? "bg-accent-bg text-accent-ink" : "text-muted"}`;
  return (
    <nav aria-label="Elever" className="flex w-fit rounded-[10px] border border-line2 bg-surface p-0.5">
      <Link href={`${base}?mine=1`} aria-current={mine ? "page" : undefined} className={cls(mine)}>
        Mine elever
      </Link>
      <Link href={base} aria-current={!mine ? "page" : undefined} className={cls(!mine)}>
        Alle elever
      </Link>
    </nav>
  );
}
