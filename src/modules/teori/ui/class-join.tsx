import { ActionForm } from "@/core/ui/form";
import { inputClass } from "@/core/ui/styles";
import { joinClassSession } from "@/modules/teori/class-session-actions";

// Koden fra storskærmen i teorilokalet. Prøven tages som en normalprøve; bagefter gennemgår klassen den sammen.
export function ClassJoinForm({ code = "", compact = false }: { code?: string; compact?: boolean }) {
  return (
    <section className="flex flex-col gap-3 rounded-[20px] bg-surface p-[18px] shadow-card" data-testid="class-join">
      <div>
        <h2 className="text-lg font-bold">Klasseprøve i teorilokalet</h2>
        {!compact && <p className="text-sm text-muted">Skriv koden fra storskærmen. Du tager prøven i dit eget tempo, og bagefter gennemgår I den sammen.</p>}
      </div>
      <ActionForm action={joinClassSession} submitLabel="Gå til prøven" pendingLabel="Åbner …" className="flex flex-wrap items-end gap-3">
        <div className="w-[180px]">
          <input
          name="code"
          defaultValue={code}
          inputMode="numeric"
          autoComplete="off"
          maxLength={7}
          placeholder="123 456"
          aria-label="Kode"
          className={`${inputClass} text-center text-[20px] font-bold tracking-[0.15em]`}
          />
        </div>
      </ActionForm>
    </section>
  );
}
