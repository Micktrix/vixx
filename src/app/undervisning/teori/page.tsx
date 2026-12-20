import Link from "next/link";
import { requireArea } from "@/core/areas";
import { ActionForm } from "@/core/ui/form";
import { startClassSession } from "@/modules/teori/class-session-actions";
import { classSessionHref, showLessonHref, STAFF_TEORI, STAFF_TEORI_RESULTATER } from "@/modules/teori/paths";
import { loadStaffClassTests, loadStaffLessons } from "@/modules/teori/staff-data";
import { CATEGORY_CODES, compareTopics, topicLabel } from "@/modules/teori/topics";

export const metadata = { title: "Teori · Undervisning · Vixx" };

const card = "flex flex-col gap-3 rounded-[20px] bg-surface p-[18px] shadow-card";

// Lærerens teorilektioner: vælg kategori og vis en lektion side for side på storskærmen i teorilokalet.
export default async function StaffTheoryPage({ searchParams }: PageProps<"/undervisning/teori">) {
  const { membership } = await requireArea("undervisning");
  const [categories, classTests] = await Promise.all([loadStaffLessons(membership.schoolId), loadStaffClassTests(membership.schoolId)]);
  const sp = await searchParams;
  const current = categories.find((c) => c.code === sp.kategori) ?? categories[0];
  const lessons = current ? [...current.lessons].sort(compareTopics) : [];
  const tests = classTests.tests.filter((t) => t.category === current?.code);
  const top = lessons.filter((l) => !l.parentId || !lessons.some((p) => p.id === l.parentId));

  return (
    <>
      <header>
        <p className="text-sm text-muted">Undervisning</p>
        <h1 className="text-[30px] font-bold">Teori</h1>
        <p className="mt-1 max-w-[720px] text-muted">
          Vis en lektion side for side på storskærmen i teorilokalet, eller tag en klasseprøve sammen og gennemgå den bagefter.
        </p>
        <Link href={STAFF_TEORI_RESULTATER} className="mt-3 inline-flex h-10 items-center rounded-full border border-line2 bg-surface px-4 text-sm font-bold">
          Elevernes resultater →
        </Link>
      </header>
      {classTests.open.length > 0 && (
        <section className={card} data-testid="open-class-sessions">
          <h2 className="text-lg font-bold">Klasseprøver i gang</h2>
          {classTests.open.map((o) => (
            <div key={o.id} className="flex flex-wrap items-center gap-3">
              <span className="flex-1">
                <b>{o.title}</b>
                <span className="ml-2 text-sm text-muted">
                  Kode {o.code} · {o.status === "open" ? "eleverne tager prøven" : "gennemgang"}
                </span>
              </span>
              <Link href={classSessionHref(o.id)} className="inline-flex h-10 items-center rounded-full bg-accent px-4 text-sm font-bold text-on-accent">
                Åbn storskærmen
              </Link>
            </div>
          ))}
        </section>
      )}
      {!current ? (
        <p className={`${card} text-muted`}>Der er ingen udgivne teorilektioner endnu.</p>
      ) : (
        <>
          {categories.length > 1 && (
            <nav aria-label="Kategori" className="flex gap-1 border-b border-line">
              {categories.map((c) => (
                <Link
                  key={c.code}
                  href={`${STAFF_TEORI}?kategori=${c.code}`}
                  aria-current={c.code === current.code ? "page" : undefined}
                  className={`-mb-px border-b-2 px-4 py-2.5 text-[15px] font-bold ${
                    c.code === current.code ? "border-accent text-accent-ink" : "border-transparent text-muted hover:text-ink"
                  }`}
                >
                  {c.name}
                </Link>
              ))}
            </nav>
          )}
          <section className={card}>
            <h2 className="text-lg font-bold">Lektioner · {current.name}</h2>
            <ul className="flex flex-col" data-testid="staff-lessons">
              {top.map((t) => (
                <li key={t.id} className="border-b border-line py-2.5 last:border-b-0">
                  <LessonRow lesson={t} category={current.code} />
                  {lessons
                    .filter((c) => c.parentId === t.id)
                    .map((c) => (
                      <div key={c.id} className="pl-5">
                        <LessonRow lesson={c} category={current.code} sub />
                      </div>
                    ))}
                </li>
              ))}
            </ul>
          </section>
          {(CATEGORY_CODES as readonly string[]).includes(current.code) && (
          <section className={card}>
            <div>
              <h2 className="text-lg font-bold">Klasseprøver · {current.name}</h2>
              <p className="text-sm text-muted">
                Storskærmen viser en kode. Eleverne logger ind i Vixx, skriver koden og tager prøven på hver sin skærm. Bagefter gennemgår I den
                sammen.
              </p>
            </div>
            {!tests.length && <p className="text-sm text-muted">Der er ingen klasseprøver i {current.name} endnu.</p>}
            <ul className="flex flex-col" data-testid="staff-class-tests">
              {tests.map((t) => (
                <li key={t.id} className="flex flex-wrap items-center gap-3 border-b border-line py-2.5 last:border-b-0">
                  <span className="min-w-0 flex-1">
                    <b>{t.title}</b>
                    <span className="ml-2 text-sm text-muted">{t.cards === 1 ? "1 spørgsmål" : `${t.cards} spørgsmål`}</span>
                  </span>
                  <ActionForm action={startClassSession} submitLabel="Start i klassen" pendingLabel="Starter …" className="flex flex-col gap-1">
                    <input type="hidden" name="testId" value={t.id} />
                  </ActionForm>
                </li>
              ))}
            </ul>
          </section>
          )}
        </>
      )}
    </>
  );
}

function LessonRow({ lesson, category, sub = false }: { lesson: { id: string; number: string | null; title: string; pages: number }; category: string; sub?: boolean }) {
  return (
    <div className={`flex flex-wrap items-center gap-3 ${sub ? "py-1.5" : ""}`}>
      <span className="min-w-0 flex-1">
        {sub ? topicLabel(lesson) : <b>{topicLabel(lesson)}</b>}
        <span className="ml-2 text-sm text-muted">{lesson.pages === 1 ? "1 side" : `${lesson.pages} sider`}</span>
      </span>
      <Link
        href={showLessonHref(lesson.id, category)}
        target="_blank"
        className="inline-flex h-10 items-center rounded-full bg-accent px-4 text-sm font-bold text-on-accent"
      >
        Vis på storskærm ↗
      </Link>
    </div>
  );
}
