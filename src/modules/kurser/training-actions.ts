"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionState } from "@/core/action-state";
import { authFieldsForPhone, firstPassword } from "@/core/auth/login-identity";
import { requireRole } from "@/core/auth/session";
import { parseDateInput } from "@/core/dates";
import { normalizePhone } from "@/core/phone";
import { createAdminClient } from "@/core/supabase/admin";
import { createClient } from "@/core/supabase/server";
import { BASE } from "@/modules/kurser/paths";
import { parseParticipantLines } from "@/modules/kurser/progress";

// Undervisning → Kurser: kapitler, skabeloner, forløb og deltagere. Databasen afgør adgangen (RLS og
// training_*-funktionerne); her kommer kun venlige fejlbeskeder.

const text = (formData: FormData, key: string) => String(formData.get(key) ?? "").trim();
const num = (formData: FormData, key: string) => {
  const v = text(formData, key);
  return v === "" ? null : Number(v);
};

async function staff() {
  const { user, membership } = await requireRole(["admin", "office"]);
  return { user, membership, schoolId: membership.schoolId, supabase: await createClient() };
}

function refresh() {
  revalidatePath(BASE, "layout");
}

function dbError(error: { code?: string; message: string } | null, fallback: string): ActionState {
  if (!error) return undefined;
  if (error.code === "23514") return { error: error.message };
  if (error.code === "23505") return { error: "Det findes allerede." };
  if (error.code === "23503") return { error: "Det bruges et andet sted og kan ikke slettes." };
  if (error.code === "42501") return { error: error.message.startsWith("Kun") ? error.message : "Du har ikke adgang til at ændre dette." };
  return { error: fallback };
}

// ---------------------------------------------------------------------------
// Kapitler
// ---------------------------------------------------------------------------
export async function createChapter(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { schoolId, supabase } = await staff();
  const title = text(formData, "title");
  if (!title) return { error: "Skriv kapitlets titel." };
  const { data, error } = await supabase
    .from("training_chapters")
    .insert({ school_id: schoolId, title, category_id: text(formData, "categoryId") || null })
    .select("id")
    .single();
  const failed = dbError(error, "Kapitlet kunne ikke oprettes. Prøv igen.");
  if (failed) return failed;
  refresh();
  redirect(`${BASE}/kapitler/${data!.id}`);
}

export async function updateChapter(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await staff();
  const title = text(formData, "title");
  if (!title) return { error: "Skriv kapitlets titel." };
  const { error } = await supabase
    .from("training_chapters")
    .update({ title, category_id: text(formData, "categoryId") || null })
    .eq("id", text(formData, "id"));
  const failed = dbError(error, "Kapitlet kunne ikke gemmes. Prøv igen.");
  if (failed) return failed;
  refresh();
  return { message: "Kapitlet er gemt." };
}

export async function deleteChapter(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await staff();
  const id = text(formData, "id");
  const { data: pages } = await supabase.from("training_chapter_pages").select("image_path").eq("chapter_id", id);
  const { error } = await supabase.from("training_chapters").delete().eq("id", id);
  if (error?.code === "23503") return { error: "Kapitlet bruges i et kursus og kan ikke slettes." };
  const failed = dbError(error, "Kapitlet kunne ikke slettes.");
  if (failed) return failed;
  const paths = (pages ?? []).map((p) => p.image_path).filter(Boolean) as string[];
  if (paths.length) await createAdminClient().storage.from("materials").remove(paths);
  refresh();
  redirect(`${BASE}/kapitler`);
}

export async function savePage(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { schoolId, supabase } = await staff();
  const id = text(formData, "id") || null;
  const chapterId = text(formData, "chapterId");
  const heading = text(formData, "heading");
  const body = String(formData.get("body") ?? "").replace(/\r\n/g, "\n").trim();
  if (!heading) return { error: "Skriv en overskrift." };
  if (body.length > 5000) return { error: "Teksten er for lang (højst 5.000 tegn). Del den på flere sider." };
  const values = { heading, body, image_path: text(formData, "imagePath") || null };
  const { error } = id
    ? await supabase.from("training_chapter_pages").update(values).eq("id", id).eq("chapter_id", chapterId)
    : await supabase
        .from("training_chapter_pages")
        .insert({ ...values, school_id: schoolId, chapter_id: chapterId, position: num(formData, "position") ?? 0 });
  const failed = dbError(error, "Siden kunne ikke gemmes. Prøv igen.");
  if (failed) return failed;
  refresh();
  return { message: "Siden er gemt." };
}

