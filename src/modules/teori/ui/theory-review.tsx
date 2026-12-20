"use client";

import { useState } from "react";
import type { Attempt } from "@/modules/teori/student-data";

const yesNo = (v: boolean | null) => (v === null ? "Ikke besvaret" : v ? "Ja" : "Nej");

// Gennemgangen efter aflevering: dit svar, det rigtige svar og forklaringen. Kan vise kun fejlene.
export function TheoryReview({ attempt, staff = false }: { attempt: Attempt; staff?: boolean }) {
  const [onlyWrong, setOnlyWrong] = useState((attempt.errors ?? 0) > 0);
  const wrong = (it: { answer: boolean | null; correct: boolean | null }) => it.answer !== it.correct;
  const cards = attempt.cards
    .map((c, i) => ({ ...c, number: i + 1, items: onlyWrong ? c.items.filter(wrong) : c.items }))
    .filter((c) => c.items.length > 0);
  const right = attempt.questions - (attempt.errors ?? 0);

  return (
    <div className="flex flex-col gap-4" data-testid="theory-review">
      <section
        className={`flex flex-col gap-1 rounded-[24px] p-6 ${attempt.passed === false ? "bg-bad-bg text-bad" : attempt.passed ? "bg-ok-bg text-ok" : "bg-accent-bg text-accent-ink"}`}
        data-testid="theory-result"
      >
        <p className="text-[26px] leading-tight font-bold">
          {attempt.passed === null ? `${right} af ${attempt.questions} rigtige` : attempt.passed ? "Bestået" : "Ikke bestået"}
        </p>
        <p className="text-[15px] text-ink">
          {attempt.errors} fejl af {attempt.questions} spørgsmål
          {attempt.maxErrors !== null ? ` · højst ${attempt.maxErrors} fejl for at bestå` : ""}
        </p>
      </section>

      {(attempt.errors ?? 0) > 0 && (
        <label className="flex w-fit cursor-pointer items-center gap-2 text-sm font-semibold">
          <input type="checkbox" checked={onlyWrong} onChange={(e) => setOnlyWrong(e.target.checked)} className="h-4 w-4 accent-[var(--color-accent)]" />
          Vis kun fejlene
        </label>
      )}

      {cards.map((c) => (
        <article key={c.card} className="flex flex-col gap-4 rounded-[20px] bg-surface p-[18px] shadow-card min-[860px]:flex-row min-[860px]:items-start">
          <div className="min-[860px]:w-[40%]">
            <p className="mb-2 text-sm font-bold text-muted">Billede {c.number}</p>
            {c.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={c.imageUrl} alt={`Billede ${c.number}`} className="w-full rounded-[14px] border border-line object-contain" />
            ) : (
              <div className="flex aspect-[4/3] items-center justify-center rounded-[14px] bg-soft p-6 text-center text-muted">Spørgsmål uden billede</div>
            )}
          </div>
          <ol className="flex min-w-0 flex-1 flex-col gap-3">
            {c.items.map((it) => {
              const ok = !wrong(it);
              return (
                <li key={it.id} className={`flex flex-col gap-1.5 rounded-[14px] border p-3 ${ok ? "border-ok/40 bg-ok-bg/40" : "border-bad/40 bg-bad-bg/50"}`} data-testid="review-item">
                  <p className="text-[16px]">
                    <span className="mr-1.5" aria-hidden>
                      {ok ? "✓" : "✗"}
                    </span>
                    {it.text}
                  </p>
                  <p className="text-sm">
                    {staff ? "Elevens svar" : "Dit svar"}: <b>{yesNo(it.answer)}</b> · Rigtigt svar: <b>{yesNo(it.correct)}</b>
                  </p>
                  {it.explanation && <p className="text-sm text-muted">💡 {it.explanation}</p>}
                </li>
              );
            })}
          </ol>
        </article>
      ))}
    </div>
  );
}
