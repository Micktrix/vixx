import Link from "next/link";
import { notFound } from "next/navigation";
import { requireTheoryEditor } from "@/core/auth/session";
import { ActionForm } from "@/core/ui/form";
import { Pill } from "@/core/ui/pill";
import { buttonClass, inputClass } from "@/core/ui/styles";
import {
  addClassCard,
  deleteClassTest,
  moveClassCard,
  removeClassCard,
  renameClassTest,
  setClassTestPublished,
  updateClassCard,
} from "@/modules/teori/class-test-actions";
import { loadClassTest, type PickStatement } from "@/modules/teori/class-test-data";
import { classTestHref, TEORI_KLASSE, topicHref } from "@/modules/teori/paths";
import { box, Field, TheoryShell } from "@/modules/teori/ui/parts";

export const metadata = { title: "Klasseprøve · Teoribank · Vixx" };

const smallButton = "rounded-full px-2.5 py-1 text-sm font-bold text-muted hover:bg-bg hover:text-ink disabled:opacity-30";
const yesNo = (v: boolean) => (v ? "Ja" : "Nej");

function Move({ id, first, last }: { id: string; first: boolean; last: boolean }) {
  async function move(formData: FormData) {
    "use server";
    await moveClassCard(undefined, formData);
  }
  return (
    <span className="flex shrink-0">
      {(["up", "down"] as const).map((dir) => (
        <form key={dir} action={move}>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="dir" value={dir} />
          <button type="submit" disabled={dir === "up" ? first : last} className={smallButton} aria-label={dir === "up" ? "Flyt op" : "Flyt ned"}>
            {dir === "up" ? "↑" : "↓"}
          </button>
        </form>
      ))}
    </span>
  );
}

// Påstandene som flueben. Påstande uden forklaring kan ikke vælges.
function StatementChecks({ statements, chosen }: { statements: PickStatement[]; chosen?: string[] }) {
  return (
    <ul className="flex flex-col gap-1.5">
      {statements.map((s) => (
        <li key={s.id}>
          <label className={`flex items-start gap-2 text-[15px] ${s.explained ? "cursor-pointer" : "text-muted"}`}>
            <input
              type="checkbox"
              name="statements"
              value={s.id}
              disabled={!s.explained}
              defaultChecked={s.explained && (chosen ? chosen.includes(s.id) : true)}
              className="mt-1 h-4 w-4"
            />
            <span>
              {s.text} <b className="text-sm">({yesNo(s.correct)})</b>
              {!s.explained && <span className="ml-1 text-sm">· mangler forklaring</span>}
            </span>
          </label>
        </li>
      ))}
    </ul>
  );
}

