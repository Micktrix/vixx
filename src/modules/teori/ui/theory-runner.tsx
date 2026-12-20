"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ReadAloud } from "@/core/ui/read-aloud";
import { buttonClass, primaryButtonClass } from "@/core/ui/styles";
import { answerTheory, finishTheory } from "@/modules/teori/student-actions";
import type { Attempt } from "@/modules/teori/student-data";

const clock = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

// Prøven: ét billede ad gangen med dets påstande. Hvert svar gemmes med det samme; eleven kan gå frem og tilbage.
export function TheoryRunner({ attempt }: { attempt: Attempt }) {
  const router = useRouter();
  const { cards } = attempt;
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, boolean | null>>(() =>
    Object.fromEntries(cards.flatMap((c) => c.items.map((i) => [i.id, i.answer]))),
  );
  const [error, setError] = useState("");
  const [finishing, setFinishing] = useState(false);
  const [reading, setReading] = useState<number | null>(null);

  // Tiden regnes fra serverens ur, så en forkert klokke på computeren ikke giver mere tid.
  const [offset] = useState(() => new Date(attempt.serverNow).getTime() - Date.now());
  const [now, setNow] = useState(() => Date.now() + offset);
  const deadline = attempt.deadline ? new Date(attempt.deadline).getTime() : null;
  const finishedRef = useRef(false);

  async function finish() {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setFinishing(true);
    const res = await finishTheory(attempt.id);
    if (res.error) {
      finishedRef.current = false;
      setFinishing(false);
      setError(res.error);
      return;
    }
    router.refresh();
  }

  useEffect(() => {
    if (!deadline) return;
    const timer = setInterval(() => {
      const t = Date.now() + offset;
      setNow(t);
      if (t >= deadline) {
        clearInterval(timer);
        void finish();
      }
    }, 1000);
    return () => clearInterval(timer);
    // finish ændrer sig ikke undervejs; tiden starter én gang.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deadline, offset]);

  const current = cards[index];
  const total = cards.reduce((n, c) => n + c.items.length, 0);
  const answered = Object.values(answers).filter((a) => a !== null && a !== undefined).length;
  const cardDone = (i: number) => cards[i].items.every((it) => answers[it.id] !== null && answers[it.id] !== undefined);

  async function choose(itemId: string, value: boolean) {
    const before = answers[itemId];
    const next = before === value ? null : value;
    setAnswers((a) => ({ ...a, [itemId]: next }));
    setError("");
    const res = await answerTheory(itemId, next);
    if (res.error) {
      setAnswers((a) => ({ ...a, [itemId]: before }));
      setError(res.error);
      if (res.error === "Prøven er afleveret.") router.refresh();
    }
  }

  function submit() {
    const missing = total - answered;
    if (missing > 0 && !confirm(`Du mangler at svare på ${missing} ${missing === 1 ? "spørgsmål" : "spørgsmål"}. Ubesvarede tæller som fejl. Aflever alligevel?`)) return;
    void finish();
  }

  const answerButton = (itemId: string, value: boolean, label: string) => {
    const on = answers[itemId] === value;
    return (
      <button
        type="button"
        aria-pressed={on}
        onClick={() => void choose(itemId, value)}
        disabled={finishing}
        className={`inline-flex h-11 min-w-[76px] items-center justify-center rounded-full border-2 px-4 text-[15px] font-bold ${
          on ? "border-accent bg-accent text-on-accent" : "border-line2 bg-surface text-ink hover:border-accent"
        }`}
      >
        {label}
      </button>
    );
  };

  return (
    <div className="flex flex-col gap-4" data-testid="theory-runner">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-[15px] font-bold">
          Billede {index + 1} af {cards.length}
        </p>
        <span className="text-sm text-muted">
          {answered} af {total} besvaret
        </span>
        {deadline && (
          <span className={`ml-auto rounded-full px-3 py-1 text-sm font-bold ${deadline - now < 60_000 ? "bg-bad-bg text-bad" : "bg-soft"}`} data-testid="theory-timer">
            ⏱ {clock(deadline - now)}
          </span>
        )}
      </div>

      <div className="flex flex-col gap-4 rounded-[20px] bg-surface p-[18px] shadow-card min-[860px]:flex-row min-[860px]:items-start">
        <div className="min-[860px]:w-[55%]">
          {current.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={current.imageUrl} alt={`Billede ${index + 1}`} className="w-full rounded-[14px] border border-line object-contain" />
          ) : (
            <div className="flex aspect-[4/3] items-center justify-center rounded-[14px] bg-soft p-6 text-center text-muted">Spørgsmål uden billede</div>
          )}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <ReadAloud key={current.card} parts={current.items.map((it, i) => `${i + 1}. ${it.text}`)} onPart={setReading} />
          <ol className="flex flex-col gap-3">
            {current.items.map((it, i) => (
              <li
                key={it.id}
                className={`flex flex-col gap-2 rounded-[14px] border border-line p-3 ${reading === i ? "bg-warn-bg ring-4 ring-warn-bg" : ""}`}
                data-testid="theory-question"
              >
                <p className="text-[17px]">
                  <span className="mr-1.5 font-bold text-muted">{i + 1}.</span>
                  {it.text}
                </p>
                <div className="flex gap-2">
                  {answerButton(it.id, true, "Ja")}
                  {answerButton(it.id, false, "Nej")}
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>

      {error && (
        <p role="alert" className="text-sm font-semibold text-bad">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={buttonClass} disabled={index === 0} onClick={() => setIndex(index - 1)}>
          ← Forrige
        </button>
        {index < cards.length - 1 ? (
          <button type="button" className={primaryButtonClass} onClick={() => setIndex(index + 1)}>
            Næste billede →
          </button>
        ) : (
          <button type="button" className={primaryButtonClass} disabled={finishing} onClick={submit} data-testid="theory-finish">
            {finishing ? "Afleverer …" : "Aflever prøven"}
          </button>
        )}
        {index < cards.length - 1 && (
          <button type="button" className={`${buttonClass} ml-auto`} disabled={finishing} onClick={submit}>
            Aflever nu
          </button>
        )}
      </div>

      <nav aria-label="Billeder i prøven" className="flex flex-wrap gap-1.5">
        {cards.map((c, i) => (
          <button
            key={c.card}
            type="button"
            onClick={() => setIndex(i)}
            aria-current={i === index}
            className={`h-8 min-w-8 rounded-full px-2 text-sm font-bold ${
              i === index ? "bg-accent text-on-accent" : cardDone(i) ? "bg-accent-bg text-accent-ink" : "border border-line2 bg-surface text-muted"
            }`}
          >
            {i + 1}
          </button>
        ))}
      </nav>
    </div>
  );
}