export async function deletePage(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await staff();
  const { data, error } = await supabase.from("training_chapter_pages").delete().eq("id", text(formData, "id")).select("image_path");
  const failed = dbError(error, "Siden kunne ikke slettes.");
  if (failed) return failed;
  const path = data?.[0]?.image_path;
  if (path) await createAdminClient().storage.from("materials").remove([path]);
  refresh();
  return undefined;
}

// Flyt en side eller et punkt op/ned: byt plads med naboen.
async function swap(table: "training_chapter_pages" | "training_template_items", id: string, parentKey: string, dir: "up" | "down") {
  const supabase = await createClient();
  const { data: row } = await supabase.from(table).select(`id, position, ${parentKey}`).eq("id", id).maybeSingle();
  if (!row) return;
  const parent = (row as unknown as Record<string, string>)[parentKey];
  const { data: rows } = await supabase.from(table).select("id, position, created_at").eq(parentKey, parent).order("position").order("created_at");
  const list = rows ?? [];
  const i = list.findIndex((r) => r.id === id);
  const j = dir === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  await Promise.all(list.map((r, n) => supabase.from(table).update({ position: n + 1 }).eq("id", r.id)));
}

export async function movePage(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await staff();
  await swap("training_chapter_pages", text(formData, "id"), "chapter_id", text(formData, "dir") === "up" ? "up" : "down");
  refresh();
  return undefined;
}

// Et link til at lægge et billede op til en side (højst 5 MB, kun billeder).
export async function prepareChapterImage(input: { chapterId: string; fileName: string; size: number; mimeType: string }): Promise<
  { error: string } | { path: string; signedUrl: string }
> {
  const { schoolId, supabase } = await staff();
  if (!input.mimeType.startsWith("image/")) return { error: "Vælg et billede (fx JPG eller PNG)." };
  if (input.size > 5 * 1024 * 1024) return { error: "Billedet er for stort. Højst 5 MB." };
  const { data: chapter } = await supabase.from("training_chapters").select("id").eq("id", input.chapterId).maybeSingle();
  if (!chapter) return { error: "Kapitlet findes ikke." };
  const safe = input.fileName.normalize("NFKD").replace(/[^\w.\-]+/g, "_").slice(-80) || "billede";
  const path = `${schoolId}/kapitler/${input.chapterId}/${randomUUID()}-${safe}`;
  const { data, error } = await createAdminClient().storage.from("materials").createSignedUploadUrl(path);
  if (error || !data) return { error: "Billedet kunne ikke lægges op. Prøv igen." };
  return { path, signedUrl: data.signedUrl };
}

// ---------------------------------------------------------------------------
// Skabeloner
// ---------------------------------------------------------------------------
type TemplateValues = { name: string; days: number; category_id: string | null; description: string | null };
function readTemplate(formData: FormData): TemplateValues | { error: string } {
  const name = text(formData, "name");
  const days = num(formData, "days") ?? 3;
  if (!name) return { error: "Skriv skabelonens navn." };
  if (!Number.isInteger(days) || days < 1 || days > 30) return { error: "Varigheden skal være 1–30 dage." };
  return { name, days, category_id: text(formData, "categoryId") || null, description: text(formData, "description") || null };
}

export async function createTemplate(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { schoolId, supabase } = await staff();
  const values = readTemplate(formData);
  if ("error" in values) return { error: values.error };
  const { data, error } = await supabase.from("training_templates").insert({ ...values, school_id: schoolId }).select("id").single();
  const failed = dbError(error, "Skabelonen kunne ikke oprettes. Prøv igen.");
  if (failed) return failed;
  refresh();
  redirect(`${BASE}/skabeloner/${data!.id}`);
}

