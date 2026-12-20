"use client";

import { useEffect, useRef, useState } from "react";
import { ResultBox, useFormAction } from "@/core/ui/form";
import { FileButton } from "@/core/ui/file-button";
import { inputClass, primaryButtonClass } from "@/core/ui/styles";
import { youTubeEmbed, youTubeLink } from "@/core/youtube";
import { prepareLessonImage, saveLessonPage } from "@/modules/teori/lesson-actions";
import { categoryShort } from "@/modules/teori/topics";
import type { LessonPage } from "@/modules/teori/lesson-data";

type Picked = { path: string; url: string };

// En side i en lektion: overskrift, tekst (afsnit adskilt af en tom linje), evt. billede og YouTube-video, og hvilke
// af emnets kategorier siden vises for (som udgangspunkt alle).
export function LessonPageForm({ topicId, topicCategories, initial }: { topicId: string; topicCategories: string[]; initial?: LessonPage }) {
  const { state, onSubmit, pending } = useFormAction(saveLessonPage);
  const formRef = useRef<HTMLFormElement>(null);
  const start = initial?.imagePath && initial.imageUrl ? { path: initial.imagePath, url: initial.imageUrl } : null;
  const [image, setImage] = useState<Picked | null>(start);
  const [uploading, setUploading] = useState(false);
  const [imageError, setImageError] = useState("");

  // En ny side tømmes efter gem, så den næste kan skrives.
  const saved = !initial && !!state && "message" in state;
  const [seen, setSeen] = useState(state);
  if (state !== seen) {
    setSeen(state);
    if (saved) setImage(null);
  }
  useEffect(() => {
    if (saved) formRef.current?.reset();
  }, [state, saved]);

  async function pick(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    setImageError("");
    const prepared = await prepareLessonImage({ topicId, fileName: file.name, size: file.size, mimeType: file.type });
    if ("error" in prepared) setImageError(prepared.error);
    else {
      const put = await fetch(prepared.signedUrl, { method: "PUT", body: file, headers: { "content-type": file.type } }).catch(() => null);
      if (put?.ok) setImage({ path: prepared.path, url: URL.createObjectURL(file) });
      else setImageError("Billedet kunne ikke lægges op. Prøv igen.");
    }
    setUploading(false);
  }

  const shown = initial?.categories ?? topicCategories;

  return (
    <form ref={formRef} onSubmit={onSubmit} className="flex flex-col gap-3" data-testid="lesson-page-form">
      <input type="hidden" name="topicId" value={topicId} />
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="imagePath" value={image?.path ?? ""} />
      <label className="flex flex-col gap-1.5 text-sm font-bold">
        Overskrift
        <input name="heading" required maxLength={120} defaultValue={initial?.heading} placeholder="Fx Hvem holder tilbage ved højresving?" className={inputClass} />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-bold">
        Tekst
        <textarea
          name="body"
          rows={10}
          maxLength={5000}
          defaultValue={initial?.body}
          placeholder="Skriv teksten. Lav en tom linje mellem afsnittene."
          className="w-full rounded-[12px] border border-line2 bg-surface p-3 font-normal leading-relaxed"
        />
      </label>
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-bold">Billede (valgfrit)</span>
        {image ? (
          <span className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={image.url} alt="" className="h-24 rounded-lg border border-line object-contain" />
            <button type="button" onClick={() => setImage(null)} className="text-sm font-semibold text-muted underline">
              Fjern billede
            </button>
          </span>
        ) : (
          <FileButton label="Tilføj billede" accept="image/*" disabled={uploading} onFile={(f) => void pick(f)} />
        )}
        {uploading && <p className="text-sm text-muted">Lægger billedet op …</p>}
        {imageError && (
          <p role="alert" className="text-sm font-semibold text-bad">
            {imageError}
          </p>
        )}
      </div>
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
        <span className="text-[13px] font-normal text-muted">Videoen vises under teksten. Tøm feltet for at fjerne den.</span>
      </label>
      {initial?.videoId && (
        <div className="aspect-video max-w-[420px] overflow-hidden rounded-[14px] bg-soft">
          <iframe src={youTubeEmbed(initial.videoId)} title="Video på siden" loading="lazy" allowFullScreen className="size-full" />
        </div>
      )}
      {topicCategories.length > 1 && (
        <fieldset className="flex flex-col gap-1.5">
          <legend className="text-sm font-bold">Vises for</legend>
          <div className="flex flex-wrap gap-4">
            {topicCategories.map((c) => (
              <label key={c} className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="categories" value={c} defaultChecked={shown.includes(c)} className="h-4 w-4" />
                {categoryShort(c)}
              </label>
            ))}
          </div>
          <span className="text-[13px] text-muted">Fjern fluebenet ved en kategori, hvis siden ikke gælder den.</span>
        </fieldset>
      )}
      {topicCategories.length <= 1 && topicCategories.map((c) => <input key={c} type="hidden" name="categories" value={c} />)}
      <div>
        <button type="submit" disabled={pending || uploading} className={primaryButtonClass}>
          {pending ? "Gemmer …" : initial ? "Gem siden" : "Tilføj siden"}
        </button>
      </div>
      <ResultBox state={state} />
    </form>
  );
}
