import Link from "next/link";
import { requireRole } from "@/core/auth/session";
import { formatPhone } from "@/core/phone";
import { ActionForm, CheckChip } from "@/core/ui/form";
import { Pill } from "@/core/ui/pill";
import { buttonClass, inputClass } from "@/core/ui/styles";
import { BASE, KURSISTER } from "@/modules/kurser/paths";
import { deleteTrainee, saveTraineeRuns, updateTrainee } from "@/modules/kurser/training-actions";
import { loadCategories, loadRuns, loadTrainees, type RunSummary } from "@/modules/kurser/training-data";
import { box, Field, PageHeader, span, STATUS } from "@/modules/kurser/ui/parts";
import { QuickAdd } from "@/modules/kurser/ui/quick-add";

// Kursister: opret hurtigt (navn og telefon) og sæt dem på et hold. Listen viser kun dem uden hold;
// søgningen finder alle (og kan flytte dem mellem hold).
export async function TraineeList({ q = "" }: { q?: string }) {
  const { membership } = await requireRole(["admin", "office"]);
  const [trainees, runs, categories] = await Promise.all([loadTrainees(membership.schoolId), loadRuns(membership.schoolId), loadCategories(membership.schoolId)]);
  const open = runs.filter((r) => r.status !== "finished").sort((a, b) => a.startsOn.localeCompare(b.startsOn));
  const runName = new Map(runs.map((r) => [r.id, r.name]));
  const order = new Map(categories.map((c, i) => [c.id, i]));
  open.sort((a, b) => (order.get(a.categoryId) ?? 0) - (order.get(b.categoryId) ?? 0) || a.startsOn.localeCompare(b.startsOn));
  const query = q.trim().toLowerCase();
  const digits = query.replace(/\D/g, "");
  // Uden søgning: kun kursister, der mangler et hold (ikke på et hold i gang; kørekortelever er ikke med).
  // Med søgning: alle skolens elever, også dem på et hold.
  const openIds = new Set(open.map((r) => r.id));
  const finished = runs.filter((r) => r.status === "finished"); // nyeste først (loadRuns sorterer efter start)
  const categoryName = new Map(categories.map((c) => [c.id, c.name]));
  const runRow = (r: RunSummary) => (
    <li key={r.id} className="border-b border-line py-3 last:border-b-0" data-testid="overview-run">
      <Link href={`${BASE}/hold/${r.id}`} className="flex flex-wrap items-center gap-2">
        <b className="text-[15px] hover:text-accent-ink hover:underline">{r.name}</b>
        <Pill tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Pill>
        <span className="text-[13px] text-muted">{categoryName.get(r.categoryId)}</span>
        <span className="basis-full text-[13px] text-muted">
          {span(r.startsOn, r.endsOn)} · {r.participants} {r.participants === 1 ? "deltager" : "deltagere"}
        </span>
      </Link>
    </li>
  );
  const list = query
    ? trainees.filter((t) => t.name.toLowerCase().includes(query) || (digits.length >= 3 && t.phone.includes(digits)))
    : trainees.filter((t) => !t.driving && t.active && !t.runIds.some((id) => openIds.has(id)));

  return (
    <div className="flex max-w-[860px] flex-col gap-4">
      <PageHeader title="Kursister" />
      <section className={box}>
        <h2 className="text-lg font-bold">Opret kursist</h2>
        <QuickAdd />
        <p className="text-[13px] text-muted">Nye kursister logger ind med telefonnummeret som både brugernavn og første kode. Vælg et hold ud for kursisten nedenfor.</p>
      </section>

      <section className={box}>
        <form action={KURSISTER} className="flex flex-wrap items-end gap-2" role="search">
          <Field label="Søg (navn eller telefon)" className="min-w-[240px] flex-1">
            <input name="q" defaultValue={q} placeholder="Fx Jens eller 2045" className={inputClass} />
          </Field>
          <button type="submit" className={buttonClass}>
            Søg
          </button>
        </form>
        <p className="text-[13px] text-muted">
          Søg en kursist frem for at sætte den på flere hold eller tage den af et hold. Søgningen finder også dem, der allerede er på et hold.
        </p>
        <h2 className="text-lg font-bold">{query ? `Søgeresultat (${list.length})` : `Uden hold (${list.length})`}</h2>
        {!list.length && <p className="text-sm text-muted">{query ? "Ingen passer til søgningen." : "Alle kursister er på et hold. Søg for at finde en kursist på et hold."}</p>}
        <ul className="flex flex-col">
          {list.map((t) =>
            !query ? (
              // Uden hold: sæt flueben ved ét eller flere hold i gang. Kursisten forsvinder så fra listen.
              <li key={t.studentId} className="flex flex-col gap-2 border-b border-line py-3 last:border-b-0" data-testid="trainee-row">
                <div>
                  <b>{t.name}</b> <span className="text-sm text-muted">{formatPhone(t.phone)}</span>
                </div>
                {open.length ? (
                  <ActionForm action={saveTraineeRuns} submitLabel="Sæt på hold" pendingLabel="…" primary={false} className="flex flex-wrap items-center gap-2">
                    <input type="hidden" name="studentId" value={t.studentId} />
                    <input type="hidden" name="requireOne" value="1" />
                    {open.map((r) => (
                      <span key={r.id}>
                        <input type="hidden" name="shownRun" value={r.id} />
                        <CheckChip name="runId" value={r.id} label={r.name} />
                      </span>
                    ))}
                  </ActionForm>
                ) : (
                  <span className="text-sm text-muted">Ingen hold i gang. Opret et hold under Kurser.</span>
                )}
              </li>
            ) : (
            <li key={t.studentId} className="border-b border-line py-3 last:border-b-0" data-testid="trainee-row">
              <details>
                <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 [&::-webkit-details-marker]:hidden">
                  <b>{t.name}</b>
                  <span className="text-sm text-muted">{formatPhone(t.phone)}</span>
                  {t.driving && <Pill>Kørekortelev</Pill>}
                  {!t.active && <Pill>Inaktiv</Pill>}
                  <span className="basis-full text-[13px] text-muted">
                    {t.runIds.length ? t.runIds.map((id) => runName.get(id)).filter(Boolean).join(", ") : "Ikke på et hold"}
                  </span>
                </summary>
                {open.length ? (
                  <ActionForm action={saveTraineeRuns} submitLabel="Gem hold" pendingLabel="…" primary={false} className="mt-3 flex flex-col gap-2">
                    <input type="hidden" name="studentId" value={t.studentId} />
                    <div className="flex flex-wrap gap-2">
                      {open.map((r) => (
                        <span key={r.id}>
                          <input type="hidden" name="shownRun" value={r.id} />
                          <CheckChip name="runId" value={r.id} label={r.name} defaultChecked={t.runIds.includes(r.id)} />
                        </span>
                      ))}
                    </div>
                  </ActionForm>
                ) : (
                  <p className="mt-2 text-sm text-muted">Der er ingen hold i gang. Opret et hold under Kurser.</p>
                )}
                <div className="mt-4 flex flex-col gap-3 border-t border-line pt-3">
                  <ActionForm action={updateTrainee} submitLabel="Gem navn og telefon" pendingLabel="…" primary={false} className="flex flex-wrap items-end gap-2">
                    <input type="hidden" name="studentId" value={t.studentId} />
                    <Field label="Navn" className="min-w-[200px] flex-1">
                      <input name="name" defaultValue={t.name} required className={inputClass} />
                    </Field>
                    <Field label="Telefon" className="w-[180px]">
                      <input name="phone" type="tel" defaultValue={formatPhone(t.phone)} required className={inputClass} />
                    </Field>
                  </ActionForm>
                  {!t.driving && (
                    <ActionForm
                      action={deleteTrainee}
                      submitLabel="Slet kursist"
                      pendingLabel="Sletter …"
                      primary={false}
                      confirmText={`Slet ${t.name} helt fra Vixx? Det kan ikke fortrydes. Har kursisten været i gang, kan den ikke slettes.`}
                      className="flex flex-col gap-1"
                    >
                      <input type="hidden" name="studentId" value={t.studentId} />
                      <p className="text-[13px] text-muted">Til fejl, fx en tastefejl. Kun kursister, der ikke har været i gang, kan slettes.</p>
                    </ActionForm>
                  )}
                </div>
              </details>
            </li>
            ),
          )}
        </ul>
      </section>

      <section className={box}>
        <h2 className="text-lg font-bold">Hold i gang ({open.length})</h2>
        {!open.length && <p className="text-sm text-muted">Ingen hold i gang. Opret et hold under Kurser.</p>}
        <ul className="flex flex-col">{open.map(runRow)}</ul>
      </section>
      {finished.length > 0 && (
        <details className={box}>
          <summary className="cursor-pointer text-lg font-bold">Afsluttede hold ({finished.length})</summary>
          <ul className="flex flex-col">{finished.map(runRow)}</ul>
        </details>
      )}
    </div>
  );
}