export async function updateTemplate(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await staff();
  const values = readTemplate(formData);
  if ("error" in values) return { error: values.error };
  const { error } = await supabase
    .from("training_templates")
    .update({ ...values, active: formData.get("active") === "on" })
    .eq("id", text(formData, "id"));
  const failed = dbError(error, "Skabelonen kunne ikke gemmes. Prøv igen.");
  if (failed) return failed;
  refresh();
  return { message: "Skabelonen er gemt." };
}

export async function deleteTemplate(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await staff();
  const { error } = await supabase.from("training_templates").delete().eq("id", text(formData, "id"));
  if (error?.code === "23503") return { error: "Skabelonen er brugt til et forløb. Slå den fra i stedet." };
  const failed = dbError(error, "Skabelonen kunne ikke slettes.");
  if (failed) return failed;
  refresh();
  redirect(`${BASE}/skabeloner`);
}

export async function addTemplateItem(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { schoolId, supabase } = await staff();
  const templateId = text(formData, "templateId");
  const kind = text(formData, "kind");
  const refId = text(formData, "refId");
  if (!refId) return { error: "Vælg noget at tilføje." };
  const { data: last } = await supabase
    .from("training_template_items")
    .select("position")
    .eq("template_id", templateId)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { error } = await supabase.from("training_template_items").insert({
    school_id: schoolId,
    template_id: templateId,
    kind,
    chapter_id: kind === "chapter" ? refId : null,
    material_id: kind === "document" ? refId : null,
    quiz_id: kind === "practice" ? refId : null,
    position: (last?.position ?? 0) + 1,
    day: num(formData, "day"),
  });
  const failed = dbError(error, "Indholdet kunne ikke tilføjes. Prøv igen.");
  if (failed) return failed;
  refresh();
  return undefined;
}

// "+ Ny øveprøve": opretter en delt quiz, lægger den i skabelonen og åbner quizzens editor.
export async function createPracticeQuiz(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { schoolId, supabase } = await staff();
  const templateId = text(formData, "templateId");
  const title = text(formData, "title");
  if (!title) return { error: "Skriv øveprøvens titel, fx Evaluerende prøve 1." };
  const { data: quiz, error } = await supabase.from("quizzes").insert({ school_id: schoolId, title, shared: true }).select("id").single();
  const failed = dbError(error, "Øveprøven kunne ikke oprettes. Prøv igen.");
  if (failed) return failed;
  const item = new FormData();
  item.set("templateId", templateId);
  item.set("kind", "practice");
  item.set("refId", quiz!.id);
  item.set("day", text(formData, "day"));
  const added = await addTemplateItem(undefined, item);
  if (added) return added;
  redirect(`/undervisning/quiz/${quiz!.id}`);
}

export async function updateTemplateItem(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await staff();
  const { error } = await supabase
    .from("training_template_items")
    .update({ day: num(formData, "day"), locked: formData.get("locked") === "on" })
    .eq("id", text(formData, "id"));
  const failed = dbError(error, "Ændringen kunne ikke gemmes.");
  if (failed) return failed;
  refresh();
  return { message: "Gemt." };
}

export async function moveTemplateItem(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await staff();
  await swap("training_template_items", text(formData, "id"), "template_id", text(formData, "dir") === "up" ? "up" : "down");
  refresh();
  return undefined;
}

export async function removeTemplateItem(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await staff();
  const { error } = await supabase.from("training_template_items").delete().eq("id", text(formData, "id"));
  const failed = dbError(error, "Indholdet kunne ikke fjernes.");
  if (failed) return failed;
  refresh();
  return undefined;
}

// ---------------------------------------------------------------------------
// Forløb
// ---------------------------------------------------------------------------
export async function createRun(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { schoolId, supabase } = await staff();
  const templateId = text(formData, "templateId");
  const name = text(formData, "name");
  const startsOn = parseDateInput(text(formData, "startsOn"));
  const endsOn = parseDateInput(text(formData, "endsOn"));
  if (!templateId) return { error: "Vælg en skabelon." };
  if (!name) return { error: "Skriv forløbets navn, fx Taxi uge 10." };
  if (!startsOn || !endsOn) return { error: "Vælg start- og slutdato." };
  if (endsOn < startsOn) return { error: "Slutdatoen kan ikke ligge før startdatoen." };
  const { data, error } = await supabase
    .from("training_runs")
    .insert({ school_id: schoolId, template_id: templateId, name, starts_on: startsOn, ends_on: endsOn })
    .select("id")
    .single();
  const failed = dbError(error, "Forløbet kunne ikke oprettes. Prøv igen.");
  if (failed) return failed;
  refresh();
  redirect(`${BASE}/forloeb/${data!.id}?fane=deltagere`);
}

