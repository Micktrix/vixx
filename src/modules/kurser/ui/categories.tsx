import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/core/auth/session";
import { todayDk } from "@/core/dates";
import { ActionForm, TextField } from "@/core/ui/form";
import { Pill } from "@/core/ui/pill";
import { BASE } from "@/modules/kurser/paths";
import { createCategory, deleteCategory, setCategoryActive } from "@/modules/kurser/training-actions";
import { loadCategories, loadRuns, type Category, type RunSummary } from "@/modules/kurser/training-data";
import { CategoryForm } from "@/modules/kurser/ui/category-form";
import { ContentPanel } from "@/modules/kurser/ui/content";
import { box, PageHeader, span, STATUS } from "@/modules/kurser/ui/parts";
import { RunForm } from "@/modules/kurser/ui/run-form";

function Tile({ c }: { c: Category }) {
  return (
    <Link
      href={`${BASE}/${c.id}`}
      className="group flex flex-col overflow-hidden rounded-[20px] bg-surface shadow-card hover:ring-2 hover:ring-accent-line"
      data-testid="category-tile"
    >
      <span className="px-4 pt-3 pb-2 text-center text-[17px] font-bold">{c.name}</span>
      {c.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={c.imageUrl} alt="" className="aspect-[3/2] w-full object-cover" />
      ) : (
        <span className="grid aspect-[3/2] w-full place-items-center bg-accent-bg text-[44px] font-bold text-accent-ink" aria-hidden>
          {c.name.slice(0, 1)}
        </span>
      )}
      <span className="px-4 py-2.5 text-center text-[13px] text-muted">
        {c.openRuns ? `${c.openRuns} ${c.openRuns === 1 ? "hold" : "hold"} i gang` : "Ingen hold i gang"}
      </span>
    </Link>
  );
}

