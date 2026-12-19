import { requireRole } from "@/core/auth/session";
import { formatPhone } from "@/core/phone";
import { ActionForm, CheckChip } from "@/core/ui/form";
import { Pill } from "@/core/ui/pill";
import { buttonClass, inputClass } from "@/core/ui/styles";
import { KURSISTER } from "@/modules/kurser/paths";
import { saveTraineeRuns } from "@/modules/kurser/training-actions";
import { loadCategories, loadRuns, loadTrainees } from "@/modules/kurser/training-data";
import { box, Field, PageHeader } from "@/modules/kurser/ui/parts";
import { QuickAdd } from "@/modules/kurser/ui/quick-add";

// Kursister: søg, opret hurtigt (navn og telefon) og sæt flueben ved de hold, de skal være på.
export async function TraineeList({ q = "" }: { q?: string }) {
  const { membership } = await requireRole(["admin", "office"]);
  const [trainees, runs, categories] = await Promise.all([loadTrainees(membership.schoolId), loadRuns(membership.schoolId), loadCategories(membership.schoolId)]);
  const open = runs.filter((r) => r.status !== "finished").sort((a, b) => a.startsOn.localeCompare(b.startsOn));
  const runName = new Map(runs.map((r) => [r.id, r.name]));
  const order = new Map(categories.map((c, i) => [c.id, i]));
  open.sort((a, b) => (order.get(a.categoryId) ?? 0) - (order.get(b.categoryId) ?? 0) || a.startsOn.localeCompare(b.startsOn));
  const query = q.trim().toLowerCase();
  const digits = query.replace(/\D/g, "");
  // Uden søgning: kursisterne (på et hold eller uden kørekortforløb). Med søgning: alle skolens elever.
  const list = query
    ? trainees.filter((t) => t.name.toLowerCase().includes(query) || (digits.length >= 3 && t.phone.includes(digits)))
    : trainees.filter((t) => t.runIds.length || !t.driving);

  return (
    <div className="flex max-w-[860px] flex-col gap-4">
      <PageHeader title="Kursister" />
      <section className={box}>
        <h2 className="text-lg font-bold">Opret kursist</h2>
        <QuickAdd />
        <p className="text-[13px] text-muted">Nye kursister logger ind med telefonnummeret som både brugernavn og første kode. Sæt dem på et hold nedenfor.</p>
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
        <h2 className="text-lg font-bold">{query ? `Søgeresultat (${list.length})` : `Kursister (${list.length})`}</h2>
        {!list.length && <p className="text-sm text-muted">{query ? "Ingen passer til søgningen." : "Ingen kursister endnu."}</p>}
        <ul className="flex flex-col">
          {list.map((t) => (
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
              </details>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
