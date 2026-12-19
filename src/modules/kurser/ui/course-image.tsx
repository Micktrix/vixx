"use client";

import { useState } from "react";
import { FileButton } from "@/core/ui/file-button";
import { prepareCourseImage } from "@/modules/kurser/training-actions";

export type Picked = { path: string; url: string };

// Et billede i kurset (flise, side, spørgsmål eller svar): lægges op med det samme og gemmes med formularen.
export function useCourseImage(categoryId: string, initial: Picked | null) {
  const [image, setImage] = useState<Picked | null>(initial);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  async function pick(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    setError("");
    const prepared = await prepareCourseImage({ categoryId, fileName: file.name, size: file.size, mimeType: file.type });
    if ("error" in prepared) setError(prepared.error);
    else {
      const put = await fetch(prepared.signedUrl, { method: "PUT", body: file, headers: { "content-type": file.type } }).catch(() => null);
      if (put?.ok) setImage({ path: prepared.path, url: URL.createObjectURL(file) });
      else setError("Billedet kunne ikke lægges op. Prøv igen.");
    }
    setUploading(false);
  }

  return { image, uploading, error, pick, clear: () => setImage(null) };
}

export function ImagePicker({ img, label, size = "h-20" }: { img: ReturnType<typeof useCourseImage>; label: string; size?: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      {img.image ? (
        <span className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={img.image.url} alt="" className={`${size} rounded-lg border border-line object-contain`} />
          <button type="button" onClick={img.clear} className="text-sm font-semibold text-muted underline">
            Fjern billede
          </button>
        </span>
      ) : (
        <FileButton label={label} accept="image/*" disabled={img.uploading} onFile={(f) => void img.pick(f)} />
      )}
      {img.uploading && <p className="text-sm text-muted">Lægger billedet op …</p>}
      {img.error && (
        <p role="alert" className="text-sm font-semibold text-bad">
          {img.error}
        </p>
      )}
    </div>
  );
}
