import { ActionForm } from "@/core/ui/form";
import { inputClass } from "@/core/ui/styles";
import { deleteImage, updateImage } from "@/modules/teori/bank-actions";
import type { TheoryImage } from "@/modules/teori/bank-data";
import { topicLabel, topicTree, type TopicBase } from "@/modules/teori/topics";
import { box, Field } from "@/modules/teori/ui/parts";
import { StatementForm } from "@/modules/teori/ui/statement-form";
import { StatementList } from "@/modules/teori/ui/statement-list";

// Ét billede med dets påstande og en formular til den næste påstand.
export function ImageCard({ image, index, topicId, allTopics }: { image: TheoryImage; index: number; topicId: string; allTopics: TopicBase[] }) {
  const tree = topicTree(allTopics);
  return (
    <article className={`${box} min-[860px]:flex-row min-[860px]:items-start`} data-testid="image-card">
      <div className="flex shrink-0 flex-col gap-2 min-[860px]:w-[300px]">
        {image.url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image.url} alt={image.note ?? `Billede ${index}`} className="w-full rounded-[14px] border border-line object-contain" />
        ) : (
          <div className="flex aspect-video items-center justify-center rounded-[14px] bg-soft text-sm text-muted">Billedet kan ikke vises</div>
        )}
        <p className="text-sm text-muted">
          Billede {index}
          {image.note ? ` · ${image.note}` : ""} · {image.statements.length} {image.statements.length === 1 ? "påstand" : "påstande"}
        </p>
        <details className="text-sm">
          <summary className="cursor-pointer font-semibold text-muted">Billedets indstillinger</summary>
          <div className="mt-2 flex flex-col gap-3">
            <ActionForm action={updateImage} submitLabel="Gem billedet" pendingLabel="Gemmer …" primary={false} className="flex flex-col gap-2">
              <input type="hidden" name="id" value={image.id} />
              <Field label="Note (kun til jer)">
                <input name="note" defaultValue={image.note ?? ""} maxLength={200} placeholder="Fx Rundkørsel, Aarhus" className={inputClass} />
              </Field>
              <Field label="Emne">
                <select name="topicId" defaultValue={topicId} className={inputClass}>
                  {tree.map((t) => (
                    <optgroup key={t.id} label={topicLabel(t)}>
                      <option value={t.id}>{topicLabel(t)}</option>
                      {t.children.map((c) => (
                        <option key={c.id} value={c.id}>
                          {topicLabel(c)}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </Field>
            </ActionForm>
            <ActionForm
              action={deleteImage}
              submitLabel="Slet billedet"
              pendingLabel="Sletter …"
              primary={false}
              confirmText={`Slet billedet og dets ${image.statements.length} påstande? Det kan ikke fortrydes.`}
            >
              <input type="hidden" name="id" value={image.id} />
            </ActionForm>
          </div>
        </details>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <StatementList topicId={topicId} statements={image.statements} />
        <StatementForm topicId={topicId} imageId={image.id} />
      </div>
    </article>
  );
}
