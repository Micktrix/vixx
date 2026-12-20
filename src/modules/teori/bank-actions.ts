"use server";

import { after } from "next/server";
import { ensureAudio, voiceConfigured } from "@/modules/teori/voice-server";
import { lessonParts } from "@/modules/teori/voice";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionState } from "@/core/action-state";
import { authFieldsForPhone, firstPassword } from "@/core/auth/login-identity";
import { requirePlatformOwner, requireTheoryEditor } from "@/core/auth/session";
import { normalizePhone } from "@/core/phone";
import { createAdminClient } from "@/core/supabase/admin";
import { createClient } from "@/core/supabase/server";
import { TEORI, topicHref } from "@/modules/teori/paths";
import { CATEGORY_CODES, EU_CODES, isEuTopic } from "@/modules/teori/topics";

// Teoribanken (trin E12a). Al skrivning sker som den indloggede bruger, så RLS og ændringsloggen gælder.

const text = (formData: FormData, key: string) => String(formData.get(key) ?? "").trim();

async function editor() {
  const user = await requireTheoryEditor();
  return { user, supabase: await createClient() };
}

function refresh() {
  revalidatePath(TEORI, "layout");
}

// ---------------------------------------------------------------------------
// Kategorier (kun platformejeren)
// ---------------------------------------------------------------------------
const whole = (formData: FormData, key: string) => {
  const raw = text(formData, key);
  return raw === "" ? null : Number(raw);
};

export async function saveCategory(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requirePlatformOwner();
  const supabase = await createClient();
  const values = {
    test_images: whole(formData, "testImages"),
    statements_min: whole(formData, "statementsMin"),
    statements_max: whole(formData, "statementsMax"),
    time_minutes: whole(formData, "timeMinutes"),
    max_errors: whole(formData, "maxErrors"),
    published: formData.get("published") === "on",
  };
  const { test_images, statements_min, statements_max, max_errors, time_minutes } = values;
  if (![test_images, statements_min, statements_max, max_errors].every((n) => Number.isInteger(n))) {
    return { error: "Udfyld antal billeder, påstande pr. billede og max fejl med hele tal." };
  }
  if (test_images! < 1 || test_images! > 100) return { error: "Antal billeder skal være mellem 1 og 100." };
  if (statements_min! < 1 || statements_max! > 6 || statements_min! > statements_max!) {
    return { error: "Påstande pr. billede skal være mellem 1 og 6, og 'fra' højst 'til'." };
  }
  if (time_minutes !== null && (!Number.isInteger(time_minutes) || time_minutes < 1 || time_minutes > 180)) {
    return { error: "Tiden skal være mellem 1 og 180 minutter, eller tom for ingen tid." };
  }
  if (max_errors! < 0 || max_errors! > 100) return { error: "Max fejl skal være mellem 0 og 100." };
  const { error } = await supabase.from("theory_categories").update(values).eq("code", text(formData, "code"));
  if (error) return { error: "Prøven kunne ikke gemmes. Prøv igen." };
  refresh();
  return { message: "Prøven er gemt." };
}

// ---------------------------------------------------------------------------
// Emner
// ---------------------------------------------------------------------------
export async function saveTopic(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await editor();
  const id = text(formData, "id");
  const parentId = text(formData, "parentId") || null;
  const number = text(formData, "number") || null;
  const title = text(formData, "title");
  const categories = formData.getAll("categories").map(String).filter((c) => ([...CATEGORY_CODES, ...EU_CODES] as string[]).includes(c));
  if (categories.length && !isEuTopic(categories) && categories.some((c) => (EU_CODES as readonly string[]).includes(c))) {
    return { error: "Et emne er enten kørekort eller EU." };
  }
  if (!title) return { error: "Skriv emnets titel." };
  if (title.length > 80) return { error: "Titlen må højst være 80 tegn." };
  if (number && !/^[0-9]{1,3}(\.[0-9]{1,3}){0,2}$/.test(number)) return { error: "Nummeret skal være som i planen, fx 3 eller 3.2." };
  if (!categories.length) return { error: "Vælg mindst én kategori." };
  const values = { number, title, categories };
  const { data, error } = id
    ? await supabase.from("theory_topics").update(values).eq("id", id).select("id").single()
    : await supabase.from("theory_topics").insert({ ...values, parent_id: parentId }).select("id").single();
  if (error?.code === "23505") return { error: "Nummeret findes allerede. Vælg et andet." };
  if (error || !data) return { error: "Emnet kunne ikke gemmes. Prøv igen." };
  refresh();
  return { message: id ? "Emnet er gemt." : `${number ? `${number} ` : ""}${title} er oprettet.` };
}

