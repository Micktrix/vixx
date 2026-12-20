"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ReadAloud } from "@/core/ui/read-aloud";
import { buttonClass, primaryButtonClass } from "@/core/ui/styles";
import { answerTheory, finishTheory, flagTheory } from "@/modules/teori/student-actions";
import type { Attempt } from "@/modules/teori/student-data";

const clock = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export function FlagIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden className={className} fill="currentColor">
      <path d="M4 2.5a1 1 0 0 1 1 1V4h9.2a.8.8 0 0 1 .64 1.28L13 8l1.84 2.72A.8.8 0 0 1 14.2 12H5v5.5a1 1 0 1 1-2 0v-14a1 1 0 0 1 1-1Z" />
    </svg>
  );
}

// Prøven ved en computer: ét spørgsmål (billede med påstande) ad gangen, flag til dem eleven vil se på igen,
// og en oversigt før aflevering. Svar og flag gemmes med det samme, så eleven kan genindlæse siden.
export function TheoryRunner({ attempt }: { attempt: Attempt }) {
  const router = useRouter();
  const { cards } = attempt;
  const [index, setIndex] = useState(0);
  const [overview, setOverview] = useState(false);
  const [onlyFlagged, setOnlyFlagged] = useState(false);
  const [answers, setAnswers] = useState<Record<string, boolean | null>>(() =>
    Object.fromEntries(cards.flatMap((c) => c.items.map((i) => [i.id, i.answer]))),
  );
  const [flags, setFlags] = useState<Set<number>>(() => new Set(attempt.flagged));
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

  const total = cards.reduce((n, c) => n + c.items.length, 0);
  const isAnswered = (id: string) => answers[id] !== null && answers[id] !== undefined;
  const answered = cards.reduce((n, c) => n + c.items.filter((it) => isAnswered(it.id)).length, 0);
  const missingIn = (i: number) => cards[i].items.filter((it) => !isAnswered(it.id)).length;

  function go(i: number) {
    setIndex(i);
    setOverview(false);
    setReading(null);
  }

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

  async function toggleFlag(card: number) {
    const on = !flags.has(card);
    const update = (add: boolean) =>
      setFlags((f) => {
        const n = new Set(f);
        if (add) n.add(card);
        else n.delete(card);
        return n;
      });
    update(on);
    const res = await flagTheory(attempt.id, card, on);
    if (res.error) {
      update(!on);
      setError(res.error);
    }
  }

  function submit() {
    const missing = total - answered;
    const text =
      missing > 0
        ? `Du mangler at svare på ${missing} ${missing === 1 ? "påstand" : "påstande"}. Ubesvarede tæller som fejl. Aflever alligevel?`
        : "Aflever prøven? Du kan ikke rette i den bagefter.";
    if (!confirm(text)) return;
    void finish();
  }

  const current = cards[index];
  const last = index === cards.length - 1;

  // Piletasterne skifter spørgsmål; F sætter eller fjerner flaget.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (overview || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === "ArrowRight") {
        if (last) setOverview(true);
        else go(index + 1);
      } else if (e.key === "ArrowLeft" && index > 0) go(index - 1);
      else if (e.key.toLowerCase() === "f") void toggleFlag(current.card);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const answerButton = (itemId: string, value: boolean, label: string) => {
    const on = answers[itemId] === value;
    return (
      <button
        type="button"
        aria-pressed={on}
        onClick={() => void choose(itemId, value)}
        disabled={finishing}
        className={`inline-flex h-11 w-[72px] items-center justify-center rounded-xl border-2 text-[15px] font-bold transition-colors ${
          on ? "border-accent bg-accent text-on-accent" : "border-line2 bg-surface text-ink hover:border-accent hover:bg-accent-bg"
        }`}
      >
        {label}
      </button>
    );
  };

  const flaggedCount = flags.size;

  return (
    <div className="flex flex-col gap-4" data-testid="theory-runner">
      {/* Topbjælke: hvor langt eleven er, tid og oversigt. */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-[18px] bg-surface px-5 py-3.5 shadow-card">
        <p className="text-lg font-bold">{overview ? "Oversigt" : `Spørgsmål ${index + 1} af ${cards.length}`}</p>
        <div className="flex min-w-[180px] flex-1 items-center gap-3">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-soft">
            <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${(answered / Math.max(total, 1)) * 100}%` }} />
          </div>
          <span className="text-sm whitespace-nowrap text-muted">
            {answered} af {total} besvaret
          </span>
        </div>
        {flaggedCount > 0 && (
          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-warn">
            <FlagIcon /> {flaggedCount} markeret
          </span>
        )}
        {deadline && (
          <span
            className={`rounded-full px-3 py-1 text-[15px] font-bold tabular-nums ${deadline - now < 60_000 ? "bg-bad-bg text-bad" : "bg-soft"}`}
            data-testid="theory-timer"
          >
            ⏱ {clock(deadline - now)}
          </span>
        )}
        {!overview && (
          <button type="button" className={buttonClass} onClick={() => setOverview(true)}>
            Oversigt
          </button>
        )}
      </div>

      {error && (
        <p role="alert" className="text-sm font-semibold text-bad">
          {error}
        </p>
      )}

      {overview ? (
        <section className="flex flex-col gap-4 rounded-[20px] bg-surface p-6 shadow-card" data-testid="theory-overview">
          <div className="flex flex-wrap items-end gap-4">
            <div className="flex-1">
              <h2 className="text-xl font-bold">Se dine svar igennem</h2>
              <p className="text-[15px] text-muted">Tryk på et spørgsmål for at gå tilbage og rette. Spørgsmål med flag er dem, du har markeret.</p>
            </div>
            {flaggedCount > 0 && (
              <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
                <input type="checkbox" checked={onlyFlagged} onChange={(e) => setOnlyFlagged(e.target.checked)} className="h-4 w-4" />
                Vis kun markerede ({flaggedCount})
              </label>
            )}
          </div>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2.5">
            {cards.map((c, i) => {
              if (onlyFlagged && !flags.has(c.card)) return null;
              const missing = missingIn(i);
              const flagged = flags.has(c.card);
              return (
                <li key={c.card}>
                  <button
                    type="button"
                    onClick={() => go(i)}
                    className={`flex w-full flex-col items-start gap-1 rounded-[14px] border-2 p-3 text-left transition-colors hover:border-accent ${
                      flagged ? "border-warn-line bg-warn-bg" : missing ? "border-line2 bg-surface" : "border-accent-line bg-accent-bg"
                    }`}
                    data-testid="overview-tile"
                  >
                    <span className="flex w-full items-center justify-between">
                      <b className="text-lg">{i + 1}</b>
                      {flagged && <FlagIcon className="h-5 w-5 text-warn" />}
                    </span>
                    <span className={`text-sm ${missing ? "font-semibold text-bad" : "text-accent-ink"}`}>
                      {missing ? `Mangler ${missing} svar` : "Besvaret"}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
            <button type="button" className={buttonClass} onClick={() => go(index)}>
              ← Tilbage til spørgsmål {index + 1}
            </button>
            <span className="ml-auto text-sm text-muted">
              {total - answered > 0 ? `${total - answered} påstande er ikke besvaret.` : "Alle påstande er besvaret."}
            </span>
            <button type="button" className={primaryButtonClass} disabled={finishing} onClick={submit} data-testid="theory-finish">
              {finishing ? "Afleverer …" : "Aflever prøven"}
            </button>
          </div>
        </section>
      ) : (
        <>
          <div className={`grid items-start gap-4 ${current.imageUrl ? "lg:grid-cols-[minmax(0,1.6fr)_minmax(360px,1fr)]" : "mx-auto w-full max-w-3xl"}`}>
            {current.imageUrl && (
              <div className="flex items-center justify-center overflow-hidden rounded-[20px] bg-surface p-3 shadow-card">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={current.imageUrl}
                  alt={`Billede til spørgsmål ${index + 1}`}
                  className="max-h-[min(58vh,620px)] w-full rounded-[14px] object-contain"
                />
              </div>
            )}

            <div className="flex flex-col gap-3 rounded-[20px] bg-surface p-5 shadow-card">
              <div className="flex items-center gap-3">
                <h2 className="flex-1 text-lg font-bold">Spørgsmål {index + 1}</h2>
                <button
                  type="button"
                  onClick={() => void toggleFlag(current.card)}
                  aria-pressed={flags.has(current.card)}
                  title="Markér spørgsmålet, så du kan finde det i oversigten (F)"
                  className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold ${
                    flags.has(current.card) ? "border-warn-line bg-warn-bg text-warn" : "border-line2 bg-surface text-muted hover:text-ink"
                  }`}
                  data-testid="theory-flag"
                >
                  <FlagIcon /> {flags.has(current.card) ? "Markeret" : "Markér"}
                </button>
              </div>
              <ReadAloud
                key={current.card}
                parts={current.items.map((it, i) => `${i + 1}. ${it.text}`)}
                audio={current.items.map((it) => it.audioUrl ?? null)}
                onPart={setReading}
              />
              <ol className="flex flex-col gap-2.5">
                {current.items.map((it, i) => (
                  <li
                    key={it.id}
                    className={`flex flex-wrap items-center gap-3 rounded-[14px] border p-3.5 ${
                      reading === i ? "border-warn-line bg-warn-bg" : isAnswered(it.id) ? "border-line bg-bg" : "border-line"
                    }`}
                    data-testid="theory-question"
                  >
                    <p className="min-w-[180px] flex-1 text-[17px] leading-snug">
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

          <div className="flex flex-wrap items-center gap-3 rounded-[18px] bg-surface px-4 py-3 shadow-card">
            <button type="button" className={buttonClass} disabled={index === 0} onClick={() => go(index - 1)}>
              ← Forrige
            </button>
            <nav aria-label="Spørgsmål i prøven" className="flex flex-1 flex-wrap justify-center gap-1.5">
              {cards.map((c, i) => {
                const flagged = flags.has(c.card);
                const done = missingIn(i) === 0;
                return (
                  <button
                    key={c.card}
                    type="button"
                    onClick={() => go(i)}
                    aria-current={i === index}
                    aria-label={`Spørgsmål ${i + 1}${flagged ? ", markeret" : ""}`}
                    className={`relative h-8 min-w-8 rounded-lg px-1.5 text-sm font-bold ${
                      i === index
                        ? "bg-accent text-on-accent"
                        : flagged
                          ? "bg-warn-bg text-warn ring-1 ring-warn-line"
                          : done
                            ? "bg-accent-bg text-accent-ink"
                            : "border border-line2 bg-surface text-muted"
                    }`}
                  >
                    {i + 1}
                    {flagged && i === index && <FlagIcon className="absolute -top-1.5 -right-1.5 h-3.5 w-3.5 text-warn" />}
                  </button>
                );
              })}
            </nav>
            {last ? (
              <button type="button" className={primaryButtonClass} onClick={() => setOverview(true)}>
                Til oversigten →
              </button>
            ) : (
              <button type="button" className={primaryButtonClass} onClick={() => go(index + 1)}>
                Næste →
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
