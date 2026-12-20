"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ReadAloud } from "@/core/ui/read-aloud";
import { youTubeEmbed } from "@/core/youtube";
import { markLessonRead } from "@/modules/teori/student-actions";
import type { StudentLessonPage } from "@/modules/teori/student-data";
import { lessonParts } from "@/modules/teori/voice";

const button = "inline-flex h-11 items-center rounded-full px-5 text-[15px] font-bold";

// Lektionen side for side (som kapitlerne i Kurser). Når eleven når sidste side, får lektionen flueben.
export function LessonReader({
  lessonId,
  page,
  index,
  total,
  pageBase,
  backHref,
  practice,
}: {
  lessonId: string;
  page: StudentLessonPage;
  index: number;
  total: number;
  pageBase: string;
  backHref: string;
  practice: React.ReactNode; // "Øv emnet nu" på sidste side
}) {
  const last = index === total - 1;
  const pageHref = (i: number) => `${pageBase}?side=${i + 1}`;
  const marked = useRef(false);
  const paragraphs = lessonParts(page.heading, page.body).slice(1); // samme dele som lydfilerne
  const [reading, setReading] = useState<number | null>(null);
  const lit = (i: number) => (reading === i ? " rounded-[8px] bg-warn-bg ring-4 ring-warn-bg" : "");
  useEffect(() => {
    if (last && !marked.current) {
      marked.current = true;
      void markLessonRead(lessonId);
    }
  }, [last, lessonId]);

  return (
    <article className="mx-auto flex w-full max-w-[860px] flex-col gap-4" data-testid="lesson-reader">
      <div className="flex items-center gap-1" aria-label={`Side ${index + 1} af ${total}`}>
        {Array.from({ length: total }, (_, i) => (
          <Link key={i} href={pageHref(i)} aria-label={`Side ${i + 1}`} className={`h-2 flex-1 rounded-full ${i <= index ? "bg-accent" : "bg-line"}`} />
        ))}
      </div>
      <div className="flex flex-col gap-4 rounded-[20px] bg-surface p-[18px] shadow-card sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[13px] font-semibold text-muted">
            Side {index + 1} af {total}
          </p>
          <ReadAloud key={page.id} parts={[page.heading, ...paragraphs]} audio={page.audio} onPart={setReading} />
        </div>
        <h2 className={`text-2xl font-bold sm:text-[28px]${lit(0)}`}>{page.heading}</h2>
        {page.imageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={page.imageUrl} alt="" className="max-h-[60vh] w-full rounded-[14px] border border-line object-contain" />
        )}
        <div className="flex flex-col gap-3 text-[17px] leading-relaxed sm:text-[18px]">
          {paragraphs.map((p, i) => (
            <p key={i} className={`whitespace-pre-line transition-colors${lit(i + 1)}`}>
              {p}
            </p>
          ))}
        </div>
        {page.videoId && (
          <div className="aspect-video w-full overflow-hidden rounded-[14px] bg-soft">
            <iframe
              src={youTubeEmbed(page.videoId)}
              title={`Video: ${page.heading}`}
              loading="lazy"
              allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
              referrerPolicy="strict-origin-when-cross-origin"
              allowFullScreen
              className="size-full"
            />
          </div>
        )}
      </div>

      {last && (
        <section className="flex flex-col gap-3 rounded-[20px] bg-ok-bg p-5" data-testid="lesson-done">
          <p className="text-lg font-bold text-ok">✓ Du har læst lektionen</p>
          {practice && <p className="text-[15px]">Øv emnet nu, mens du har det frisk i hukommelsen.</p>}
          <div className="flex flex-wrap items-center gap-3">
            {practice}
            <Link href={backHref} className="text-sm font-semibold text-accent-ink underline">
              Tilbage til undervisning
            </Link>
          </div>
        </section>
      )}

      <nav className="flex items-center gap-3">
        {index > 0 ? (
          <Link href={pageHref(index - 1)} className={`${button} border border-line2 bg-surface hover:border-accent`}>
            ← Forrige
          </Link>
        ) : (
          <span />
        )}
        {!last && (
          <Link href={pageHref(index + 1)} className={`${button} ml-auto bg-accent text-on-accent`}>
            Næste side →
          </Link>
        )}
      </nav>
    </article>
  );
}
