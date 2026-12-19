"use client";

import { ResultBox, useFormAction } from "@/core/ui/form";
import { inputClass, primaryButtonClass } from "@/core/ui/styles";
import { savePage } from "@/modules/kurser/training-actions";
import { ImagePicker, useCourseImage } from "@/modules/kurser/ui/course-image";
import { youTubeEmbed, youTubeLink } from "@/modules/kurser/youtube";

type Initial = { id: string; heading: string; body: string; imagePath: string | null; imageUrl: string | null; videoId: string | null };

// En side i et kapitel: overskrift, tekst (afsnit adskilt af en tom linje), evt. et billede og evt. en YouTube-video.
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
      <label className="flex flex-col gap-1.5 text-sm font-bold">
        YouTube-video (valgfrit)
        <input
          name="video"
          type="text"
          inputMode="url"
          autoComplete="off"
          defaultValue={initial?.videoId ? youTubeLink(initial.videoId) : ""}
          placeholder="Indsæt linket, fx https://www.youtube.com/watch?v=…"
          className={inputClass}
        />
        <span className="text-[13px] font-normal text-muted">Videoen vises under teksten hos eleven. Tøm feltet for at fjerne den.</span>
      </label>
      {initial?.videoId && (
        <div className="aspect-video max-w-[420px] overflow-hidden rounded-[14px] bg-soft">
          <iframe src={youTubeEmbed(initial.videoId)} title="Video på siden" loading="lazy" allowFullScreen className="size-full" />
        </div>
      )}
      <div>
        <button type="submit" disabled={pending || img.uploading} className={primaryButtonClass}>
          {pending ? "Gemmer …" : initial ? "Gem siden" : "Tilføj siden"}
        </button>
      </div>
      <ResultBox state={state} />
    </form>
  );
}
