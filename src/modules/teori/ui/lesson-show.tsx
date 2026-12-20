"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { youTubeEmbed } from "@/core/youtube";
import type { ShowLesson } from "@/modules/teori/staff-data";
import { topicLabel } from "@/modules/teori/topics";

// Lektionen på storskærmen: én side ad gangen med stor tekst. Piletaster, mellemrum og klik skifter side;
// F eller knappen giver fuld skærm. Ingen elevdata.
export function LessonShow({ lesson, closeHref }: { lesson: ShowLesson; closeHref: string }) {
  const [index, setIndex] = useState(0);
  const total = lesson.pages.length;
  const page = lesson.pages[index];
  const paragraphs = page.body.split(/\n\s*\n/).filter((p) => p.trim());

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "ArrowRight" || e.key === " " || e.key === "PageDown") {
        e.preventDefault();
        setIndex((i) => Math.min(i + 1, total - 1));
      } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        setIndex((i) => Math.max(i - 1, 0));
      } else if (e.key.toLowerCase() === "f") toggleFullscreen();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [total]);

  function toggleFullscreen() {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen?.();
  }

  const nav = "inline-flex h-12 items-center rounded-full px-6 text-lg font-bold disabled:opacity-30";

  return (
    <main className="flex h-dvh flex-col bg-bg" data-testid="lesson-show">
      <header className="flex items-center gap-4 border-b border-line bg-surface px-8 py-4">
        <p className="text-xl font-bold">{topicLabel(lesson)}</p>
        <div className="flex flex-1 items-center gap-1.5 px-4" aria-label={`Side ${index + 1} af ${total}`}>
          {lesson.pages.map((p, i) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={`Side ${i + 1}`}
              className={`h-2.5 flex-1 rounded-full ${i <= index ? "bg-accent" : "bg-line"}`}
            />
          ))}
        </div>
        <span className="text-lg font-semibold text-muted tabular-nums">
          {index + 1} / {total}
        </span>
        <button type="button" onClick={toggleFullscreen} className="rounded-full border border-line2 px-4 py-2 font-semibold hover:border-accent">
          Fuld skærm
        </button>
        <Link href={closeHref} className="rounded-full border border-line2 px-4 py-2 font-semibold hover:border-accent">
          Luk
        </Link>
      </header>

      <section className="min-h-0 flex-1 overflow-auto px-[clamp(24px,5vw,96px)] py-10">
        <div className={`mx-auto grid h-full gap-10 ${page.imageUrl || page.videoId ? "max-w-[1600px] lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]" : "max-w-[1100px]"}`}>
          {(page.imageUrl || page.videoId) && (
            <div className="flex flex-col justify-center gap-6">
              {page.imageUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={page.imageUrl} alt="" className="max-h-[68vh] w-full rounded-[20px] border border-line bg-surface object-contain" />
              )}
              {page.videoId && (
                <div className="aspect-video w-full overflow-hidden rounded-[20px] bg-soft">
                  <iframe
                    src={youTubeEmbed(page.videoId)}
                    title={`Video: ${page.heading}`}
                    allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                    referrerPolicy="strict-origin-when-cross-origin"
                    allowFullScreen
                    className="size-full"
                  />
                </div>
              )}
            </div>
          )}
          <div className="flex flex-col justify-center gap-6">
            <h1 className="text-[clamp(32px,3.6vw,60px)] leading-tight font-bold">{page.heading}</h1>
            {paragraphs.map((p, i) => (
              <p key={i} className="text-[clamp(20px,1.9vw,32px)] leading-relaxed whitespace-pre-line">
                {p}
              </p>
            ))}
          </div>
        </div>
      </section>

      <footer className="flex items-center justify-between border-t border-line bg-surface px-8 py-4">
        <button type="button" className={`${nav} border border-line2 bg-surface`} disabled={index === 0} onClick={() => setIndex(index - 1)}>
          ← Forrige
        </button>
        <span className="text-sm text-muted">Piletaster eller mellemrum skifter side · F giver fuld skærm</span>
        <button type="button" className={`${nav} bg-accent text-on-accent`} disabled={index === total - 1} onClick={() => setIndex(index + 1)}>
          Næste →
        </button>
      </footer>
    </main>
  );
}
