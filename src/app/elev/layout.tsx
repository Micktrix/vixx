import { requireRole } from "@/core/auth/session";
import { createClient } from "@/core/supabase/server";
import { StudentNav, type StudentTab } from "./student-nav";

// Elevens app. Mobil-først; på en stor skærm vises den som en telefon midt på siden, som lærer-appen.
export default async function StudentLayout({ children }: LayoutProps<"/elev">) {
  const { user, membership } = await requireRole(["student"]);
  // Faner: kørekortelever har kalender, forløb og QR-kode; Kurser kun for elever på et kursus (Prompt B).
  const supabase = await createClient();
  const [{ data: student }, { data: trainings }] = await Promise.all([
    supabase.from("students").select("course_id").eq("school_id", membership.schoolId).eq("user_id", user.id).maybeSingle(),
    supabase.rpc("student_trainings", { p_school: membership.schoolId }),
  ]);
  const onCourse = Array.isArray(trainings) && trainings.length > 0;
  const show: StudentTab[] = student?.course_id
    ? ["kalender", "forloeb", ...(onCourse ? (["kurser"] as const) : []), "qr", "mere"]
    : ["kurser", "mere"];
  return (
    <div className="flex h-dvh justify-center sm:p-5">
      <div className="flex w-full flex-col overflow-hidden bg-bg sm:max-h-[844px] sm:max-w-[400px] sm:rounded-[36px] sm:border sm:border-line sm:shadow-[0_20px_50px_-30px_rgba(38,36,34,0.35)]">
        {membership.schoolLogo && (
          <div className="flex items-center gap-2 px-5 pt-[calc(10px+env(safe-area-inset-top))]" data-testid="school-logo">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={membership.schoolLogo} alt={membership.schoolName} className="h-7 max-w-[140px] object-contain" />
          </div>
        )}
        <div className="flex min-h-0 flex-1 flex-col">{children}</div>
        <StudentNav show={show} />
      </div>
    </div>
  );
}
