import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/core/auth/session";
import { toPlan } from "@/modules/drift/schedule";
import { createClient } from "@/core/supabase/server";
import { StudentMissing, loadActiveTeachers } from "../../student-missing";

// Computeren: planlæg én elev direkte med en underviser (fra "Elever der skal køres", Michael 16. dec. 2026): det,
// eleven mangler, med planlæg-boksen (underviser, dato og tid), som på holdtavlen.
export default async function PlanStudentPage({ params }: PageProps<"/kontor/elever/[id]/planlaeg">) {
  const { id } = await params;
  const { membership } = await requireRole(["admin", "office"]);
  const supabase = await createClient();
  const [{ data: student }, { data: school }, teachers] = await Promise.all([
    supabase.from("students").select("id, team_id, profiles(full_name)").eq("id", id).maybeSingle(),
    supabase.from("schools").select("lesson_minutes, lesson_starts").eq("id", membership.schoolId).single(),
    loadActiveTeachers(membership.schoolId),
  ]);
  if (!student) notFound();

  return (
    <>
      <header className="flex flex-col gap-1">
        <Link href="/kontor/elever/bagud" className="text-sm font-semibold text-muted hover:text-ink">
          ‹ Elever der skal køres
        </Link>
        <h1 className="text-[30px] font-bold">Planlæg {(student.profiles as unknown as { full_name: string } | null)?.full_name}</h1>
        <p className="flex gap-3 text-sm">
          <Link href={`/kontor/elever/${student.id}`} className="font-semibold text-accent-ink underline underline-offset-[3px]">
            Elevens side
          </Link>
          {student.team_id && (
            <Link href={`/kontor/elever/hold/${student.team_id}`} className="font-semibold text-accent-ink underline underline-offset-[3px]">
              Holdtavlen
            </Link>
          )}
        </p>
      </header>
      <div className="max-w-[640px]">
        <StudentMissing
          schoolId={membership.schoolId}
          studentId={student.id}
          teachers={teachers}
          plan={toPlan(school?.lesson_starts, school?.lesson_minutes ?? 45)}
          note={'Lektionen kommer i underviserens og elevens kalender. Den tæller ikke i lønnen; læreren trykker selv "Til løn", når den er kørt.'}
        />
      </div>
    </>
  );
}
