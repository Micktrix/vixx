import Link from "next/link";
import type { StudentEu, StudentLessonInfo, StudentModule, StudentTheory } from "@/modules/teori/student-data";
import { studentLessonHref } from "@/modules/teori/paths";
import { moduleOf, topicLabel, topicTree } from "@/modules/teori/topics";
import { StartButton } from "@/modules/teori/ui/student-theory";

const card = "flex flex-col gap-3 rounded-[20px] bg-surface p-[18px] shadow-card";

function ReadMark() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-ok-bg px-2.5 py-0.5 text-xs font-bold text-ok" data-testid="lesson-read">
      ✓ Læst
    </span>
  );
}

// Én række: lektionen (læs/læs igen) og emnets øveprøve.
function Row({ title, lesson, questions, topicId, sub = false }: { title: string; lesson?: StudentLessonInfo; questions: number; topicId: string; sub?: boolean }) {
  return (
    <div className={`flex flex-wrap items-center gap-3 ${sub ? "py-1.5" : ""}`}>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          {sub ? <span>{title}</span> : <b className="text-[16px]">{title}</b>}
          {lesson?.read && <ReadMark />}
        </span>
        <span className="block text-sm text-muted">
          {[lesson ? (lesson.pages === 1 ? "1 side" : `${lesson.pages} sider`) : "Ingen lektion endnu", questions > 0 ? `${questions} spørgsmål` : null].filter(Boolean).join(" · ")}
        </span>
      </span>
      {lesson && (
        <Link
          href={studentLessonHref(topicId)}
          className={`inline-flex h-10 items-center rounded-full px-4 text-sm font-bold ${
            lesson.read ? "border border-line2 bg-surface text-ink hover:border-accent" : "bg-accent text-on-accent"
          }`}
        >
          {lesson.read ? "Læs igen" : "Læs"}
        </Link>
      )}
      {questions > 0 && <StartButton topicId={topicId} label="Øv emnet" primary={false} />}
    </div>
  );
}

