import Link from "next/link";
import { Box } from "@/core/ui/box";
import { formatDate } from "@/core/dates";
import { Pill } from "@/core/ui/pill";
import { dkDay, type StaffAttemptRow, type TheorySummary, type WeakTopic } from "@/modules/teori/results-data";
import { staffAttemptHref } from "@/modules/teori/paths";
import { attemptTitle } from "@/modules/teori/ui/student-theory";

const errorsText = (n: number) => (n === 1 ? "1 fejl" : `${n} fejl`);

// Teori på elevens side (trin E12 d): tallene, de seneste prøver (kan åbnes læs-kun) og svære emner.
export function StudentTheoryBox({
  summary,
  attempts,
  weak,
  access,
}: {
  summary: TheorySummary | undefined;
  attempts: StaffAttemptRow[];
  weak: WeakTopic[];
  access?: React.ReactNode; // kontorets valg af teorikategori (elever uden C-, C/E- eller D-forløb)
}) {
  if (!summary) {
    return (
      <Box title="Teori" hint="Ingen afleverede teoriprøver" collapsible>
        {access}
        <p className="text-sm text-muted">Eleven har ikke afleveret en teoriprøve i Vixx endnu.</p>
      </Box>
    );
  }
  const hint =
    summary.normal > 0
      ? `${summary.normal === 1 ? "1 normalprøve" : `${summary.normal} normalprøver`} · ${summary.normalPassed} bestået · seneste ${errorsText(summary.lastErrors ?? 0)}`
      : summary.other === 1 ? "1 prøve" : `${summary.other} prøver`;
  return (
    <Box title="Teori" hint={hint} collapsible>
      <div className="flex flex-col gap-4" data-testid="student-theory-box">
        {access}
        <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Normalprøver" value={`${summary.normal}`} sub={summary.normal ? `${summary.normalPassed} bestået` : undefined} />
          <Stat
            label="Seneste normalprøve"
            value={summary.lastErrors === null ? "–" : errorsText(summary.lastErrors)}
            sub={summary.lastPassed === null ? undefined : summary.lastPassed ? "Bestået" : "Ikke bestået"}
          />
          <Stat label="Bedste normalprøve" value={summary.bestErrors === null ? "–" : errorsText(summary.bestErrors)} />
          <Stat label="Emne- og klasseprøver" value={`${summary.other}`} sub={`Sidst ${formatDate(dkDay(summary.lastAt))}`} />
        </dl>

        {weak.length > 0 && (
          <div>
            <h3 className="mb-1.5 text-[15px] font-bold">Svære emner</h3>
            <ul className="flex flex-col gap-1" data-testid="student-theory-weak">
              {weak.map((w) => (
                <li key={w.topicId} className="flex items-center gap-3 text-[15px]">
                  <span className="flex-1">{w.label}</span>
                  <span className="text-sm text-muted">
                    {w.wrong} af {w.answered} forkert
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div>
          <h3 className="mb-1.5 text-[15px] font-bold">Seneste prøver</h3>
          <ul className="flex flex-col">
            {attempts.slice(0, 10).map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-3 border-b border-line py-2 last:border-b-0">
                <Link href={staffAttemptHref(a.id)} className="min-w-0 flex-1 font-semibold hover:text-accent-ink">
                  {attemptTitle(a)}
                </Link>
                <span className="text-sm text-muted">{formatDate(dkDay(a.finishedAt))}</span>
                <span className="text-sm">
                  {a.questions - a.errors} af {a.questions} rigtige
                </span>
                {a.passed !== null && <Pill tone={a.passed ? "ok" : "bad"}>{a.passed ? "Bestået" : "Ikke bestået"}</Pill>}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Box>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-[14px] bg-bg p-3">
      <dt className="text-[13px] text-muted">{label}</dt>
      <dd className="text-[20px] font-bold">{value}</dd>
      {sub && <dd className="text-[13px] text-muted">{sub}</dd>}
    </div>
  );
}
