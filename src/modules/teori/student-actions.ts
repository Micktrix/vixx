"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionState } from "@/core/action-state";
import { requireRole } from "@/core/auth/session";
import { createClient } from "@/core/supabase/server";
import { STUDENT_TEORI } from "@/modules/teori/paths";

// Elevens handlinger i teorien. Al kontrol sker i student_theory*-funktionerne.

async function student() {
  const { membership } = await requireRole(["student"]);
  return { schoolId: membership.schoolId, supabase: await createClient() };
}

export async function startTheory(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { schoolId, supabase } = await student();
  const topic = String(formData.get("topicId") ?? "") || null;
  const { data, error } = await supabase.rpc("student_theory_start", { p_school: schoolId, p_topic: topic ?? undefined });
  if (error || !data) return { error: error?.code === "P0002" ? "Der er ingen spørgsmål her endnu." : "Prøven kunne ikke startes. Prøv igen." };
  redirect(`${STUDENT_TEORI}/${data}`);
}

export async function answerTheory(itemId: string, answer: boolean | null): Promise<{ error?: string }> {
  const { schoolId, supabase } = await student();
  const { error } = await supabase.rpc("student_theory_answer", { p_school: schoolId, p_item: itemId, p_answer: answer as boolean });
  if (error) return { error: error.code === "23514" ? "Prøven er afleveret." : "Svaret kunne ikke gemmes. Prøv igen." };
  return {};
}

export async function flagTheory(attemptId: string, card: number, flag: boolean): Promise<{ error?: string }> {
  const { schoolId, supabase } = await student();
  const { error } = await supabase.rpc("student_theory_flag", { p_school: schoolId, p_attempt: attemptId, p_card: card, p_flag: flag });
  if (error) return { error: error.code === "23514" ? "Prøven er afleveret." : "Markeringen kunne ikke gemmes. Prøv igen." };
  return {};
}

export async function finishTheory(attemptId: string): Promise<{ error?: string }> {
  const { schoolId, supabase } = await student();
  const { error } = await supabase.rpc("student_theory_finish", { p_school: schoolId, p_attempt: attemptId });
  if (error) return { error: "Prøven kunne ikke afleveres. Prøv igen." };
  revalidatePath(STUDENT_TEORI, "layout");
  return {};
}

export async function markLessonRead(lessonId: string): Promise<void> {
  const { schoolId, supabase } = await student();
  await supabase.rpc("student_theory_lesson_read", { p_school: schoolId, p_lesson: lessonId });
  revalidatePath(STUDENT_TEORI, "layout");
}
