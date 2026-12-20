"use server";

import { after } from "next/server";
import { lessonParts } from "@/modules/teori/voice";
import { ensureAudio } from "@/modules/teori/voice-server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import type { ActionState } from "@/core/action-state";
import { requireTheoryEditor } from "@/core/auth/session";
import { createAdminClient } from "@/core/supabase/admin";
import { createClient } from "@/core/supabase/server";
import { parseYouTubeId } from "@/core/youtube";
import { TEORI } from "@/modules/teori/paths";
import { CATEGORY_CODES, EU_CODES } from "@/modules/teori/topics";

// Lektioner i teoribanken (trin E12 u1). Al skrivning sker som den indloggede redaktør (RLS og ændringslog).

const text = (formData: FormData, key: string) => String(formData.get(key) ?? "").trim();
const MAX_IMAGE = 10 * 1024 * 1024;

async function editor() {
  await requireTheoryEditor();
  return createClient();
}

function refresh() {
  revalidatePath(TEORI, "layout");
}

async function removeFiles(paths: (string | null | undefined)[]) {
  const list = paths.filter((p): p is string => !!p);
  if (list.length) await createAdminClient().storage.from("theory").remove(list);
}

// Emnets lektion; oprettes som kladde første gang.
async function lessonFor(supabase: Awaited<ReturnType<typeof createClient>>, topicId: string): Promise<string | null> {
  const { data } = await supabase.from("theory_lessons").select("id").eq("topic_id", topicId).maybeSingle();
  if (data) return data.id;
  const { data: created } = await supabase.from("theory_lessons").insert({ topic_id: topicId }).select("id").single();
  return created?.id ?? null;
}

export async function prepareLessonImage(input: { topicId: string; fileName: string; size: number; mimeType: string }): Promise<
  { error: string } | { path: string; signedUrl: string }
> {
  const supabase = await editor();
  if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(input.mimeType)) return { error: "Vælg et billede (JPG, PNG, WebP eller GIF)." };
  if (input.size > MAX_IMAGE) return { error: "Billedet er for stort. Højst 10 MB." };
  const lessonId = await lessonFor(supabase, input.topicId);
  if (!lessonId) return { error: "Emnet findes ikke." };
  const safe = input.fileName.normalize("NFKD").replace(/[^\w.\-]+/g, "_").slice(-80) || "billede";
  const path = `lessons/${lessonId}/${randomUUID()}-${safe}`;
  const { data, error } = await createAdminClient().storage.from("theory").createSignedUploadUrl(path);
  if (error || !data) return { error: "Billedet kunne ikke lægges op. Prøv igen." };
  return { path, signedUrl: data.signedUrl };
}

