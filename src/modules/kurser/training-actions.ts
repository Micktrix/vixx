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
import { parseYouTubeId } from "@/modules/kurser/youtube";
import { BASE, KURSISTER } from "@/modules/kurser/paths";

// Undervisning → Kurser: kategorier, kapitler, øveprøver, hold og deltagere. Databasen afgør adgangen (RLS og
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
  revalidatePath(KURSISTER);
}

function dbError(error: { code?: string; message: string } | null, fallback: string): ActionState {
  if (!error) return undefined;
  if (error.code === "23514") return { error: error.message };
  if (error.code === "23505") return { error: "Det findes allerede." };
  if (error.code === "23503") return { error: "Det bruges et andet sted og kan ikke slettes." };
  if (error.code === "42501") return { error: error.message.startsWith("Kun") ? error.message : "Du har ikke adgang til at ændre dette." };
  return { error: fallback };
}

const removeFiles = async (paths: (string | null | undefined)[]) => {
  const list = paths.filter((p): p is string => !!p);
  if (list.length) await createAdminClient().storage.from("materials").remove(list);
};

// ---------------------------------------------------------------------------
// Kategorier (kun admin; databasen håndhæver det)
// ---------------------------------------------------------------------------
export async function createCategory(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { schoolId, supabase } = await staff();
  const name = text(formData, "name");
  if (!name) return { error: "Skriv kategoriens navn, fx Kran." };
  const { data: last } = await supabase.from("categories").select("sort_order").eq("school_id", schoolId).order("sort_order", { ascending: false }).limit(1);
  const { data, error } = await supabase
    .from("categories")
    .insert({ school_id: schoolId, name, sort_order: (last?.[0]?.sort_order ?? 0) + 1 })
    .select("id")
    .single();
  const failed = dbError(error, "Kategorien kunne ikke oprettes. Prøv igen.");
  if (failed) return failed;
  refresh();
  redirect(`${BASE}/${data!.id}?fane=indhold`);
}

export async function updateCategory(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await staff();
  const name = text(formData, "name");
  if (!name) return { error: "Skriv kategoriens navn." };
  const id = text(formData, "id");
  const imagePath = text(formData, "imagePath") || null;
  const { data: before } = await supabase.from("categories").select("image_path").eq("id", id).maybeSingle();
  const { error } = await supabase.from("categories").update({ name, image_path: imagePath }).eq("id", id);
  const failed = dbError(error, "Kategorien kunne ikke gemmes. Prøv igen.");
  if (failed) return failed;
  if (before?.image_path && before.image_path !== imagePath) await removeFiles([before.image_path]);
  refresh();
  return { message: "Kategorien er gemt." };
}

export async function setCategoryActive(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await staff();
  const { error } = await supabase.from("categories").update({ active: text(formData, "active") === "1" }).eq("id", text(formData, "id"));
  const failed = dbError(error, "Kategorien kunne ikke ændres.");
  if (failed) return failed;
  refresh();
  redirect(BASE);
}

export async function deleteCategory(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await staff();
  const id = text(formData, "id");
  const { data, error } = await supabase.from("categories").delete().eq("id", id).select("image_path");
  if (error?.code === "23503") return { error: "Kategorien har hold og kan ikke slettes. Skjul den i stedet." };
  const failed = dbError(error, "Kategorien kunne ikke slettes.");
  if (failed) return failed;
  await removeFiles([data?.[0]?.image_path]);
  refresh();
  redirect(BASE);
}

// Et link til at lægge et billede op i kurset (flisen, en side eller et spørgsmål). Højst 5 MB, kun billeder.
export async function prepareCourseImage(input: { categoryId: string; fileName: string; size: number; mimeType: string }): Promise<
  { error: string } | { path: string; signedUrl: string }
