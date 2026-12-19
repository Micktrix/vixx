import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/core/auth/session";
import { ActionForm, TextField } from "@/core/ui/form";
import { Pill } from "@/core/ui/pill";
import { inputClass } from "@/core/ui/styles";
import { BASE } from "@/modules/kurser/paths";
import {
  addTemplateItem,
  createPracticeQuiz,
  createTemplate,
  deleteTemplate,
  moveTemplateItem,
  removeTemplateItem,
  updateTemplate,
  updateTemplateItem,
} from "@/modules/kurser/training-actions";
import {
  loadCategories,
  loadContentChoices,
  loadTemplate,
  loadTemplates,
  type ItemKind,
} from "@/modules/kurser/training-data";
import {
  box,
  CategorySelect,
  categoryName,
  Field,
  KIND_ICON,
  KIND_LABEL,
} from "@/modules/kurser/ui/parts";

export async function TemplateList() {
  const { membership } = await requireRole(["admin", "office"]);
  const [templates, categories] = await Promise.all([
    loadTemplates(membership.schoolId),
    loadCategories(membership.schoolId),
  ]);
  return (
    <div className="flex max-w-[860px] flex-col gap-4">
      <section className={box}>
        <h2 className="text-lg font-bold">Ny skabelon</h2>
        <ActionForm
          action={createTemplate}
          submitLabel="Opret skabelon"
          className="flex flex-wrap items-end gap-3"
        >
          <TextField
            label="Navn"
            name="name"
            required
            maxLength={120}
            placeholder="Fx Chauffør i varebil"
            className="min-w-[220px] flex-1"
          />
          <CategorySelect categories={categories} />
          <TextField
            label="Dage"
            name="days"
            type="number"
            min={1}
            max={30}
            defaultValue={3}
            className="w-24"
          />
        </ActionForm>
      </section>
      <section className={box}>
        <h2 className="text-lg font-bold">Skolens skabeloner</h2>
        {!templates.length && (
          <p className="text-sm text-muted">Ingen skabeloner endnu.</p>
        )}
        <ul className="flex flex-col">
          {templates.map((t) => (
            <li
              key={t.id}
              className="border-b border-line py-3 last:border-b-0"
              data-testid="template-row"
            >
              <Link
                href={`${BASE}/skabeloner/${t.id}`}
                className="flex flex-wrap items-center gap-2"
              >
                <b className="text-[15px] hover:text-accent-ink hover:underline">
                  {t.name}
                </b>
                {!t.active && <Pill>Slået fra</Pill>}
                <span className="basis-full text-[13px] text-muted">
                  {[
                    categoryName(categories, t.categoryId),
                    `${t.days} ${t.days === 1 ? "dag" : "dage"}`,
                    `${t.items} punkter`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function DaySelect({
  days,
  defaultValue,
  name = "day",
}: {
  days: number;
  defaultValue?: number | null;
  name?: string;
}) {
  return (
    <span className="w-[140px]">
      <select
        name={name}
        defaultValue={defaultValue ?? ""}
        aria-label="Dag"
        className={inputClass}
      >
        <option value="">Ingen dag</option>
        {Array.from({ length: days }, (_, i) => (
          <option key={i} value={i + 1}>
            Dag {i + 1}
          </option>
        ))}
      </select>
    </span>
  );
}

function AddForm({
  templateId,
  days,
  kind,
  label,
  choices,
  empty,
}: {
  templateId: string;
  days: number;
  kind: ItemKind;
  label: string;
  choices: { id: string; title: string }[];
  empty: string;
}) {
  if (!choices.length) return <p className="text-sm text-muted">{empty}</p>;
  return (
    <ActionForm
      action={addTemplateItem}
      submitLabel={label}
      pendingLabel="Tilføjer …"
      primary={false}
      className="flex flex-wrap items-end gap-2"
    >
      <input type="hidden" name="templateId" value={templateId} />
      <input type="hidden" name="kind" value={kind} />
      <Field label={KIND_LABEL[kind]} className="min-w-[220px] flex-1">
        <select name="refId" required defaultValue="" className={inputClass}>
          <option value="" disabled>
            Vælg …
          </option>
          {choices.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </select>
      </Field>
      <DaySelect days={days} />
    </ActionForm>
  );
}

export async function TemplateEditor({ id }: { id: string }) {
  const { membership } = await requireRole(["admin", "office"]);
  const [template, categories, choices] = await Promise.all([
    loadTemplate(id),
    loadCategories(membership.schoolId),
    loadContentChoices(membership.schoolId),
  ]);
  if (!template) notFound();

  return (
    <div className="flex max-w-[860px] flex-col gap-4">
      <Link
        href={`${BASE}/skabeloner`}
        className="text-sm font-semibold text-muted hover:text-ink"
      >
        ‹ Alle skabeloner
      </Link>
      <section className={box}>
        <ActionForm
          action={updateTemplate}
          submitLabel="Gem"
          className="flex flex-col gap-3"
        >
          <input type="hidden" name="id" value={template.id} />
          <div className="flex flex-wrap items-end gap-3">
            <TextField
              label="Navn"
              name="name"
              required
              maxLength={120}
              defaultValue={template.name}
              className="min-w-[220px] flex-1"
            />
            <CategorySelect
              categories={categories}
              defaultValue={template.categoryId}
            />
            <TextField
              label="Dage"
              name="days"
              type="number"
              min={1}
              max={30}
              defaultValue={template.days}
              className="w-24"
            />
          </div>
          <Field label="Beskrivelse">
            <textarea
              name="description"
              rows={2}
              maxLength={1000}
              defaultValue={template.description}
              className="w-full rounded-[12px] border border-line2 bg-surface p-3 font-normal"
            />
          </Field>
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input
              type="checkbox"
              name="active"
              defaultChecked={template.active}
              className="size-5 accent-accent"
            />
            Skabelonen er i brug (kan vælges til nye forløb)
          </label>
        </ActionForm>
        <p className="text-[13px] text-muted">
          Ændringer påvirker kun nye forløb. Forløb, der allerede er oprettet,
          beholder deres indhold.
        </p>
      </section>

      <section className={box}>
        <h2 className="text-lg font-bold">Indhold</h2>
        {!template.items.length && (
          <p className="text-sm text-muted">
            Tilføj kapitler, dokumenter og øveprøver nedenfor.
          </p>
        )}
        <ol className="flex flex-col" data-testid="template-items">
          {template.items.map((item, i) => (
            <li
              key={item.id}
              className="flex flex-col gap-2 border-b border-line py-3 last:border-b-0"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span aria-hidden>{KIND_ICON[item.kind]}</span>
                <b className="text-[15px]">{item.title}</b>
                <span className="text-[13px] text-muted">
                  {KIND_LABEL[item.kind]}
                </span>
                {item.day && <Pill tone="accent">Dag {item.day}</Pill>}
                {item.locked && <Pill>🔒 Låst fra start</Pill>}
                {item.kind === "practice" && (
                  <Link
                    href={`/undervisning/quiz/${item.refId}`}
                    className="text-[13px] font-semibold text-accent-ink underline"
                  >
                    Ret spørgsmål
                  </Link>
                )}
                {item.kind === "chapter" && (
                  <Link
                    href={`${BASE}/kapitler/${item.refId}`}
                    className="text-[13px] font-semibold text-accent-ink underline"
                  >
                    Ret kapitel
                  </Link>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <ActionForm
                  action={updateTemplateItem}
                  submitLabel="Gem"
                  pendingLabel="…"
                  primary={false}
                  className="flex flex-wrap items-center gap-2"
                >
                  <input type="hidden" name="id" value={item.id} />
                  <DaySelect days={template.days} defaultValue={item.day} />
                  <label className="flex items-center gap-2 text-sm font-semibold">
                    <input
                      type="checkbox"
                      name="locked"
                      defaultChecked={item.locked}
                      className="size-5 accent-accent"
                    />
                    Låst fra start
                  </label>
                </ActionForm>
                {i > 0 && (
                  <ActionForm
                    action={moveTemplateItem}
                    submitLabel="↑"
                    pendingLabel="…"
                    primary={false}
                    className="flex"
                  >
                    <input type="hidden" name="id" value={item.id} />
                    <input type="hidden" name="dir" value="up" />
                  </ActionForm>
                )}
                {i < template.items.length - 1 && (
                  <ActionForm
                    action={moveTemplateItem}
                    submitLabel="↓"
                    pendingLabel="…"
                    primary={false}
                    className="flex"
                  >
                    <input type="hidden" name="id" value={item.id} />
                    <input type="hidden" name="dir" value="down" />
                  </ActionForm>
                )}
                <ActionForm
                  action={removeTemplateItem}
                  submitLabel="Fjern"
                  pendingLabel="…"
                  primary={false}
                  className="flex"
                  confirmText={`Fjern "${item.title}" fra skabelonen?`}
                >
                  <input type="hidden" name="id" value={item.id} />
                </ActionForm>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className={box}>
        <h2 className="text-lg font-bold">Tilføj indhold</h2>
        <AddForm
          templateId={template.id}
          days={template.days}
          kind="chapter"
          label="+ Tilføj kapitel"
          choices={choices.chapters}
          empty="Ingen kapitler endnu. Skriv dem under fanen Kapitler."
        />
        <AddForm
          templateId={template.id}
          days={template.days}
          kind="document"
          label="+ Tilføj dokument"
          choices={choices.materials}
          empty="Ingen delte dokumenter i Materialer."
        />
        <AddForm
          templateId={template.id}
          days={template.days}
          kind="practice"
          label="+ Tilføj øveprøve"
          choices={choices.quizzes}
          empty="Ingen delte quizzer endnu."
        />
        <div className="border-t border-line pt-3">
          <ActionForm
            action={createPracticeQuiz}
            submitLabel="+ Ny øveprøve"
            pendingLabel="Opretter …"
            className="flex flex-wrap items-end gap-2"
          >
            <input type="hidden" name="templateId" value={template.id} />
            <TextField
              label="Ny øveprøve (multiple choice)"
              name="title"
              required
              maxLength={120}
              placeholder="Fx Evaluerende prøve 1"
              className="min-w-[220px] flex-1"
            />
            <DaySelect days={template.days} />
          </ActionForm>
          <p className="mt-1 text-[13px] text-muted">
            Øveprøven bliver delt med de andre lærere og åbner, så du kan skrive
            spørgsmålene.
          </p>
        </div>
      </section>

      <ActionForm
        action={deleteTemplate}
        submitLabel="Slet skabelonen"
        pendingLabel="…"
        primary={false}
        confirmText={`Slet skabelonen "${template.name}"?`}
      >
        <input type="hidden" name="id" value={template.id} />
      </ActionForm>
    </div>
  );
}
