import "server-only";
import { createAdminClient } from "@/core/supabase/admin";
import { createClient } from "@/core/supabase/server";

// Online teoriundervisning i teoribanken (trin E12 u1): lektioner pr. emne, læst som redaktør (RLS).

export type LessonSummary = { topicId: string; lessonId: string; published: boolean; pages: number };

export async function loadLessonSummaries(): Promise<Map<string, LessonSummary>> {
  const supabase = await createClient();
  const { data } = await supabase.from("theory_lessons").select("id, topic_id, published, theory_lesson_pages(count)");
  const map = new Map<string, LessonSummary>();
  for (const l of data ?? []) {
    const pages = (l.theory_lesson_pages as unknown as { count: number }[] | null)?.[0]?.count ?? 0;
    map.set(l.topic_id, { topicId: l.topic_id, lessonId: l.id, published: l.published, pages });
  }
  return map;
}

export type LessonPage = {
  id: string;
  heading: string;
  body: string;
  imagePath: string | null;
  imageUrl: string | null;
  videoId: string | null;
  categories: string[] | null;
};
export type Lesson = { id: string; published: boolean; publishedAt: string | null; updatedAt: string; pages: LessonPage[] };

export async function loadLesson(topicId: string): Promise<Lesson | null> {
  const supabase = await createClient();
  const { data: lesson } = await supabase.from("theory_lessons").select("id, published, published_at, updated_at").eq("topic_id", topicId).maybeSingle();
  if (!lesson) return null;
  const { data: pages } = await supabase
    .from("theory_lesson_pages")
    .select("id, heading, body, image_path, video_id, categories")
    .eq("lesson_id", lesson.id)
    .order("position")
    .order("created_at");
  const paths = (pages ?? []).map((p) => p.image_path).filter((p): p is string => !!p);
  const urls = new Map<string, string>();
  if (paths.length) {
    const { data } = await createAdminClient().storage.from("theory").createSignedUrls(paths, 3600);
    for (const d of data ?? []) if (d.path && d.signedUrl) urls.set(d.path, d.signedUrl);
  }
  return {
    id: lesson.id,
    published: lesson.published,
    publishedAt: lesson.published_at,
    updatedAt: lesson.updated_at,
    pages: (pages ?? []).map((p) => ({
      id: p.id,
      heading: p.heading,
      body: p.body,
      imagePath: p.image_path,
      imageUrl: p.image_path ? (urls.get(p.image_path) ?? null) : null,
      videoId: p.video_id,
      categories: p.categories,
    })),
  };
}