> {
  const { schoolId, supabase } = await staff();
  if (!input.mimeType.startsWith("image/")) return { error: "Vælg et billede (fx JPG eller PNG)." };
  if (input.size > 5 * 1024 * 1024) return { error: "Billedet er for stort. Højst 5 MB." };
  const { data: category } = await supabase.from("categories").select("id").eq("id", input.categoryId).maybeSingle();
  if (!category) return { error: "Kurset findes ikke." };
  const safe = input.fileName.normalize("NFKD").replace(/[^\w.\-]+/g, "_").slice(-80) || "billede";
  const path = `${schoolId}/kurser/${input.categoryId}/${randomUUID()}-${safe}`;
  const { data, error } = await createAdminClient().storage.from("materials").createSignedUploadUrl(path);
  if (error || !data) return { error: "Billedet kunne ikke lægges op. Prøv igen." };
  return { path, signedUrl: data.signedUrl };
}

// ---------------------------------------------------------------------------
// Kapitler og sider
// ---------------------------------------------------------------------------
const contentHref = (categoryId: string, key: "kapitel" | "proeve", id: string) => `${BASE}/${categoryId}?fane=indhold&${key}=${id}`;

async function nextPosition(table: "training_chapters" | "training_tests", categoryId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from(table).select("position").eq("category_id", categoryId).order("position", { ascending: false }).limit(1);
  return (data?.[0]?.position ?? 0) + 1;
}

export async function createChapter(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { schoolId, supabase } = await staff();
  const categoryId = text(formData, "categoryId");
  const title = text(formData, "title");
  if (!title) return { error: "Skriv kapitlets titel, fx Lastsikring." };
  const { data, error } = await supabase
    .from("training_chapters")
    .insert({ school_id: schoolId, category_id: categoryId, title, position: await nextPosition("training_chapters", categoryId) })
    .select("id")
    .single();
  const failed = dbError(error, "Kapitlet kunne ikke oprettes. Prøv igen.");
  if (failed) return failed;
  refresh();
  redirect(contentHref(categoryId, "kapitel", data!.id));
}

export async function renameChapter(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await staff();
  const title = text(formData, "title");
  if (!title) return { error: "Skriv kapitlets titel." };
  const { error } = await supabase.from("training_chapters").update({ title }).eq("id", text(formData, "id"));
  const failed = dbError(error, "Kapitlet kunne ikke gemmes. Prøv igen.");
  if (failed) return failed;
  refresh();
  return { message: "Gemt." };
}

export async function deleteChapter(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await staff();
  const id = text(formData, "id");
  const { data: pages } = await supabase.from("training_chapter_pages").select("image_path").eq("chapter_id", id);
  const { data, error } = await supabase.from("training_chapters").delete().eq("id", id).select("category_id");
  const failed = dbError(error, "Kapitlet kunne ikke slettes.");
  if (failed) return failed;
  await removeFiles((pages ?? []).map((p) => p.image_path));
  refresh();
  redirect(`${BASE}/${data?.[0]?.category_id ?? ""}?fane=indhold`);
}

export async function savePage(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { schoolId, supabase } = await staff();
  const id = text(formData, "id") || null;
  const chapterId = text(formData, "chapterId");
  const heading = text(formData, "heading");
  const body = String(formData.get("body") ?? "").replace(/\r\n/g, "\n").trim();
  if (!heading) return { error: "Skriv en overskrift." };
  if (body.length > 5000) return { error: "Teksten er for lang (højst 5.000 tegn). Del den på flere sider." };
  const imagePath = text(formData, "imagePath") || null;
  const video = parseYouTubeId(text(formData, "video"));
  if (video === "invalid") return { error: "Videoen skal være et link til YouTube, fx https://www.youtube.com/watch?v=… eller https://youtu.be/…" };
  const { data: before } = id ? await supabase.from("training_chapter_pages").select("image_path").eq("id", id).maybeSingle() : { data: null };
  const values = { heading, body, image_path: imagePath, video_id: video };
  const { error } = id
    ? await supabase.from("training_chapter_pages").update(values).eq("id", id).eq("chapter_id", chapterId)
    : await supabase.from("training_chapter_pages").insert({ ...values, school_id: schoolId, chapter_id: chapterId, position: num(formData, "position") ?? 0 });
  const failed = dbError(error, "Siden kunne ikke gemmes. Prøv igen.");
  if (failed) return failed;
  if (before?.image_path && before.image_path !== imagePath) await removeFiles([before.image_path]);
  refresh();
  return { message: "Siden er gemt." };
}

