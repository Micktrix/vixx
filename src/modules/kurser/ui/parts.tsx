import type { ReactNode } from "react";
import { inputClass } from "@/core/ui/styles";
import type { Category, ItemKind } from "@/modules/kurser/training-data";

export const box = "flex flex-col gap-3 rounded-[20px] bg-surface shadow-card p-[18px]";

export const KIND_LABEL: Record<ItemKind, string> = { chapter: "Kapitel", document: "Dokument", practice: "Øveprøve" };
export const KIND_ICON: Record<ItemKind, string> = { chapter: "📖", document: "📄", practice: "✎" };

export function Field({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={`flex flex-col gap-1.5 text-sm font-bold ${className}`}>
      {label}
      {children}
    </label>
  );
}

export function CategorySelect({ categories, defaultValue }: { categories: Category[]; defaultValue?: string | null }) {
  return (
    <Field label="Kategori">
      <select name="categoryId" defaultValue={defaultValue ?? ""} className={inputClass}>
        <option value="">Ingen</option>
        {categories
          .filter((c) => c.active || c.id === defaultValue)
          .map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
      </select>
    </Field>
  );
}

export function categoryName(categories: Category[], id: string | null) {
  return categories.find((c) => c.id === id)?.name ?? null;
}

export function PageHeader({ title, sub = "Undervisning · Kurser", children }: { title: string; sub?: string; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <p className="text-sm text-muted">{sub}</p>
        <h1 className="text-[30px] font-bold">{title}</h1>
      </div>
      {children}
    </header>
  );
}
