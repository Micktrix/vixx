import Link from "next/link";
import { formatLongDate } from "@/core/dates";
import type { StudentCourse } from "@/modules/kurser/student-data";

const card = "flex flex-col gap-2 rounded-[20px] bg-surface p-[18px] shadow-card";
const span = (a: string, b: string) => (a === b ? formatLongDate(a) : `${formatLongDate(a)}–${formatLongDate(b).toLowerCase()}`);
const action = "shrink-0 rounded-full bg-accent px-4 py-2 text-sm font-bold text-on-accent";
const row = "flex items-center justify-between gap-3 border-b border-line py-3 last:border-b-0";

// "Mine kurser": ét kort pr. hold, eleven er med på.
export function StudentCourseList({ courses, base }: { courses: StudentCourse[]; base: string }) {
  if (!courses.length) return <p className={`${card} text-muted`}>Du er ikke på et kursus lige nu.</p>;
  return (
    <ul className="flex flex-col gap-3">
      {courses.map((c) => {
        const read = c.chapters.filter((ch) => ch.read).length;
        const taken = c.tests.filter((t) => t.attempts > 0).length;
        return (
          <li key={c.id}>
            <Link href={`${base}/${c.id}`} className={`${card} hover:ring-2 hover:ring-accent-line`} data-testid="student-course">
              <span className="text-sm text-muted">{c.category}</span>
              <b className="text-lg">{c.name}</b>
              <span className="text-sm text-muted">{span(c.starts_on, c.ends_on)}</span>
              <span className="text-sm">
                {[c.chapters.length ? `${read} af ${c.chapters.length} kapitler læst` : null, c.tests.length ? `${taken} af ${c.tests.length} prøver taget` : null]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

// Et kursus: kapitlerne og under dem prøverne.
export function StudentCourseView({ course, base }: { course: StudentCourse; base: string }) {
  const runBase = `${base}/${course.id}`;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted">{span(course.starts_on, course.ends_on)}</p>
      {course.chapters.length > 0 && (
        <section className={card}>
          <h2 className="text-base font-bold">Kapitler</h2>
          <ul className="flex flex-col">
            {course.chapters.map((c) => (
              <li key={c.id} className={row} data-testid="student-item">
                <div className="min-w-0">
                  <p className="font-semibold">📖 {c.title}</p>
                  <p className={`text-[13px] ${c.read ? "text-ok" : "text-muted"}`}>
                    {c.read ? "Læst ✓" : c.opened ? "Ikke læst færdig" : `${c.pages} ${c.pages === 1 ? "side" : "sider"}`}
                  </p>
                </div>
                <Link href={`${runBase}/kapitel/${c.id}`} className={action}>
                  {c.read ? "Læs igen" : "Læs"}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {course.tests.length > 0 && (
        <section className={card}>
          <h2 className="text-base font-bold">Prøver</h2>
          <ul className="flex flex-col">
            {course.tests.map((t) => (
              <li key={t.id} className={row} data-testid="student-item">
                <div className="min-w-0">
                  <p className={`font-semibold ${t.open ? "" : "text-muted"}`}>✎ {t.title}</p>
                  <p className={`text-[13px] ${t.open && t.attempts ? "text-ok" : "text-muted"}`}>
                    {!t.open ? "🔒 Åbner, når din underviser låser op" : t.attempts ? `Bedste: ${t.best_score}/${t.max_score}` : `${t.questions} spørgsmål`}
                  </p>
                </div>
                {t.open && (
                  <Link href={`${runBase}/proeve/${t.id}`} className={action}>
                    {t.attempts ? "Tag igen" : "Start"}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      {!course.chapters.length && !course.tests.length && <p className={`${card} text-muted`}>Kurset har intet indhold endnu.</p>}
    </div>
  );
}
