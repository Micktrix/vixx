import { notFound } from "next/navigation";
import { requireRole } from "@/core/auth/session";
import { loadStudentCoursesWithImages } from "@/modules/kurser/student-data";
import { StudentCourseView } from "@/modules/kurser/ui/student-courses";
import { CourseScreen } from "@/modules/kurser/ui/student-screen";

export default async function StudentCoursePage({ params }: PageProps<"/elev/kurser/[run]">) {
  const { membership } = await requireRole(["student"]);
  const { run } = await params;
  const courses = await loadStudentCoursesWithImages(membership.schoolId);
  const course = courses.find((c) => c.id === run);
  if (!course) notFound();
  return (
    <CourseScreen back={{ href: "/elev/kurser", label: "Mine kurser" }}>
      <StudentCourseView course={course} base="/elev/kurser" />
    </CourseScreen>
  );
}
