"use client";

import { ResultBox, useFormAction } from "@/core/ui/form";
import { inputClass, primaryButtonClass } from "@/core/ui/styles";
import { updateCategory } from "@/modules/kurser/training-actions";
import { ImagePicker, useCourseImage } from "@/modules/kurser/ui/course-image";

// Admin: kategoriens navn og billede på flisen.
export function CategoryForm({ id, name, imagePath, imageUrl }: { id: string; name: string; imagePath: string | null; imageUrl: string | null }) {
  const { state, onSubmit, pending } = useFormAction(updateCategory);
  const img = useCourseImage(id, imagePath && imageUrl ? { path: imagePath, url: imageUrl } : null);
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="imagePath" value={img.image?.path ?? ""} />
      <label className="flex max-w-[360px] flex-col gap-1.5 text-sm font-bold">
        Navn
        <input name="name" required maxLength={40} defaultValue={name} className={inputClass} />
      </label>
      <div className="flex flex-col gap-1.5 text-sm font-bold">
        Billede på flisen
        <ImagePicker img={img} label="Vælg billede" size="h-24" />
      </div>
      <div>
        <button type="submit" disabled={pending || img.uploading} className={primaryButtonClass}>
          {pending ? "Gemmer …" : "Gem"}
        </button>
      </div>
      <ResultBox state={state} />
    </form>
  );
}
