import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/core/auth/session";
import { formatPhone } from "@/core/phone";
import { ActionForm, TextField } from "@/core/ui/form";
import { Pill } from "@/core/ui/pill";
import { inputClass } from "@/core/ui/styles";
import { BASE } from "@/modules/kurser/paths";
import { questionErrors, studentProgress } from "@/modules/kurser/progress";
import { addExistingParticipant, deleteRun, finishRun, removeParticipant, reopenRun, unlockTest, updateRun } from "@/modules/kurser/training-actions";
import { loadRun, loadTrainees, type RunData } from "@/modules/kurser/training-data";
import { box, Field, span, STATUS, time } from "@/modules/kurser/ui/parts";
import { QuickAdd } from "@/modules/kurser/ui/quick-add";

const TABS = [
  { key: "proever", label: "Prøver" },
  { key: "fremskridt", label: "Fremskridt" },
  { key: "fejl", label: "Fejl i prøverne" },
  { key: "deltagere", label: "Deltagere" },
] as const;
type Tab = (typeof TABS)[number]["key"];
type Href = (t: Tab, elev?: string) => string;

// Et hold: lås prøverne op, følg eleverne og tilføj deltagere.
export async function RunView({ id, tab: rawTab, studentId }: { id: string; tab?: string; studentId?: string }) {
  const { membership } = await requireRole(["admin", "office"]);
  const run = await loadRun(id);
  if (!run || run.schoolId !== membership.schoolId) notFound();
  const tab: Tab = TABS.some((t) => t.key === rawTab) ? (rawTab as Tab) : run.participants.length ? "proever" : "deltagere";
  const isAdmin = membership.role === "admin";
  const href: Href = (t, elev) => `${BASE}/hold/${run.id}?fane=${t}${elev ? `&elev=${elev}` : ""}`;

  return (
    <div className="flex flex-col gap-4">
      <Link href={`${BASE}/${run.categoryId}`} className="text-sm font-semibold text-muted hover:text-ink">
        ‹ {run.categoryName}
      </Link>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-muted">
            {run.categoryName} · {span(run.startsOn, run.endsOn)}
          </p>
          <h1 className="flex flex-wrap items-center gap-2 text-[28px] font-bold">
            {run.name} <Pill tone={STATUS[run.status].tone}>{STATUS[run.status].label}</Pill>
          </h1>
        </div>
        {run.finishedAt ? (
          <div className="flex flex-col items-end gap-1">
            <p className="text-sm text-muted">
              Meldt færdigt af {run.finishedByName}, {time(run.finishedAt)}
            </p>
            {isAdmin && (
              <ActionForm action={reopenRun} submitLabel="Fortryd" pendingLabel="…" primary={false} confirmText="Fortryd færdigmeldingen? Eleverne kan så se kurset igen.">
                <input type="hidden" name="id" value={run.id} />
              </ActionForm>
            )}
          </div>
        ) : (
          <ActionForm action={finishRun} submitLabel="Meld holdet færdigt" pendingLabel="…" primary={false} confirmText={`Meld "${run.name}" færdigt? Kurset forsvinder for eleverne, men resultaterne gemmes.`}>
            <input type="hidden" name="id" value={run.id} />
          </ActionForm>
        )}
      </header>

      <nav aria-label="Holdet" className="flex flex-wrap gap-1.5">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={href(t.key)}
            aria-current={tab === t.key ? "page" : undefined}
            className={`rounded-full px-4 py-2 text-sm font-bold ${tab === t.key ? "bg-accent text-on-accent" : "bg-surface text-muted shadow-card hover:text-ink"}`}
          >
            {t.label}
            {t.key === "deltagere" ? ` (${run.participants.length})` : ""}
          </Link>
        ))}
      </nav>

      {tab === "proever" && <TestsTab run={run} />}
      {tab === "fremskridt" && <ProgressTab run={run} studentId={studentId} href={href} />}
      {tab === "fejl" && <ErrorsTab run={run} studentId={studentId} href={href} />}
      {tab === "deltagere" && <ParticipantsTab run={run} schoolId={membership.schoolId} />}
    </div>
  );
}

