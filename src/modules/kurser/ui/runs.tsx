import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/core/auth/session";
import { addDays, formatLongDate, todayDk } from "@/core/dates";
import { formatPhone } from "@/core/phone";
import { ActionForm, TextField } from "@/core/ui/form";
import { Pill } from "@/core/ui/pill";
import { inputClass } from "@/core/ui/styles";
import { BASE } from "@/modules/kurser/paths";
import { questionErrors, studentProgress } from "@/modules/kurser/progress";
import {
  addExistingParticipant,
  addParticipants,
  createRun,
  deleteRun,
  finishRun,
  removeParticipant,
  reopenRun,
  unlockItem,
  updateRun,
} from "@/modules/kurser/training-actions";
import { loadCategories, loadRun, loadRuns, loadTemplates, loadTrainees, type RunData, type RunStatus, type RunSummary } from "@/modules/kurser/training-data";
import { box, categoryName, Field, KIND_ICON, KIND_LABEL } from "@/modules/kurser/ui/parts";

const STATUS: Record<RunStatus, { label: string; tone: "accent" | "ok" | "neutral" }> = {
  planned: { label: "Planlagt", tone: "neutral" },
  active: { label: "Aktiv", tone: "accent" },
  finished: { label: "Færdig", tone: "ok" },
};

const span = (a: string, b: string) => (a === b ? formatLongDate(a) : `${formatLongDate(a)}–${formatLongDate(b).toLowerCase()}`);
const time = (iso: string) =>
  new Intl.DateTimeFormat("da-DK", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Copenhagen" }).format(new Date(iso));

// ---------------------------------------------------------------------------
// Oversigt over forløb
// ---------------------------------------------------------------------------
export async function RunList() {
  const { membership } = await requireRole(["admin", "office"]);
  const [runs, templates, categories] = await Promise.all([loadRuns(membership.schoolId), loadTemplates(membership.schoolId), loadCategories(membership.schoolId)]);
  const current = runs.filter((r) => r.status !== "finished").sort((a, b) => a.startsOn.localeCompare(b.startsOn));
  const finished = runs.filter((r) => r.status === "finished");
  const usable = templates.filter((t) => t.active);
  const today = todayDk();

  const row = (r: RunSummary) => (
    <li key={r.id} className="border-b border-line py-3 last:border-b-0" data-testid="run-row">
      <Link href={`${BASE}/forloeb/${r.id}`} className="flex flex-wrap items-center gap-2">
        <b className="text-[15px] hover:text-accent-ink hover:underline">{r.name}</b>
        <Pill tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Pill>
        <span className="basis-full text-[13px] text-muted">
          {[r.templateName, categoryName(categories, r.categoryId), span(r.startsOn, r.endsOn), `${r.participants} deltagere`].filter(Boolean).join(" · ")}
        </span>
      </Link>
    </li>
  );

  return (
    <div className="flex max-w-[860px] flex-col gap-4">
      <section className={box}>
        <h2 className="text-lg font-bold">Nyt forløb</h2>
        {usable.length ? (
          <ActionForm action={createRun} submitLabel="Opret forløb" className="flex flex-col gap-3">
            <div className="flex flex-wrap items-end gap-3">
              <Field label="Skabelon" className="min-w-[220px] flex-1">
                <select name="templateId" required defaultValue="" className={inputClass}>
                  <option value="" disabled>
                    Vælg …
                  </option>
                  {usable.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.days} {t.days === 1 ? "dag" : "dage"})
                    </option>
                  ))}
                </select>
              </Field>
              <TextField label="Navn" name="name" required maxLength={120} placeholder="Fx Taxi uge 10" className="min-w-[200px] flex-1" />
            </div>
            <div className="flex flex-wrap items-end gap-3">
              <TextField label="Start" name="startsOn" type="date" required defaultValue={today} />
              <TextField label="Slut" name="endsOn" type="date" required defaultValue={addDays(today, 2)} />
            </div>
          </ActionForm>
        ) : (
          <p className="text-sm text-muted">
            Lav først en skabelon under <Link href={`${BASE}/skabeloner`} className="font-semibold text-accent-ink underline">Skabeloner</Link>.
          </p>
        )}
      </section>
      <section className={box}>
        <h2 className="text-lg font-bold">Aktive og planlagte</h2>
        {!current.length && <p className="text-sm text-muted">Ingen forløb lige nu.</p>}
        <ul className="flex flex-col">{current.map(row)}</ul>
      </section>
      {finished.length > 0 && (
        <details className={box}>
          <summary className="cursor-pointer text-lg font-bold">Færdige forløb ({finished.length})</summary>
          <ul className="flex flex-col">{finished.map(row)}</ul>
        </details>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Et forløb
// ---------------------------------------------------------------------------
const TABS = [
  { key: "fremskridt", label: "Fremskridt" },
  { key: "fejl", label: "Fejl i prøverne" },
  { key: "indhold", label: "Indhold" },
  { key: "deltagere", label: "Deltagere" },
] as const;
type Tab = (typeof TABS)[number]["key"];

export async function RunView({ id, tab: rawTab, studentId }: { id: string; tab?: string; studentId?: string }) {
  const { membership } = await requireRole(["admin", "office"]);
  const run = await loadRun(id);
  if (!run || run.schoolId !== membership.schoolId) notFound();
  const tab: Tab = TABS.some((t) => t.key === rawTab) ? (rawTab as Tab) : run.participants.length ? "fremskridt" : "deltagere";
  const isAdmin = membership.role === "admin";
  const href = (t: Tab, elev?: string) => `${BASE}/forloeb/${run.id}?fane=${t}${elev ? `&elev=${elev}` : ""}`;

  return (
    <div className="flex flex-col gap-4">
      <Link href={BASE} className="text-sm font-semibold text-muted hover:text-ink">
        ‹ Alle forløb
      </Link>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-muted">
            {run.templateName} · {span(run.startsOn, run.endsOn)}
          </p>
          <h2 className="flex flex-wrap items-center gap-2 text-[26px] font-bold">
            {run.name} <Pill tone={STATUS[run.status].tone}>{STATUS[run.status].label}</Pill>
          </h2>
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
          <ActionForm action={finishRun} submitLabel="Meld kursus færdigt" pendingLabel="…" confirmText={`Meld "${run.name}" færdigt? Kurset forsvinder for eleverne, men resultaterne gemmes.`}>
            <input type="hidden" name="id" value={run.id} />
          </ActionForm>
        )}
      </header>

      <nav aria-label="Forløbet" className="flex flex-wrap gap-1.5">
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

      {tab === "fremskridt" && <ProgressTab run={run} studentId={studentId} href={href} />}
      {tab === "fejl" && <ErrorsTab run={run} studentId={studentId} href={href} />}
      {tab === "indhold" && <ContentTab run={run} />}
      {tab === "deltagere" && <ParticipantsTab run={run} schoolId={membership.schoolId} />}
    </div>
  );
}

