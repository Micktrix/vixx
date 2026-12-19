"use client";

import { useState } from "react";
import { FileButton } from "@/core/ui/file-button";
import { ResultBox, useFormAction } from "@/core/ui/form";
import { inputClass, primaryButtonClass } from "@/core/ui/styles";
import { prepareChapterImage, savePage } from "@/modules/kurser/training-actions";

type Initial = { id: string; heading: string; body: string; imagePath: string | null; imageUrl: string | null };

// En side i et kapitel: overskrift, tekst (afsnit adskilt af en tom linje) og evt. et billede.
// Billedet lægges op med det samme og gemmes med siden.
export function PageForm({ chapterId, position, initial }: { chapterId: string; position: number; initial?: Initial }) {
  const { state, onSubmit, pending } = useFormAction(savePage);
  const [image, setImage] = useState<{ path: string; url: string } | null>(
    initial?.imagePath && initial.imageUrl ? { path: initial.imagePath, url: initial.imageUrl } : null,
  );
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  async function pick(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    setError("");
    const prepared = await prepareChapterImage({ chapterId, fileName: file.name, size: file.size, mimeType: file.type });
    if ("error" in prepared) setError(prepared.error);
    else {
      const put = await fetch(prepared.signedUrl, { method: "PUT", body: file, headers: { "content-type": file.type } }).catch(() => null);
      if (put?.ok) setImage({ path: prepared.path, url: URL.createObjectURL(file) });
      else setError("Billedet kunne ikke lægges op. Prøv igen.");
    }
    setUploading(false);
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3">
      <input type="hidden" name="chapterId" value={chapterId} />
      <input type="hidden" name="position" value={position} />
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="imagePath" value={image?.path ?? ""} />
      <label className="flex flex-col gap-1.5 text-sm font-bold">
        Overskrift
        <input name="heading" required maxLength={120} defaultValue={initial?.heading} placeholder="Fx Grundregler for belæsning" className={inputClass} />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-bold">
        Tekst
        <textarea
          name="body"
          rows={8}
          maxLength={5000}
          defaultValue={initial?.body}
          placeholder="Skriv teksten. Lav en tom linje mellem afsnittene."
          className="w-full rounded-[12px] border border-line2 bg-surface p-3 font-normal leading-relaxed"
        />
      </label>
      <div className="flex flex-col gap-1.5">
        {image ? (
          <span className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={image.url} alt="" className="h-20 rounded-lg border border-line object-contain" />
            <button type="button" onClick={() => setImage(null)} className="text-sm font-semibold text-muted underline">
              Fjern billede
            </button>
          </span>
        ) : (
          <FileButton label="Tilføj billede" accept="image/*" disabled={uploading} onFile={(f) => void pick(f)} />
        )}
        {uploading && <p className="text-sm text-muted">Lægger billedet op …</p>}
        {error && (
          <p role="alert" className="text-sm font-semibold text-bad">
            {error}
          </p>
        )}
      </div>
      <div>
        <button type="submit" disabled={pending || uploading} className={primaryButtonClass}>
          {pending ? "Gemmer …" : initial ? "Gem siden" : "Tilføj siden"}
        </button>
      </div>
      <ResultBox state={state} />
    </form>
  );
}