function TestsTab({ run }: { run: RunData }) {
  const finished = !!run.finishedAt;
  const people = run.participants.length;
  return (
    <div className="flex max-w-[860px] flex-col gap-4">
      <section className={box}>
        <h2 className="text-lg font-bold">Øveprøver</h2>
        {!run.tests.length && (
          <p className="text-sm text-muted">
            Kurset har ingen øveprøver endnu. Lav dem under{" "}
            <Link href={`${BASE}/${run.categoryId}?fane=indhold`} className="font-semibold text-accent-ink underline">
              {run.categoryName} → Indhold
            </Link>
            .
          </p>
        )}
        <ul className="flex flex-col">
          {run.tests.map((t) => {
            const took = new Set(run.attempts.filter((a) => a.itemId === t.id && a.finishedAt).map((a) => a.studentId)).size;
            return (
              <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-line py-3 last:border-b-0" data-testid="run-test">
                <div className="min-w-0">
                  <b className="text-[15px]">✎ {t.title}</b>
                  <span className="block text-[13px] text-muted">
                    {t.questions} spørgsmål · taget af {took} af {people}
                  </span>
                </div>
                {t.open ? (
                  <span className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="text-ok">
                      ✓ Åben siden {time(t.unlockedAt!)}
                      {t.unlockedByName ? ` (${t.unlockedByName})` : ""}
                    </span>
                    {!finished && (
                      <ActionForm action={unlockTest} submitLabel="Lås igen" pendingLabel="…" primary={false} className="flex" confirmText="Lås prøven igen? Forsøg, der er taget, gemmes.">
                        <input type="hidden" name="runId" value={run.id} />
                        <input type="hidden" name="testId" value={t.id} />
                        <input type="hidden" name="open" value="0" />
                      </ActionForm>
                    )}
                  </span>
                ) : finished ? (
                  <span className="text-sm text-muted">🔒 Låst</span>
                ) : (
                  <ActionForm action={unlockTest} submitLabel="🔓 Lås op for holdet" pendingLabel="Låser op …" className="flex">
                    <input type="hidden" name="runId" value={run.id} />
                    <input type="hidden" name="testId" value={t.id} />
                    <input type="hidden" name="open" value="1" />
                  </ActionForm>
                )}
              </li>
            );
          })}
        </ul>
      </section>
      {run.chapters.length > 0 && (
        <section className={box}>
          <h2 className="text-lg font-bold">Kapitler</h2>
          <ul className="flex flex-col">
            {run.chapters.map((c) => {
              const read = new Set(run.views.filter((v) => v.itemId === c.id && v.readAt).map((v) => v.studentId)).size;
              return (
                <li key={c.id} className="flex items-center justify-between gap-3 border-b border-line py-2.5 last:border-b-0">
                  <span>📖 {c.title}</span>
                  <span className="text-sm text-muted">
                    Læst af {read} af {people}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <details className={box}>
        <summary className="cursor-pointer font-bold">Ret navn og datoer</summary>
        <ActionForm action={updateRun} submitLabel="Gem" className="mt-3 flex flex-wrap items-end gap-3">
          <input type="hidden" name="id" value={run.id} />
          <TextField label="Navn" name="name" required maxLength={120} defaultValue={run.name} className="min-w-[200px] flex-1" />
          <TextField label="Start" name="startsOn" type="date" required defaultValue={run.startsOn} />
          <TextField label="Slut" name="endsOn" type="date" required defaultValue={run.endsOn} />
        </ActionForm>
        {run.attempts.length === 0 && (
          <div className="mt-3 border-t border-line pt-3">
            <ActionForm action={deleteRun} submitLabel="Slet holdet" pendingLabel="…" primary={false} confirmText={`Slet "${run.name}"?`}>
              <input type="hidden" name="id" value={run.id} />
            </ActionForm>
          </div>
        )}
      </details>
    </div>
  );
}

function ProgressTab({ run, studentId, href }: { run: RunData; studentId?: string; href: Href }) {
  if (!run.participants.length) return <p className={box}>Ingen deltagere endnu. Tilføj dem under fanen Deltagere.</p>;
  const rows = run.participants.map((p) => ({ p, progress: studentProgress(p.studentId, run.items, run.attempts, run.views) }));
  const chosen = rows.find((r) => r.p.studentId === studentId);
  const hasChapters = run.chapters.length > 0;

  return (
    <div className="flex flex-col gap-4">
      <section className={`${box} overflow-x-auto`}>
        <table className="w-full min-w-[560px] text-left text-sm">
          <thead className="text-[13px] text-muted">
            <tr>
              <th className="py-2 font-semibold">Elev</th>
              {hasChapters && <th className="py-2 font-semibold">Kapitler læst</th>}
              <th className="py-2 font-semibold">Prøver taget</th>
              <th className="py-2 font-semibold">Bedste i snit</th>
              <th className="py-2 font-semibold">Sidst aktiv</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ p, progress: g }) => (
              <tr key={p.id} className={`border-t border-line ${p.studentId === studentId ? "bg-accent-bg" : ""}`} data-testid="progress-row">
                <td className="py-2.5">
                  <Link href={href("fremskridt", p.studentId)} className="font-semibold hover:text-accent-ink hover:underline">
                    {p.name}
                  </Link>
                </td>
                {hasChapters && (
                  <td className="py-2.5">
                    {g.chaptersRead} af {g.chapters} {g.chaptersRead === g.chapters ? "✓" : null}
                  </td>
                )}
                <td className="py-2.5">
                  {g.practicesTaken} af {g.practices}
                </td>
                <td className="py-2.5">{g.averageBest === null ? "–" : `${g.averageBest} %`}</td>
                <td className="py-2.5 text-muted">{g.lastActive ? time(g.lastActive) : "aldrig"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {chosen && (
        <section className={box} data-testid="student-detail">
          <h2 className="text-lg font-bold">{chosen.p.name}</h2>
          <ul className="flex flex-col">
            {run.items.map((item) => {
              const result = chosen.progress.results.find((r) => r.itemId === item.id);
              const status =
                item.kind === "practice"
                  ? result?.attempts
                    ? `${result.attempts} forsøg · bedste ${result.best}/${result.max} · seneste ${result.latest}/${result.max}`
                    : "Ikke taget"
                  : chosen.progress.read.has(item.id)
                    ? "Læst"
                    : chosen.progress.opened.has(item.id)
                      ? "Åbnet, ikke læst færdig"
                      : "Ikke åbnet";
              const done = item.kind === "practice" ? !!result?.attempts : chosen.progress.read.has(item.id);
              return (
                <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-2.5 last:border-b-0">
                  <span>
                    {item.kind === "chapter" ? "📖" : "✎"} {item.title}
                  </span>
                  <span className={`text-sm ${done ? "text-ok" : "text-muted"}`}>{status}</span>
                </li>
              );
            })}
          </ul>
          {run.tests.length > 0 && (
            <Link href={href("fejl", chosen.p.studentId)} className="text-sm font-semibold text-accent-ink underline">
              Se {chosen.p.name.split(" ")[0]}s fejl i prøverne
            </Link>
          )}
        </section>
      )}
    </div>
  );
}

function ErrorsTab({ run, studentId, href }: { run: RunData; studentId?: string; href: Href }) {
  if (!run.tests.length) return <p className={box}>Kurset har ingen øveprøver.</p>;
  const student = run.participants.find((p) => p.studentId === studentId);
  const chip = (active: boolean) => `rounded-full px-3 py-1.5 font-semibold ${active ? "bg-accent-bg text-accent-ink" : "text-muted hover:text-ink"}`;

  return (
    <div className="flex flex-col gap-4">
      <nav aria-label="Vælg elev" className="flex flex-wrap items-center gap-1.5 text-sm">
        <Link href={href("fejl")} aria-current={!student ? "page" : undefined} className={chip(!student)}>
          Hele holdet
        </Link>
        {run.participants.map((p) => (
          <Link key={p.id} href={href("fejl", p.studentId)} aria-current={student?.studentId === p.studentId ? "page" : undefined} className={chip(student?.studentId === p.studentId)}>
            {p.name}
          </Link>
        ))}
      </nav>
      {run.tests.map((item) => {
        const errors = questionErrors(item, run.questions, run.attempts, run.answers, student?.studentId ?? null);
        const answered = errors.some((e) => e.answered > 0);
        return (
          <section key={item.id} className={box} data-testid="errors-practice">
            <h2 className="text-lg font-bold">
              ✎ {item.title} {!item.open && <span className="text-sm font-normal text-muted">· 🔒 låst</span>}
            </h2>
            {!answered ? (
              <p className="text-sm text-muted">{student ? `${student.name} har ikke taget prøven endnu.` : "Ingen har taget prøven endnu."}</p>
            ) : (
              <ul className="flex flex-col">
                {errors.map((e) => (
                  <li key={e.questionId} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 border-b border-line py-2.5 last:border-b-0 min-[640px]:grid-cols-[1fr_110px_160px]">
                    <span className="text-[15px]">{e.text}</span>
                    <span className={`text-sm font-semibold ${e.wrong ? "text-bad" : "text-ok"}`}>
                      {student ? (e.answered ? (e.wrong ? "Forkert" : "Rigtigt") : "Ikke besvaret") : `${e.wrong} af ${e.answered} forkert`}
                    </span>
                    {!student && (
                      <span className="col-span-2 h-2.5 overflow-hidden rounded-full bg-line min-[640px]:col-span-1" aria-hidden>
                        <span className="block h-full rounded-full bg-bad" style={{ width: `${e.answered ? (e.wrong / e.answered) * 100 : 0}%` }} />
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
      <p className="text-[13px] text-muted">Hver elev tæller én gang pr. spørgsmål med sit seneste svar. Listen er sorteret efter flest fejl.</p>
    </div>
  );
}

async function ParticipantsTab({ run, schoolId }: { run: RunData; schoolId: string }) {
  const trainees = await loadTrainees(schoolId);
  const onRun = new Set(run.participants.map((p) => p.studentId));
  const others = trainees.filter((t) => t.active && !onRun.has(t.studentId));

  return (
    <div className="flex max-w-[860px] flex-col gap-4">
      <section className={box}>
        <h2 className="text-lg font-bold">Tilføj deltagere</h2>
        <QuickAdd runId={run.id} />
        <p className="text-[13px] text-muted">
          Nye elever logger ind med telefonnummeret som både brugernavn og første kode. Findes nummeret allerede i Vixx, sættes den elev på holdet.
        </p>
        {others.length > 0 && (
          <div className="border-t border-line pt-3">
            <ActionForm action={addExistingParticipant} submitLabel="Tilføj" pendingLabel="…" primary={false} className="flex flex-wrap items-end gap-2">
              <input type="hidden" name="runId" value={run.id} />
              <Field label="Eller vælg en, der allerede er i Vixx" className="min-w-[240px] flex-1">
                <select name="studentId" required defaultValue="" className={inputClass}>
                  <option value="" disabled>
                    Vælg …
                  </option>
                  {others.map((t) => (
                    <option key={t.studentId} value={t.studentId}>
                      {t.name} · {formatPhone(t.phone)}
                    </option>
                  ))}
                </select>
              </Field>
            </ActionForm>
          </div>
        )}
      </section>
      <section className={box}>
        <h2 className="text-lg font-bold">Deltagere ({run.participants.length})</h2>
        {!run.participants.length && <p className="text-sm text-muted">Ingen deltagere endnu.</p>}
        <ul className="flex flex-col">
          {run.participants.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-2.5 last:border-b-0" data-testid="participant-row">
              <span>
                <b>{p.name}</b> <span className="text-sm text-muted">{formatPhone(p.phone)}</span> {!p.active && <Pill>Inaktiv</Pill>}
              </span>
              <ActionForm action={removeParticipant} submitLabel="Fjern" pendingLabel="…" primary={false} className="flex" confirmText={`Fjern ${p.name} fra holdet? Resultaterne gemmes.`}>
                <input type="hidden" name="id" value={p.id} />
              </ActionForm>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
