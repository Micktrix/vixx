"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { ChapterPageView } from "@/modules/kurser/student-data";
import { markChapterRead } from "@/modules/kurser/student-actions";
import { ReadAloud } from "@/modules/kurser/ui/read-aloud";
import { youTubeEmbed } from "@/modules/kurser/youtube";

const button = "rounded-full px-5 py-2.5 text-[15px] font-bold";

// Kapitlet side for side. Når eleven når sidste side, står kapitlet som læst.
export function ChapterReader({
  runId,
  itemId,
  page,
  index,
  total,
  pageBase,
  doneHref,
}: {
  runId: string;
  itemId: string;
  page: ChapterPageView;
  index: number; // 0-baseret
  total: number;
  pageBase: string; // siden i findes på `${pageBase}?side=${i + 1}`
  doneHref: string;
}) {
  const last = index === total - 1;
  const pageHref = (i: number) => `${pageBase}?side=${i + 1}`;
  const marked = useRef(false);
  const paragraphs = page.body.split(/\n\s*\n/).filter((p) => p.trim());
  const [reading, setReading] = useState<number | null>(null); // 0 = overskriften, 1.. = afsnittene
  const lit = (i: number) => (reading === i ? " rounded-[8px] bg-warn-bg ring-4 ring-warn-bg" : "");
  useEffect(() => {
    if (last && !marked.current) {
      marked.current = true;
      void markChapterRead(runId, itemId);
    }
  }, [last, runId, itemId]);

  return (
    <article className="flex flex-col gap-4">
      <div className="flex items-center gap-1" aria-label={`Side ${index + 1} af ${total}`}>
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= index ? "bg-accent" : "bg-line"}`} />
        ))}
      </div>
      <div className="flex flex-col gap-3 rounded-[20px] bg-surface p-[18px] shadow-card sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[13px] font-semibold text-muted">
            Side {index + 1} af {total}
          </p>
          <ReadAloud key={page.id} parts={[page.heading, ...paragraphs]} onPart={setReading} />
        </div>
        <h2 className={`text-xl font-bold sm:text-2xl${lit(0)}`}>{page.heading}</h2>
        {page.imageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={page.imageUrl} alt="" className="w-full rounded-[14px] object-cover" />
        )}
        <div className="flex flex-col gap-3 text-[16px] leading-relaxed sm:text-[18px]">
          {paragraphs.map((p, i) => (
            <p key={i} className={`whitespace-pre-line transition-colors${lit(i + 1)}`}>
              {p}
            </p>
          ))}
        </div>
        {page.videoId && (
          <div className="aspect-video w-full overflow-hidden rounded-[14px] bg-soft" data-testid="page-video">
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
      <nav className="flex items-center justify-between gap-3">
        {index > 0 ? (
          <Link href={pageHref(index - 1)} prefetch={false} className={`${button} bg-surface text-ink shadow-card`}>
            ‹ Forrige
          </Link>
        ) : (
          <span />
        )}
        {last ? (
          <Link href={doneHref} className={`${button} bg-accent text-on-accent`}>
            Færdig ✓
          </Link>
        ) : (
          <Link href={pageHref(index + 1)} prefetch={false} className={`${button} bg-accent text-on-accent`}>
            Næste ›
          </Link>
        )}
      </nav>
    </article>
  );
}
