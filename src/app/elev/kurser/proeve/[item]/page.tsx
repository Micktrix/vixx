import { notFound } from "next/navigation";
import { requireRole } from "@/core/auth/session";
import { findItem, loadStudentCourses } from "@/modules/kurser/student-data";
import { PracticeRunner } from "@/modules/kurser/ui/practice-runner";
import { Screen } from "@/app/laerer/screen";

// En øveprøve (selvtest). Låste prøver vises ikke; databasen afviser dem også.
export default async function StudentPracticePage({ params }: PageProps<"/elev/kurser/proeve/[item]">) {
  const { membership } = await requireRole(["student"]);
  const { item } = await params;
  const found = findItem(await loadStudentCourses(membership.schoolId), item);
  if (!found || found.item.kind !== "practice" || !found.item.open) notFound();
  const backHref = `/elev/kurser/${found.course.id}`;
  return (
    <Screen title="Øveprøve" sub={found.course.name} back={{ href: backHref, label: found.course.name }}>
      <PracticeRunner
        itemId={item}
        title={found.item.title}
        best={found.item.best_score}
        max={found.item.max_score}
        attempts={found.item.attempts}
        backHref={backHref}
      />
    </Screen>
  );
}
