import Link from "next/link";
import { requireTheoryEditor } from "@/core/auth/session";
import { ActionForm } from "@/core/ui/form";
import { Pill } from "@/core/ui/pill";
import { inputClass } from "@/core/ui/styles";
import { loadBank } from "@/modules/teori/bank-data";
import { createClassTest } from "@/modules/teori/class-test-actions";
import { loadClassTests } from "@/modules/teori/class-test-data";
import { classTestHref } from "@/modules/teori/paths";
import { box, Field, TheoryShell } from "@/modules/teori/ui/parts";

export const metadata = { title: "Klasseprøver · Teoribank · Vixx" };

// Klasseprøver: 10–15 faste prøver pr. kategori, som klassen tager og gennemgår sammen på storskærmen.
export default async function ClassTestsPage() {
  const user = await requireTheoryEditor();
  const [tests, { categories }] = await Promise.all([loadClassTests(), loadBank()]);

  return (
    <TheoryShell userName={user.fullName} isOwner={user.isPlatformOwner} title="Teoribank" section="klasse">
      <p className="max-w-[720px] text-muted">
        Faste prøver, som klassen tager på hver sin skærm og bagefter gennemgår sammen på storskærmen. Vælg billederne og påstandene fra Prøvebanken.
        Kun påstande med forklaring kan bruges, fordi forklaringen vises i gennemgangen.
      </p>

      {categories.filter((c) => c.hasTests).map((c) => {
        const mine = tests.filter((t) => t.category === c.code);
        return (
          <section key={c.code} className={box}>
            <h2 className="text-lg font-bold">
              {c.name} ({mine.length})
            </h2>
            {!mine.length && <p className="text-sm text-muted">Ingen klasseprøver endnu.</p>}
            <ul className="flex flex-col" data-testid="class-tests">
              {mine.map((t) => (
                <li key={t.id} className="flex flex-wrap items-center gap-3 border-b border-line py-2.5 last:border-b-0">
                  <Link href={classTestHref(t.id)} className="text-[16px] font-bold hover:text-accent-ink">
                    {t.title}
                  </Link>
                  <Pill tone={t.published ? "ok" : "neutral"}>{t.published ? "Udgivet" : "Kladde"}</Pill>
                  <span className="ml-auto text-sm text-muted">
                    {t.cards} af {c.testImages} billeder · {t.statements} påstande
                  </span>
                </li>
              ))}
            </ul>
            <details className="rounded-[14px] border border-line p-3">
              <summary className="cursor-pointer font-bold">+ Ny klasseprøve i {c.name}</summary>
              <ActionForm action={createClassTest} submitLabel="Opret prøven" className="mt-3 flex flex-col gap-3">
                <input type="hidden" name="category" value={c.code} />
                <Field label="Navn">
                  <input name="title" required maxLength={80} defaultValue={`Klasseprøve ${mine.length + 1}`} className={inputClass} />
                </Field>
              </ActionForm>
            </details>
          </section>
        );
      })}
    </TheoryShell>
  );
}
