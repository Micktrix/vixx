import Link from "next/link";
import { notFound } from "next/navigation";
import { requireTheoryEditor } from "@/core/auth/session";
import { ActionForm } from "@/core/ui/form";
import { deleteTopic } from "@/modules/teori/bank-actions";
import { loadTopic } from "@/modules/teori/bank-data";
import { lessonHref, TEORI, topicHref } from "@/modules/teori/paths";
import { compareTopics, topicLabel, isEuTopic } from "@/modules/teori/topics";
import { ImageCard } from "@/modules/teori/ui/image-card";
import { ImageUpload } from "@/modules/teori/ui/image-upload";
import { box, CategoryTags, TheoryShell } from "@/modules/teori/ui/parts";
import { StatementForm } from "@/modules/teori/ui/statement-form";
import { StatementList } from "@/modules/teori/ui/statement-list";
import { TopicForm } from "@/modules/teori/ui/topic-form";

export const metadata = { title: "Emne · Teoribank · Vixx" };

// Et emne: billeder med påstande, påstande uden billede, underemner og emnets indstillinger.
export default async function TopicPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireTheoryEditor();
  const { id } = await params;
  const page = await loadTopic(id);
  if (!page) notFound();
  const { topic, parent, children, images, loose, allTopics } = page;
  const statements = images.reduce((n, i) => n + i.statements.length, 0) + loose.length;
  const back = parent ? { href: topicHref(parent.id), label: `Tilbage til ${topicLabel(parent)}` } : { href: TEORI, label: "Tilbage til prøvebanken" };

  return (
    <TheoryShell userName={user.fullName} isOwner={user.isPlatformOwner} sub={parent ? `Prøvebank · ${topicLabel(parent)}` : "Prøvebank"} title={topicLabel(topic)} back={back}>
      <div className="flex flex-wrap items-center gap-3">
        <CategoryTags codes={topic.categories} />
        <span className="text-sm text-muted">
          {images.length} billeder · {statements} påstande
        </span>
        <Link href={lessonHref(topic.id)} className="ml-auto text-sm font-semibold text-accent-ink underline">
          Emnets lektion i Undervisning
        </Link>
      </div>

      {!parent && (
        <section className={box}>
          <h2 className="text-lg font-bold">Underemner ({children.length})</h2>
          {children.length > 0 && (
            <ul className="flex flex-col gap-1">
              {[...children].sort(compareTopics).map((c) => (
                <li key={c.id}>
                  <Link href={topicHref(c.id)} className="font-semibold hover:text-accent-ink">
                    {topicLabel(c)}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <details className="rounded-[14px] border border-line p-3">
            <summary className="cursor-pointer font-bold">+ Nyt underemne</summary>
            <div className="mt-3">
              <TopicForm parentId={topic.id} defaultCategories={topic.categories} submitLabel="Opret underemne" eu={isEuTopic(topic.categories)} />
            </div>
          </details>
        </section>
      )}

      <section className="flex flex-col gap-3">
        <div className={box}>
          <h2 className="text-lg font-bold">Billeder ({images.length})</h2>
          <ImageUpload topicId={topic.id} />
        </div>
        {images.map((image, i) => (
          <ImageCard key={image.id} image={image} index={i + 1} topicId={topic.id} allTopics={allTopics} />
        ))}
      </section>

      <section className={box}>
        <div>
          <h2 className="text-lg font-bold">Påstande uden billede ({loose.length})</h2>
          <p className="text-sm text-muted">Til stof, der ikke kræver et billede, fx køre- og hviletider.</p>
        </div>
        <StatementList topicId={topic.id} statements={loose} />
        <StatementForm topicId={topic.id} />
      </section>

      <details className={box}>
        <summary className="cursor-pointer text-lg font-bold">Emnets indstillinger</summary>
        <TopicForm topic={topic} submitLabel="Gem emnet" eu={isEuTopic(topic.categories)} />
        <ActionForm
          action={deleteTopic}
          submitLabel="Slet emnet"
          pendingLabel="Sletter …"
          primary={false}
          confirmText={`Slet ${topicLabel(topic)}? Kun tomme emner kan slettes.`}
        >
          <input type="hidden" name="id" value={topic.id} />
          <p className="text-sm text-muted">Kun et tomt emne kan slettes (ingen billeder, påstande, underemner eller lektion).</p>
        </ActionForm>
      </details>
    </TheoryShell>
  );
}
