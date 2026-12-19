/* eslint-disable @next/next/no-img-element -- billederne er tidsbegrænsede links fra det lukkede fillager */
import Link from "next/link";
import { formatLongDate } from "@/core/dates";
import { ownProgress, type OwnProgress } from "@/modules/kurser/progress";
import type { StudentCourseWithImages } from "@/modules/kurser/student-data";

const card = "flex flex-col gap-3 rounded-[24px] bg-surface p-5 shadow-card";
const bigButton = "inline-flex items-center justify-center gap-2 rounded-full bg-accent px-6 py-3 text-[15px] font-bold text-on-accent hover:opacity-90";
const span = (a: string, b: string) => (a === b ? formatLongDate(a) : `${formatLongDate(a)}–${formatLongDate(b).toLowerCase()}`);

// Kategoriens billede som banner; uden billede accentfarven med forbogstavet.
function Banner({ course, className, children }: { course: StudentCourseWithImages; className: string; children?: React.ReactNode }) {
  return (
    <div className={`relative overflow-hidden bg-accent ${className}`}>
      {course.imageUrl ? (
        <img src={course.imageUrl} alt="" className="absolute inset-0 size-full object-cover" />
      ) : (
        <span aria-hidden className="absolute -right-2 -bottom-8 text-[160px] leading-none font-bold text-on-accent/15">
          {course.category.slice(0, 1).toUpperCase()}
        </span>
      )}
      {children && (
        <>
          <div className="absolute inset-0 bg-linear-to-t from-black/65 via-black/15 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-5 text-white">{children}</div>
        </>
      )}
    </div>
  );
}

function Bar({ percent, tone = "accent" }: { percent: number; tone?: "accent" | "ok" }) {
  return (
    <div className="h-2 overflow-hidden rounded-full bg-soft" role="presentation">
      <div className={`h-full rounded-full ${tone === "ok" ? "bg-ok" : "bg-accent"}`} style={{ width: `${Math.max(percent, percent > 0 ? 4 : 0)}%` }} />
    </div>
  );
}

function Ring({ percent }: { percent: number }) {
  const r = 26;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative grid size-[68px] shrink-0 place-items-center" aria-label={`${percent} % igennem`}>
      <svg viewBox="0 0 64 64" className="absolute inset-0 -rotate-90">
        <circle cx="32" cy="32" r={r} fill="none" strokeWidth="7" className="stroke-soft" />
        <circle
          cx="32"
          cy="32"
          r={r}
          fill="none"
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (c * percent) / 100}
          className={percent === 100 ? "stroke-ok" : "stroke-accent"}
        />
      </svg>
      <b className="text-[15px]">{percent} %</b>
    </div>
  );
}

const summary = (course: StudentCourseWithImages, p: OwnProgress) =>
  [
    course.chapters.length ? `${p.chaptersRead} af ${course.chapters.length} kapitler læst` : null,
    course.tests.length ? `${p.testsTaken} af ${course.tests.length} prøver taget` : null,
  ]
    .filter(Boolean)
    .join(" · ");

