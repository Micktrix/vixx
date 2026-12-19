import { notFound } from "next/navigation";
import { requireRole } from "@/core/auth/session";
import { loadStudentCourses } from "@/modules/kurser/student-data";
import { StudentCourseView } from "@/modules/kurser/ui/student-courses";
import { Screen } from "@/app/laerer/screen";

export default async function StudentCoursePage({ params }: PageProps<"/elev/kurser/[run]">) {
  const { membership } = await requireRole(["student"]);
  const { run } = await params;
  const courses = await loadStudentCourses(membership.schoolId);
  const course = courses.find((c) => c.id === run);
  if (!course) notFound();
  return (
    <Screen title={course.name} sub="Mine kurser" back={{ href: "/elev/kurser", label: "Mine kurser" }}>
      <StudentCourseView course={course} base="/elev/kurser" />
    </Screen>
  );
}