export async function deletePage(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await staff();
  const { data, error } = await supabase.from("training_chapter_pages").delete().eq("id", text(formData, "id")).select("image_path");
  const failed = dbError(error, "Siden kunne ikke slettes.");
  if (failed) return failed;
  await removeFiles([data?.[0]?.image_path]);
  refresh();
  return undefined;
}

// Flyt op/ned: byt plads med naboen.
type Movable = "training_chapters" | "training_tests" | "training_chapter_pages" | "training_questions";
const PARENT: Record<Movable, string> = {
  training_chapters: "category_id",
  training_tests: "category_id",
  training_chapter_pages: "chapter_id",
  training_questions: "test_id",
};

export async function moveItem(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await staff();
  const table = text(formData, "table") as Movable;
  if (!(table in PARENT)) return undefined;
  const id = text(formData, "id");
  const parentKey = PARENT[table];
  const supabase = await createClient();
  const { data: row } = await supabase.from(table).select(`id, ${parentKey}`).eq("id", id).maybeSingle();
  if (!row) return undefined;
  const parent = (row as unknown as Record<string, string>)[parentKey];
  const { data: rows } = await supabase.from(table).select("id, position, created_at").eq(parentKey, parent).order("position").order("created_at");
  const list = rows ?? [];
  const i = list.findIndex((r) => r.id === id);
  const j = text(formData, "dir") === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= list.length) return undefined;
  [list[i], list[j]] = [list[j], list[i]];
  await Promise.all(list.map((r, n) => supabase.from(table).update({ position: n + 1 }).eq("id", r.id)));
  refresh();
  return undefined;
}

// ---------------------------------------------------------------------------
// Øveprøver og spørgsmål
// ---------------------------------------------------------------------------
export async function createTest(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { schoolId, supabase } = await staff();
  const categoryId = text(formData, "categoryId");
  const position = await nextPosition("training_tests", categoryId);
  const title = text(formData, "title") || `Prøve ${position}`;
  const { data, error } = await supabase
    .from("training_tests")
    .insert({ school_id: schoolId, category_id: categoryId, title, position })
    .select("id")
    .single();
  const failed = dbError(error, "Prøven kunne ikke oprettes. Prøv igen.");
  if (failed) return failed;
  refresh();
  redirect(contentHref(categoryId, "proeve", data!.id));
}

export async function renameTest(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await staff();
  const title = text(formData, "title");
  if (!title) return { error: "Skriv prøvens navn." };
  const { error } = await supabase.from("training_tests").update({ title }).eq("id", text(formData, "id"));
  const failed = dbError(error, "Prøven kunne ikke gemmes. Prøv igen.");
  if (failed) return failed;
  refresh();
  return { message: "Gemt." };
}

export async function deleteTest(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await staff();
  const id = text(formData, "id");
  const { data: questions } = await supabase.from("training_questions").select("image_path, answer_images").eq("test_id", id);
  const { data, error } = await supabase.from("training_tests").delete().eq("id", id).select("category_id");
  const failed = dbError(error, "Prøven kunne ikke slettes.");
  if (failed) return failed;
  if (!data?.length) return { error: "Prøven er taget af elever og kan ikke slettes." };
  await removeFiles((questions ?? []).flatMap((q) => [q.image_path, ...((q.answer_images as string[] | null) ?? [])]));
  refresh();
  redirect(`${BASE}/${data[0].category_id}?fane=indhold`);
}

export async function saveQuestion(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { schoolId, supabase } = await staff();
  const testId = text(formData, "testId");
  const id = text(formData, "id") || null;
  const question = text(formData, "text");
  const texts = formData.getAll("answers").map((a) => String(a).trim());
  const images = formData.getAll("answerImages").map((a) => String(a).trim());
  // Et svar tæller, når det har tekst eller billede; tomme felter springes over.
  const used = texts.map((t, i) => ({ text: t, image: images[i] ?? "", index: i })).filter((a) => a.text || a.image);
  const correctRaw = text(formData, "correct");
  if (!question) return { error: "Skriv spørgsmålet." };
  if (used.length < 2) return { error: "Lav mindst to svar (tekst eller billede)." };
  if (correctRaw === "") return { error: "Markér det rigtige svar." };
  const correct = used.findIndex((a) => a.index === Number(correctRaw));
  if (correct < 0) return { error: "Det rigtige svar må ikke være tomt." };
  const values = {
    text: question,
    answers: used.map((a) => a.text),
    answer_images: used.some((a) => a.image) ? used.map((a) => a.image) : null,
    correct,
    image_path: text(formData, "imagePath") || null,
  };
  const { error } = id
    ? await supabase.from("training_questions").update(values).eq("id", id).eq("test_id", testId)
    : await supabase.from("training_questions").insert({ ...values, school_id: schoolId, test_id: testId, position: num(formData, "position") ?? 0 });
  const failed = dbError(error, "Spørgsmålet kunne ikke gemmes. Prøv igen.");
  if (failed) return failed;
  refresh();
  return { message: "Spørgsmålet er gemt." };
}

