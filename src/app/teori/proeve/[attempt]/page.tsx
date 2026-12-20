import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/core/auth/session";
import { formatDate } from "@/core/dates";
import { dkDay, loadStaffAttempt } from "@/modules/teori/results-data";
import { attemptTitle } from "@/modules/teori/ui/student-theory";
import { TheoryReview } from "@/modules/teori/ui/theory-review";
import { createClient } from "@/core/supabase/server";

export const metadata = { title: "Teoriprøve · Vixx" };

// En elevs afleverede teoriprøve læs-kun for skolens personale (trin E12 d). Funktionen tjekker adgangen.
export default async function StaffAttemptPage({ params }: PageProps<"/teori/proeve/[attempt]">) {
  const { membership } = await requireRole(["admin", "office"]);
  const { attempt: id } = await params;
  const attempt = await loadStaffAttempt(membership.schoolId, id);
  if (!attempt) notFound();
  const supabase = await createClient();
  const { data: student } = await supabase.from("students").select("profiles(full_name)").eq("id", attempt.studentId).maybeSingle();
  const name = (student?.profiles as unknown as { full_name: string } | null)?.full_name ?? "Eleven";
  return (
    <main className="mx-auto flex w-full max-w-[1100px] flex-col gap-5 px-5 py-6">
      <Link href={`/kontor/elever/${attempt.studentId}`} className="w-fit rounded-full border border-line bg-surface px-4 py-2 text-sm font-bold">
        ← Tilbage til {name}
      </Link>
      <header>
        <p className="text-sm text-muted">
          {name} · afleveret {formatDate(dkDay(attempt.finishedAt!))} · kun til gennemsyn
        </p>
        <h1 className="text-[28px] font-bold">{attemptTitle(attempt)}</h1>
      </header>
      <TheoryReview attempt={attempt} staff />
    </main>
  );
}
