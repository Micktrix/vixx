import { requireRole } from "@/core/auth/session";
import { formatPhone } from "@/core/phone";
import { ActionForm, CheckChip } from "@/core/ui/form";
import { Pill } from "@/core/ui/pill";
import { inputClass, buttonClass } from "@/core/ui/styles";
import { BASE } from "@/modules/kurser/paths";
import { addParticipants, saveTraineeRuns } from "@/modules/kurser/training-actions";
import { loadRuns, loadTrainees } from "@/modules/kurser/training-data";
import { box, Field } from "@/modules/kurser/ui/parts";

// Kursister: elever på kurserne. Søg, opret flere på én gang og sæt flueben ved de forløb, de skal være på.
export async function TraineeList({ q = "" }: { q?: string }) {
  const { membership } = await requireRole(["admin", "office"]);
  const [trainees, runs] = await Promise.all([loadTrainees(membership.schoolId), loadRuns(membership.schoolId)]);
  const open = runs.filter((r) => r.status !== "finished").sort((a, b) => a.startsOn.localeCompare(b.startsOn));
  const runName = new Map(runs.map((r) => [r.id, r.name]));
  const query = q.trim().toLowerCase();
  const digits = query.replace(/\D/g, "");
  // Uden søgning: kursisterne (på et forløb eller uden kørekortforløb). Med søgning: alle skolens elever.
  const list = query
    ? trainees.filter((t) => t.name.toLowerCase().includes(query) || (digits.length >= 3 && t.phone.includes(digits)))
    : trainees.filter((t) => t.runIds.length || !t.driving);

  return (
    <div className="flex max-w-[860px] flex-col gap-4">
      <section className={box}>
        <h2 className="text-lg font-bold">Opret kursister</h2>
        <ActionForm action={addParticipants} submitLabel="Opret" pendingLabel="Opretter …" className="flex flex-col gap-3">
          <Field label="Én elev pr. linje: navn, telefon">
            <textarea
              name="lines"
              rows={4}
              required
              placeholder={"Jens Hansen, 20456789\nMette Lund, 31234567"}
              className="w-full rounded-[12px] border border-line2 bg-surface p-3 font-mono text-[15px] font-normal"
            />
          </Field>
          {open.length > 0 && (
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1.5 text-sm font-bold">Sæt dem på forløb</legend>
              <div className="flex flex-wrap gap-2">
                {open.map((r) => (
                  <CheckChip key={r.id} name="runId" value={r.id} label={r.name} />
                ))}
              </div>
            </fieldset>
          )}
          <p className="text-[13px] text-muted">Nye elever logger ind med telefonnummeret som både brugernavn og første kode.</p>
        </ActionForm>
      </section>

      <section className={box}>
        <form action={`${BASE}/kursister`} className="flex flex-wrap items-end gap-2" role="search">
          <Field label="Søg elev (navn eller telefon)" className="min-w-[240px] flex-1">
            <input name="q" defaultValue={q} placeholder="Fx Jens eller 2045" className={inputClass} />
          </Field>
          <button type="submit" className={buttonClass}>
            Søg
          </button>
        </form>
        <h2 className="text-lg font-bold">{query ? `Søgeresultat (${list.length})` : `Kursister (${list.length})`}</h2>
        {!list.length && <p className="text-sm text-muted">{query ? "Ingen elever passer til søgningen." : "Ingen kursister endnu."}</p>}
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
                    {t.runIds.length ? t.runIds.map((id) => runName.get(id)).filter(Boolean).join(", ") : "Ikke på et forløb"}
                  </span>
                </summary>
                {open.length ? (
                  <ActionForm action={saveTraineeRuns} submitLabel="Gem forløb" pendingLabel="…" primary={false} className="mt-3 flex flex-col gap-2">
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
                  <p className="mt-2 text-sm text-muted">Der er ingen aktive eller planlagte forløb.</p>
                )}
              </details>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