export async function updateRun(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await staff();
  const name = text(formData, "name");
  const startsOn = parseDateInput(text(formData, "startsOn"));
  const endsOn = parseDateInput(text(formData, "endsOn"));
  if (!name) return { error: "Skriv forløbets navn." };
  if (!startsOn || !endsOn || endsOn < startsOn) return { error: "Datoerne er ikke gyldige." };
  const { error } = await supabase.from("training_runs").update({ name, starts_on: startsOn, ends_on: endsOn }).eq("id", text(formData, "id"));
  const failed = dbError(error, "Forløbet kunne ikke gemmes. Prøv igen.");
  if (failed) return failed;
  refresh();
  return { message: "Forløbet er gemt." };
}

export async function deleteRun(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await staff();
  const { data, error } = await supabase.from("training_runs").delete().eq("id", text(formData, "id")).select("id");
  const failed = dbError(error, "Forløbet kunne ikke slettes.");
  if (failed) return failed;
  if (!data?.length) return { error: "Forløbet har resultater og kan ikke slettes. Meld det færdigt i stedet." };
  refresh();
  redirect(BASE);
}

export async function unlockItem(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await staff();
  const { error } = await supabase.rpc("training_unlock", { p_item: text(formData, "id"), p_open: text(formData, "open") === "1" });
  const failed = dbError(error, "Det kunne ikke ændres. Prøv igen.");
  if (failed) return failed;
  refresh();
  return undefined;
}

export async function finishRun(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await staff();
  const { error } = await supabase.rpc("training_finish", { p_run: text(formData, "id") });
  const failed = dbError(error, "Kurset kunne ikke meldes færdigt. Prøv igen.");
  if (failed) return failed;
  refresh();
  return { message: "Kurset er meldt færdigt og vises ikke længere for eleverne." };
}

export async function reopenRun(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await staff();
  const { error } = await supabase.rpc("training_reopen", { p_run: text(formData, "id") });
  const failed = dbError(error, "Færdigmeldingen kunne ikke fortrydes.");
  if (failed) return failed;
  refresh();
  return { message: "Færdigmeldingen er fortrudt. Eleverne kan se kurset igen." };
}

// ---------------------------------------------------------------------------
// Deltagere og kursister
// ---------------------------------------------------------------------------
type Created = { name: string; status: "created" | "existing" | "added" | "already" | "failed"; phone?: string };

// Finder eller opretter en elev ud fra telefonnummeret. Nye kursister får intet kørekortforløb.
async function ensureStudent(schoolId: string, fullName: string, phone: string): Promise<{ studentId: string; status: Created["status"]; name: string } | null> {
  const admin = createAdminClient();
  const supabase = await createClient();
  const { data: profile } = await admin.from("profiles").select("id, full_name").eq("phone", phone).maybeSingle();
  if (profile) {
    const { data: student } = await supabase.from("students").select("id").eq("school_id", schoolId).eq("user_id", profile.id).maybeSingle();
    if (student) return { studentId: student.id, status: "existing", name: profile.full_name };
    const { data: created } = await supabase.from("students").insert({ school_id: schoolId, user_id: profile.id }).select("id").single();
    return created ? { studentId: created.id, status: "existing", name: profile.full_name } : null;
  }
  const { data, error } = await admin.auth.admin.createUser({ ...authFieldsForPhone(phone), password: firstPassword(phone) });
  if (error || !data.user) return null;
  const userId = data.user.id;
  const { error: profileError } = await admin.from("profiles").insert({ id: userId, full_name: fullName, phone, must_change_password: true });
  if (profileError) {
    await admin.auth.admin.deleteUser(userId);
    return null;
  }
  // Som den indloggede bruger, så RLS og ændringsloggen gælder.
  const { data: student } = await supabase.from("students").insert({ school_id: schoolId, user_id: userId }).select("id").single();
  if (!student) {
    await admin.auth.admin.deleteUser(userId);
    return null;
  }
  return { studentId: student.id, status: "created", name: fullName };
}

