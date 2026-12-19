"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/core/action-state";
import { AREA_ROLES, AREAS, MODULES } from "@/core/area-names";
import { requireRole } from "@/core/auth/session";
import { createClient } from "@/core/supabase/server";

// Admin slår moduler til/fra og vælger, hvilke roller der må bruge hvert område. Admin har altid begge.
export async function saveModules(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { membership } = await requireRole(["admin"]);
  const now = new Date().toISOString();
  const school_id = membership.schoolId;
  const supabase = await createClient();

  const modules = MODULES.map((module) => ({ school_id, module, enabled: formData.get(`module_${module}`) === "on", updated_at: now }));
  const access = AREA_ROLES.flatMap((role) =>
    AREAS.map((area) => ({ school_id, role, area, allowed: formData.get(`area_${role}_${area}`) === "on", updated_at: now })),
  );
  const [a, b] = await Promise.all([
    supabase.from("school_modules").upsert(modules),
    supabase.from("area_access").upsert(access),
  ]);
  if (a.error || b.error) return { error: "Det kunne ikke gemmes. Prøv igen." };
  revalidatePath("/", "layout");
  return { message: "Gemt." };
}
