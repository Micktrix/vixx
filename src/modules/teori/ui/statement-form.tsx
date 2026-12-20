"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import type { ActionState } from "@/core/action-state";
import { ResultBox } from "@/core/ui/form";
import { buttonClass, inputClass, primaryButtonClass } from "@/core/ui/styles";
import { saveStatement } from "@/modules/teori/bank-actions";
import type { Statement } from "@/modules/teori/bank-data";

type Props = { topicId: string; imageId?: string; statement?: Statement; onDone?: () => void };

// Hurtig indtastning: skriv påstanden, vælg Ja/Nej (eller Alt+J / Alt+N), tryk Enter. Formularen er straks klar
// til den næste. Med statement rettes en eksisterende påstand.
export function StatementForm({ topicId, imageId, statement, onDone }: Props) {
  const router = useRouter();
  const textRef = useRef<HTMLInputElement>(null);
  const [answer, setAnswer] = useState<"" | "ja" | "nej">(statement ? (statement.correct ? "ja" : "nej") : "");
  const [explain, setExplain] = useState(!!statement?.explanation);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<ActionState>(undefined);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    if (!answer) {
      setResult({ error: "Vælg Ja eller Nej (Alt+J / Alt+N)." });
      return;
    }
    setPending(true);
    const res = await saveStatement(undefined, new FormData(form));
    setPending(false);
    setResult(res);
    if (res && "error" in res) return;
    router.refresh();
    if (statement) {
      onDone?.();
      return;
    }
    form.reset();
    setAnswer("");
    textRef.current?.focus();
  }

  function keys(e: KeyboardEvent<HTMLFormElement>) {
    if (e.altKey && (e.key === "j" || e.key === "J")) {
      e.preventDefault();
      setAnswer("ja");
    } else if (e.altKey && (e.key === "n" || e.key === "N")) {
      e.preventDefault();
      setAnswer("nej");
    } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      e.currentTarget.requestSubmit();
    }
  }

  const choice = (value: "ja" | "nej", label: string, tone: string) => (
    <button
      type="button"
      aria-pressed={answer === value}
      onClick={() => setAnswer(value)}
      className={`inline-flex h-10 items-center rounded-full border px-3.5 text-sm font-bold ${answer === value ? tone : "border-line2 bg-surface text-muted"}`}
    >
      {label}
    </button>
  );

  return (
    <form onSubmit={submit} onKeyDown={keys} className="flex flex-col gap-2" data-testid="statement-form">
      {statement && <input type="hidden" name="id" value={statement.id} />}
      <input type="hidden" name="topicId" value={topicId} />
      {imageId && <input type="hidden" name="imageId" value={imageId} />}
      <input type="hidden" name="correct" value={answer} />
      <input
        ref={textRef}
        name="text"
        defaultValue={statement?.text ?? ""}
        required
        maxLength={300}
        placeholder="Skriv en påstand, fx: Du skal holde tilbage for cyklisten."
        aria-label="Påstand"
        className={inputClass}
      />
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-bold">Rigtigt svar:</span>
        {choice("ja", "Ja", "border-ok bg-ok-bg text-ok")}
        {choice("nej", "Nej", "border-bad bg-bad-bg text-bad")}
        {!explain && (
          <button type="button" onClick={() => setExplain(true)} className="text-sm font-semibold text-muted underline">
            + Forklaring
          </button>
        )}
        <span className="ml-auto flex gap-2">
          {statement && (
            <button type="button" onClick={onDone} className={buttonClass}>
              Fortryd
            </button>
          )}
          <button type="submit" disabled={pending} className={statement ? buttonClass : primaryButtonClass}>
            {pending ? "Gemmer …" : statement ? "Gem" : "Gem påstand"}
          </button>
        </span>
      </div>
      {explain && (
        <textarea
          name="explanation"
          defaultValue={statement?.explanation ?? ""}
          maxLength={600}
          rows={2}
          placeholder="Hvorfor er svaret ja/nej? (valgfrit, vises i gennemgangen efter prøven)"
          aria-label="Forklaring"
          className="w-full rounded-[12px] border border-line2 bg-surface px-3 py-2 font-normal"
        />
      )}
      {!statement && <p className="text-xs text-muted">Genveje: Alt+J = Ja, Alt+N = Nej, Enter gemmer (Ctrl+Enter fra forklaringen).</p>}
      <ResultBox state={result} />
    </form>
  );
}
