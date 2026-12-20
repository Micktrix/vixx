import { notFound } from "next/navigation";
import { requireRole } from "@/core/auth/session";
import { CourseScreen } from "@/core/ui/student-screen";
import { loadStudentTheory } from "@/modules/teori/student-data";
import { StudentTheoryView } from "@/modules/teori/ui/student-theory";

export const metadata = { title: "Teori · Vixx" };

export default async function StudentTheoryPage() {
  const { membership } = await requireRole(["student"]);
  const theory = await loadStudentTheory(membership.schoolId);
  if (!theory) notFound();
  return (
    <CourseScreen title="Teori">
      <StudentTheoryView theory={theory} />
    </CourseScreen>
  );
}
