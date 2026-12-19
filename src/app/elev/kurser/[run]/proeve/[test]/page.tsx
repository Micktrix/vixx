import { notFound } from "next/navigation";
import { requireRole } from "@/core/auth/session";
import { loadStudentCourses } from "@/modules/kurser/student-data";
import { PracticeRunner } from "@/modules/kurser/ui/practice-runner";
import { CourseScreen } from "@/modules/kurser/ui/student-screen";

// En øveprøve (selvtest). Låste prøver vises ikke; databasen afviser dem også.
export default async function StudentPracticePage({ params }: PageProps<"/elev/kurser/[run]/proeve/[test]">) {
  const { membership } = await requireRole(["student"]);
  const { run, test: testId } = await params;
  const course = (await loadStudentCourses(membership.schoolId)).find((c) => c.id === run);
  const test = course?.tests.find((t) => t.id === testId);
  if (!course || !test || !test.open) notFound();
  const backHref = `/elev/kurser/${course.id}`;
  return (
    <CourseScreen title={test.title} sub={`Øveprøve · ${course.name}`} back={{ href: backHref, label: `Tilbage til ${course.name}` }}>
      <PracticeRunner
        runId={run}
        itemId={testId}
        title={test.title}
        best={test.best_score}
        max={test.max_score}
        attempts={test.attempts}
        backHref={backHref}
      />
    </CourseScreen>
  );
}