type Href = (t: Tab, elev?: string) => string;

function ProgressTab({ run, studentId, href }: { run: RunData; studentId?: string; href: Href }) {
  if (!run.participants.length) return <p className={box}>Ingen deltagere endnu. Tilføj dem under fanen Deltagere.</p>;
  const rows = run.participants.map((p) => ({ p, progress: studentProgress(p.studentId, run.items, run.attempts, run.views) }));
  const chosen = rows.find((r) => r.p.studentId === studentId);
  const hasChapters = run.items.some((i) => i.kind === "chapter");
  const practices = run.items.filter((i) => i.kind === "practice");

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
                    {g.chaptersRead} af {g.chapters} {g.chaptersRead === g.chapters ? "✓" : g.chaptersRead === 0 ? <span title="Ingen kapitler læst">⚠</span> : null}
                  </td>
                )}
                <td className="py-2.5">
                  {g.practicesTaken} af {g.practices} {g.practices > 0 && g.practicesTaken === 0 ? <span title="Ingen prøver taget">⚠</span> : null}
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
                    ? `${result.attempts} ${result.attempts === 1 ? "forsøg" : "forsøg"} · bedste ${result.best}/${result.max} · seneste ${result.latest}/${result.max}`
                    : "Ikke taget"
                  : item.kind === "chapter"
                    ? chosen.progress.read.has(item.id)
                      ? "Læst"
                      : chosen.progress.opened.has(item.id)
                        ? "Åbnet, ikke læst færdig"
                        : "Ikke åbnet"
                    : chosen.progress.opened.has(item.id)
                      ? "Åbnet"
                      : "Ikke åbnet";
              const done = item.kind === "practice" ? !!result?.attempts : item.kind === "chapter" ? chosen.progress.read.has(item.id) : chosen.progress.opened.has(item.id);
              return (
                <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-2.5 last:border-b-0">
                  <span>
                    <span aria-hidden>{KIND_ICON[item.kind]}</span> {item.title}
                  </span>
                  <span className={`text-sm ${done ? "text-ok" : "text-muted"}`}>{status}</span>
                </li>
              );
            })}
          </ul>
          {practices.length > 0 && (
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
  const practices = run.items.filter((i) => i.kind === "practice");
  if (!practices.length) return <p className={box}>Kurset har ingen øveprøver.</p>;
  const student = run.participants.find((p) => p.studentId === studentId);

  return (
    <div className="flex flex-col gap-4">
      <nav aria-label="Vælg elev" className="flex flex-wrap items-center gap-1.5 text-sm">
        <Link href={href("fejl")} aria-current={!student ? "page" : undefined} className={`rounded-full px-3 py-1.5 font-semibold ${!student ? "bg-accent-bg text-accent-ink" : "text-muted hover:text-ink"}`}>
          Hele holdet
        </Link>
        {run.participants.map((p) => (
          <Link
            key={p.id}
            href={href("fejl", p.studentId)}
            aria-current={student?.studentId === p.studentId ? "page" : undefined}
            className={`rounded-full px-3 py-1.5 font-semibold ${student?.studentId === p.studentId ? "bg-accent-bg text-accent-ink" : "text-muted hover:text-ink"}`}
          >
            {p.name}
          </Link>
        ))}
      </nav>
      {practices.map((item) => {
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

function ContentTab({ run }: { run: RunData }) {
  const finished = !!run.finishedAt;
  const people = run.participants.length;
  return (
    <div className="flex flex-col gap-4">
      <section className={box}>
        <ul className="flex flex-col">
          {run.items.map((item) => {
            const opened = new Set(run.views.filter((v) => v.itemId === item.id).map((v) => v.studentId)).size;
            const read = new Set(run.views.filter((v) => v.itemId === item.id && v.readAt).map((v) => v.studentId)).size;
            const took = new Set(run.attempts.filter((a) => a.itemId === item.id && a.finishedAt).map((a) => a.studentId)).size;
            return (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-line py-3 last:border-b-0" data-testid="run-item">
                <div className="min-w-0">
                  <b className="text-[15px]">
                    <span aria-hidden>{KIND_ICON[item.kind]}</span> {item.title}
                  </b>
                  <span className="block text-[13px] text-muted">
                    {[
                      KIND_LABEL[item.kind],
                      item.day ? `Dag ${item.day}` : null,
                      item.kind === "chapter" ? `Læst af ${read} af ${people}` : item.kind === "document" ? `Åbnet af ${opened} af ${people}` : `Taget af ${took} af ${people}`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </div>
                {item.locked &&
                  (item.unlockedAt ? (
                    <span className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="text-ok">
                        ✓ Åben siden {time(item.unlockedAt)} ({item.unlockedByName})
                      </span>
                      {!finished && (
                        <ActionForm action={unlockItem} submitLabel="Lås igen" pendingLabel="…" primary={false} className="flex" confirmText="Lås igen? Forsøg, der er taget, gemmes.">
                          <input type="hidden" name="id" value={item.id} />
                          <input type="hidden" name="open" value="0" />
                        </ActionForm>
                      )}
                    </span>
                  ) : finished ? (
                    <span className="text-sm text-muted">🔒 Låst</span>
                  ) : (
                    <ActionForm action={unlockItem} submitLabel="🔓 Lås op for holdet" pendingLabel="Låser op …" className="flex">
                      <input type="hidden" name="id" value={item.id} />
                      <input type="hidden" name="open" value="1" />
                    </ActionForm>
                  ))}
              </li>
            );
          })}
        </ul>
        {!run.items.length && <p className="text-sm text-muted">Skabelonen havde intet indhold, da forløbet blev oprettet.</p>}
      </section>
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
            <ActionForm action={deleteRun} submitLabel="Slet forløbet" pendingLabel="…" primary={false} confirmText={`Slet "${run.name}"?`}>
              <input type="hidden" name="id" value={run.id} />
            </ActionForm>
          </div>
        )}
      </details>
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
        <h2 className="text-lg font-bold">Tilføj elever</h2>
        <ActionForm action={addParticipants} submitLabel="Opret og tilføj" pendingLabel="Opretter …" className="flex flex-col gap-3">
          <input type="hidden" name="runId" value={run.id} />
          <Field label="Én elev pr. linje: navn, telefon">
            <textarea
              name="lines"
              rows={5}
              required
              placeholder={"Jens Hansen, 20456789\nMette Lund, 31234567"}
              className="w-full rounded-[12px] border border-line2 bg-surface p-3 font-mono text-[15px] font-normal"
            />
          </Field>
          <p className="text-[13px] text-muted">
            Nye elever logger ind med telefonnummeret som både brugernavn og første kode. Findes nummeret allerede i Vixx, sættes den elev på forløbet.
          </p>
        </ActionForm>
        {others.length > 0 && (
          <div className="border-t border-line pt-3">
            <ActionForm action={addExistingParticipant} submitLabel="Tilføj" pendingLabel="…" primary={false} className="flex flex-wrap items-end gap-2">
              <input type="hidden" name="runId" value={run.id} />
              <Field label="Eller vælg en elev, der allerede er i Vixx" className="min-w-[240px] flex-1">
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
              <ActionForm action={removeParticipant} submitLabel="Fjern" pendingLabel="…" primary={false} className="flex" confirmText={`Fjern ${p.name} fra forløbet? Resultaterne gemmes.`}>
                <input type="hidden" name="id" value={p.id} />
              </ActionForm>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
