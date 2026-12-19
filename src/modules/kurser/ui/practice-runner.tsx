"use client";

import Link from "next/link";
import { useState } from "react";
import { finishPractice, startPractice, type PracticeQuestion, type ReviewQuestion } from "@/modules/kurser/student-actions";
import { ReadAloud } from "@/modules/kurser/ui/read-aloud";

const LETTERS = ["A", "B", "C", "D"];
const button = "rounded-full px-5 py-2.5 text-[15px] font-bold disabled:opacity-60";
const card = "flex flex-col gap-3 rounded-[20px] bg-surface p-[18px] shadow-card";

type State =
  | { step: "intro" }
  | {
      step: "answering";
      attemptId: string;
      questions: PracticeQuestion[];
      index: number;
      answers: Record<string, number>;
    }
  | {
      step: "result";
      score: number;
      maxScore: number;
      review: ReviewQuestion[];
    };

// Selvtest: eleven tager øveprøven alene i eget tempo, kan tage den flere gange og ser score og de rigtige svar bagefter.
export function PracticeRunner({
  runId,
  itemId,
  title,
  best,
  max,
  attempts,
  backHref,
}: {
  runId: string;
  itemId: string;
  title: string;
  best: number | null;
  max: number | null;
  attempts: number;
  backHref: string;
}) {
  const [state, setState] = useState<State>({ step: "intro" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reading, setReading] = useState<number | null>(null); // 0 = spørgsmålet, 1.. = svarene

  async function start() {
    setBusy(true);
    setError("");
    const res = await startPractice(runId, itemId);
    setBusy(false);
    if ("error" in res) setError(res.error);
    else
      setState({
        step: "answering",
        attemptId: res.attemptId,
        questions: res.questions,
        index: 0,
        answers: {},
      });
  }

  async function submit() {
    if (state.step !== "answering") return;
    const missing = state.questions.length - Object.keys(state.answers).length;
    if (missing > 0 && !confirm(`Du mangler at svare på ${missing} ${missing === 1 ? "spørgsmål" : "spørgsmål"}. Aflever alligevel?`))
      return;
    setBusy(true);
    setError("");
    const res = await finishPractice(state.attemptId, state.answers);
    setBusy(false);
    if ("error" in res) setError(res.error);
    else setState({ step: "result", ...res });
  }

  const errorBox = error && (
    <p role="alert" className="rounded-[14px] bg-bad-bg px-4 py-3 text-sm font-semibold text-bad">
      {error}
    </p>
  );

  if (state.step === "intro") {
    return (
      <div className="flex flex-col gap-4">
        <div className={card}>
          <h2 className="text-xl font-bold">{title}</h2>
          <p className="text-[15px]">
            Tag prøven i dit eget tempo. Du kan tage den så mange gange, du vil, og ser de rigtige svar, når du har afleveret.
          </p>
          {attempts > 0 && (
            <p className="text-sm text-muted">
              Du har taget den {attempts} {attempts === 1 ? "gang" : "gange"}. Bedste: {best}/{max}.
            </p>
          )}
        </div>
        {errorBox}
        <button type="button" onClick={start} disabled={busy} className={`${button} bg-accent text-on-accent`}>
          {busy ? "Starter …" : attempts ? "Tag prøven igen" : "Start prøven"}
        </button>
      </div>
    );
  }

  if (state.step === "answering") {
    const q = state.questions[state.index];
    const chosen = state.answers[q.id];
    const last = state.index === state.questions.length - 1;
    const go = (index: number) => setState({ ...state, index });
    const choose = (i: number) => setState({ ...state, answers: { ...state.answers, [q.id]: i } });
    return (
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-1" aria-label={`Spørgsmål ${state.index + 1} af ${state.questions.length}`}>
          {state.questions.map((qq, i) => (
            <span
              key={qq.id}
              className={`h-1.5 flex-1 rounded-full ${i === state.index ? "bg-accent" : state.answers[qq.id] !== undefined ? "bg-accent-line" : "bg-line"}`}
            />
          ))}
        </div>
        <div className={card}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[13px] font-semibold text-muted">
              Spørgsmål {state.index + 1} af {state.questions.length}
            </p>
            <ReadAloud key={q.id} parts={[q.text, ...q.answers.map((a, i) => `${LETTERS[i]}: ${a}`)]} onPart={setReading} />
          </div>
          {q.imageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={q.imageUrl} alt="" className="w-full rounded-[14px] object-contain" />
          )}
          <h2 className={`text-lg font-bold sm:text-xl ${reading === 0 ? "rounded-[8px] bg-warn-bg ring-4 ring-warn-bg" : ""}`}>{q.text}</h2>
          <div role="radiogroup" className="flex flex-col gap-2">
            {q.answers.map((answer, i) => (
              <button
                key={i}
                type="button"
                role="radio"
                aria-checked={chosen === i}
                onClick={() => choose(i)}
                className={`flex items-center gap-3 rounded-[14px] border-2 px-3 py-3 text-left text-[15px] ${chosen === i ? "border-accent bg-accent-bg font-semibold" : reading === i + 1 ? "border-warn-line bg-warn-bg" : "border-line bg-surface"}`}
              >
                <span
                  className={`grid size-8 shrink-0 place-items-center rounded-full text-sm font-bold ${chosen === i ? "bg-accent text-on-accent" : "bg-bg text-muted"}`}
                >
                  {LETTERS[i]}
                </span>
                <span className="flex flex-col gap-1.5">
                  {q.answerImages[i] && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={q.answerImages[i]!} alt="" className="max-h-24 rounded-lg object-contain" />
                  )}
                  {answer}
                </span>
              </button>
            ))}
          </div>
        </div>
        {errorBox}
        <nav className="flex items-center justify-between gap-3">
          {state.index > 0 ? (
            <button type="button" onClick={() => go(state.index - 1)} className={`${button} bg-surface shadow-card`}>
              ‹ Forrige
            </button>
          ) : (
            <span />
          )}
          {last ? (
            <button type="button" onClick={submit} disabled={busy} className={`${button} bg-accent text-on-accent`}>
              {busy ? "Afleverer …" : "Aflever"}
            </button>
          ) : (
            <button type="button" onClick={() => go(state.index + 1)} className={`${button} bg-accent text-on-accent`}>
              Næste ›
            </button>
          )}
        </nav>
      </div>
    );
  }

  const percent = state.maxScore ? Math.round((state.score / state.maxScore) * 100) : 0;
  return (
    <div className="flex flex-col gap-4" data-testid="practice-result">
      <div className={`${card} items-center text-center`}>
        <p className="text-sm text-muted">Dit resultat</p>
        <p className="text-[40px] leading-none font-bold">
          {state.score} af {state.maxScore}
        </p>
        <p className="text-[15px]">{percent} % rigtige</p>
      </div>
      <h2 className="text-lg font-bold">Gennemgang</h2>
      <ol className="flex flex-col gap-3">
        {state.review.map((q, n) => {
          const right = q.myChoice === q.correct;
          return (
            <li key={q.id} className={card}>
              <p className={`text-sm font-bold ${right ? "text-ok" : "text-bad"}`}>
                {right ? "✓ Rigtigt" : q.myChoice === null ? "Ikke besvaret" : "✗ Forkert"}
              </p>
              <p className="font-semibold">
                {n + 1}. {q.text}
              </p>
              <ul className="flex flex-col gap-1.5 text-[15px]">
                {q.answers.map((answer, i) => (
                  <li
                    key={i}
                    className={`rounded-[10px] px-3 py-2 ${i === q.correct ? "bg-ok-bg font-semibold text-ok" : i === q.myChoice ? "bg-bad-bg text-bad" : "text-muted"}`}
                  >
                    {LETTERS[i]}. {answer || "(billede)"} {i === q.correct ? "· rigtigt svar" : i === q.myChoice ? "· dit svar" : ""}
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap justify-between gap-3">
        <Link href={backHref} className={`${button} bg-surface shadow-card`}>
          Tilbage til kurset
        </Link>
        <button type="button" onClick={start} disabled={busy} className={`${button} bg-accent text-on-accent`}>
          {busy ? "Starter …" : "Tag den igen"}
        </button>
      </div>
    </div>
  );
}