export async function deleteQuestion(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await staff();
  const { data, error } = await supabase.from("training_questions").delete().eq("id", text(formData, "id")).select("image_path, answer_images");
  const failed = dbError(error, "Spørgsmålet kunne ikke slettes.");
  if (failed) return failed;
  await removeFiles([data?.[0]?.image_path, ...((data?.[0]?.answer_images as string[] | null) ?? [])]);
  refresh();
  return undefined;
}

// ---------------------------------------------------------------------------
// Hold
// ---------------------------------------------------------------------------
export async function createRun(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { schoolId, supabase } = await staff();
  const categoryId = text(formData, "categoryId");
  const name = text(formData, "name");
  const startsOn = parseDateInput(text(formData, "startsOn"));
  const endsOn = parseDateInput(text(formData, "endsOn"));
  if (!name) return { error: "Skriv holdets navn, fx Varebil uge 10." };
  if (!startsOn || !endsOn) return { error: "Vælg start- og slutdato." };
  if (endsOn < startsOn) return { error: "Slutdatoen kan ikke ligge før startdatoen." };
  const { data, error } = await supabase
    .from("training_runs")
    .insert({ school_id: schoolId, category_id: categoryId, name, starts_on: startsOn, ends_on: endsOn })
    .select("id")
    .single();
  const failed = dbError(error, "Holdet kunne ikke oprettes. Prøv igen.");
  if (failed) return failed;
  refresh();
  redirect(`${BASE}/hold/${data!.id}?fane=deltagere`);
}

export async function updateRun(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await staff();
  const name = text(formData, "name");
  const startsOn = parseDateInput(text(formData, "startsOn"));
  const endsOn = parseDateInput(text(formData, "endsOn"));
  if (!name) return { error: "Skriv holdets navn." };
  if (!startsOn || !endsOn || endsOn < startsOn) return { error: "Datoerne er ikke gyldige." };
  const { error } = await supabase.from("training_runs").update({ name, starts_on: startsOn, ends_on: endsOn }).eq("id", text(formData, "id"));
  const failed = dbError(error, "Holdet kunne ikke gemmes. Prøv igen.");
  if (failed) return failed;
  refresh();
  return { message: "Holdet er gemt." };
}

export async function deleteRun(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await staff();
  const { data, error } = await supabase.from("training_runs").delete().eq("id", text(formData, "id")).select("category_id");
  const failed = dbError(error, "Holdet kunne ikke slettes.");
  if (failed) return failed;
  if (!data?.length) return { error: "Holdet har resultater og kan ikke slettes. Meld det færdigt i stedet." };
  refresh();
  redirect(`${BASE}/${data[0].category_id}`);
}

export async function unlockTest(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await staff();
  const { error } = await supabase.rpc("training_unlock", {
    p_run: text(formData, "runId"),
    p_test: text(formData, "testId"),
    p_open: text(formData, "open") === "1",
  });
  const failed = dbError(error, "Det kunne ikke ændres. Prøv igen.");
  if (failed) return failed;
  refresh();
  return undefined;
}

