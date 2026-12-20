import Link from "next/link";
import { requireTheoryEditor } from "@/core/auth/session";
import { Pill } from "@/core/ui/pill";
import { loadBank } from "@/modules/teori/bank-data";
import { loadLessonSummaries, type LessonSummary } from "@/modules/teori/lesson-data";
import { lessonHref } from "@/modules/teori/paths";
import { topicLabel } from "@/modules/teori/topics";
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

// Undervisning: én lektion pr. emne og underemne. Emnerne er de samme som i Prøvebanken.
export default async function TheoryTeachingPage() {
  const user = await requireTheoryEditor();
  const [{ tree }, lessons] = await Promise.all([loadBank(), loadLessonSummaries()]);

  return (
    <TheoryShell userName={user.fullName} isOwner={user.isPlatformOwner} title="Teoribank" section="undervisning">
      <p className="max-w-[720px] text-muted">
        Online teoriundervisning: skriv en lektion med sider til hvert emne. Eleven læser lektionen og øver bagefter emnet med spørgsmålene fra
        Prøvebanken. En lektion er en kladde, indtil du udgiver den.
      </p>

      <section className={box}>
        <h2 className="text-lg font-bold">Emner ({tree.length})</h2>
        {!tree.length && <p className="text-sm text-muted">Ingen emner endnu. Opret det første afsnit nedenfor, fx 3 Vigepligt.</p>}
        <ul className="flex flex-col" data-testid="lesson-topic-list">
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
                      <Status lesson={lessons.get(c.id)} questions={c.statements} />
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
        <details className="rounded-[14px] border border-line p-3">
          <summary className="cursor-pointer font-bold">+ Nyt emne (afsnit)</summary>
          <div className="mt-3">
            <TopicForm submitLabel="Opret emne" />
          </div>
        </details>
      </section>
    </TheoryShell>
  );
}