// Forsiden af Kurser: én flise pr. kategori.
export async function CategoryGrid() {
  const { membership } = await requireRole(["admin", "office"]);
  const isAdmin = membership.role === "admin";
  const categories = await loadCategories(membership.schoolId);
  const shown = categories.filter((c) => c.active);
  const hidden = categories.filter((c) => !c.active);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Kurser" />
      <p className="max-w-[640px] text-[15px] text-muted">
        Vælg en kategori for at oprette et hold eller bygge kurset (kapitler og øveprøver). Alle hold i kategorien bruger det samme indhold.
      </p>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-4">
        {shown.map((c) => (
          <li key={c.id}>
            <Tile c={c} />
          </li>
        ))}
        {isAdmin && (
          <li className={`${box} justify-center`}>
            <h2 className="text-base font-bold">+ Ny kategori</h2>
            <ActionForm action={createCategory} submitLabel="Opret" pendingLabel="…" className="flex flex-col gap-2">
              <TextField label="Navn" name="name" required maxLength={40} placeholder="Fx Kran" />
            </ActionForm>
          </li>
        )}
      </ul>
      {isAdmin && hidden.length > 0 && (
        <details className={box}>
          <summary className="cursor-pointer font-bold">Skjulte kategorier ({hidden.length})</summary>
          <ul className="flex flex-col">
            {hidden.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-2 border-b border-line py-2.5 last:border-b-0">
                <Link href={`${BASE}/${c.id}`} className="font-semibold hover:underline">
                  {c.name}
                </Link>
                <ActionForm action={setCategoryActive} submitLabel="Vis igen" pendingLabel="…" primary={false} className="flex">
                  <input type="hidden" name="id" value={c.id} />
                  <input type="hidden" name="active" value="1" />
                </ActionForm>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// En kategori: hold og indhold
// ---------------------------------------------------------------------------
type Params = { tab?: string; kapitel?: string; proeve?: string; side?: string };

export async function CategoryView({ id, params }: { id: string; params: Params }) {
  const { membership } = await requireRole(["admin", "office"]);
  const isAdmin = membership.role === "admin";
  const category = (await loadCategories(membership.schoolId)).find((c) => c.id === id);
  if (!category) notFound();
  const tab = params.tab === "indhold" || params.kapitel || params.proeve ? "indhold" : "hold";
  const tabs = [
    { key: "hold", label: "Hold", href: `${BASE}/${id}` },
    { key: "indhold", label: "Indhold", href: `${BASE}/${id}?fane=indhold` },
  ];

  return (
    <div className="flex flex-col gap-4">
      <Link href={BASE} className="text-sm font-semibold text-muted hover:text-ink">
        ‹ Alle kurser
      </Link>
      <PageHeader title={category.name} sub="Kurser">
        {!category.active && <Pill>Skjult</Pill>}
      </PageHeader>
      <nav aria-label={category.name} className="flex flex-wrap gap-1.5">
        {tabs.map((t) => (
          <Link
            key={t.key}
            href={t.href}
            aria-current={tab === t.key ? "page" : undefined}
            className={`rounded-full px-4 py-2 text-sm font-bold ${tab === t.key ? "bg-accent text-on-accent" : "bg-surface text-muted shadow-card hover:text-ink"}`}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      {tab === "hold" ? (
        <HoldTab category={category} schoolId={membership.schoolId} />
      ) : (
        <ContentPanel categoryId={id} chapterId={params.kapitel} testId={params.proeve} side={params.side} />
      )}

      {isAdmin && (
        <details className={`${box} mt-4`}>
          <summary className="cursor-pointer font-bold">Indstillinger for {category.name}</summary>
          <CategoryForm id={category.id} name={category.name} imagePath={category.imagePath} imageUrl={category.imageUrl} />
          <div className="flex flex-wrap gap-2 border-t border-line pt-3">
            <ActionForm
              action={setCategoryActive}
              submitLabel={category.active ? "Skjul kategorien" : "Vis kategorien igen"}
              pendingLabel="…"
              primary={false}
              className="flex"
              confirmText={category.active ? `Skjul ${category.name}? Holdene og resultaterne gemmes.` : undefined}
            >
              <input type="hidden" name="id" value={category.id} />
              <input type="hidden" name="active" value={category.active ? "0" : "1"} />
            </ActionForm>
            {category.runs === 0 && (
              <ActionForm action={deleteCategory} submitLabel="Slet kategorien" pendingLabel="…" primary={false} className="flex" confirmText={`Slet ${category.name} og alt dens indhold?`}>
                <input type="hidden" name="id" value={category.id} />
              </ActionForm>
            )}
          </div>
        </details>
      )}
    </div>
  );
}

async function HoldTab({ category, schoolId }: { category: Category; schoolId: string }) {
  const runs = await loadRuns(schoolId, category.id);
  const current = runs.filter((r) => r.status !== "finished").sort((a, b) => a.startsOn.localeCompare(b.startsOn));
  const finished = runs.filter((r) => r.status === "finished");
  const row = (r: RunSummary) => (
    <li key={r.id} className="border-b border-line py-3 last:border-b-0" data-testid="run-row">
      <Link href={`${BASE}/hold/${r.id}`} className="flex flex-wrap items-center gap-2">
        <b className="text-[15px] hover:text-accent-ink hover:underline">{r.name}</b>
        <Pill tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Pill>
        <span className="basis-full text-[13px] text-muted">
          {span(r.startsOn, r.endsOn)} · {r.participants} {r.participants === 1 ? "deltager" : "deltagere"}
        </span>
      </Link>
    </li>
  );

  return (
    <div className="flex max-w-[860px] flex-col gap-4">
      <section className={box}>
        <h2 className="text-lg font-bold">Opret hold</h2>
        <RunForm categoryId={category.id} categoryName={category.name} today={todayDk()} />
      </section>
      <section className={box}>
        <h2 className="text-lg font-bold">Igangværende hold</h2>
        {!current.length && <p className="text-sm text-muted">Ingen hold lige nu.</p>}
        <ul className="flex flex-col">{current.map(row)}</ul>
      </section>
      {finished.length > 0 && (
        <details className={box}>
          <summary className="cursor-pointer text-lg font-bold">Færdige hold ({finished.length})</summary>
          <ul className="flex flex-col">{finished.map(row)}</ul>
        </details>
      )}
    </div>
  );
}
