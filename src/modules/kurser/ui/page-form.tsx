"use client";

import { ResultBox, useFormAction } from "@/core/ui/form";
import { inputClass, primaryButtonClass } from "@/core/ui/styles";
import { savePage } from "@/modules/kurser/training-actions";
import { ImagePicker, useCourseImage } from "@/modules/kurser/ui/course-image";

type Initial = { id: string; heading: string; body: string; imagePath: string | null; imageUrl: string | null };

// En side i et kapitel: overskrift, tekst (afsnit adskilt af en tom linje) og evt. et billede.
export function PageForm({ categoryId, chapterId, position, initial }: { categoryId: string; chapterId: string; position: number; initial?: Initial }) {
  const { state, onSubmit, pending } = useFormAction(savePage);
  const img = useCourseImage(categoryId, initial?.imagePath && initial.imageUrl ? { path: initial.imagePath, url: initial.imageUrl } : null);

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3" data-testid="page-form">
      <input type="hidden" name="chapterId" value={chapterId} />
      <input type="hidden" name="position" value={position} />
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="imagePath" value={img.image?.path ?? ""} />
      <label className="flex flex-col gap-1.5 text-sm font-bold">
        Overskrift
        <input name="heading" required maxLength={120} defaultValue={initial?.heading} placeholder="Fx Grundregler for belæsning" className={inputClass} />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-bold">
        Tekst
        <textarea
          name="body"
          rows={9}
          maxLength={5000}
          defaultValue={initial?.body}
          placeholder="Skriv teksten. Lav en tom linje mellem afsnittene."
          className="w-full rounded-[12px] border border-line2 bg-surface p-3 font-normal leading-relaxed"
        />
      </label>
      <ImagePicker img={img} label="Tilføj billede" />
      <div>
        <button type="submit" disabled={pending || img.uploading} className={primaryButtonClass}>
          {pending ? "Gemmer …" : initial ? "Gem siden" : "Tilføj siden"}
        </button>
      </div>
      <ResultBox state={state} />
    </form>
  );
}
