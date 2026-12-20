import "server-only";
import { createAdminClient } from "@/core/supabase/admin";
import { createClient } from "@/core/supabase/server";

// Elevens teori. Eleven læser kun via student_theory*-funktionerne; billedlinks laves på serveren bagefter.

export type StudentTheory = {
  category: { code: string; name: string; testImages: number; timeMinutes: number | null; maxErrors: number };
  topics: { id: string; parentId: string | null; number: string | null; title: string; questions: number }[];
  attempts: { id: string; kind: "normal" | "topic"; topicTitle: string | null; startedAt: string; finishedAt: string | null; questions: number; errors: number | null; passed: boolean | null }[];
  weak: { topicId: string; title: string; number: string | null; answered: number; wrong: number }[];
};

type Raw = {
  category: { code: string; name: string; test_images: number; time_minutes: number | null; max_errors: number };
  topics: { id: string; parent_id: string | null; number: string | null; title: string; questions: number }[];
  attempts: { id: string; kind: "normal" | "topic"; topic_title: string | null; started_at: string; finished_at: string | null; questions: number; errors: number | null; passed: boolean | null }[];
  weak: { topic_id: string; title: string; number: string | null; answered: number; wrong: number }[];
};

export async function loadStudentTheory(schoolId: string): Promise<StudentTheory | null> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("student_theory", { p_school: schoolId });
  if (!data) return null;
  const r = data as Raw;
  return {
    category: { code: r.category.code, name: r.category.name, testImages: r.category.test_images, timeMinutes: r.category.time_minutes, maxErrors: r.category.max_errors },
    topics: r.topics.map((t) => ({ id: t.id, parentId: t.parent_id, number: t.number, title: t.title, questions: t.questions })),
    attempts: r.attempts.map((a) => ({
      id: a.id,
      kind: a.kind,
      topicTitle: a.topic_title,
      startedAt: a.started_at,
      finishedAt: a.finished_at,
      questions: a.questions,
      errors: a.errors,
      passed: a.passed,
    })),
    weak: r.weak.map((w) => ({ topicId: w.topic_id, title: w.title, number: w.number, answered: w.answered, wrong: w.wrong })),
  };
}

export type AttemptItem = { id: string; position: number; text: string; answer: boolean | null; correct: boolean | null; explanation: string | null };
export type AttemptCard = { card: number; imageUrl: string | null; items: AttemptItem[] };
export type Attempt = {
  id: string;
  kind: "normal" | "topic";
  topicId: string | null;
  topicTitle: string | null;
  deadline: string | null;
  serverNow: string;
  questions: number;
  finishedAt: string | null;
  errors: number | null;
  passed: boolean | null;
  maxErrors: number | null;
  flagged: number[];
  cards: AttemptCard[];
};

type RawItem = { id: string; card: number; position: number; image_path: string | null; text: string; answer: boolean | null; correct: boolean | null; explanation: string | null };

export async function loadAttempt(schoolId: string, attemptId: string): Promise<Attempt | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("student_theory_attempt", { p_school: schoolId, p_attempt: attemptId });
  if (error || !data) return null;
  const r = data as {
    id: string; kind: "normal" | "topic"; topic_id: string | null; topic_title: string | null; deadline: string | null; now: string; questions: number;
    finished_at: string | null; errors: number | null; passed: boolean | null; max_errors: number | null; flagged: number[] | null; items: RawItem[];
  };
  // Funktionen har tjekket, at prøven er elevens; først nu laves links til billederne.
  const paths = [...new Set(r.items.map((i) => i.image_path).filter((p): p is string => !!p))];
  const urls = new Map<string, string>();
  if (paths.length) {
    const { data: signed } = await createAdminClient().storage.from("theory").createSignedUrls(paths, 3 * 3600);
    for (const s of signed ?? []) if (s.path && s.signedUrl) urls.set(s.path, s.signedUrl);
  }
  const cards: AttemptCard[] = [];
  for (const i of r.items) {
    let card = cards.find((c) => c.card === i.card);
    if (!card) {
      card = { card: i.card, imageUrl: i.image_path ? (urls.get(i.image_path) ?? null) : null, items: [] };
      cards.push(card);
    }
    card.items.push({ id: i.id, position: i.position, text: i.text, answer: i.answer, correct: i.correct, explanation: i.explanation });
  }
  return {
    id: r.id,
    kind: r.kind,
    topicId: r.topic_id,
    topicTitle: r.topic_title,
    deadline: r.deadline,
    serverNow: r.now,
    questions: r.questions,
    finishedAt: r.finished_at,
    errors: r.errors,
    passed: r.passed,
    maxErrors: r.max_errors,
    flagged: r.flagged ?? [],
    cards,
  };
}
