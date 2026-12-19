import "server-only";
import { createAdminClient } from "@/core/supabase/admin";
import { createClient } from "@/core/supabase/server";

// Elevens side af kurserne. Eleven læser kun via student_training*-funktionerne (databasen afgør adgangen);
// billeder i det lukkede fillager signeres her, efter at databasen har sagt ja.

export type StudentChapter = { id: string; title: string; pages: number; opened: boolean; read: boolean };
export type StudentTest = {
  id: string;
  title: string;
  questions: number;
  open: boolean;
  attempts: number;
  best_score: number | null;
  max_score: number | null;
};
export type StudentCourse = {
  id: string;
  name: string;
  category: string;
  starts_on: string;
  ends_on: string;
  chapters: StudentChapter[];
  tests: StudentTest[];
};

// Kapitler uden sider vises ikke for eleven (de er stadig under opbygning).
export async function loadStudentCourses(schoolId: string): Promise<StudentCourse[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("student_trainings", { p_school: schoolId });
  if (!Array.isArray(data)) return [];
  return (data as StudentCourse[]).map((c) => ({ ...c, chapters: c.chapters.filter((ch) => ch.pages > 0) }));
}

export type StudentChapterWithImage = StudentChapter & { imageUrl: string | null };
export type StudentCourseWithImages = Omit<StudentCourse, "chapters"> & { imageUrl: string | null; chapters: StudentChapterWithImage[] };

// Som loadStudentCourses, plus kategoriens billede (banneret) og første billede i hvert kapitel. Databasen har
// allerede afgjort, hvilke hold og kapitler eleven må se; her hentes kun billederne til netop dem.
export async function loadStudentCoursesWithImages(schoolId: string): Promise<StudentCourseWithImages[]> {
  const courses = await loadStudentCourses(schoolId);
  if (!courses.length) return [];
  const admin = createAdminClient();
  const chapterIds = courses.flatMap((c) => c.chapters.map((ch) => ch.id));
  const [{ data: runs }, { data: pages }] = await Promise.all([
    admin.from("training_runs").select("id, categories(image_path)").in("id", courses.map((c) => c.id)),
    chapterIds.length
      ? admin.from("training_chapter_pages").select("chapter_id, image_path").in("chapter_id", chapterIds).not("image_path", "is", null).order("position")
      : Promise.resolve({ data: [] as { chapter_id: string; image_path: string | null }[] }),
  ]);
  const runImage = new Map(
    (runs ?? []).map((r): [string, string | null] => [r.id, (r.categories as unknown as { image_path: string | null } | null)?.image_path ?? null]),
  );
  const chapterImage = new Map<string, string>();
  for (const p of pages ?? []) if (p.image_path && !chapterImage.has(p.chapter_id)) chapterImage.set(p.chapter_id, p.image_path);
  const urls = await signImages([...runImage.values(), ...chapterImage.values()]);
  const url = (path: string | null | undefined) => (path ? (urls.get(path) ?? null) : null);
  return courses.map((c) => ({
    ...c,
    imageUrl: url(runImage.get(c.id)),
    chapters: c.chapters.map((ch) => ({ ...ch, imageUrl: url(chapterImage.get(ch.id)) })),
  }));
}

export async function signImages(paths: (string | null | undefined)[]): Promise<Map<string, string>> {
  const unique = [...new Set(paths.filter((p): p is string => !!p))];
  if (!unique.length) return new Map();
  const { data } = await createAdminClient().storage.from("materials").createSignedUrls(unique, 3600);
  return new Map((data ?? []).filter((d) => d.signedUrl && d.path).map((d): [string, string] => [d.path!, d.signedUrl!]));
}

export type ChapterPageView = {
  id: string;
  heading: string;
  body: string;
  imageUrl: string | null;
  videoId: string | null;
};

export async function loadStudentChapter(runId: string, chapterId: string): Promise<{ title: string; pages: ChapterPageView[] } | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("student_training_chapter", { p_run: runId, p_chapter: chapterId });
  if (error || !data) return null;
  const chapter = data as {
    title: string;
    pages: {
      id: string;
      heading: string;
      body: string;
      image_path: string | null;
      video_id?: string | null;
    }[];
  };
  const urls = await signImages(chapter.pages.map((p) => p.image_path));
  return {
    title: chapter.title,
    pages: chapter.pages.map((p) => ({
      id: p.id,
      heading: p.heading,
      body: p.body,
      imageUrl: p.image_path ? (urls.get(p.image_path) ?? null) : null,
      videoId: p.video_id ?? null,
    })),
  };
}