// "Mine kurser": ét kort pr. hold med billede og fremskridt.
export function StudentCourseList({ courses, base }: { courses: StudentCourseWithImages[]; base: string }) {
  if (!courses.length) return <p className={`${card} text-muted`}>Du er ikke på et kursus lige nu.</p>;
  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {courses.map((c) => {
        const p = ownProgress(c);
        return (
          <li key={c.id}>
            <Link
              href={`${base}/${c.id}`}
              className="flex h-full flex-col overflow-hidden rounded-[24px] bg-surface shadow-card transition hover:-translate-y-0.5 hover:ring-2 hover:ring-accent-line"
              data-testid="student-course"
            >
              <Banner course={c} className="h-32">
                <p className="text-sm font-semibold opacity-90">{c.category}</p>
                <b className="text-xl leading-tight">{c.name}</b>
              </Banner>
              <div className="flex flex-1 flex-col gap-2 p-5">
                <span className="text-sm text-muted">{span(c.starts_on, c.ends_on)}</span>
                <Bar percent={p.percent} tone={p.percent === 100 ? "ok" : "accent"} />
                <span className="flex justify-between gap-2 text-[13px] text-muted">
                  <span>{summary(c, p)}</span>
                  <b className="text-ink">{p.percent} %</b>
                </span>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

// Det næste, eleven skal lave, som én stor knap. Uden næste skridt: ros (eller vent på underviseren).
function NextCard({ p, runBase }: { p: OwnProgress; runBase: string }) {
  if (p.next) {
    const href = p.next.kind === "chapter" ? `${runBase}/kapitel/${p.next.id}` : `${runBase}/proeve/${p.next.id}`;
    const lead = p.next.kind === "chapter" ? (p.next.started ? "Fortsæt hvor du slap" : "Næste kapitel") : "Prøven er klar";
    const label = p.next.kind === "chapter" ? (p.next.started ? "Fortsæt" : "Start") : "Start prøven";
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] bg-accent-bg p-4" data-testid="next-step">
        <div className="min-w-0">
          <p className="text-[13px] font-semibold text-accent-ink">{lead}</p>
          <p className="text-lg font-bold">
            {p.next.kind === "chapter" ? "📖" : "✎"} {p.next.title}
          </p>
        </div>
        <Link href={href} className={`${bigButton} w-full sm:w-auto`}>
          {label} →
        </Link>
      </div>
    );
  }
  return (
    <div className="rounded-[20px] bg-ok-bg p-4" data-testid="next-step">
      <p className="text-lg font-bold text-ok">{p.waiting ? "Godt gået! Du har klaret alt, der er åbent." : "Flot! Du er igennem hele kurset. 🎉"}</p>
      <p className="text-sm text-muted">
        {p.waiting ? "Din underviser låser de næste prøver op. Du kan altid læse kapitlerne igen." : "Du kan altid læse kapitlerne igen og tage prøverne for at øve."}
      </p>
    </div>
  );
}

// Et kursus: banner med fremskridt og næste skridt, kapitlerne som trin og prøverne som kort.
export function StudentCourseView({ course, base }: { course: StudentCourseWithImages; base: string }) {
  const runBase = `${base}/${course.id}`;
  const p = ownProgress(course);
  const nextChapter = p.next?.kind === "chapter" ? p.next.id : null;

  return (
    <div className="flex flex-col gap-4">
      <section className="overflow-hidden rounded-[24px] bg-surface shadow-card">
        <Banner course={course} className="h-44 sm:h-56">
          <p className="text-sm font-semibold opacity-90">{course.category}</p>
          <h1 className="text-[28px] leading-tight font-bold sm:text-[34px]">{course.name}</h1>
          <p className="text-sm opacity-90">{span(course.starts_on, course.ends_on)}</p>
        </Banner>
        <div className="flex flex-col gap-4 p-5">
          <div className="flex items-center gap-4">
            <Ring percent={p.percent} />
            <div className="min-w-0">
              <p className="text-lg font-bold">{p.percent === 100 ? "Du er igennem det hele" : `Du er ${p.percent} % igennem`}</p>
              <p className="text-sm text-muted">{summary(course, p) || "Kurset har intet indhold endnu."}</p>
            </div>
          </div>
          {(course.chapters.length > 0 || course.tests.length > 0) && <NextCard p={p} runBase={runBase} />}
        </div>
      </section>

      {course.chapters.length > 0 && (
        <section className={card}>
          <h2 className="text-lg font-bold">Kapitler</h2>
          <ol className="flex flex-col">
            {course.chapters.map((c, i) => {
              const current = c.id === nextChapter;
              return (
                <li key={c.id} className="relative flex gap-4 pb-5 last:pb-0" data-testid="student-item">
                  {i < course.chapters.length - 1 && (
                    <span aria-hidden className={`absolute top-11 bottom-1 left-[19px] w-0.5 rounded-full ${c.read ? "bg-ok" : "bg-line"}`} />
                  )}
                  <span
                    className={`z-10 grid size-10 shrink-0 place-items-center rounded-full text-[15px] font-bold ${
                      c.read ? "bg-ok text-white" : current ? "bg-accent text-on-accent ring-4 ring-accent-bg" : "bg-soft text-muted"
                    }`}
                  >
                    {c.read ? "✓" : i + 1}
                  </span>
                  <Link href={`${runBase}/kapitel/${c.id}`} className="-my-1 flex min-w-0 flex-1 items-center gap-3 rounded-[16px] px-2 py-1 hover:bg-soft">
                    {c.imageUrl && <img src={c.imageUrl} alt="" className="size-14 shrink-0 rounded-[12px] object-cover" />}
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">{c.title}</p>
                      <p className={`text-[13px] ${c.read ? "text-ok" : "text-muted"}`}>
                        {c.read ? "Læst" : c.opened ? "I gang" : `${c.pages} ${c.pages === 1 ? "side" : "sider"}`}
                      </p>
                    </div>
                    <span className="shrink-0 text-sm font-bold text-accent-ink">{c.read ? "Læs igen" : c.opened ? "Fortsæt" : "Læs"} ›</span>
                  </Link>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {course.tests.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="px-1 text-lg font-bold">Prøver</h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {course.tests.map((t) => {
              const best = t.best_score !== null && t.max_score ? Math.round((t.best_score * 100) / t.max_score) : null;
              if (!t.open) {
                return (
                  <li key={t.id} className="flex flex-col gap-2 rounded-[20px] border-2 border-dashed border-line2 p-5 text-muted" data-testid="student-item">
                    <p className="flex items-center gap-2 font-bold">
                      <span aria-hidden>🔒</span> {t.title}
                    </p>
                    <p className="text-[13px]">Din underviser låser den op, når I er klar.</p>
                  </li>
                );
              }
              return (
                <li key={t.id} data-testid="student-item">
                  <Link
                    href={`${runBase}/proeve/${t.id}`}
                    className="flex h-full flex-col gap-2 rounded-[20px] bg-surface p-5 shadow-card transition hover:-translate-y-0.5 hover:ring-2 hover:ring-accent-line"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-bold">✎ {t.title}</p>
                      {best === 100 && <span className="rounded-full bg-ok-bg px-2.5 py-0.5 text-[12px] font-bold text-ok">Alle rigtige!</span>}
                    </div>
                    <p className="text-[13px] text-muted">
                      {t.questions} spørgsmål{t.attempts ? ` · taget ${t.attempts} ${t.attempts === 1 ? "gang" : "gange"}` : ""}
                    </p>
                    {best !== null ? (
                      <>
                        <Bar percent={best} tone={best === 100 ? "ok" : "accent"} />
                        <p className="text-[13px]">
                          Bedste: <b>{t.best_score}</b> af {t.max_score} rigtige
                        </p>
                      </>
                    ) : (
                      <p className="text-[13px] font-semibold text-accent-ink">Ny – prøv den!</p>
                    )}
                    <span className="mt-auto pt-1 text-sm font-bold text-accent-ink">{t.attempts ? "Tag den igen" : "Start prøven"} ›</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
