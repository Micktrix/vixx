"use client";

import { useEffect, useRef } from "react";
import { ResultBox, useFormAction } from "@/core/ui/form";
import { inputClass, primaryButtonClass } from "@/core/ui/styles";
import { quickAddTrainee } from "@/modules/kurser/training-actions";

// Hurtig oprettelse: navn og telefon, Enter. Felterne tømmes, og markøren står klar til den næste.
export function QuickAdd({ runId }: { runId?: string }) {
  const { state, onSubmit, pending } = useFormAction(quickAddTrainee);
  const form = useRef<HTMLFormElement>(null);
  const name = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (state && "message" in state) {
      form.current?.reset();
      name.current?.focus();
    }
  }, [state]);

  return (
    <form ref={form} onSubmit={onSubmit} className="flex flex-col gap-2" data-testid="quick-add">
      {runId && <input type="hidden" name="runId" value={runId} />}
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex min-w-[200px] flex-[2] flex-col gap-1.5 text-sm font-bold">
          Navn
          <input ref={name} name="name" required maxLength={120} autoComplete="off" placeholder="Fx Jens Hansen" className={inputClass} />
        </label>
        <label className="flex min-w-[140px] flex-1 flex-col gap-1.5 text-sm font-bold">
          Telefon
          <input name="phone" required inputMode="tel" autoComplete="off" placeholder="20 45 67 89" className={inputClass} />
        </label>
        <button type="submit" disabled={pending} className={primaryButtonClass}>
          {pending ? "Tilføjer …" : "Tilføj"}
        </button>
      </div>
      <ResultBox state={state} />
    </form>
  );
}
