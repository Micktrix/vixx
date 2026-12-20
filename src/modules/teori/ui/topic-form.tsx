import { ActionForm, CheckChip } from "@/core/ui/form";
import { inputClass } from "@/core/ui/styles";
import { saveTopic } from "@/modules/teori/bank-actions";
import { CATEGORY_CODES, categoryShort, EU_CODES } from "@/modules/teori/topics";
import { Field } from "@/modules/teori/ui/parts";

type Props = {
  topic?: { id: string; number: string | null; title: string; categories: string[] };
  parentId?: string;
  defaultCategories?: string[];
  submitLabel: string;
  eu?: boolean; // EU-emne: vælg EU Gods/EU Bus
};

// Opret eller ret et emne (afsnit) eller underemne.
export function TopicForm({ topic, parentId, defaultCategories, submitLabel, eu = false }: Props) {
  const chosen = topic?.categories ?? defaultCategories ?? (eu ? ["EUG", "EUB"] : ["C"]);
  const codes: readonly string[] = eu ? EU_CODES : CATEGORY_CODES;
  return (
    <ActionForm action={saveTopic} submitLabel={submitLabel} pendingLabel="Gemmer …" primary={!topic} resetOnSuccess={!topic} className="flex flex-col gap-3">
      {topic && <input type="hidden" name="id" value={topic.id} />}
      {parentId && <input type="hidden" name="parentId" value={parentId} />}
      <div className="flex flex-wrap gap-2">
        <Field label="Nummer" className="w-[110px]">
          <input name="number" defaultValue={topic?.number ?? ""} placeholder={parentId ? "Fx 3.2" : "Fx 3"} className={inputClass} />
        </Field>
        <Field label="Titel" className="min-w-[220px] flex-1">
          <input name="title" defaultValue={topic?.title ?? ""} required maxLength={80} placeholder={parentId ? "Fx Højresving" : "Fx Vigepligt"} className={inputClass} />
        </Field>
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-bold">Gælder for</span>
        <div className="flex flex-wrap gap-2">
          {codes.map((c) => (
            <CheckChip key={c} name="categories" value={c} label={categoryShort(c)} defaultChecked={chosen.includes(c)} />
          ))}
        </div>
      </div>
    </ActionForm>
  );
}
