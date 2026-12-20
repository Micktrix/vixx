"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/core/action-state";
import { requireRole } from "@/core/auth/session";
import { createClient } from "@/core/supabase/server";
import { CATEGORY_CODES } from "@/modules/teori/topics";

// Kontoret giver en elev uden C-, C/E- eller D-forløb en teorikategori (trin E12 e). RLS: personalet retter elever.
export async function setStudentTheoryCategory(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { membership } = await requireRole(["admin", "office"]);
  const studentId = String(formData.get("studentId") ?? "");
  const raw = String(formData.get("category") ?? "");
  const category = (CATEGORY_CODES as readonly string[]).includes(raw) ? raw : null;
  const supabase = await createClient();
  const { error } = await supabase
    .from("students")
    .update({ theory_category: category })
    .eq("id", studentId)
    .eq("school_id", membership.schoolId);
  if (error) return { error: "Det kunne ikke gemmes. Prøv igen." };
  revalidatePath(`/kontor/elever/${studentId}`);
  return { message: category ? "Eleven har nu adgang til teori." : "Eleven har ikke længere adgang til teori." };
}
