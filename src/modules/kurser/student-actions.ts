"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/core/auth/session";
import { createClient } from "@/core/supabase/server";
import { signImages } from "@/modules/kurser/student-data";

// Elevens selvtest og kapitler. Databasen kontrollerer deltager, lås og færdigmelding (student_*-funktionerne);
// det rigtige svar kommer først med afleveringen.

export type PracticeQuestion = {
  id: string;
  text: string;
  answers: string[];
  imageUrl: string | null;
  answerImages: (string | null)[];
};
export type ReviewQuestion = PracticeQuestion & {
  correct: number;
  myChoice: number | null;
};

type RawQuestion = {
  id: string;
  text: string;
  answers: string[];
  image_path: string | null;
  answer_images: string[] | null;
};

async function withImages(questions: RawQuestion[]) {
  const urls = await signImages(questions.flatMap((q) => [q.image_path, ...(q.answer_images ?? [])]));
  const url = (p: string | null | undefined) => (p ? (urls.get(p) ?? null) : null);
  return questions.map((q) => ({
    id: q.id,
    text: q.text,
    answers: q.answers,
    imageUrl: url(q.image_path),
    answerImages: q.answers.map((_, i) => url(q.answer_images?.[i])),
  }));
}

function friendly(error: { code?: string; message: string }) {
  return ["42501", "23514"].includes(error.code ?? "") ? error.message : "Det lykkedes ikke. Prøv igen.";
}

export async function startPractice(runId: string, testId: string): Promise<{ error: string } | { attemptId: string; questions: PracticeQuestion[] }> {
  await requireRole(["student"]);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("student_practice_start", { p_run: runId, p_test: testId });
  if (error || !data) return { error: error ? friendly(error) : "Øveprøven kunne ikke startes." };
  const started = data as { attempt_id: string; questions: RawQuestion[] };
  return {
    attemptId: started.attempt_id,
    questions: await withImages(started.questions),
  };
}

export async function finishPractice(
  attemptId: string,
  answers: Record<string, number>,
): Promise<{ error: string } | { score: number; maxScore: number; review: ReviewQuestion[] }> {
  await requireRole(["student"]);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("student_practice_finish", {
    p_attempt: attemptId,
    p_answers: answers,
  });
  if (error || !data)
    return {
      error: error ? friendly(error) : "Øveprøven kunne ikke afleveres.",
    };
  const result = data as {
    score: number;
    max_score: number;
    review: (RawQuestion & { correct: number; my_choice: number | null })[];
  };
  const pictured = await withImages(result.review);
  revalidatePath("/elev/kurser", "layout");
  return {
    score: result.score,
    maxScore: result.max_score,
    review: pictured.map((q, i) => ({
      ...q,
      correct: result.review[i].correct,
      myChoice: result.review[i].my_choice,
    })),
  };
}

// Eleven har nået sidste side af kapitlet.
export async function markChapterRead(runId: string, chapterId: string): Promise<void> {
  await requireRole(["student"]);
  const supabase = await createClient();
  await supabase.rpc("student_training_chapter_read", { p_run: runId, p_chapter: chapterId });
  revalidatePath("/elev/kurser", "layout");
}
