import { requireRole } from "@/core/auth/session";
import { createClient } from "@/core/supabase/server";
import { type StudentTab } from "./student-nav";
import { StudentShell } from "./student-shell";

// Elevens app. Kørekortdelen vises som en telefon på en stor skærm; Kurser bredt (se StudentShell).
export default async function StudentLayout({ children }: LayoutProps<"/elev">) {
  const { user, membership } = await requireRole(["student"]);
  // Faner: kørekortelever har kalender, forløb og QR-kode; Kurser kun for elever på et kursus (Prompt B);
  // Teori, når skolen har tilvalget: elever på C, C/E og D, elever med en teorikategori fra kontoret og EU-elever
  // (trin E12).
  const supabase = await createClient();
  const [{ data: student }, { data: trainings }, { data: theory }, { data: eu }] = await Promise.all([
    supabase.from("students").select("course_id").eq("school_id", membership.schoolId).eq("user_id", user.id).maybeSingle(),
    supabase.rpc("student_trainings", { p_school: membership.schoolId }),
    supabase.rpc("student_theory", { p_school: membership.schoolId }),
    supabase.rpc("student_theory_eu", { p_school: membership.schoolId }),
  ]);
  const hasTheory = Boolean(theory) || ((eu as { lessons?: unknown[] } | null)?.lessons?.length ?? 0) > 0;
  const onCourse = Array.isArray(trainings) && trainings.length > 0;
  const show: StudentTab[] = student?.course_id
    ? ["kalender", "forloeb", ...(onCourse ? (["kurser"] as const) : []), ...(hasTheory ? (["teori"] as const) : []), "qr", "mere"]
    : ["kurser", ...(hasTheory ? (["teori"] as const) : []), "mere"];
  return (
    <StudentShell show={show} logo={membership.schoolLogo ?? null} schoolName={membership.schoolName}>
      {children}
    </StudentShell>
  );
}
