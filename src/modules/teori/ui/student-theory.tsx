import Link from "next/link";
import { ActionForm } from "@/core/ui/form";
import { Pill } from "@/core/ui/pill";
import { startTheory } from "@/modules/teori/student-actions";
import type { StudentTheory } from "@/modules/teori/student-data";
import { STUDENT_TEORI } from "@/modules/teori/paths";
import { topicLabel, topicTree } from "@/modules/teori/topics";

const card = "flex flex-col gap-3 rounded-[20px] bg-surface p-[18px] shadow-card";

const when = (iso: string) =>
  new Intl.DateTimeFormat("da-DK", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Copenhagen" })
    .format(new Date(iso))
    .replace(/^./, (c) => c.toUpperCase());

export function StartButton({ topicId, label, primary = true }: { topicId?: string; label: string; primary?: boolean }) {
  return (
    <ActionForm action={startTheory} submitLabel={label} pendingLabel="Starter …" primary={primary} className="flex flex-col gap-1">
      {topicId && <input type="hidden" name="topicId" value={topicId} />}
    </ActionForm>
  );
}

// Elevens prøver: normalprøve, emneprøver, svære emner og seneste resultater.
export function StudentTheoryView({ theory }: { theory: StudentTheory }) {
  const { category, attempts, weak } = theory;
  const open = attempts.find((a) => !a.finishedAt);
  const tree = topicTree(theory.topics);
  const total = theory.topics.reduce((n, t) => n + t.questions, 0);
  const rules = [
    `${category.testImages} billeder`,
    category.timeMinutes ? `${category.timeMinutes} minutter` : "ingen tidsgrænse",
    `bestået med højst ${category.maxErrors} fejl`,
  ].join(" · ");

  return (
    <div className="flex flex-col gap-4" data-testid="student-theory">
      <section className="flex flex-col gap-3 rounded-[24px] bg-accent p-6 text-on-accent">
        <p className="text-sm font-semibold opacity-85">Teori · {category.name}</p>
        <h2 className="text-[26px] leading-tight font-bold">Øv dig til teoriprøven</h2>
        <p className="text-[15px] opacity-90">
          Hver prøve er ny: billeder og spørgsmål trækkes tilfældigt fra {total} spørgsmål. Normalprøven er som den rigtige: {rules}.
        </p>
        <div className="flex flex-wrap gap-3">
          {open ? (
            <Link href={`${STUDENT_TEORI}/${open.id}`} className="inline-flex h-11 items-center rounded-full bg-surface px-5 text-[15px] font-bold text-accent-ink">
              Fortsæt din prøve →
            </Link>
          ) : null}
          {total > 0 ? (
            <div className="[&_button]:border-surface [&_button]:bg-surface [&_button]:text-accent-ink">
              <StartButton label={open ? "Start en ny normalprøve" : "Start normalprøve"} />
            </div>
          ) : (
            <p className="text-sm font-semibold">Der er ingen spørgsmål endnu.</p>
          )}
        </div>
      </section>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <section className={card}>
        <div>
          <h2 className="text-lg font-bold">Øv et emne</h2>
          <p className="text-sm text-muted">Kortere prøver uden tid med spørgsmål fra ét emne.</p>
        </div>
        <ul className="flex flex-col" data-testid="theory-topics">
          {tree.map((t) => {
            const questions = t.questions + t.children.reduce((n, c) => n + c.questions, 0);
            return (
              <li key={t.id} className="border-b border-line py-2.5 last:border-b-0">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="min-w-0 flex-1">
                    <b>{topicLabel(t)}</b>
                    <span className="block text-sm text-muted">{questions} spørgsmål</span>
                  </span>
                  {questions > 0 && <StartButton topicId={t.id} label="Øv emnet" primary={false} />}
                </div>
                {t.children.filter((c) => c.questions > 0).length > 0 && (
                  <ul className="mt-1 flex flex-col pl-5">
                    {t.children
                      .filter((c) => c.questions > 0)
                      .map((c) => (
                        <li key={c.id} className="flex flex-wrap items-center gap-3 py-1.5">
                          <span className="min-w-0 flex-1">
                            {topicLabel(c)} <span className="text-sm text-muted">· {c.questions} spørgsmål</span>
                          </span>
                          <StartButton topicId={c.id} label="Øv" primary={false} />
                        </li>
                      ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      </section>

        <div className="flex flex-col gap-4">
      {weak.length > 0 && (
        <section className={card}>
          <h2 className="text-lg font-bold">Det, du har sværest ved</h2>
          <ul className="flex flex-col">
            {weak.slice(0, 5).map((w) => (
              <li key={w.topicId} className="flex flex-wrap items-center gap-3 border-b border-line py-2.5 last:border-b-0">
                <span className="min-w-0 flex-1">
                  <b>{topicLabel(w)}</b>
                  <span className="block text-sm text-muted">
                    {w.wrong} {w.wrong === 1 ? "forkert" : "forkerte"} af {w.answered} svar
                  </span>
                </span>
                <StartButton topicId={w.topicId} label="Øv emnet" primary={false} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {attempts.length > 0 && (
        <section className={card}>
          <h2 className="text-lg font-bold">Dine seneste prøver</h2>
          <ul className="flex flex-col" data-testid="theory-attempts">
            {attempts.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-3 border-b border-line py-2.5 last:border-b-0">
                <span className="min-w-0 flex-1">
                  <b>{attemptTitle(a)}</b>
                  <span className="block text-sm text-muted">{when(a.startedAt)}</span>
                </span>
                {a.finishedAt ? (
                  <>
                    {a.passed !== null && <Pill tone={a.passed ? "ok" : "bad"}>{a.passed ? "Bestået" : "Ikke bestået"}</Pill>}
                    <span className="text-sm">
                      {a.questions - (a.errors ?? 0)} af {a.questions} rigtige
                    </span>
                    <Link href={`${STUDENT_TEORI}/${a.id}`} className="text-sm font-semibold text-accent-ink underline">
                      Se gennemgang
                    </Link>
                  </>
                ) : (
                  <Link href={`${STUDENT_TEORI}/${a.id}`} className="text-sm font-semibold text-accent-ink underline">
                    Fortsæt
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
        </div>
      </div>
    </div>
  );
}

export const attemptTitle = (a: { kind: "normal" | "topic" | "class"; topicTitle: string | null }) =>
  a.kind === "normal" ? "Normalprøve" : a.kind === "class" ? (/klasseprøve/i.test(a.topicTitle ?? "") ? a.topicTitle! : `Klasseprøve · ${a.topicTitle ?? ""}`) : `Emneprøve · ${a.topicTitle ?? ""}`;
