import { notFound } from "next/navigation";
import { requireRole } from "@/core/auth/session";
import { createClient } from "@/core/supabase/server";
import { Screen } from "@/app/laerer/screen";

// Elevens app → Mine kurser. Tom indtil kursusmodulet (Prompt B) bygges; fanen i bundmenuen kommer med det.
export default async function StudentCoursesPage() {
  const { membership } = await requireRole(["student"]);
  const supabase = await createClient();
  const { data: enabled } = await supabase.rpc("module_enabled", { p_school: membership.schoolId, p_module: "kurser" });
  if (!enabled) notFound();
  return (
    <Screen title="Mine kurser" sub={membership.schoolName}>
      <p className="rounded-[20px] bg-surface p-[18px] text-muted shadow-card">Du er ikke på et kursus lige nu.</p>
    </Screen>
  );
}
