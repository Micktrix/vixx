"use client";

import { useState } from "react";
import { addDays, weekNumber } from "@/core/dates";
import { ResultBox, useFormAction } from "@/core/ui/form";
import { inputClass, primaryButtonClass } from "@/core/ui/styles";
import { createRun } from "@/modules/kurser/training-actions";

// Nyt hold. Navnet foreslås ud fra startdatoen ("Varebil uge 52"), indtil man selv retter det.
export function RunForm({ categoryId, categoryName, today }: { categoryId: string; categoryName: string; today: string }) {
  const { state, onSubmit, pending } = useFormAction(createRun);
  const suggest = (start: string) => `${categoryName} uge ${weekNumber(start)}`;
  const [start, setStart] = useState(today);
  const [end, setEnd] = useState(addDays(today, 2));
  const [name, setName] = useState(suggest(today));
  const [edited, setEdited] = useState(false);

  function changeStart(value: string) {
    setStart(value);
    if (value && !edited) setName(suggest(value));
    if (value && end < value) setEnd(value);
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3" data-testid="run-form">
      <input type="hidden" name="categoryId" value={categoryId} />
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-[220px] flex-1 flex-col gap-1.5 text-sm font-bold">
          Holdets navn
          <input
            name="name"
            required
            maxLength={120}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setEdited(true);
            }}
            className={inputClass}
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-bold">
          Start
          <input name="startsOn" type="date" required value={start} onChange={(e) => changeStart(e.target.value)} className={inputClass} />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-bold">
          Slut
          <input name="endsOn" type="date" required value={end} min={start} onChange={(e) => setEnd(e.target.value)} className={inputClass} />
        </label>
        <button type="submit" disabled={pending} className={primaryButtonClass}>
          {pending ? "Opretter …" : "Opret hold"}
        </button>
      </div>
      <ResultBox state={state} />
    </form>
  );
}
