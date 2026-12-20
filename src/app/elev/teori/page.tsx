import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/core/auth/session";
import { CourseScreen } from "@/core/ui/student-screen";
import { STUDENT_TEORI } from "@/modules/teori/paths";
import { loadStudentLessons, loadStudentModules, loadStudentTheory } from "@/modules/teori/student-data";
import { ClassJoinForm } from "@/modules/teori/ui/class-join";
import { StudentLessonsView } from "@/modules/teori/ui/student-lessons";
import { StudentTheoryView } from "@/modules/teori/ui/student-theory";

export const metadata = { title: "Teori · Vixx" };

// Elevens teori i to afsnit: Undervisning (lektioner) og Prøver. Uden lektioner starter siden i Prøver.
export default async function StudentTheoryPage({ searchParams }: PageProps<"/elev/teori">) {
  const { membership } = await requireRole(["student"]);
  const [theory, lessons] = await Promise.all([loadStudentTheory(membership.schoolId), loadStudentLessons(membership.schoolId)]);
  if (!theory) notFound();
  const modules = await loadStudentModules(theory.category.code);
  const sp = await searchParams;
  const view = sp.vis === "proever" || sp.vis === "undervisning" ? sp.vis : lessons.size ? "undervisning" : "proever";

  return (
    <CourseScreen title="Teori">
      <nav aria-label="Teoriens afsnit" className="flex gap-1 border-b border-line" data-testid="student-theory-tabs">
        {(
          [
            ["undervisning", "Undervisning"],
            ["proever", "Prøver"],
          ] as const
        ).map(([key, label]) => (
          <Link
            key={key}
            href={`${STUDENT_TEORI}?vis=${key}`}
            aria-current={view === key ? "page" : undefined}
            className={`-mb-px border-b-2 px-4 py-2.5 text-[16px] font-bold ${view === key ? "border-accent text-accent-ink" : "border-transparent text-muted hover:text-ink"}`}
          >
            {label}
          </Link>
        ))}
      </nav>
      {view === "undervisning" ? (
        <StudentLessonsView theory={theory} lessons={lessons} modules={modules} />
      ) : (
        <>
          <ClassJoinForm compact />
          <StudentTheoryView theory={theory} />
        </>
      )}
    </CourseScreen>
  );
}
