import Link from "next/link";
import { formatLongDate } from "@/core/dates";
import type { StudentCourse, StudentItem } from "@/modules/kurser/student-data";

const card = "flex flex-col gap-2 rounded-[20px] bg-surface p-[18px] shadow-card";
const span = (a: string, b: string) => (a === b ? formatLongDate(a) : `${formatLongDate(a)}–${formatLongDate(b).toLowerCase()}`);

function counts(course: StudentCourse) {
  const practices = course.items.filter((i) => i.kind === "practice");
  const chapters = course.items.filter((i) => i.kind === "chapter");
  return {
    practices: practices.length,
    taken: practices.filter((p) => p.attempts > 0).length,
    chapters: chapters.length,
    read: chapters.filter((c) => c.read).length,
  };
}

// "Mine kurser": ét kort pr. kursus, eleven er med på.
export function StudentCourseList({ courses, base }: { courses: StudentCourse[]; base: string }) {
  if (!courses.length) return <p className={`${card} text-muted`}>Du er ikke på et kursus lige nu.</p>;
  return (
    <ul className="flex flex-col gap-3">
      {courses.map((c) => {
        const n = counts(c);
        return (
          <li key={c.id}>
            <Link href={`${base}/${c.id}`} className={`${card} hover:ring-2 hover:ring-accent-line`} data-testid="student-course">
              <b className="text-lg">{c.name}</b>
              <span className="text-sm text-muted">{span(c.starts_on, c.ends_on)}</span>
              <span className="text-sm">
                {[
                  n.chapters ? `${n.read} af ${n.chapters} kapitler læst` : null,
                  n.practices ? `${n.taken} af ${n.practices} øveprøver taget` : null,
                ]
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

function ItemRow({ item, base }: { item: StudentItem; base: string }) {
  const locked = !item.open;
  const icon = item.kind === "chapter" ? "📖" : item.kind === "document" ? "📄" : "✎";
  const status =
    item.kind === "practice"
      ? item.attempts
        ? `Bedste: ${item.best_score}/${item.max_score}`
        : "Ikke taget"
      : item.kind === "chapter"
        ? item.read
          ? "Læst ✓"
          : item.opened
            ? "Ikke læst færdig"
            : `${item.pages ?? 0} ${item.pages === 1 ? "side" : "sider"}`
        : item.opened
          ? "Åbnet ✓"
          : "Dokument";
  const action =
    item.kind === "practice" ? (item.attempts ? "Tag igen" : "Start") : item.kind === "chapter" ? (item.read ? "Læs igen" : "Læs") : "Åbn";
  const href =
    item.kind === "chapter"
      ? `${base}/kapitel/${item.id}`
      : item.kind === "practice"
        ? `${base}/proeve/${item.id}`
        : `/api/kurser/dokument/${item.id}`;

  return (
    <li className="flex items-center justify-between gap-3 border-b border-line py-3 last:border-b-0" data-testid="student-item">
      <div className="min-w-0">
        <p className={`font-semibold ${locked ? "text-muted" : ""}`}>
          <span aria-hidden>{icon}</span> {item.title}
        </p>
        <p className={`text-[13px] ${item.read || (item.kind !== "chapter" && item.attempts) ? "text-ok" : "text-muted"}`}>
          {locked ? "🔒 Åbner, når din underviser låser op" : status}
        </p>
      </div>
      {!locked &&
        (item.kind === "document" ? (
          <a
            href={href}
            target="_blank"
            rel="noreferrer"
            className="shrink-0 rounded-full bg-accent px-4 py-2 text-sm font-bold text-on-accent"
          >
            {action}
          </a>
        ) : (
          <Link href={href} className="shrink-0 rounded-full bg-accent px-4 py-2 text-sm font-bold text-on-accent">
            {action}
          </Link>
        ))}
    </li>
  );
}

// Et kursus: indholdet i rækkefølge, delt op i dage.
export function StudentCourseView({ course, base }: { course: StudentCourse; base: string }) {
  const days = [...new Set(course.items.map((i) => i.day))].sort((a, b) => (a ?? 0) - (b ?? 0));
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted">{span(course.starts_on, course.ends_on)}</p>
      {days.map((day) => (
        <section key={day ?? "x"} className={card}>
          {days.length > 1 && <h2 className="text-base font-bold">{day ? `Dag ${day}` : "Hele kurset"}</h2>}
          <ul className="flex flex-col">
            {course.items
              .filter((i) => i.day === day)
              .map((item) => (
                <ItemRow key={item.id} item={item} base={base} />
              ))}
          </ul>
        </section>
      ))}
      {!course.items.length && <p className={`${card} text-muted`}>Kurset har intet indhold endnu.</p>}
    </div>
  );
}