export async function saveLessonPage(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await editor();
  const topicId = text(formData, "topicId");
  const id = text(formData, "id") || null;
  const heading = text(formData, "heading");
  const body = String(formData.get("body") ?? "").replace(/\r\n/g, "\n").trim();
  if (!heading) return { error: "Skriv en overskrift." };
  if (heading.length > 120) return { error: "Overskriften må højst være 120 tegn." };
  if (body.length > 5000) return { error: "Teksten er for lang (højst 5.000 tegn). Del den på flere sider." };
  const video = parseYouTubeId(text(formData, "video"));
  if (video === "invalid") return { error: "Videoen skal være et link til YouTube, fx https://www.youtube.com/watch?v=… eller https://youtu.be/…" };
  const lessonId = await lessonFor(supabase, topicId);
  if (!lessonId) return { error: "Emnet findes ikke." };
  const imagePath = text(formData, "imagePath") || null;
  if (imagePath && !imagePath.startsWith(`lessons/${lessonId}/`)) return { error: "Billedet hører ikke til lektionen." };

  // Kategorierne: alle emnets kategorier = null (siden følger emnet).
  const { data: topic } = await supabase.from("theory_topics").select("categories").eq("id", topicId).maybeSingle();
  const all = (topic?.categories ?? []) as string[];
  const picked = formData.getAll("categories").map(String).filter((c) => ([...CATEGORY_CODES, ...EU_CODES] as string[]).includes(c) && all.includes(c));
  if (!picked.length) return { error: "Vælg mindst én kategori, siden skal vises for." };
  const categories = picked.length === all.length ? null : picked;

  const values = { heading, body, image_path: imagePath, video_id: video, categories };
  let before: string | null = null;
  if (id) {
    const { data } = await supabase.from("theory_lesson_pages").select("image_path").eq("id", id).maybeSingle();
    before = data?.image_path ?? null;
    const { error } = await supabase.from("theory_lesson_pages").update(values).eq("id", id).eq("lesson_id", lessonId);
    if (error) return { error: "Siden kunne ikke gemmes. Prøv igen." };
  } else {
    const { count } = await supabase.from("theory_lesson_pages").select("id", { count: "exact", head: true }).eq("lesson_id", lessonId);
    const { error } = await supabase.from("theory_lesson_pages").insert({ ...values, lesson_id: lessonId, position: (count ?? 0) + 1 });
    if (error) return { error: "Siden kunne ikke gemmes. Prøv igen." };
  }
  if (before && before !== imagePath) await removeFiles([before]);
  after(() => ensureAudio(lessonParts(heading, body))); // naturlig stemme, efter svaret er sendt
  refresh();
  return { message: id ? "Siden er gemt." : "Siden er tilføjet." };
}

export async function deleteLessonPage(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await editor();
  const { data, error } = await supabase.from("theory_lesson_pages").delete().eq("id", text(formData, "id")).select("image_path");
  if (error) return { error: "Siden kunne ikke slettes." };
  await removeFiles([data?.[0]?.image_path]);
  refresh();
  return undefined;
}

// Flyt op/ned: byt plads med naboen.
export async function moveLessonPage(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await editor();
  const id = text(formData, "id");
  const { data: row } = await supabase.from("theory_lesson_pages").select("lesson_id").eq("id", id).maybeSingle();
  if (!row) return undefined;
  const { data: rows } = await supabase.from("theory_lesson_pages").select("id").eq("lesson_id", row.lesson_id).order("position").order("created_at");
  const list = rows ?? [];
  const i = list.findIndex((r) => r.id === id);
  const j = text(formData, "dir") === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= list.length) return undefined;
  [list[i], list[j]] = [list[j], list[i]];
  await Promise.all(list.map((r, n) => supabase.from("theory_lesson_pages").update({ position: n + 1 }).eq("id", r.id)));
  refresh();
  return undefined;
}

export async function setLessonPublished(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await editor();
  const publish = text(formData, "publish") === "1";
  const { data: lesson } = await supabase.from("theory_lessons").select("id, theory_lesson_pages(count)").eq("id", text(formData, "id")).maybeSingle();
  if (!lesson) return { error: "Lektionen findes ikke." };
  const pages = (lesson.theory_lesson_pages as unknown as { count: number }[] | null)?.[0]?.count ?? 0;
  if (publish && pages === 0) return { error: "Skriv mindst én side, før lektionen udgives." };
  const { error } = await supabase.from("theory_lessons").update({ published: publish }).eq("id", lesson.id);
  if (error) return { error: "Lektionen kunne ikke gemmes. Prøv igen." };
  refresh();
  return { message: publish ? "Lektionen er udgivet." : "Lektionen er gjort til kladde igen." };
}

// En tom lektion (uden sider) kan slettes, så emnet igen kan slettes.
export async function deleteLesson(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await editor();
  const id = text(formData, "id");
  const { count } = await supabase.from("theory_lesson_pages").select("id", { count: "exact", head: true }).eq("lesson_id", id);
  if (count) return { error: "Slet siderne først." };
  const { error } = await supabase.from("theory_lessons").delete().eq("id", id);
  if (error) return { error: "Lektionen kunne ikke slettes." };
  refresh();
  return { message: "Lektionen er slettet." };
}
