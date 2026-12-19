import Link from "next/link";
import { ActionForm } from "@/core/ui/form";
import { BASE } from "@/modules/kurser/paths";
import {
  createChapter,
  createTest,
  deleteChapter,
  deletePage,
  deleteQuestion,
  deleteTest,
  moveItem,
  renameChapter,
  renameTest,
} from "@/modules/kurser/training-actions";
import { loadChapter, loadContent, loadTest } from "@/modules/kurser/training-data";
import { PageForm } from "@/modules/kurser/ui/page-form";
import { box } from "@/modules/kurser/ui/parts";
import { QuestionForm } from "@/modules/kurser/ui/question-form";

const smallButton = "rounded-full px-2.5 py-1 text-xs font-bold text-muted hover:bg-bg hover:text-ink disabled:opacity-30";

// Små pile til at flytte et kapitel, en prøve, en side eller et spørgsmål.
function Move({ table, id, first, last }: { table: string; id: string; first: boolean; last: boolean }) {
  async function move(formData: FormData) {
    "use server";
    await moveItem(undefined, formData);
  }
  return (
    <span className="flex shrink-0">
      {(["up", "down"] as const).map((dir) => (
        <form key={dir} action={move}>
          <input type="hidden" name="table" value={table} />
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

// Kursets indhold: kapitler og øveprøver til venstre, det valgte til højre.
export async function ContentPanel({ categoryId, chapterId, testId, side }: { categoryId: string; chapterId?: string; testId?: string; side?: string }) {
  const content = await loadContent(categoryId);
  const href = (key: "kapitel" | "proeve", id: string) => `${BASE}/${categoryId}?fane=indhold&${key}=${id}`;
  const chosenChapter = testId ? undefined : (chapterId ?? content.chapters[0]?.id);
  const listItem = "flex items-center justify-between gap-1 rounded-[12px] pl-3 pr-1 py-1.5";

  return (
    <div className="grid items-start gap-4 min-[960px]:grid-cols-[280px_1fr]">
      <aside className={`${box} gap-4`} data-testid="content-list">
        <section className="flex flex-col gap-1">
          <h2 className="text-xs font-bold tracking-wide text-muted uppercase">Kapitler</h2>
          <ul className="flex flex-col">
            {content.chapters.map((c, i) => (
              <li key={c.id} className={`${listItem} ${c.id === chosenChapter ? "bg-accent-bg" : "hover:bg-bg"}`}>
                <Link href={href("kapitel", c.id)} className={`min-w-0 flex-1 truncate text-[15px] ${c.id === chosenChapter ? "font-bold text-accent-ink" : "font-semibold"}`}>
                  {c.title} <span className="text-xs font-normal text-muted">{c.pages} s.</span>
                </Link>
                <Move table="training_chapters" id={c.id} first={i === 0} last={i === content.chapters.length - 1} />
              </li>
            ))}
          </ul>
          <ActionForm action={createChapter} submitLabel="+ Kapitel" pendingLabel="…" primary={false} className="mt-1 flex gap-2">
            <input type="hidden" name="categoryId" value={categoryId} />
            <input name="title" required maxLength={120} placeholder="Nyt kapitel" aria-label="Nyt kapitels titel" className="h-[40px] min-w-0 flex-1 rounded-[12px] border border-line2 px-3 text-sm" />
          </ActionForm>
        </section>
        <section className="flex flex-col gap-1 border-t border-line pt-3">
          <h2 className="text-xs font-bold tracking-wide text-muted uppercase">Prøver</h2>
          <ul className="flex flex-col">
            {content.tests.map((t, i) => (
              <li key={t.id} className={`${listItem} ${t.id === testId ? "bg-accent-bg" : "hover:bg-bg"}`}>
                <Link href={href("proeve", t.id)} className={`min-w-0 flex-1 truncate text-[15px] ${t.id === testId ? "font-bold text-accent-ink" : "font-semibold"}`}>
                  {t.title} <span className="text-xs font-normal text-muted">{t.questions} spm.</span>
                </Link>
                <Move table="training_tests" id={t.id} first={i === 0} last={i === content.tests.length - 1} />
              </li>
            ))}
          </ul>
          <ActionForm action={createTest} submitLabel="+ Prøve" pendingLabel="…" primary={false} className="mt-1 flex">
            <input type="hidden" name="categoryId" value={categoryId} />
          </ActionForm>
        </section>
      </aside>

      <div className="min-w-0">
        {testId ? (
          <TestEditor id={testId} categoryId={categoryId} />
        ) : chosenChapter ? (
          <ChapterEditor id={chosenChapter} categoryId={categoryId} side={side} />
        ) : (
          <p className={`${box} text-muted`}>Start med at lave et kapitel til venstre. Skriv siderne med overskrift, tekst og billede, og lav øveprøverne under Prøver.</p>
        )}
      </div>
    </div>
  );
}

async function ChapterEditor({ id, categoryId, side }: { id: string; categoryId: string; side?: string }) {
  const chapter = await loadChapter(id);
  if (!chapter || chapter.categoryId !== categoryId) return <p className={box}>Kapitlet findes ikke.</p>;
  const pages = chapter.pages;
  const isNew = side === "ny" || pages.length === 0;
  const index = isNew ? pages.length : Math.min(Math.max(Number(side) || 1, 1), pages.length) - 1;
  const page = isNew ? undefined : pages[index];
  const pageHref = (s: number | "ny") => `${BASE}/${categoryId}?fane=indhold&kapitel=${id}&side=${s}`;
  const pill = (active: boolean) => `grid h-9 min-w-9 place-items-center rounded-full px-3 text-sm font-bold ${active ? "bg-accent text-on-accent" : "bg-bg text-muted hover:text-ink"}`;

  return (
    <section className={box} data-testid="chapter-editor">
      <ActionForm action={renameChapter} submitLabel="Gem titel" pendingLabel="…" primary={false} className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="id" value={chapter.id} />
        <input name="title" required maxLength={120} defaultValue={chapter.title} aria-label="Kapitlets titel" className="h-[44px] min-w-[220px] flex-1 rounded-[12px] border border-transparent px-2 text-[22px] font-bold hover:border-line2 focus:border-line2" />
      </ActionForm>

      <nav aria-label="Sider" className="flex flex-wrap items-center gap-1.5">
        {pages.map((p, i) => (
          <Link key={p.id} href={pageHref(i + 1)} aria-current={!isNew && i === index ? "page" : undefined} className={pill(!isNew && i === index)} title={p.heading}>
            {i + 1}
          </Link>
        ))}
        <Link href={pageHref("ny")} aria-current={isNew ? "page" : undefined} className={pill(isNew)}>
          + Side
        </Link>
      </nav>

      <div className="border-t border-line pt-3">
        <p className="mb-2 text-sm font-semibold text-muted">{isNew ? "Ny side" : `Side ${index + 1} af ${pages.length}`}</p>
        <PageForm key={page?.id ?? `ny-${pages.length}`} categoryId={categoryId} chapterId={chapter.id} position={(pages.at(-1)?.position ?? 0) + 1} initial={page} />
      </div>

      {page && (
        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
          <span className="text-sm text-muted">Flyt siden</span>
          <Move table="training_chapter_pages" id={page.id} first={index === 0} last={index === pages.length - 1} />
          <span className="flex-1" />
          <ActionForm action={deletePage} submitLabel="Slet siden" pendingLabel="…" primary={false} className="flex" confirmText="Slet siden?">
            <input type="hidden" name="id" value={page.id} />
          </ActionForm>
        </div>
      )}

      <div className="border-t border-line pt-3">
        <ActionForm action={deleteChapter} submitLabel="Slet kapitlet" pendingLabel="…" primary={false} className="flex" confirmText={`Slet kapitlet "${chapter.title}" og alle dets sider?`}>
          <input type="hidden" name="id" value={chapter.id} />
        </ActionForm>
      </div>
    </section>
  );
}

async function TestEditor({ id, categoryId }: { id: string; categoryId: string }) {
  const test = await loadTest(id);
  if (!test || test.categoryId !== categoryId) return <p className={box}>Prøven findes ikke.</p>;
  const nextPosition = (test.questions.at(-1)?.position ?? 0) + 1;

  return (
    <div className="flex flex-col gap-4" data-testid="test-editor">
      <section className={box}>
        <ActionForm action={renameTest} submitLabel="Gem navn" pendingLabel="…" primary={false} className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="id" value={test.id} />
          <input name="title" required maxLength={120} defaultValue={test.title} aria-label="Prøvens navn" className="h-[44px] min-w-[220px] flex-1 rounded-[12px] border border-transparent px-2 text-[22px] font-bold hover:border-line2 focus:border-line2" />
        </ActionForm>
        <p className="text-[13px] text-muted">
          {test.questions.length} {test.questions.length === 1 ? "spørgsmål" : "spørgsmål"}. Prøven er låst for eleverne, indtil underviseren låser den op på holdet.
        </p>
      </section>

      {test.questions.length > 0 && (
        <ol className="flex flex-col gap-2">
          {test.questions.map((q, i) => (
            <li key={q.id} className={box} data-testid="question-row">
              <div className="flex items-start justify-between gap-2">
                <p className="font-semibold">
                  {i + 1}. {q.text}
                  <span className="block text-[13px] font-normal text-ok">Rigtigt: {q.answers[q.correct] || "(billede)"}</span>
                </p>
                <Move table="training_questions" id={q.id} first={i === 0} last={i === test.questions.length - 1} />
              </div>
              <details>
                <summary className="cursor-pointer text-sm font-semibold text-muted hover:text-ink">Ret eller slet</summary>
                <div className="mt-3 flex flex-col gap-3">
                  <QuestionForm categoryId={categoryId} testId={test.id} position={q.position} initial={q} />
                  <ActionForm action={deleteQuestion} submitLabel="Slet spørgsmålet" pendingLabel="…" primary={false} confirmText="Slet spørgsmålet?">
                    <input type="hidden" name="id" value={q.id} />
                  </ActionForm>
                </div>
              </details>
            </li>
          ))}
        </ol>
      )}

      <section className={box}>
        <h2 className="text-lg font-bold">Nyt spørgsmål</h2>
        <QuestionForm key={test.questions.length} categoryId={categoryId} testId={test.id} position={nextPosition} />
      </section>

      <ActionForm action={deleteTest} submitLabel="Slet prøven" pendingLabel="…" primary={false} className="flex" confirmText={`Slet "${test.title}"?`}>
        <input type="hidden" name="id" value={test.id} />
      </ActionForm>
    </div>
  );
}
