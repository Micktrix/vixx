"use client";

import { useState } from "react";
import { useFormAction } from "@/core/ui/form";
import { deleteStatement } from "@/modules/teori/bank-actions";
import type { Statement } from "@/modules/teori/bank-data";
import { StatementForm } from "@/modules/teori/ui/statement-form";

// Påstandene på et billede (eller uden billede), hver med Ret og Slet.
export function StatementList({ topicId, statements }: { topicId: string; statements: Statement[] }) {
  if (!statements.length) return <p className="text-sm text-muted">Ingen påstande endnu.</p>;
  return (
    <ol className="flex flex-col" data-testid="statement-list">
      {statements.map((s, i) => (
        <StatementRow key={s.id} topicId={topicId} statement={s} index={i + 1} />
      ))}
    </ol>
  );
}

function StatementRow({ topicId, statement, index }: { topicId: string; statement: Statement; index: number }) {
  const [editing, setEditing] = useState(false);
  const remove = useFormAction(deleteStatement, "Slet påstanden? Det kan ikke fortrydes.");

  if (editing) {
    return (
      <li className="border-b border-line py-2.5 last:border-b-0">
        <StatementForm topicId={topicId} statement={statement} onDone={() => setEditing(false)} />
      </li>
    );
  }
  return (
    <li className="flex items-start gap-3 border-b border-line py-2.5 last:border-b-0" data-testid="statement-row">
      <span className="w-5 shrink-0 pt-0.5 text-right text-sm text-muted">{index}.</span>
      <span
        className={`mt-0.5 inline-flex w-11 shrink-0 justify-center rounded-full px-2 py-0.5 text-xs font-bold ${statement.correct ? "bg-ok-bg text-ok" : "bg-bad-bg text-bad"}`}
      >
        {statement.correct ? "Ja" : "Nej"}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block">{statement.text}</span>
        {statement.explanation && <span className="mt-0.5 block text-sm text-muted">💡 {statement.explanation}</span>}
        {remove.state && "error" in remove.state && <span className="block text-sm font-semibold text-bad">{remove.state.error}</span>}
      </span>
      <span className="flex shrink-0 gap-3 text-sm font-semibold text-muted">
        <button type="button" onClick={() => setEditing(true)} className="hover:text-ink">
          Ret
        </button>
        <form onSubmit={remove.onSubmit}>
          <input type="hidden" name="id" value={statement.id} />
          <button type="submit" disabled={remove.pending} className="hover:text-bad">
            Slet
          </button>
        </form>
      </span>
    </li>
  );
}
