import { notFound, redirect } from "next/navigation";
import { requireRole } from "@/core/auth/session";
import { createClient } from "@/core/supabase/server";
import { StudentHome } from "./student-home";

export default async function StudentHomePage() {
  const { user, membership } = await requireRole(["student"]);
  const supabase = await createClient();
  const { data: student } = await supabase
    .from("students")
    .select("id, course_id")
    .eq("school_id", membership.schoolId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!student) notFound();
  // Kursister (uden kørekortforløb) lander på deres kurser.
  if (!student.course_id) redirect("/elev/kurser");

  return <StudentHome studentId={student.id} firstName={user.fullName.split(" ")[0]} schoolName={membership.schoolName} />;
}
