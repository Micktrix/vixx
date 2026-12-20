import { youTubeEmbed } from "@/core/youtube";
import type { LessonPage } from "@/modules/teori/lesson-data";

// Sådan ser siden ud for eleven: overskrift, afsnit, billede og video.
export function LessonPageView({ page }: { page: LessonPage }) {
  const paragraphs = page.body.split(/\n\s*\n/).filter((p) => p.trim());
  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-[22px] leading-tight font-bold">{page.heading}</h3>
      {page.imageUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={page.imageUrl} alt="" className="max-h-[420px] w-full rounded-[14px] border border-line object-contain" />
      )}
      {paragraphs.map((p, i) => (
        <p key={i} className="text-[16px] leading-relaxed whitespace-pre-line">
          {p}
        </p>
      ))}
      {page.videoId && (
        <div className="aspect-video w-full max-w-[640px] overflow-hidden rounded-[14px] bg-soft">
          <iframe src={youTubeEmbed(page.videoId)} title={page.heading} loading="lazy" allowFullScreen className="size-full" />
        </div>
      )}
    </div>
  );
}
