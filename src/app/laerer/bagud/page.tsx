import Link from "next/link";
import { loadBehind } from "../../kontor/elever/behind-data";
import { BehindList, MineToggle } from "../../kontor/elever/behind-list";
import { Screen } from "../screen";
import { getTeacher } from "../teacher-data";

// Lærerens app → "Planlæg" (Michael 16. dec. 2026): "Planlæg undervisning" (vælg elev) og "Anden lektion" øverst, og
// "Skal køres" (trin E15) under; "Planlæg" ud for en elev åbner "Planlæg undervisning" med eleven valgt.
export default async function TeacherBehindPage({ searchParams }: PageProps<"/laerer/bagud">) {
  const teacher = await getTeacher();
  const sp = await searchParams;
  const rows = await loadBehind(teacher.membership.schoolId);
  const mine = sp.mine === "1";
  const shown = mine ? rows.filter((r) => r.instructorIds.includes(teacher.instructorId)) : rows;

  return (
    <Screen title="Planlæg" sub={teacher.membership.schoolName}>
      <Link
        href="/laerer/planlaeg"
        className="flex h-12 w-full items-center justify-center rounded-[14px] border border-accent bg-accent text-[15px] font-bold text-on-accent"
      >
        + Planlæg undervisning
      </Link>
      <Link href="/laerer/planlaeg?anden=1" className="text-center text-sm font-semibold text-accent-ink underline underline-offset-[3px]">
        Anden lektion (uden lektionsplan)
      </Link>
      <h2 className="mt-2 text-lg font-bold">
        Skal køres <span className="text-[14px] font-normal text-muted">· bagud i forhold til holdet</span>
      </h2>
      <MineToggle base="/laerer/bagud" mine={mine} />
      <BehindList
        rows={shown}
        planHref={(r) => `/laerer/planlaeg?elev=${r.studentId}`}
        empty={mine ? "Ingen af dine faste elever er bagud i forhold til holdet." : "Ingen elever er bagud i forhold til holdet."}
      />
    </Screen>
  );
}
