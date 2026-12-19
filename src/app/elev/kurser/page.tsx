import { notFound } from "next/navigation";
import { requireRole } from "@/core/auth/session";
import { createClient } from "@/core/supabase/server";
import { loadStudentCourses } from "@/modules/kurser/student-data";
import { StudentCourseList } from "@/modules/kurser/ui/student-courses";
import { Screen } from "@/app/laerer/screen";

// Elevens app → Mine kurser: de kurser, eleven er med på, og som ikke er meldt færdige.
export default async function StudentCoursesPage() {
  const { membership } = await requireRole(["student"]);
  const supabase = await createClient();
  const { data: enabled } = await supabase.rpc("module_enabled", {
    p_school: membership.schoolId,
    p_module: "kurser",
  });
  if (!enabled) notFound();
  const courses = await loadStudentCourses(membership.schoolId);
  return (
    <Screen title="Mine kurser" sub={membership.schoolName}>
      <StudentCourseList courses={courses} base="/elev/kurser" />
    </Screen>
  );
}