export async function deleteTopic(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await editor();
  const id = text(formData, "id");
  const { data: topic } = await supabase.from("theory_topics").select("parent_id").eq("id", id).maybeSingle();
  const { error } = await supabase.from("theory_topics").delete().eq("id", id);
  if (error) {
    return { error: error.code === "23503" ? "Emnet har billeder, påstande, underemner eller en lektion. Flyt eller slet dem først." : "Emnet kunne ikke slettes. Prøv igen." };
  }
  refresh();
  redirect(topic?.parent_id ? topicHref(topic.parent_id) : TEORI);
}

// ---------------------------------------------------------------------------
// Billeder
// ---------------------------------------------------------------------------
const MAX_IMAGE = 10 * 1024 * 1024;

// Et link til at lægge ét billede op i et emne. Billedet gemmes først i banken med addImages.
export async function prepareTheoryImage(input: { topicId: string; fileName: string; size: number; mimeType: string }): Promise<
  { error: string } | { path: string; signedUrl: string }
> {
  const { supabase } = await editor();
  if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(input.mimeType)) {
    return { error: `${input.fileName}: vælg et billede (JPG, PNG, WebP eller GIF).` };
  }
  if (input.size > MAX_IMAGE) return { error: `${input.fileName} er for stort. Højst 10 MB.` };
  const { data: topic } = await supabase.from("theory_topics").select("id").eq("id", input.topicId).maybeSingle();
  if (!topic) return { error: "Emnet findes ikke." };
  const safe = input.fileName.normalize("NFKD").replace(/[^\w.\-]+/g, "_").slice(-80) || "billede";
  const path = `topics/${input.topicId}/${randomUUID()}-${safe}`;
  const { data, error } = await createAdminClient().storage.from("theory").createSignedUploadUrl(path);
  if (error || !data) return { error: `${input.fileName} kunne ikke lægges op. Prøv igen.` };
  return { path, signedUrl: data.signedUrl };
}

export async function addImages(topicId: string, paths: string[]): Promise<ActionState> {
  const { supabase } = await editor();
  const mine = paths.filter((p) => p.startsWith(`topics/${topicId}/`));
  if (!mine.length) return { error: "Ingen billeder at gemme." };
  const { error } = await supabase.from("theory_images").insert(mine.map((storage_path) => ({ topic_id: topicId, storage_path })));
  if (error) return { error: "Billederne kunne ikke gemmes. Prøv igen." };
  refresh();
  return { message: mine.length === 1 ? "Billedet er lagt op." : `${mine.length} billeder er lagt op.` };
}

export async function updateImage(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await editor();
  const note = text(formData, "note") || null;
  if (note && note.length > 200) return { error: "Noten må højst være 200 tegn." };
  const topicId = text(formData, "topicId");
  const { error } = await supabase.from("theory_images").update({ note, topic_id: topicId }).eq("id", text(formData, "id"));
  if (error) return { error: "Billedet kunne ikke gemmes. Prøv igen." };
  refresh();
  return { message: "Billedet er gemt." };
}

export async function deleteImage(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await editor();
  const { data, error } = await supabase.from("theory_images").delete().eq("id", text(formData, "id")).select("storage_path");
  if (error?.code === "23503") return { error: "Billedet bruges i en klasseprøve. Tag det ud af prøven først." };
  if (error || !data?.length) return { error: "Billedet kunne ikke slettes. Prøv igen." };
  await createAdminClient().storage.from("theory").remove(data.map((d) => d.storage_path));
  refresh();
  return { message: "Billedet og dets påstande er slettet." };
}

// ---------------------------------------------------------------------------
// Påstande
// ---------------------------------------------------------------------------
export async function saveStatement(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await editor();
  const id = text(formData, "id");
  const statement = text(formData, "text");
  const answer = text(formData, "correct");
  const explanation = text(formData, "explanation") || null;
  if (statement.length < 3) return { error: "Skriv påstanden." };
  if (statement.length > 300) return { error: "Påstanden må højst være 300 tegn." };
  if (answer !== "ja" && answer !== "nej") return { error: "Vælg Ja eller Nej." };
  if (explanation && explanation.length > 600) return { error: "Forklaringen må højst være 600 tegn." };
  const values = { text: statement, correct: answer === "ja", explanation };
  const { error } = id
    ? await supabase.from("theory_statements").update(values).eq("id", id)
    : await supabase
        .from("theory_statements")
        .insert({ ...values, topic_id: text(formData, "topicId"), image_id: text(formData, "imageId") || null });
  if (error?.code === "23514") return { error: "Påstanden bruges i en klasseprøve og skal have en forklaring." };
  if (error) return { error: "Påstanden kunne ikke gemmes. Prøv igen." };
  after(() => ensureAudio([statement])); // naturlig stemme, efter svaret er sendt
  refresh();
  return { message: id ? "Påstanden er gemt." : "Påstanden er gemt. Skriv den næste." };
}

