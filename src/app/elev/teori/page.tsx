import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/core/auth/session";
import { CourseScreen } from "@/core/ui/student-screen";
import { STUDENT_TEORI } from "@/modules/teori/paths";
import { loadStudentEu, loadStudentLessons, loadStudentModules, loadStudentTheory } from "@/modules/teori/student-data";
import { ClassJoinForm } from "@/modules/teori/ui/class-join";
import { StudentEuLessons, StudentLessonsView } from "@/modules/teori/ui/student-lessons";
import { StudentTheoryView } from "@/modules/teori/ui/student-theory";

export const metadata = { title: "Teori · Vixx" };

// Elevens teori i to afsnit: Undervisning (lektioner) og Prøver. Uden lektioner starter siden i Prøver.
export default async function StudentTheoryPage({ searchParams }: PageProps<"/elev/teori">) {
  const { membership } = await requireRole(["student"]);
  const [theory, lessons, eu] = await Promise.all([
    loadStudentTheory(membership.schoolId),
    loadStudentLessons(membership.schoolId),
    loadStudentEu(membership.schoolId),
  ]);
  const euLessons = eu && eu.lessons.size > 0 ? eu : null;
  if (!theory && !euLessons) notFound();
  // Kun EU (ingen kørekortteori): kun EU-lektionerne.
  if (!theory)
    return (
      <CourseScreen title="Teori">
        <StudentEuLessons eu={euLessons!} />
      </CourseScreen>
    );
  const modules = await loadStudentModules(theory.category.code);
  const sp = await searchParams;
  const view = sp.vis === "proever" || sp.vis === "undervisning" ? sp.vis : lessons.size || euLessons ? "undervisning" : "proever";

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
        <>
          {(lessons.size > 0 || !euLessons) && <StudentLessonsView theory={theory} lessons={lessons} modules={modules} />}
          {euLessons && <StudentEuLessons eu={euLessons} />}
        </>
      ) : (
        <>
          <ClassJoinForm compact />
          <StudentTheoryView theory={theory} />
        </>
      )}
    </CourseScreen>
  );
}
