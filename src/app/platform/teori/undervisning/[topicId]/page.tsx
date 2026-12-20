import Link from "next/link";
import { notFound } from "next/navigation";
import { requireTheoryEditor } from "@/core/auth/session";
import { ActionForm } from "@/core/ui/form";
import { Pill } from "@/core/ui/pill";
import { loadTopic } from "@/modules/teori/bank-data";
import { deleteLesson, deleteLessonPage, moveLessonPage, setLessonPublished } from "@/modules/teori/lesson-actions";
import { loadLesson } from "@/modules/teori/lesson-data";
import { lessonHref, TEORI_UNDERVISNING, topicHref } from "@/modules/teori/paths";
import { categoryShort, compareTopics, topicLabel } from "@/modules/teori/topics";
import { LessonPageForm } from "@/modules/teori/ui/lesson-page-form";
import { LessonPageView } from "@/modules/teori/ui/lesson-page-view";
import { box, CategoryTags, TheoryShell } from "@/modules/teori/ui/parts";

export const metadata = { title: "Lektion · Teoribank · Vixx" };

const smallButton = "rounded-full px-2.5 py-1 text-sm font-bold text-muted hover:bg-bg hover:text-ink disabled:opacity-30";

function Move({ id, first, last }: { id: string; first: boolean; last: boolean }) {
  async function move(formData: FormData) {
    "use server";
    await moveLessonPage(undefined, formData);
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

const when = (iso: string) =>
  new Intl.DateTimeFormat("da-DK", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Copenhagen" }).format(new Date(iso));

// Emnets lektion: siderne som eleven ser dem, med Ret, Flyt og Slet, og en ny side nederst.
export default async function LessonPage({ params }: PageProps<"/platform/teori/undervisning/[topicId]">) {
  const user = await requireTheoryEditor();
  const { topicId } = await params;
  const [page, lesson] = await Promise.all([loadTopic(topicId), loadLesson(topicId)]);
  if (!page) notFound();
  const { topic, parent, children, images, loose } = page;
  const questions = images.reduce((n, i) => n + i.statements.length, 0) + loose.length;
  const pages = lesson?.pages ?? [];
  const back = parent ? { href: lessonHref(parent.id), label: `Tilbage til ${topicLabel(parent)}` } : { href: TEORI_UNDERVISNING, label: "Tilbage til undervisning" };

  return (
    <TheoryShell
      userName={user.fullName}
      isOwner={user.isPlatformOwner}
      sub={parent ? `Undervisning · ${topicLabel(parent)}` : "Undervisning"}
      title={topicLabel(topic)}
      back={back}
    >
      <div className="flex flex-wrap items-center gap-3">
        <CategoryTags codes={topic.categories} />
        {lesson && pages.length > 0 && <Pill tone={lesson.published ? "ok" : "neutral"}>{lesson.published ? "Udgivet" : "Kladde"}</Pill>}
        <span className="text-sm text-muted">{pages.length === 1 ? "1 side" : `${pages.length} sider`}</span>
        <Link href={topicHref(topic.id)} className="ml-auto text-sm font-semibold text-accent-ink underline">
          Emnets spørgsmål i Prøvebanken ({questions})
        </Link>
      </div>

      {lesson && pages.length > 0 && (
        <section className={`${box} min-[700px]:flex-row min-[700px]:items-center`} data-testid="lesson-publish">
          <p className="flex-1 text-[15px]">
            {lesson.published
              ? `Lektionen er udgivet${lesson.publishedAt ? ` ${when(lesson.publishedAt)}` : ""} og vises for eleverne. Rettelser vises med det samme.`
              : "Lektionen er en kladde. Kun du og redaktørerne kan se den."}
          </p>
          <ActionForm
            action={setLessonPublished}
            submitLabel={lesson.published ? "Gør til kladde" : "Udgiv lektionen"}
            pendingLabel="Gemmer …"
            primary={!lesson.published}
            confirmText={lesson.published ? "Gør lektionen til kladde? Eleverne kan så ikke se den." : undefined}
            className="flex flex-col gap-2"
          >
            <input type="hidden" name="id" value={lesson.id} />
            <input type="hidden" name="publish" value={lesson.published ? "0" : "1"} />
          </ActionForm>
        </section>
      )}

      {pages.length === 0 && (
        <p className="rounded-[14px] border border-dashed border-line2 p-4 text-[15px] text-muted">
          Emnet har ingen lektion endnu. Skriv den første side nedenfor. Lektionen gemmes som kladde, til du udgiver den.
        </p>
      )}

      <ol className="flex flex-col gap-3" data-testid="lesson-pages">
        {pages.map((p, i) => (
          <li key={p.id} className={box}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-bold text-muted">Side {i + 1}</span>
              {p.categories && <span className="text-sm text-muted">· kun for {p.categories.map(categoryShort).join(", ")}</span>}
              <span className="ml-auto flex items-center gap-1">
                <Move id={p.id} first={i === 0} last={i === pages.length - 1} />
              </span>
            </div>
            <LessonPageView page={p} />
            <details className="rounded-[14px] border border-line p-3">
              <summary className="cursor-pointer font-bold">Ret siden</summary>
              <div className="mt-3 flex flex-col gap-4">
                <LessonPageForm topicId={topic.id} topicCategories={topic.categories} initial={p} />
                <ActionForm
                  action={deleteLessonPage}
                  submitLabel="Slet siden"
                  pendingLabel="Sletter …"
                  primary={false}
                  confirmText={`Slet siden "${p.heading}"?`}
                >
                  <input type="hidden" name="id" value={p.id} />
                </ActionForm>
              </div>
            </details>
          </li>
        ))}
      </ol>

      <section className={box}>
        <h2 className="text-lg font-bold">{pages.length ? "+ Ny side" : "Første side"}</h2>
        <LessonPageForm topicId={topic.id} topicCategories={topic.categories} />
      </section>

      {!parent && children.length > 0 && (
        <section className={box}>
          <h2 className="text-lg font-bold">Underemner ({children.length})</h2>
          <ul className="flex flex-col gap-1">
            {[...children].sort(compareTopics).map((c) => (
              <li key={c.id}>
                <Link href={lessonHref(c.id)} className="font-semibold hover:text-accent-ink">
                  {topicLabel(c)}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {lesson && pages.length === 0 && (
        <ActionForm action={deleteLesson} submitLabel="Slet den tomme lektion" pendingLabel="Sletter …" primary={false}>
          <input type="hidden" name="id" value={lesson.id} />
        </ActionForm>
      )}
    </TheoryShell>
  );
}