// Elevens undervisning: afsnittene med lektioner, grupperet efter modulerne i elevens modulplan (afsnittene står i
// planen), ellers i undervisningsplanens rækkefølge. Fri rækkefølge, flueben ved læste.
export function StudentLessonsView({ theory, lessons, modules = [] }: { theory: StudentTheory; lessons: Map<string, StudentLessonInfo>; modules?: StudentModule[] }) {
  const tree = topicTree(theory.topics).filter((t) => lessons.has(t.id) || t.children.some((c) => lessons.has(c.id)));
  const ordered = tree.flatMap((t) => [t, ...t.children]).filter((t) => lessons.has(t.id));
  const read = ordered.filter((t) => lessons.get(t.id)?.read).length;
  const next = ordered.find((t) => !lessons.get(t.id)?.read);

  if (!ordered.length) {
    return <p className={`${card} text-muted`}>Der er ingen lektioner endnu. Du kan stadig øve dig under Prøver.</p>;
  }

  return (
    <div className="flex flex-col gap-4" data-testid="student-lessons">
      <section className="flex flex-col gap-3 rounded-[24px] bg-accent p-6 text-on-accent">
        <p className="text-sm font-semibold opacity-85">Undervisning · {theory.category.name}</p>
        <h2 className="text-[26px] leading-tight font-bold">Lær teorien emne for emne</h2>
        <p className="text-[15px] opacity-90">
          Læs lektionen i et emne, og øv bagefter emnet med spørgsmål. Du kan tage emnerne i den rækkefølge, du vil.
        </p>
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex min-w-[200px] flex-1 items-center gap-3">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/30">
              <div className="h-full rounded-full bg-surface" style={{ width: `${(read / ordered.length) * 100}%` }} />
            </div>
            <span className="text-sm font-semibold whitespace-nowrap">
              {read} af {ordered.length} lektioner læst
            </span>
          </div>
          {next && (
            <Link href={studentLessonHref(next.id)} className="inline-flex h-11 items-center rounded-full bg-surface px-5 text-[15px] font-bold text-accent-ink">
              {read ? "Fortsæt" : "Start"} med {topicLabel(next)} →
            </Link>
          )}
        </div>
      </section>

      {modules.length > 0 ? (
        <ModuleSections modules={modules} topics={ordered} tree={tree} lessons={lessons} />
      ) : (
      <section className={card}>
        <h2 className="text-lg font-bold">Emner</h2>
        <ul className="flex flex-col" data-testid="lesson-topics">
          {tree.map((t) => (
            <li key={t.id} className="border-b border-line py-3 last:border-b-0">
              <Row title={topicLabel(t)} lesson={lessons.get(t.id)} questions={t.questions + t.children.reduce((n, c) => n + c.questions, 0)} topicId={t.id} />
              {t.children.some((c) => lessons.has(c.id)) && (
                <ul className="mt-1 flex flex-col pl-5">
                  {t.children
                    .filter((c) => lessons.has(c.id))
                    .map((c) => (
                      <li key={c.id}>
                        <Row title={topicLabel(c)} lesson={lessons.get(c.id)} questions={c.questions} topicId={c.id} sub />
                      </li>
                    ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      </section>
      )}
    </div>
  );
}

type TopicRow = StudentTheory["topics"][number] & { id: string; number: string | null; title: string; questions: number };

// Én boks pr. modul med modulets afsnit. Afsnit uden for planen samles til sidst.
function ModuleSections({
  modules,
  topics,
  tree,
  lessons,
}: {
  modules: StudentModule[];
  topics: TopicRow[];
  tree: (TopicRow & { children: TopicRow[] })[];
  lessons: Map<string, StudentLessonInfo>;
}) {
  const questions = (t: TopicRow) => t.questions + (tree.find((x) => x.id === t.id)?.children.reduce((n, c) => n + c.questions, 0) ?? 0);
  const groups = [...modules.map((m) => ({ key: `m${m.number}`, title: `Modul ${m.number}`, sub: m.name, number: m.number as number | null })), { key: "rest", title: "Øvrige emner", sub: "", number: null }]
    .map((g) => ({ ...g, topics: topics.filter((t) => moduleOf(t.number, modules) === g.number) }))
    .filter((g) => g.topics.length > 0);
  return (
    <>
      {groups.map((g) => {
        const read = g.topics.filter((t) => lessons.get(t.id)?.read).length;
        return (
          <section key={g.key} className={card} data-testid="lesson-module">
            <div className="flex flex-wrap items-baseline gap-2">
              <h2 className="text-lg font-bold">{g.title}</h2>
              {g.sub && g.sub !== g.title && <span className="text-sm text-muted">{g.sub}</span>}
              <span className="ml-auto text-sm text-muted">
                {read} af {g.topics.length} læst
              </span>
            </div>
            <ul className="flex flex-col">
              {g.topics.map((t) => (
                <li key={t.id} className="border-b border-line py-3 last:border-b-0">
                  <Row title={topicLabel(t)} lesson={lessons.get(t.id)} questions={questions(t)} topicId={t.id} sub={!!t.parentId} />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </>
  );
}

// EU-lektionerne: én boks pr. EU-afsnit (1, 2, 3) med de emner, der har en lektion. Ingen øveprøver her.
export function StudentEuLessons({ eu }: { eu: StudentEu }) {
  const tree = topicTree(eu.topics)
    .map((t) => ({ ...t, items: [t, ...t.children].filter((x) => eu.lessons.has(x.id)) }))
    .filter((t) => t.items.length > 0);
  if (!tree.length) return null;
  const all = tree.flatMap((t) => t.items);
  const read = all.filter((t) => eu.lessons.get(t.id)?.read).length;
  return (
    <div className="flex flex-col gap-4" data-testid="student-eu-lessons">
      <div className="flex flex-wrap items-baseline gap-2 pt-2">
        <h2 className="text-[22px] font-bold">{eu.name}</h2>
        <span className="text-sm text-muted">
          EU-efteruddannelse · {read} af {all.length} læst
        </span>
      </div>
      {tree.map((t) => (
        <section key={t.id} className={card}>
          <h3 className="text-lg font-bold">{topicLabel(t)}</h3>
          <ul className="flex flex-col">
            {t.items.map((x) => (
              <li key={x.id} className="border-b border-line py-3 last:border-b-0">
                <Row title={topicLabel(x)} lesson={eu.lessons.get(x.id)} questions={0} topicId={x.id} sub={x.id !== t.id} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