export async function finishRun(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await staff();
  const { error } = await supabase.rpc("training_finish", { p_run: text(formData, "id") });
  const failed = dbError(error, "Holdet kunne ikke meldes færdigt. Prøv igen.");
  if (failed) return failed;
  refresh();
  return { message: "Holdet er meldt færdigt, og kurset vises ikke længere for eleverne." };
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
// Finder eller opretter en elev ud fra telefonnummeret. Nye kursister får intet kørekortforløb.
async function ensureStudent(
  schoolId: string,
  fullName: string,
  phone: string,
): Promise<{ studentId: string; created: boolean; name: string } | null> {
  const admin = createAdminClient();
  const supabase = await createClient();
  const { data: profile } = await admin.from("profiles").select("id, full_name").eq("phone", phone).maybeSingle();
  if (profile) {
    const { data: student } = await supabase.from("students").select("id").eq("school_id", schoolId).eq("user_id", profile.id).maybeSingle();
    if (student) return { studentId: student.id, created: false, name: profile.full_name };
    const { data: created } = await supabase.from("students").insert({ school_id: schoolId, user_id: profile.id }).select("id").single();
    return created ? { studentId: created.id, created: false, name: profile.full_name } : null;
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
  return { studentId: student.id, created: true, name: fullName };
}

async function addToRun(schoolId: string, runId: string, studentId: string): Promise<"added" | "already" | "failed"> {
  const supabase = await createClient();
  const { error } = await supabase.from("training_participants").insert({ school_id: schoolId, run_id: runId, student_id: studentId });
  if (!error) return "added";
  return error.code === "23505" ? "already" : "failed";
}

// Hurtig oprettelse: ét navn og ét telefonnummer. Med runId sættes personen på holdet.
export async function quickAddTrainee(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { schoolId } = await staff();
  const name = text(formData, "name");
  const phone = normalizePhone(text(formData, "phone"));
  const runId = text(formData, "runId");
  if (!name) return { error: "Skriv navnet." };
  if (!phone) return { error: "Telefonnummeret er ikke gyldigt." };
  const student = await ensureStudent(schoolId, name, phone);
  if (!student) return { error: `${name} kunne ikke oprettes. Prøv igen.` };
  let note = student.created ? `${student.name} er oprettet` : `${student.name} fandtes allerede i Vixx`;
  if (runId) {
    const added = await addToRun(schoolId, runId, student.studentId);
    if (added === "failed") return { error: `${student.name} kunne ikke sættes på holdet. Prøv igen.` };
    note += added === "already" ? " og er allerede på holdet" : " og er sat på holdet";
  }
  refresh();
  return { message: `${note}.${student.created ? " Logger ind med telefonnummeret som både brugernavn og første kode." : ""}` };
}

// Sæt en elev, der allerede er i Vixx, på et hold.
export async function addExistingParticipant(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { schoolId } = await staff();
  const studentId = text(formData, "studentId");
  if (!studentId) return { error: "Vælg en elev." };
  const added = await addToRun(schoolId, text(formData, "runId"), studentId);
  if (added === "already") return { error: "Eleven er allerede på holdet." };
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

// Kursister: sæt flueben ved de hold, eleven skal være på (og fjern dem, der ikke er sat).
export async function saveTraineeRuns(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { schoolId, supabase } = await staff();
  const studentId = text(formData, "studentId");
  const shown = formData.getAll("shownRun").map(String);
  const chosen = new Set(formData.getAll("runId").map(String));
  if (formData.get("requireOne") && !chosen.size) return { error: "Sæt flueben ved mindst ét hold." };
  const { data: current } = await supabase.from("training_participants").select("id, run_id").eq("student_id", studentId);
  const have = new Map((current ?? []).map((c) => [c.run_id, c.id]));
  for (const runId of shown) {
    if (chosen.has(runId) && !have.has(runId)) await addToRun(schoolId, runId, studentId);
    if (!chosen.has(runId) && have.has(runId)) await supabase.from("training_participants").delete().eq("id", have.get(runId)!);
  }
  refresh();
  return { message: "Holdene er gemt." };
}

// En kursist, der kun findes som elev på denne skole. Rettelser af login og sletning af login må kun ske da,
// så vi aldrig rører en person, der også er medarbejder eller elev på en anden skole.
async function ownTrainee(schoolId: string, studentId: string) {
  const admin = createAdminClient();
  const { data: student } = await admin.from("students").select("id, user_id, course_id, profiles(phone, full_name)").eq("id", studentId).eq("school_id", schoolId).maybeSingle();
  if (!student) return null;
  const profile = student.profiles as unknown as { phone: string; full_name: string } | null;
  const [{ count: otherStudents }, { count: memberships }] = await Promise.all([
    admin.from("students").select("id", { count: "exact", head: true }).eq("user_id", student.user_id).neq("id", studentId),
    admin.from("school_members").select("user_id", { count: "exact", head: true }).eq("user_id", student.user_id),
  ]);
  return {
    userId: student.user_id as string,
    phone: profile?.phone ?? "",
    name: profile?.full_name ?? "",
    driving: !!student.course_id,
    onlyHere: !otherStudents && !memberships,
  };
}

// Ret navn og telefonnummer (fx en tastefejl). Telefonnummeret er brugernavnet, så login følger med,
// og koden nulstilles til det nye nummer.
export async function updateTrainee(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { schoolId, supabase } = await staff();
  const name = text(formData, "name");
  const phone = normalizePhone(text(formData, "phone"));
  if (!name) return { error: "Skriv navnet." };
  if (!phone) return { error: "Telefonnummeret er ikke gyldigt." };
  const trainee = await ownTrainee(schoolId, text(formData, "studentId"));
  if (!trainee) return { error: "Kursisten findes ikke." };
  const phoneChanged = trainee.phone !== phone;
  if (!trainee.onlyHere && (phoneChanged || name !== trainee.name)) {
    return { error: "Personen findes også andre steder i Vixx og kan ikke rettes her. Kontakt Vixx." };
  }
  const admin = createAdminClient();
  if (phoneChanged) {
    const { data: taken } = await admin.from("profiles").select("id").eq("phone", phone).maybeSingle();
    if (taken) return { error: "Telefonnummeret er allerede i brug." };
    const { error } = await admin.auth.admin.updateUserById(trainee.userId, { ...authFieldsForPhone(phone), password: firstPassword(phone) });
    if (error) return { error: "Telefonnummeret kunne ikke ændres. Prøv igen." };
  }
  const { error } = await supabase.from("profiles").update(phoneChanged ? { full_name: name, phone, must_change_password: true } : { full_name: name }).eq("id", trainee.userId);
  if (error) {
    if (phoneChanged) await admin.auth.admin.updateUserById(trainee.userId, authFieldsForPhone(trainee.phone));
    return { error: "Oplysningerne kunne ikke gemmes. Prøv igen." };
  }
  if (phoneChanged) await admin.rpc("revoke_user_sessions", { p_user: trainee.userId });
  refresh();
  return { message: phoneChanged ? "Gemt. Kursisten logger nu ind med det nye telefonnummer som både brugernavn og første kode." : "Gemt." };
}

// Slet en kursist, der er oprettet ved en fejl. Kun når kursisten ikke har været i gang
// (ingen læste kapitler, ingen prøver) og ikke er kørekortelev. Ellers tages kursisten af holdet i stedet.
export async function deleteTrainee(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { schoolId, supabase } = await staff();
  const studentId = text(formData, "studentId");
  const trainee = await ownTrainee(schoolId, studentId);
  if (!trainee) return { error: "Kursisten findes ikke." };
  if (trainee.driving) return { error: "Kørekortelever kan ikke slettes her." };
  const admin = createAdminClient();
  const [{ count: views }, { count: attempts }] = await Promise.all([
    admin.from("training_chapter_views").select("student_id", { count: "exact", head: true }).eq("student_id", studentId),
    admin.from("practice_attempts").select("id", { count: "exact", head: true }).eq("student_id", studentId),
  ]);
  if (views || attempts) return { error: "Kursisten har været i gang og kan ikke slettes. Tag den af holdet i stedet." };
  // Som den indloggede bruger, så RLS og ændringsloggen gælder.
  const { error: runError } = await supabase.from("training_participants").delete().eq("student_id", studentId).eq("school_id", schoolId);
  if (runError) return { error: "Kursisten kunne ikke slettes. Prøv igen." };
  const { error } = await supabase.from("students").delete().eq("id", studentId).eq("school_id", schoolId);
  if (error) return { error: "Kursisten kunne ikke slettes. Prøv igen." };
  if (trainee.onlyHere) await admin.auth.admin.deleteUser(trainee.userId);
  refresh();
  return { message: `${trainee.name} er slettet.` };
}
