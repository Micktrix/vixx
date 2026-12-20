import "server-only";
import { createAdminClient } from "@/core/supabase/admin";
import { createClient } from "@/core/supabase/server";
import type { Attempt, AttemptCard } from "@/modules/teori/student-data";

// Lærerens teoriresultater (trin E12 d). Kun via staff_theory_results/_student/_attempt; måler kun eleverne.

// Dato i Danmark ("2026-12-20") for et tidsstempel.
export const dkDay = (ts: string) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Copenhagen" }).format(new Date(ts));

export type TheorySummary = {
  studentId: string;
  normal: number;
  normalPassed: number;
  other: number;
  lastAt: string;
  lastErrors: number | null;
  lastPassed: boolean | null;
  bestErrors: number | null;
  maxErrors: number | null;
};

export async function loadTheoryResults(schoolId: string): Promise<Map<string, TheorySummary>> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("staff_theory_results", { p_school: schoolId });
  const rows = (data ?? []) as {
    student_id: string; normal: number; normal_passed: number; other: number; last_at: string; last_errors: number | null;
    last_passed: boolean | null; best_errors: number | null; max_errors: number | null;
  }[];
  return new Map(
    rows.map((r) => [
      r.student_id,
      {
        studentId: r.student_id,
        normal: r.normal,
        normalPassed: r.normal_passed,
        other: r.other,
        lastAt: r.last_at,
        lastErrors: r.last_errors,
        lastPassed: r.last_passed,
        bestErrors: r.best_errors,
        maxErrors: r.max_errors,
      },
    ]),
  );
}

export type StaffAttemptRow = {
  id: string;
  kind: "normal" | "topic" | "class";
  topicTitle: string | null;
  finishedAt: string;
  questions: number;
  errors: number;
  passed: boolean | null;
};
export type WeakTopic = { topicId: string; label: string; answered: number; wrong: number };

export async function loadStudentTheoryResults(schoolId: string, studentId: string): Promise<{ attempts: StaffAttemptRow[]; weak: WeakTopic[] }> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("staff_theory_student", { p_school: schoolId, p_student: studentId });
  const r = (data ?? { attempts: [], weak: [] }) as {
    attempts: { id: string; kind: StaffAttemptRow["kind"]; topic_title: string | null; finished_at: string; questions: number; errors: number; passed: boolean | null }[];
    weak: { topic_id: string; title: string; number: string | null; answered: number; wrong: number }[];
  };
  return {
    attempts: r.attempts.map((a) => ({
      id: a.id,
      kind: a.kind,
      topicTitle: a.topic_title,
      finishedAt: a.finished_at,
      questions: a.questions,
      errors: a.errors,
      passed: a.passed,
    })),
    weak: r.weak.map((w) => ({ topicId: w.topic_id, label: w.number ? `${w.number} ${w.title}` : w.title, answered: w.answered, wrong: w.wrong })),
  };
}

// En afleveret prøve læs-kun i samme form som elevens gennemgang.
export async function loadStaffAttempt(schoolId: string, attemptId: string): Promise<(Attempt & { studentId: string }) | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("staff_theory_attempt", { p_school: schoolId, p_attempt: attemptId });
  if (error || !data) return null;
  const r = data as {
    id: string; student_id: string; kind: Attempt["kind"]; topic_id: string | null; topic_title: string | null; questions: number;
    finished_at: string; errors: number | null; passed: boolean | null; max_errors: number | null;
    items: { id: string; card: number; position: number; image_path: string | null; text: string; answer: boolean | null; correct: boolean; explanation: string | null }[];
  };
  const paths = [...new Set(r.items.map((i) => i.image_path).filter((p): p is string => !!p))];
  const urls = new Map<string, string>();
  if (paths.length) {
    const { data: signed } = await createAdminClient().storage.from("theory").createSignedUrls(paths, 3600);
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
    studentId: r.student_id,
    kind: r.kind,
    topicId: r.topic_id,
    topicTitle: r.topic_title,
    deadline: null,
    serverNow: r.finished_at,
    questions: r.questions,
    finishedAt: r.finished_at,
    errors: r.errors,
    passed: r.passed,
    maxErrors: r.max_errors,
    flagged: [],
    cards,
  };
}
