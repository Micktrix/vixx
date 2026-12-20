import { ActionForm } from "@/core/ui/form";
import { saveCategory } from "@/modules/teori/bank-actions";
import type { TheoryCategory } from "@/modules/teori/bank-data";
import { box, Field } from "@/modules/teori/ui/parts";

const num = "h-[44px] w-[90px] rounded-[12px] border border-line2 bg-surface px-3 font-normal";

function summary(c: TheoryCategory) {
  const time = c.timeMinutes ? `${c.timeMinutes} min.` : "ingen tid";
  return `${c.testImages} billeder · ${c.statementsMin}–${c.statementsMax} påstande pr. billede · ${time} · max ${c.maxErrors} fejl`;
}

// Kategorierne med indholdets omfang og prøvens opbygning. Kun platformejeren retter prøven.
export function CategorySettings({ categories, canEdit }: { categories: TheoryCategory[]; canEdit: boolean }) {
  return (
    <div className="grid gap-3 min-[860px]:grid-cols-3">
      {categories.map((c) => (
        <section key={c.code} className={box} data-testid="theory-category">
          <div>
            <h3 className="text-lg font-bold">{c.name}</h3>
            <p className="text-sm text-muted">
              {c.images} billeder · {c.statements} påstande
            </p>
          </div>
          <p className="text-sm">
            <b>Normal prøve:</b> {summary(c)}
          </p>
          <p className="text-sm">{c.published ? <span className="font-bold text-ok">Vises for eleverne</span> : <span className="text-muted">Vises ikke for eleverne endnu</span>}</p>
          {canEdit && (
            <details>
              <summary className="cursor-pointer text-sm font-semibold text-muted">Ret prøven</summary>
              <ActionForm action={saveCategory} submitLabel="Gem prøven" pendingLabel="Gemmer …" primary={false} className="mt-2 flex flex-col gap-2">
                <input type="hidden" name="code" value={c.code} />
                <label className="flex items-center gap-2 text-sm font-bold">
                  <input type="checkbox" name="published" defaultChecked={c.published} className="h-4 w-4" />
                  Vises for eleverne (kørekortelever på {c.code === "CE" ? "C/E" : c.code})
                </label>
                <Field label="Antal billeder">
                  <input name="testImages" type="number" min={1} max={100} defaultValue={c.testImages} required className={num} />
                </Field>
                <div className="flex items-end gap-2">
                  <Field label="Påstande pr. billede, fra">
                    <input name="statementsMin" type="number" min={1} max={6} defaultValue={c.statementsMin} required className={num} />
                  </Field>
                  <Field label="til">
                    <input name="statementsMax" type="number" min={1} max={6} defaultValue={c.statementsMax} required className={num} />
                  </Field>
                </div>
                <div className="flex items-end gap-2">
                  <Field label="Tid (minutter)">
                    <input name="timeMinutes" type="number" min={1} max={180} defaultValue={c.timeMinutes ?? ""} placeholder="Ingen" className={num} />
                  </Field>
                  <Field label="Max fejl">
                    <input name="maxErrors" type="number" min={0} max={100} defaultValue={c.maxErrors} required className={num} />
                  </Field>
                </div>
              </ActionForm>
            </details>
          )}
        </section>
      ))}
    </div>
  );
}