// En klasseprøve: kortene i rækkefølge og, nederst, billeder og påstande fra et valgt emne.
export default async function ClassTestPage({ params, searchParams }: PageProps<"/platform/teori/klasseproever/[id]">) {
  const user = await requireTheoryEditor();
  const { id } = await params;
  const sp = await searchParams;
  const page = await loadClassTest(id, typeof sp.emne === "string" ? sp.emne : null);
  if (!page) notFound();
  const { test, cards, topics, pick } = page;
  const statements = cards.reduce((n, c) => n + c.chosen.length, 0);

  return (
    <TheoryShell
      userName={user.fullName}
      isOwner={user.isPlatformOwner}
      sub={`Klasseprøver · ${test.categoryName}`}
      title={test.title}
      back={{ href: TEORI_KLASSE, label: "Tilbage til klasseprøverne" }}
    >
      <div className="flex flex-wrap items-center gap-3">
        <Pill tone={test.published ? "ok" : "neutral"}>{test.published ? "Udgivet" : "Kladde"}</Pill>
        <span className="text-sm text-muted">
          {cards.length} af {test.testImages} billeder (som normalprøven) · {statements} påstande
        </span>
      </div>

      <section className={`${box} md:flex-row md:items-center`}>
        <p className="flex-1 text-[15px]">
          {test.published ? "Prøven er udgivet og kan bruges i klassen." : "Prøven er en kladde. Den kan bruges i klassen, når du udgiver den."}
        </p>
        <ActionForm
          action={setClassTestPublished}
          submitLabel={test.published ? "Gør til kladde" : "Udgiv prøven"}
          primary={!test.published}
          className="flex flex-col gap-2"
        >
          <input type="hidden" name="id" value={test.id} />
          <input type="hidden" name="publish" value={test.published ? "0" : "1"} />
        </ActionForm>
      </section>

      <ol className="flex flex-col gap-3" data-testid="class-cards">
        {cards.map((c, i) => (
          <li key={c.id} className={`${box} md:flex-row md:items-start`}>
            <div className="md:w-[240px]">
              {c.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={c.imageUrl} alt="" className="w-full rounded-[12px] border border-line object-contain" />
              ) : (
                <div className="flex aspect-[4/3] items-center justify-center rounded-[12px] bg-soft text-sm text-muted">Uden billede</div>
              )}
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <b>Spørgsmål {i + 1}</b>
                <span className="text-sm text-muted">· {c.topic}</span>
                <span className="ml-auto flex items-center gap-1">
                  <Move id={c.id} first={i === 0} last={i === cards.length - 1} />
                </span>
              </div>
              <ul className="flex flex-col gap-1">
                {c.chosen.map((s) => (
                  <li key={s.id} className="text-[15px]">
                    • {s.text} <b className="text-sm">({yesNo(s.correct)})</b>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap items-start gap-3">
                {c.imageId && (
                  <details className="min-w-[260px] flex-1 rounded-[12px] border border-line p-3">
                    <summary className="cursor-pointer text-sm font-bold">Vælg påstande</summary>
                    <ActionForm action={updateClassCard} submitLabel="Gem påstandene" className="mt-2 flex flex-col gap-3">
                      <input type="hidden" name="cardId" value={c.id} />
                      <StatementChecks statements={c.all} chosen={c.chosen.map((s) => s.id)} />
                    </ActionForm>
                  </details>
                )}
                <ActionForm action={removeClassCard} submitLabel="Tag ud af prøven" pendingLabel="Fjerner …" primary={false} className="flex flex-col gap-2">
                  <input type="hidden" name="id" value={c.id} />
                </ActionForm>
              </div>
            </div>
          </li>
        ))}
      </ol>

      <section className={box} id="tilfoej">
        <div>
          <h2 className="text-lg font-bold">Tilføj fra Prøvebanken</h2>
          <p className="text-sm text-muted">Vælg et emne. Billeder og påstande lægges sidst i prøven og kan flyttes bagefter.</p>
        </div>
        <form method="get" action={`${classTestHref(test.id)}#tilfoej`} className="flex flex-wrap items-end gap-2">
          <Field label="Emne">
            <select name="emne" defaultValue={pick?.topicId ?? ""} className={inputClass}>
              <option value="" disabled>
                Vælg emne
              </option>
              {topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.depth ? "\u00a0\u00a0\u00a0" : ""}
                  {t.label}
                </option>
              ))}
            </select>
          </Field>
          <button type="submit" className={buttonClass}>
            Vis emnet
          </button>
        </form>

        {pick && (
          <div className="flex flex-col gap-3" data-testid="class-pick">
            {!pick.images.length && !pick.loose.length && <p className="text-sm text-muted">Emnet har ingen påstande endnu.</p>}
            {pick.images.map((img) => (
              <div key={img.id} className="flex flex-col gap-3 rounded-[14px] border border-line p-3 md:flex-row">
                <div className="md:w-[200px]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {img.url && <img src={img.url} alt="" className="w-full rounded-[10px] border border-line object-contain" />}
                  {img.note && <p className="mt-1 text-sm text-muted">{img.note}</p>}
                </div>
                <div className="flex-1">
                  {img.used ? (
                    <p className="text-sm font-semibold text-ok">✓ Billedet er med i prøven</p>
                  ) : (
                    <ActionForm action={addClassCard} submitLabel="Læg billedet i prøven" className="flex flex-col gap-3">
                      <input type="hidden" name="testId" value={test.id} />
                      <input type="hidden" name="imageId" value={img.id} />
                      <StatementChecks statements={img.statements} />
                    </ActionForm>
                  )}
                </div>
              </div>
            ))}
            {pick.loose.length > 0 && (
              <div className="flex flex-col gap-2 rounded-[14px] border border-line p-3">
                <b className="text-sm">Påstande uden billede</b>
                {pick.loose.map((s) => (
                  <div key={s.id} className="flex flex-wrap items-center gap-3">
                    <span className={`flex-1 text-[15px] ${s.explained ? "" : "text-muted"}`}>
                      {s.text} <b className="text-sm">({yesNo(s.correct)})</b>
                      {!s.explained && <span className="ml-1 text-sm">· mangler forklaring</span>}
                    </span>
                    {s.used ? (
                      <span className="text-sm font-semibold text-ok">✓ Med i prøven</span>
                    ) : (
                      s.explained && (
                        <ActionForm action={addClassCard} submitLabel="Læg i prøven" primary={false} className="flex flex-col gap-1">
                          <input type="hidden" name="testId" value={test.id} />
                          <input type="hidden" name="statements" value={s.id} />
                        </ActionForm>
                      )
                    )}
                  </div>
                ))}
              </div>
            )}
            <Link href={topicHref(pick.topicId)} className="text-sm font-semibold text-accent-ink underline">
              Skriv forklaringer til emnets påstande i Prøvebanken
            </Link>
          </div>
        )}
      </section>

      <details className={box}>
        <summary className="cursor-pointer text-lg font-bold">Prøvens indstillinger</summary>
        <ActionForm action={renameClassTest} submitLabel="Gem navnet">
          <input type="hidden" name="id" value={test.id} />
          <Field label="Navn">
            <input name="title" required maxLength={80} defaultValue={test.title} className={inputClass} />
          </Field>
        </ActionForm>
        <ActionForm action={deleteClassTest} submitLabel="Slet prøven" pendingLabel="Sletter …" primary={false} confirmText={`Slet ${test.title}?`}>
          <input type="hidden" name="id" value={test.id} />
        </ActionForm>
      </details>
    </TheoryShell>
  );
}
