import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/core/auth/session";
import { ActionForm, TextField } from "@/core/ui/form";
import { BASE } from "@/modules/kurser/paths";
import { createChapter, deleteChapter, deletePage, movePage, updateChapter } from "@/modules/kurser/training-actions";
import { loadCategories, loadChapter, loadChapters } from "@/modules/kurser/training-data";
import { PageForm } from "@/modules/kurser/ui/page-form";
import { box, CategorySelect, categoryName } from "@/modules/kurser/ui/parts";

// Kapitler: teori skrevet i Vixx som sider med overskrift, tekst og billede.
export async function ChapterList() {
  const { membership } = await requireRole(["admin", "office"]);
  const [chapters, categories] = await Promise.all([loadChapters(membership.schoolId), loadCategories(membership.schoolId)]);
  return (
    <div className="flex max-w-[860px] flex-col gap-4">
      <section className={box}>
        <h2 className="text-lg font-bold">Nyt kapitel</h2>
        <ActionForm action={createChapter} submitLabel="Opret kapitel" className="flex flex-wrap items-end gap-3">
          <TextField label="Titel" name="title" required maxLength={120} placeholder="Fx Lastsikring" className="min-w-[220px] flex-1" />
          <CategorySelect categories={categories} />
        </ActionForm>
      </section>
      <section className={box}>
        <h2 className="text-lg font-bold">Skolens kapitler</h2>
        {!chapters.length && <p className="text-sm text-muted">Ingen kapitler endnu.</p>}
        <ul className="flex flex-col">
          {chapters.map((c) => (
            <li key={c.id} className="border-b border-line py-3 last:border-b-0" data-testid="chapter-row">
              <Link href={`${BASE}/kapitler/${c.id}`} className="block">
                <b className="text-[15px] hover:text-accent-ink hover:underline">{c.title}</b>
                <span className="block text-[13px] text-muted">
                  {[categoryName(categories, c.categoryId), `${c.pages} ${c.pages === 1 ? "side" : "sider"}`, c.used ? `bruges i ${c.used} ${c.used === 1 ? "skabelon" : "skabeloner"}` : null]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Paragraphs({ text }: { text: string }) {
  return (
    <>
      {text
        .split(/\n\s*\n/)
        .filter((p) => p.trim())
        .map((p, i) => (
          <p key={i} className="whitespace-pre-line">
            {p}
          </p>
        ))}
    </>
  );
}

export async function ChapterEditor({ id }: { id: string }) {
  const { membership } = await requireRole(["admin", "office"]);
  const [chapter, categories] = await Promise.all([loadChapter(id), loadCategories(membership.schoolId)]);
  if (!chapter) notFound();
  const nextPosition = (chapter.pages.at(-1)?.position ?? 0) + 1;

  return (
    <div className="flex max-w-[860px] flex-col gap-4">
      <Link href={`${BASE}/kapitler`} className="text-sm font-semibold text-muted hover:text-ink">
        ‹ Alle kapitler
      </Link>
      <section className={box}>
        <ActionForm action={updateChapter} submitLabel="Gem" className="flex flex-wrap items-end gap-3">
          <input type="hidden" name="id" value={chapter.id} />
          <TextField label="Titel" name="title" required maxLength={120} defaultValue={chapter.title} className="min-w-[220px] flex-1" />
          <CategorySelect categories={categories} defaultValue={chapter.categoryId} />
        </ActionForm>
        <p className="text-[13px] text-muted">
          Rettelser ses med det samme hos eleverne, også på kurser, der er i gang.
        </p>
      </section>

      <ol className="flex flex-col gap-3" data-testid="chapter-pages">
        {chapter.pages.map((p, i) => (
          <li key={p.id} className={box}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 flex-1 gap-3">
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent-bg text-sm font-bold text-accent-ink">{i + 1}</span>
                <div className="flex min-w-0 flex-col gap-2">
                  <h3 className="text-lg font-bold">{p.heading}</h3>
                  <div className="flex flex-col gap-2 text-[15px] leading-relaxed">
                    <Paragraphs text={p.body} />
                  </div>
                </div>
              </div>
              {p.imageUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.imageUrl} alt="" className="max-h-40 rounded-[12px] object-contain" />
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {i > 0 && (
                <ActionForm action={movePage} submitLabel="↑ Flyt op" pendingLabel="…" primary={false} className="flex">
                  <input type="hidden" name="id" value={p.id} />
                  <input type="hidden" name="dir" value="up" />
                </ActionForm>
              )}
              {i < chapter.pages.length - 1 && (
                <ActionForm action={movePage} submitLabel="↓ Flyt ned" pendingLabel="…" primary={false} className="flex">
                  <input type="hidden" name="id" value={p.id} />
                  <input type="hidden" name="dir" value="down" />
                </ActionForm>
              )}
            </div>
            <details>
              <summary className="cursor-pointer text-sm font-semibold text-muted hover:text-ink">Ret eller slet</summary>
              <div className="mt-3 flex flex-col gap-3">
                <PageForm chapterId={chapter.id} position={p.position} initial={p} />
                <ActionForm action={deletePage} submitLabel="Slet siden" pendingLabel="…" primary={false} confirmText="Slet siden?">
                  <input type="hidden" name="id" value={p.id} />
                </ActionForm>
              </div>
            </details>
          </li>
        ))}
      </ol>

      <section className={box}>
        <h2 className="text-lg font-bold">Ny side</h2>
        <PageForm key={chapter.pages.length} chapterId={chapter.id} position={nextPosition} />
      </section>

      <ActionForm action={deleteChapter} submitLabel="Slet kapitlet" pendingLabel="…" primary={false} confirmText={`Slet kapitlet "${chapter.title}"?`}>
        <input type="hidden" name="id" value={chapter.id} />
      </ActionForm>
    </div>
  );
}
