import { ActionForm, CheckChip } from "@/core/ui/form";
import { inputClass } from "@/core/ui/styles";
import { saveTopic } from "@/modules/teori/bank-actions";
import { CATEGORY_CODES, categoryShort } from "@/modules/teori/topics";
import { Field } from "@/modules/teori/ui/parts";

type Props = {
  topic?: { id: string; number: string | null; title: string; categories: string[] };
  parentId?: string;
  defaultCategories?: string[];
  submitLabel: string;
};

// Opret eller ret et emne (afsnit) eller underemne.
export function TopicForm({ topic, parentId, defaultCategories = ["C"], submitLabel }: Props) {
  const chosen = topic?.categories ?? defaultCategories;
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
          {CATEGORY_CODES.map((c) => (
            <CheckChip key={c} name="categories" value={c} label={categoryShort(c)} defaultChecked={chosen.includes(c)} />
          ))}
        </div>
      </div>
    </ActionForm>
  );
}
