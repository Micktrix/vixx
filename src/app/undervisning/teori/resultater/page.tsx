import Link from "next/link";
import { requireArea } from "@/core/areas";
import { formatDate } from "@/core/dates";
import { Pill } from "@/core/ui/pill";
import { inputClass } from "@/core/ui/styles";
import { createClient } from "@/core/supabase/server";
import { STAFF_TEORI } from "@/modules/teori/paths";
import { dkDay, loadTheoryResults } from "@/modules/teori/results-data";

export const metadata = { title: "Teoriresultater · Undervisning · Vixx" };

const card = "flex flex-col gap-3 rounded-[20px] bg-surface p-[18px] shadow-card";
const THEORY_CATEGORIES = ["C", "CE", "D"];

// Holdoversigt over elevernes teoriprøver (trin E12 d). Måler kun eleverne. Kun aktive elever på C, C/E og D,
// eller med afleverede prøver.
export default async function TheoryResultsPage({ searchParams }: PageProps<"/undervisning/teori/resultater">) {
  const { membership } = await requireArea("undervisning");
  const supabase = await createClient();
  const [results, { data: teams }, { data: students }, { data: courses }] = await Promise.all([
    loadTheoryResults(membership.schoolId),
    supabase.from("teams").select("id, name").eq("school_id", membership.schoolId).eq("active", true).order("name"),
    supabase
      .from("students")
      .select("id, team_id, course_id, profiles(full_name)")
      .eq("school_id", membership.schoolId)
      .eq("active", true)
      .eq("is_demo", false),
    supabase.from("courses").select("id, category_code").eq("school_id", membership.schoolId),
  ]);
  const categoryOf = new Map((courses ?? []).map((c) => [c.id, c.category_code as string]));
  const sp = await searchParams;
  const team = typeof sp.hold === "string" ? sp.hold : "";
  const rows = (students ?? [])
    .map((s) => ({
      id: s.id,
      teamId: s.team_id,
      name: (s.profiles as unknown as { full_name: string } | null)?.full_name ?? "",
      category: (s.course_id && categoryOf.get(s.course_id)) || "",
      r: results.get(s.id),
    }))
    .filter((s) => s.r || THEORY_CATEGORIES.includes(s.category))
    .filter((s) => !team || s.teamId === team)
    .sort((a, b) => a.name.localeCompare(b.name, "da"));
  const teamName = new Map((teams ?? []).map((t) => [t.id, t.name]));

  return (
    <>
      <header>
        <Link href={STAFF_TEORI} className="text-sm text-muted hover:text-ink">
          ← Teori
        </Link>
        <h1 className="text-[30px] font-bold">Teoriresultater</h1>
        <p className="mt-1 max-w-[720px] text-muted">Elevernes afleverede teoriprøver i Vixx. Tryk på en elev for at se prøverne og de svære emner.</p>
      </header>
      <form method="get" className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Hold
          <select name="hold" defaultValue={team} className={`${inputClass} min-w-[220px]`}>
            <option value="">Alle elever</option>
            {(teams ?? []).map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="h-[44px] rounded-full border border-line2 bg-surface px-4 font-bold">
          Vis
        </button>
      </form>
      <section className={card}>
        {!rows.length ? (
          <p className="text-muted">Ingen elever med teori her.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[15px] whitespace-nowrap" data-testid="theory-results">
              <thead className="text-[13px] text-muted">
                <tr className="border-b border-line">
                  <th className="py-2 pr-3 font-semibold">Elev</th>
                  <th className="py-2 pr-3 font-semibold">Hold</th>
                  <th className="py-2 pr-3 font-semibold">Normalprøver</th>
                  <th className="py-2 pr-3 font-semibold">Seneste</th>
                  <th className="py-2 pr-3 font-semibold">Bedste</th>
                  <th className="py-2 pr-3 font-semibold">Emne/klasse</th>
                  <th className="py-2 font-semibold">Sidst</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((s) => (
                  <tr key={s.id} className="border-b border-line last:border-b-0">
                    <td className="py-2 pr-3">
                      <Link href={`/kontor/elever/${s.id}`} className="font-semibold hover:text-accent-ink">
                        {s.name}
                      </Link>
                    </td>
                    <td className="py-2 pr-3 text-muted">{s.teamId ? (teamName.get(s.teamId) ?? "") : "–"}</td>
                    <td className="py-2 pr-3">{s.r?.normal ? `${s.r.normal} (${s.r.normalPassed} bestået)` : "–"}</td>
                    <td className="py-2 pr-3">
                      {s.r?.lastErrors == null ? (
                        "–"
                      ) : (
                        <span className="flex items-center gap-2">
                          {s.r.lastErrors} fejl
                          {s.r.lastPassed !== null && <Pill tone={s.r.lastPassed ? "ok" : "bad"}>{s.r.lastPassed ? "Bestået" : "Ikke bestået"}</Pill>}
                        </span>
                      )}
                    </td>
                    <td className="py-2 pr-3">{s.r?.bestErrors == null ? "–" : `${s.r.bestErrors} fejl`}</td>
                    <td className="py-2 pr-3">{s.r?.other || "–"}</td>
                    <td className="py-2 text-muted">{s.r ? formatDate(dkDay(s.r.lastAt)) : "Ingen prøver"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
