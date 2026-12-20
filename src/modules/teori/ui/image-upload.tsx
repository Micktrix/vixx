"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { buttonClass } from "@/core/ui/styles";
import { addImages, prepareTheoryImage } from "@/modules/teori/bank-actions";

// Læg mange billeder op i et emne på én gang. Hvert billede lægges direkte i Storage og gemmes til sidst samlet.
export function ImageUpload({ topicId }: { topicId: string }) {
  const router = useRouter();
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [message, setMessage] = useState("");

  async function upload(files: File[]) {
    if (!files.length) return;
    setErrors([]);
    setMessage("");
    setProgress({ done: 0, total: files.length });
    const paths: string[] = [];
    const failed: string[] = [];
    for (const [i, file] of files.entries()) {
      const prepared = await prepareTheoryImage({ topicId, fileName: file.name, size: file.size, mimeType: file.type });
      if ("error" in prepared) failed.push(prepared.error);
      else {
        const put = await fetch(prepared.signedUrl, { method: "PUT", body: file, headers: { "content-type": file.type } }).catch(() => null);
        if (put?.ok) paths.push(prepared.path);
        else failed.push(`${file.name} kunne ikke lægges op.`);
      }
      setProgress({ done: i + 1, total: files.length });
    }
    if (paths.length) {
      const res = await addImages(topicId, paths);
      if (res && "error" in res) failed.push(res.error);
      else if (res) setMessage(res.message);
      router.refresh();
    }
    setErrors(failed);
    setProgress(null);
  }

  return (
    <div className="flex flex-col gap-2" data-testid="image-upload">
      <label className={`${buttonClass} relative w-fit cursor-pointer gap-2 hover:border-accent ${progress ? "pointer-events-none opacity-60" : ""}`}>
        <span aria-hidden>🖼️</span> Læg billeder op
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          multiple
          disabled={!!progress}
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = "";
            void upload(files);
          }}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      </label>
      <p className="text-xs text-muted">Vælg gerne mange billeder på én gang. Højst 10 MB pr. billede (JPG, PNG, WebP eller GIF).</p>
      {progress && (
        <p role="status" className="text-sm text-muted">
          Lægger billeder op … {progress.done} af {progress.total}
        </p>
      )}
      {message && (
        <p role="status" className="text-sm font-semibold text-ok">
          {message}
        </p>
      )}
      {errors.map((e) => (
        <p key={e} role="alert" className="text-sm font-semibold text-bad">
          {e}
        </p>
      ))}
    </div>
  );
}
