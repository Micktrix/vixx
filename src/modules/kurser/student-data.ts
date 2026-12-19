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

export async function loadStudentCourses(schoolId: string): Promise<StudentCourse[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("student_trainings", { p_school: schoolId });
  return Array.isArray(data) ? (data as StudentCourse[]) : [];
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
    })),
  };
}
