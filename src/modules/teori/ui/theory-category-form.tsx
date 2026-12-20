import { ActionForm } from "@/core/ui/form";
import { setStudentTheoryCategory } from "@/modules/teori/student-access-actions";
import { CATEGORY_CODES, categoryShort } from "@/modules/teori/topics";

// Elever uden C-, C/E- eller D-forløb (fx en kursist eller B-elev): kontoret vælger teorikategorien.
export function TheoryCategoryForm({ studentId, category }: { studentId: string; category: string | null }) {
  return (
    <ActionForm action={setStudentTheoryCategory} submitLabel="Gem" primary={false} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="studentId" value={studentId} />
      <label className="flex flex-col gap-1 text-sm font-bold">
        Adgang til teori
        <select
          name="category"
          defaultValue={category ?? ""}
          className="h-[44px] rounded-[12px] border border-line2 bg-surface px-3 font-normal"
          data-testid="theory-category-select"
        >
          <option value="">Ingen teori</option>
          {CATEGORY_CODES.map((c) => (
            <option key={c} value={c}>
              Teori {categoryShort(c)}
            </option>
          ))}
        </select>
      </label>
    </ActionForm>
  );
}
