"use server";

import { redirect } from "next/navigation";
import type { ActionState } from "@/core/action-state";
import { requireArea } from "@/core/areas";
import { requireRole } from "@/core/auth/session";
import { createClient } from "@/core/supabase/server";
import { classSessionHref, STAFF_TEORI, STUDENT_TEORI } from "@/modules/teori/paths";

// Klasseprøve i klassen (trin E12 c2). Al kontrol sker i staff_theory_class_*/student_theory_class_join.

export async function startClassSession(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { membership } = await requireArea("undervisning");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("staff_theory_class_start", { p_school: membership.schoolId, p_test: String(formData.get("testId") ?? "") });
  if (error || !data) return { error: "Prøven kunne ikke startes. Prøv igen." };
  redirect(classSessionHref(data as string));
}

export async function setClassSessionStatus(sessionId: string, status: "review" | "closed"): Promise<{ error?: string }> {
  const { membership } = await requireRole(["admin", "office"]);
  const supabase = await createClient();
  const { error } = await supabase.rpc("staff_theory_class_status", { p_school: membership.schoolId, p_session: sessionId, p_status: status });
  if (error) return { error: "Det lykkedes ikke. Prøv igen." };
  if (status === "closed") redirect(STAFF_TEORI);
  return {};
}

export async function joinClassSession(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { membership } = await requireRole(["student"]);
  const supabase = await createClient();
  const code = String(formData.get("code") ?? "").replace(/\s/g, "");
  if (!/^[0-9]{6}$/.test(code)) return { error: "Koden er 6 cifre." };
  const { data, error } = await supabase.rpc("student_theory_class_join", { p_school: membership.schoolId, p_code: code });
  if (error || !data) {
    if (error?.code === "23514") return { error: "Klassen er gået i gang med gennemgangen. Du kan ikke nå at være med." };
    if (error?.code === "P0002") return { error: "Koden passer ikke. Se koden på storskærmen." };
    return { error: "Du kunne ikke komme ind i prøven. Prøv igen." };
  }
  redirect(`${STUDENT_TEORI}/${data}`);
}
