import "server-only";
import { createAdminClient } from "@/core/supabase/admin";
import { createClient } from "@/core/supabase/server";

// Lærerens visning af teorilektionerne i klassen (trin E12 u3). Kun via staff_theory_*-funktionerne.

export type StaffLessonTopic = { id: string; parentId: string | null; number: string | null; title: string; pages: number };
export type StaffLessonCategory = { code: string; name: string; lessons: StaffLessonTopic[] };

export async function loadStaffLessons(schoolId: string): Promise<StaffLessonCategory[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("staff_theory_lessons", { p_school: schoolId });
  if (error || !data) return [];
  return (data as { code: string; name: string; lessons: { topic_id: string; parent_id: string | null; number: string | null; title: string; pages: number }[] }[]).map(
    (c) => ({
      code: c.code,
      name: c.name,
      lessons: c.lessons.map((l) => ({ id: l.topic_id, parentId: l.parent_id, number: l.number, title: l.title, pages: l.pages })),
    }),
  );
}

export type ShowPage = { id: string; heading: string; body: string; imageUrl: string | null; videoId: string | null };
export type ShowLesson = { topicId: string; number: string | null; title: string; pages: ShowPage[] };

export async function loadStaffLesson(schoolId: string, topicId: string, category: string): Promise<ShowLesson | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("staff_theory_lesson", { p_school: schoolId, p_topic: topicId, p_category: category });
  if (error || !data) return null;
  const r = data as {
    topic_id: string; number: string | null; title: string;
    pages: { id: string; heading: string; body: string; image_path: string | null; video_id: string | null }[];
  };
  const paths = r.pages.map((p) => p.image_path).filter((p): p is string => !!p);
  const urls = new Map<string, string>();
  if (paths.length) {
    const { data: signed } = await createAdminClient().storage.from("theory").createSignedUrls(paths, 4 * 3600);
    for (const s of signed ?? []) if (s.path && s.signedUrl) urls.set(s.path, s.signedUrl);
  }
  return {
    topicId: r.topic_id,
    number: r.number,
    title: r.title,
    pages: r.pages.map((p) => ({ id: p.id, heading: p.heading, body: p.body, imageUrl: p.image_path ? (urls.get(p.image_path) ?? null) : null, videoId: p.video_id })),
  };
}

// Klasseprøver i klassen (trin E12 c2).
export type StaffClassTest = { id: string; title: string; category: string; categoryName: string; cards: number };
export type OpenClassSession = { id: string; title: string; code: string; status: "open" | "review" };

export async function loadStaffClassTests(schoolId: string): Promise<{ tests: StaffClassTest[]; open: OpenClassSession[] }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("staff_theory_class_tests", { p_school: schoolId });
  if (error || !data) return { tests: [], open: [] };
  const r = data as {
    tests: { id: string; title: string; category: string; category_name: string; cards: number }[];
    open: { id: string; title: string; code: string; status: "open" | "review" }[];
  };
  return {
    tests: r.tests.map((t) => ({ id: t.id, title: t.title, category: t.category, categoryName: t.category_name, cards: t.cards })),
    open: r.open,
  };
}

export type ClassStatement = { position: number; text: string; correct: boolean; explanation: string | null; yes: number; no: number; blank: number };
export type ClassReviewCard = { card: number; imageUrl: string | null; statements: ClassStatement[] };
export type ClassSession = {
  id: string;
  code: string;
  status: "open" | "review" | "closed";
  title: string;
  category: string;
  joined: number;
  finished: number;
  passed: number;
  hasLimit: boolean;
  cards: ClassReviewCard[];
};

export async function loadClassSession(schoolId: string, sessionId: string): Promise<ClassSession | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("staff_theory_class_session", { p_school: schoolId, p_session: sessionId });
  if (error || !data) return null;
  const r = data as {
    id: string; code: string; status: ClassSession["status"]; title: string; category: string; joined: number; finished: number;
    passed: number; has_limit: boolean | null; cards: { card: number; image_path: string | null; statements: ClassStatement[] }[];
  };
  const paths = r.cards.map((c) => c.image_path).filter((p): p is string => !!p);
  const urls = new Map<string, string>();
  if (paths.length) {
    const { data: signed } = await createAdminClient().storage.from("theory").createSignedUrls(paths, 4 * 3600);
    for (const s of signed ?? []) if (s.path && s.signedUrl) urls.set(s.path, s.signedUrl);
  }
  return {
    id: r.id,
    code: r.code,
    status: r.status,
    title: r.title,
    category: r.category,
    joined: r.joined,
    finished: r.finished,
    passed: r.passed,
    hasLimit: !!r.has_limit,
    cards: r.cards.map((c) => ({ card: c.card, imageUrl: c.image_path ? (urls.get(c.image_path) ?? null) : null, statements: c.statements })),
  };
}