async function addToRun(schoolId: string, runId: string, studentId: string): Promise<"added" | "already" | "failed"> {
  const supabase = await createClient();
  const { error } = await supabase.from("training_participants").insert({ school_id: schoolId, run_id: runId, student_id: studentId });
  if (!error) return "added";
  return error.code === "23505" ? "already" : "failed";
}

function summary(results: Created[]): string {
  const count = (s: Created["status"]) => results.filter((r) => r.status === s).length;
  const parts = [
    count("created") && `${count("created")} oprettet`,
    count("existing") && `${count("existing")} fandtes allerede i Vixx`,
    count("already") && `${count("already")} var allerede på forløbet`,
    count("failed") && `${count("failed")} kunne ikke oprettes`,
  ].filter(Boolean);
  return parts.join(", ") + ".";
}

// Hurtig oprettelse: én linje pr. elev ("Navn, telefon"). Eleverne sættes på forløbet.
export async function addParticipants(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { schoolId } = await staff();
  const runIds = formData.getAll("runId").map(String).filter(Boolean);
  const { rows, errors } = parseParticipantLines(String(formData.get("lines") ?? ""));
  if (errors.length) return { error: errors.join(" ") };
  if (!rows.length) return { error: "Skriv mindst én elev: navn og telefon." };
  const bad = rows.filter((r) => !normalizePhone(r.phone));
  if (bad.length) return { error: `Telefonnummeret er ikke gyldigt for ${bad.map((b) => b.name).join(", ")}.` };

  const results: Created[] = [];
  for (const row of rows) {
    const phone = normalizePhone(row.phone)!;
    const student = await ensureStudent(schoolId, row.name, phone);
    if (!student) {
      results.push({ name: row.name, status: "failed" });
      continue;
    }
    let status: Created["status"] = student.status;
    for (const runId of runIds) {
      const added = await addToRun(schoolId, runId, student.studentId);
      if (added === "already" && student.status === "existing") status = "already";
      if (added === "failed") status = "failed";
    }
    results.push({ name: student.name, status });
  }
  refresh();
  const created = results.some((r) => r.status === "created");
  return {
    message: `${summary(results)}${created ? " Nye elever logger ind med telefonnummeret som både brugernavn og første kode." : ""}`,
  };
}

// Sæt en elev, der allerede er i Vixx, på et forløb.
export async function addExistingParticipant(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { schoolId } = await staff();
  const studentId = text(formData, "studentId");
  if (!studentId) return { error: "Vælg en elev." };
  const added = await addToRun(schoolId, text(formData, "runId"), studentId);
  if (added === "already") return { error: "Eleven er allerede på forløbet." };
  if (added === "failed") return { error: "Eleven kunne ikke tilføjes. Prøv igen." };
  refresh();
  return { message: "Eleven er tilføjet." };
}

export async function removeParticipant(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await staff();
  const { error } = await supabase.from("training_participants").delete().eq("id", text(formData, "id"));
  const failed = dbError(error, "Eleven kunne ikke fjernes.");
  if (failed) return failed;
  refresh();
  return undefined;
}

// Kursister: sæt flueben ved de forløb, eleven skal være på (og fjern dem, der ikke er sat).
export async function saveTraineeRuns(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { schoolId, supabase } = await staff();
  const studentId = text(formData, "studentId");
  const shown = formData.getAll("shownRun").map(String);
  const chosen = new Set(formData.getAll("runId").map(String));
  const { data: current } = await supabase.from("training_participants").select("id, run_id").eq("student_id", studentId);
  const have = new Map((current ?? []).map((c) => [c.run_id, c.id]));
  for (const runId of shown) {
    if (chosen.has(runId) && !have.has(runId)) await addToRun(schoolId, runId, studentId);
    if (!chosen.has(runId) && have.has(runId)) await supabase.from("training_participants").delete().eq("id", have.get(runId)!);
  }
  refresh();
  return { message: "Forløbene er gemt." };
}
