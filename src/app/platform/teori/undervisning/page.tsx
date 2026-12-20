import Link from "next/link";
import { requireTheoryEditor } from "@/core/auth/session";
import { ActionForm } from "@/core/ui/form";
import { Pill } from "@/core/ui/pill";
import { setCategoryPublished } from "@/modules/teori/bank-actions";
import { loadBank } from "@/modules/teori/bank-data";
import { loadLessonSummaries, type LessonSummary } from "@/modules/teori/lesson-data";
import { lessonHref } from "@/modules/teori/paths";
import { isEuTopic, topicLabel } from "@/modules/teori/topics";
import { box, CategoryTags, TheoryShell } from "@/modules/teori/ui/parts";
import { TopicForm } from "@/modules/teori/ui/topic-form";

export const metadata = { title: "Undervisning · Teoribank · Vixx" };

function Status({ lesson, questions }: { lesson: LessonSummary | undefined; questions: number }) {
  return (
    <span className="ml-auto flex flex-wrap items-center gap-2 text-sm text-muted">
      {!lesson || lesson.pages === 0 ? (
        <span>Ingen lektion</span>
      ) : (
        <>
          <Pill tone={lesson.published ? "ok" : "neutral"}>{lesson.published ? "Udgivet" : "Kladde"}</Pill>
          <span>{lesson.pages === 1 ? "1 side" : `${lesson.pages} sider`}</span>
        </>
      )}
      <span>· {questions} spørgsmål</span>
    </span>
  );
}

type Tree = Awaited<ReturnType<typeof loadBank>>["tree"];
type Lessons = Awaited<ReturnType<typeof loadLessonSummaries>>;

function TopicList({ tree, lessons, testId }: { tree: Tree; lessons: Lessons; testId: string }) {
  return (
    <ul className="flex flex-col" data-testid={testId}>
      {tree.map((t) => (
        <li key={t.id} className="border-b border-line py-3 last:border-b-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Link href={lessonHref(t.id)} className="text-[17px] font-bold hover:text-accent-ink">
              {topicLabel(t)}
            </Link>
            <CategoryTags codes={t.categories} />
            <Status lesson={lessons.get(t.id)} questions={t.statements} />
          </div>
          {t.children.length > 0 && (
            <ul className="mt-1.5 flex flex-col gap-1.5 pl-5">
              {t.children.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center gap-x-3">
                  <Link href={lessonHref(c.id)} className="font-semibold hover:text-accent-ink">
                    {topicLabel(c)}
                  </Link>
                  {c.categories.join() !== t.categories.join() && <CategoryTags codes={c.categories} />}
                  <Status lesson={lessons.get(c.id)} questions={c.statements} />
                </li>
              ))}
            </ul>
          )}
        </li>
      ))}
    </ul>
  );
}

// Undervisning: én lektion pr. afsnit. Kørekort (undervisningsplanens afsnit, samme som Prøvebanken) og EU (BEK 322;
// prøverne ligger i Kurser).
export default async function TheoryTeachingPage() {
  const user = await requireTheoryEditor();
  const [{ tree, categories }, lessons] = await Promise.all([loadBank(), loadLessonSummaries()]);
  const license = tree.filter((t) => !isEuTopic(t.categories));
  const eu = tree.filter((t) => isEuTopic(t.categories));
  const euCategories = categories.filter((c) => !c.hasTests);

  return (
    <TheoryShell userName={user.fullName} isOwner={user.isPlatformOwner} title="Teoribank" section="undervisning">
      <p className="max-w-[720px] text-muted">
        Online teoriundervisning: skriv en lektion med sider til hvert afsnit. Eleven læser lektionen og øver bagefter emnet med spørgsmålene fra
        Prøvebanken. En lektion er en kladde, indtil du udgiver den.
      </p>

      <section className={box}>
        <div>
          <h2 className="text-lg font-bold">Kørekort · undervisningsplanen ({license.length} afsnit)</h2>
          <p className="text-sm text-muted">Elevens undervisning vises pr. modul efter elevens modulplan.</p>
        </div>
        <TopicList tree={license} lessons={lessons} testId="lesson-topic-list" />
        <details className="rounded-[14px] border border-line p-3">
          <summary className="cursor-pointer font-bold">+ Nyt afsnit</summary>
          <div className="mt-3">
            <TopicForm submitLabel="Opret afsnit" />
          </div>
        </details>
      </section>

      <section className={box}>
        <div>
          <h2 className="text-lg font-bold">EU-efteruddannelse ({eu.length} afsnit)</h2>
          <p className="text-sm text-muted">
            Emnerne fra EU-planerne. Fælles emner gælder både Gods og Bus. Eleven ser lektionerne for sit EU-forløb. EU-prøverne ligger i Kurser.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          {euCategories.map((c) => (
            <div key={c.code} className="flex items-center gap-3 rounded-[14px] border border-line px-3 py-2">
              <b>{c.name}</b>
              {c.published ? <span className="text-sm font-bold text-ok">Vises for eleverne</span> : <span className="text-sm text-muted">Vises ikke endnu</span>}
              {user.isPlatformOwner && (
                <ActionForm action={setCategoryPublished} submitLabel={c.published ? "Skjul" : "Vis for eleverne"} pendingLabel="Gemmer …" primary={!c.published} className="flex">
                  <input type="hidden" name="code" value={c.code} />
                  <input type="hidden" name="publish" value={c.published ? "0" : "1"} />
                </ActionForm>
              )}
            </div>
          ))}
        </div>
        <TopicList tree={eu} lessons={lessons} testId="eu-topic-list" />
        <details className="rounded-[14px] border border-line p-3">
          <summary className="cursor-pointer font-bold">+ Nyt EU-afsnit</summary>
          <div className="mt-3">
            <TopicForm submitLabel="Opret EU-afsnit" eu />
          </div>
        </details>
      </section>
    </TheoryShell>
  );
}
