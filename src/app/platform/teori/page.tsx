import Link from "next/link";
import { requireTheoryEditor } from "@/core/auth/session";
import { loadBank, loadEditors } from "@/modules/teori/bank-data";
import { topicHref } from "@/modules/teori/paths";
import { topicLabel, isEuTopic } from "@/modules/teori/topics";
import { CategorySettings } from "@/modules/teori/ui/category-settings";
import { Editors } from "@/modules/teori/ui/editors";
import { box, CategoryTags, TheoryShell } from "@/modules/teori/ui/parts";
import { TopicForm } from "@/modules/teori/ui/topic-form";
import { VoiceBox } from "@/modules/teori/ui/voice-box";

export const metadata = { title: "Teoribank · Vixx" };

const counts = (images: number, statements: number) => `${images} billeder · ${statements} påstande`;

// Teoribankens forside: kategorierne, emnerne (afsnit) med underemner og, for platformejeren, redaktørerne.
export default async function TheoryBankPage() {
  const user = await requireTheoryEditor();
  const [bank, editors] = await Promise.all([loadBank(), user.isPlatformOwner ? loadEditors() : Promise.resolve([])]);
  // EU har ingen prøver her (de ligger i Kurser).
  const categories = bank.categories.filter((c) => c.hasTests);
  const tree = bank.tree.filter((t) => !isEuTopic(t.categories));

  return (
    <TheoryShell userName={user.fullName} isOwner={user.isPlatformOwner} title="Teoribank" section="proever">
      <p className="max-w-[720px] text-muted">
        Prøvebanken: læg billeder op i et emne og skriv ja/nej-påstande til hvert billede. Prøverne trækker billeder og påstande tilfældigt, så
        eleven får en ny prøve hver gang. Emnerne er de samme som i Undervisning.
      </p>

      <CategorySettings categories={categories} canEdit={user.isPlatformOwner} />

      <section className={box}>
        <h2 className="text-lg font-bold">Emner ({tree.length})</h2>
        {!tree.length && <p className="text-sm text-muted">Ingen emner endnu. Opret det første afsnit nedenfor, fx 3 Vigepligt.</p>}
        <ul className="flex flex-col" data-testid="topic-list">
          {tree.map((t) => {
            const images = t.images + t.children.reduce((n, c) => n + c.images, 0);
            const statements = t.statements + t.children.reduce((n, c) => n + c.statements, 0);
            return (
              <li key={t.id} className="border-b border-line py-3 last:border-b-0" data-testid="topic-row">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <Link href={topicHref(t.id)} className="text-[17px] font-bold hover:text-accent-ink">
                    {topicLabel(t)}
                  </Link>
                  <CategoryTags codes={t.categories} />
                  <span className="ml-auto text-sm text-muted">{counts(images, statements)}</span>
                </div>
                {t.children.length > 0 && (
                  <ul className="mt-1.5 flex flex-col gap-1 pl-5">
                    {t.children.map((c) => (
                      <li key={c.id} className="flex flex-wrap items-center gap-x-3">
                        <Link href={topicHref(c.id)} className="font-semibold hover:text-accent-ink">
                          {topicLabel(c)}
                        </Link>
                        <span className="ml-auto text-sm text-muted">{counts(c.images, c.statements)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
        <details className="rounded-[14px] border border-line p-3">
          <summary className="cursor-pointer font-bold">+ Nyt emne (afsnit)</summary>
          <div className="mt-3">
            <TopicForm submitLabel="Opret emne" />
          </div>
        </details>
      </section>

      {user.isPlatformOwner && <VoiceBox />}
      {user.isPlatformOwner && <Editors editors={editors} />}
    </TheoryShell>
  );
}
