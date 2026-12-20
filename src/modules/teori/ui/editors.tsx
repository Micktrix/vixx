import { formatPhone } from "@/core/phone";
import { ActionForm } from "@/core/ui/form";
import { inputClass } from "@/core/ui/styles";
import { addEditor, removeEditor } from "@/modules/teori/bank-actions";
import type { Editor } from "@/modules/teori/bank-data";
import { box, Field } from "@/modules/teori/ui/parts";

// Indholdsredaktører: kan skrive i teoribanken, men ser ingen skoledata. Kun platformejeren tilføjer og fjerner dem.
export function Editors({ editors }: { editors: Editor[] }) {
  return (
    <section className={box} data-testid="theory-editors">
      <div>
        <h2 className="text-lg font-bold">Indholdsredaktører</h2>
        <p className="text-sm text-muted">De kan skrive i teoribanken, men ser ingen skoler eller elever. Kun du kan tilføje og fjerne dem.</p>
      </div>
      {editors.length ? (
        <ul className="flex flex-col">
          {editors.map((e) => (
            <li key={e.userId} className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-2.5 last:border-b-0">
              <span>
                <b>{e.name}</b> <span className="text-sm text-muted">{formatPhone(e.phone)}</span>
              </span>
              <ActionForm action={removeEditor} submitLabel="Fjern" pendingLabel="…" primary={false} confirmText={`Fjern ${e.name} som redaktør?`} className="flex flex-col gap-1">
                <input type="hidden" name="userId" value={e.userId} />
              </ActionForm>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">Ingen redaktører endnu.</p>
      )}
      <ActionForm action={addEditor} submitLabel="Tilføj redaktør" pendingLabel="Tilføjer …" primary={false} resetOnSuccess className="flex flex-wrap items-end gap-2">
        <Field label="Navn (hvis personen er ny)" className="min-w-[200px] flex-1">
          <input name="name" placeholder="Fx Jens Hansen" className={inputClass} />
        </Field>
        <Field label="Telefon" className="w-[180px]">
          <input name="phone" type="tel" required placeholder="20 45 67 89" className={inputClass} />
        </Field>
      </ActionForm>
    </section>
  );
}