export async function deleteStatement(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await editor();
  const { error } = await supabase.from("theory_statements").delete().eq("id", text(formData, "id"));
  if (error?.code === "23503") return { error: "Påstanden bruges i en klasseprøve. Tag den ud af prøven først." };
  if (error) return { error: "Påstanden kunne ikke slettes. Prøv igen." };
  refresh();
  return { message: "Påstanden er slettet." };
}

// ---------------------------------------------------------------------------
// Indholdsredaktører (kun platformejeren)
// ---------------------------------------------------------------------------
export async function addEditor(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requirePlatformOwner();
  const supabase = await createClient();
  const admin = createAdminClient();
  const name = text(formData, "name");
  const phone = normalizePhone(text(formData, "phone"));
  if (!phone) return { error: "Telefonnummeret er ikke gyldigt." };
  const { data: profile } = await admin.from("profiles").select("id, full_name").eq("phone", phone).maybeSingle();
  let userId = profile?.id;
  let created = false;
  if (!userId) {
    if (!name) return { error: "Personen findes ikke i Vixx. Skriv også navnet, så oprettes personen." };
    const { data, error } = await admin.auth.admin.createUser({ ...authFieldsForPhone(phone), password: firstPassword(phone) });
    if (error || !data.user) return { error: "Personen kunne ikke oprettes. Prøv igen." };
    const { error: profileError } = await admin.from("profiles").insert({ id: data.user.id, full_name: name, phone, must_change_password: true });
    if (profileError) {
      await admin.auth.admin.deleteUser(data.user.id);
      return { error: "Personen kunne ikke oprettes. Prøv igen." };
    }
    userId = data.user.id;
    created = true;
  }
  const { error } = await supabase.from("theory_editors").insert({ user_id: userId });
  if (error) return { error: error.code === "23505" ? "Personen er allerede redaktør." : "Redaktøren kunne ikke tilføjes. Prøv igen." };
  refresh();
  const who = profile?.full_name ?? name;
  return {
    message: created
      ? `${who} er oprettet som redaktør og logger ind med telefonnummeret som både brugernavn og første kode.`
      : `${who} er nu redaktør.`,
  };
}

export async function removeEditor(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requirePlatformOwner();
  const supabase = await createClient();
  const { error } = await supabase.from("theory_editors").delete().eq("user_id", text(formData, "userId"));
  if (error) return { error: "Redaktøren kunne ikke fjernes. Prøv igen." };
  refresh();
  return { message: "Redaktøren er fjernet." };
}

// EU-kategorierne har ingen prøve; kun "vises for eleverne" (kun platformejeren).
export async function setCategoryPublished(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requirePlatformOwner();
  const supabase = await createClient();
  const publish = text(formData, "publish") === "1";
  const { error } = await supabase.from("theory_categories").update({ published: publish }).eq("code", text(formData, "code"));
  if (error) return { error: "Det kunne ikke gemmes. Prøv igen." };
  refresh();
  return { message: publish ? "Vises nu for eleverne." : "Vises ikke længere for eleverne." };
}

// Laver lyd til de tekster, der mangler (fx de gamle, eller efter nøglen er sat op). Kun platformejeren.
export async function makeMissingAudio(): Promise<ActionState> {
  await requirePlatformOwner();
  if (!voiceConfigured()) return { error: "Den naturlige stemme er ikke sat op (AZURE_SPEECH_KEY og AZURE_SPEECH_REGION mangler)." };
  const admin = createAdminClient();
  const [{ data: pages }, { data: statements }] = await Promise.all([
    admin.from("theory_lesson_pages").select("heading, body"),
    admin.from("theory_statements").select("text"),
  ]);
  const texts = [...(pages ?? []).flatMap((p) => lessonParts(p.heading, p.body)), ...(statements ?? []).map((s) => s.text as string)];
  const { made, left } = await ensureAudio(texts, 150);
  if (!made && left) return { error: "Lyden kunne ikke laves. Tjek nøglen og prøv igen." };
  return { message: left ? `${made} lydfiler lavet. ${left} mangler stadig: tryk igen.` : made ? `${made} lydfiler lavet. Alle tekster har nu lyd.` : "Alle tekster har allerede lyd." };
}
