import { loadBehind } from "../../kontor/elever/behind-data";
import { BehindList, MineToggle } from "../../kontor/elever/behind-list";
import { Screen } from "../screen";
import { getTeacher } from "../teacher-data";

// Lærerens app: "Elever der skal køres" (trin E15). "Planlæg" åbner "Planlæg undervisning" med eleven valgt.
export default async function TeacherBehindPage({ searchParams }: PageProps<"/laerer/bagud">) {
  const teacher = await getTeacher();
  const sp = await searchParams;
  const rows = await loadBehind(teacher.membership.schoolId);
  const mine = sp.mine === "1";
  const shown = mine ? rows.filter((r) => r.instructorIds.includes(teacher.instructorId)) : rows;

  return (
    <Screen title="Skal køres" sub="Bagud i forhold til holdet" back={{ href: "/laerer", label: "Kalender" }}>
      <MineToggle base="/laerer/bagud" mine={mine} />
      <BehindList
        rows={shown}
        planHref={(r) => `/laerer/planlaeg?elev=${r.studentId}`}
        empty={mine ? "Ingen af dine faste elever er bagud i forhold til holdet." : "Ingen elever er bagud i forhold til holdet."}
      />
    </Screen>
  );
}
