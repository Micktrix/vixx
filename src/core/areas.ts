import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { requireRole, type Membership } from "@/core/auth/session";
import { createClient } from "@/core/supabase/server";
import { AREA_HOME, type Area, type ModuleName } from "@/core/area-names";

export * from "@/core/area-names";

// Arbejdsområder og moduler (Prompt A, 19. dec. 2026). Computerens app er delt i to områder med hver sin menu:
// Drift (planlægning, tid, løn) og Undervisning (vidensbank, quiz, kurser). Modulerne i Undervisning kan slås
// til/fra pr. skole (school_modules), og admin styrer, hvilke roller der må bruge hvert område (area_access).
// Databasen har samme regler (public.area_allowed, public.module_enabled).

export type Access = {
  areas: Record<Area, boolean>;
  modules: Record<ModuleName, boolean>;
  lastArea: Area;
};

// Brugerens adgang på skolen. Køres højst én gang pr. forespørgsel.
export const loadAccess = cache(async (schoolId: string, userId: string): Promise<Access> => {
  const supabase = await createClient();
  const [drift, undervisning, { data: modules }, { data: pref }] = await Promise.all([
    supabase.rpc("area_allowed", { p_school: schoolId, p_area: "drift" }),
    supabase.rpc("area_allowed", { p_school: schoolId, p_area: "undervisning" }),
    supabase.from("school_modules").select("module, enabled").eq("school_id", schoolId),
    supabase.from("member_preferences").select("last_area").eq("school_id", schoolId).eq("user_id", userId).maybeSingle(),
  ]);
  const off = new Set((modules ?? []).filter((m) => !m.enabled).map((m) => m.module));
  return {
    areas: { drift: drift.data !== false, undervisning: undervisning.data !== false },
    modules: { vidensbank: !off.has("vidensbank"), quiz: !off.has("quiz"), kurser: !off.has("kurser") },
    lastArea: pref?.last_area === "undervisning" ? "undervisning" : "drift",
  };
});

// Til layouts: kræver personale med adgang til området, og husker området som det sidst brugte.
export async function requireArea(area: Area) {
  const { user, membership } = await requireRole(["admin", "office"]);
  const access = await loadAccess(membership.schoolId, user.id);
  if (!access.areas[area]) {
    const other: Area = area === "drift" ? "undervisning" : "drift";
    redirect(access.areas[other] ? AREA_HOME[other] : membership.teaches ? "/laerer" : "/ingen-skole");
  }
  if (access.lastArea !== area) {
    const supabase = await createClient();
    await supabase
      .from("member_preferences")
      .upsert({ school_id: membership.schoolId, user_id: user.id, last_area: area, updated_at: new Date().toISOString() });
  }
  return { user, membership, access };
}

// Til sider i et modul (også lærerens telefon): modulet skal være slået til, og man skal have Undervisning.
export async function requireModule(module: ModuleName) {
  const { user, membership } = await requireRole(["admin", "office"]);
  const access = await loadAccess(membership.schoolId, user.id);
  if (!access.areas.undervisning || !access.modules[module]) notFound();
  return { user, membership, access };
}

// Hvor kontoret lander efter login: det område, man sidst brugte, hvis man stadig har adgang.
export async function officeHome(membership: Membership, userId: string): Promise<string> {
  const access = await loadAccess(membership.schoolId, userId);
  if (access.areas[access.lastArea]) return AREA_HOME[access.lastArea];
  return access.areas.drift ? AREA_HOME.drift : AREA_HOME.undervisning;
}
