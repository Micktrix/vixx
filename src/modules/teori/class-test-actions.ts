"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionState } from "@/core/action-state";
import { requireTheoryEditor } from "@/core/auth/session";
import { createClient } from "@/core/supabase/server";
import { classTestHref, TEORI, TEORI_KLASSE } from "@/modules/teori/paths";
import { CATEGORY_CODES } from "@/modules/teori/topics";

// Faste klasseprøver i teoribanken (trin E12 c1). Reglerne for påstandene ligger i databasen (check_class_test_item).

const text = (formData: FormData, key: string) => String(formData.get(key) ?? "").trim();

async function editor() {
  await requireTheoryEditor();
  return createClient();
}

function refresh() {
  revalidatePath(TEORI, "layout");
}

function itemError(code: string | undefined, message: string | undefined): ActionState {
  if (code === "23514") return { error: message ?? "Påstanden kan ikke bruges i en klasseprøve." };
  if (code === "23505") return { error: "Billedet er allerede med i prøven." };
  return { error: "Prøven kunne ikke gemmes. Prøv igen." };
}

export async function createClassTest(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await editor();
  const category = text(formData, "category");
  const title = text(formData, "title");
  if (!CATEGORY_CODES.includes(category as never)) return { error: "Vælg en kategori." };
  if (!title || title.length > 80) return { error: "Skriv et navn (højst 80 tegn)." };
  const { data, error } = await supabase.from("theory_class_tests").insert({ category, title }).select("id").single();
  if (error || !data) return { error: "Prøven kunne ikke oprettes. Prøv igen." };
  refresh();
  redirect(classTestHref(data.id));
}

export async function renameClassTest(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await editor();
  const title = text(formData, "title");
  if (!title || title.length > 80) return { error: "Skriv et navn (højst 80 tegn)." };
  const { error } = await supabase.from("theory_class_tests").update({ title }).eq("id", text(formData, "id"));
  if (error) return { error: "Navnet kunne ikke gemmes. Prøv igen." };
  refresh();
  return { message: "Navnet er gemt." };
}

export async function setClassTestPublished(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await editor();
  const id = text(formData, "id");
  const publish = text(formData, "publish") === "1";
  if (publish) {
    const { count } = await supabase.from("theory_class_test_cards").select("id", { count: "exact", head: true }).eq("test_id", id);
    if (!count) return { error: "Læg mindst ét billede i prøven, før den udgives." };
  }
  const { error } = await supabase.from("theory_class_tests").update({ published: publish }).eq("id", id);
  if (error) return { error: "Prøven kunne ikke gemmes. Prøv igen." };
  refresh();
  return { message: publish ? "Prøven er udgivet og kan bruges i klassen." : "Prøven er gjort til kladde igen." };
}

export async function deleteClassTest(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await editor();
  const { error } = await supabase.from("theory_class_tests").delete().eq("id", text(formData, "id"));
  if (error) return { error: "Prøven kunne ikke slettes. Prøv igen." };
  refresh();
  redirect(TEORI_KLASSE);
}

async function nextPosition(supabase: Awaited<ReturnType<typeof createClient>>, testId: string) {
  const { data } = await supabase.from("theory_class_test_cards").select("position").eq("test_id", testId).order("position", { ascending: false }).limit(1);
  return (data?.[0]?.position ?? 0) + 1;
}

// Læg et billede med de valgte påstande (eller én påstand uden billede) i prøven.
export async function addClassCard(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await editor();
  const testId = text(formData, "testId");
  const imageId = text(formData, "imageId") || null;
  const statements = formData.getAll("statements").map(String).filter(Boolean);
  if (!statements.length) return { error: "Vælg mindst én påstand." };
  const { data: card, error } = await supabase
    .from("theory_class_test_cards")
    .insert({ test_id: testId, image_id: imageId, position: await nextPosition(supabase, testId) })
    .select("id")
    .single();
  if (error || !card) return itemError(error?.code, error?.message);
  const { error: itemsError } = await supabase
    .from("theory_class_test_items")
    .insert(statements.map((statement_id, i) => ({ card_id: card.id, statement_id, position: i + 1 })));
  if (itemsError) {
    await supabase.from("theory_class_test_cards").delete().eq("id", card.id);
    return itemError(itemsError.code, itemsError.message);
  }
  refresh();
  return { message: imageId ? "Billedet er lagt i prøven." : "Påstanden er lagt i prøven." };
}

// Vælg om, hvilke af billedets påstande der er med.
export async function updateClassCard(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await editor();
  const cardId = text(formData, "cardId");
  const wanted = formData.getAll("statements").map(String).filter(Boolean);
  if (!wanted.length) return { error: "Vælg mindst én påstand, eller fjern billedet fra prøven." };
  const { data: current } = await supabase.from("theory_class_test_items").select("id, statement_id").eq("card_id", cardId);
  const remove = (current ?? []).filter((i) => !wanted.includes(i.statement_id)).map((i) => i.id);
  const add = wanted.filter((s) => !(current ?? []).some((i) => i.statement_id === s));
  if (remove.length) await supabase.from("theory_class_test_items").delete().in("id", remove);
  if (add.length) {
    const start = (current?.length ?? 0) - remove.length;
    const { error } = await supabase.from("theory_class_test_items").insert(add.map((statement_id, i) => ({ card_id: cardId, statement_id, position: start + i + 1 })));
    if (error) return itemError(error.code, error.message);
  }
  refresh();
  return { message: "Påstandene er gemt." };
}

export async function removeClassCard(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await editor();
  const { error } = await supabase.from("theory_class_test_cards").delete().eq("id", text(formData, "id"));
  if (error) return { error: "Billedet kunne ikke tages ud. Prøv igen." };
  refresh();
  return undefined;
}

export async function moveClassCard(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const supabase = await editor();
  const id = text(formData, "id");
  const { data: row } = await supabase.from("theory_class_test_cards").select("test_id").eq("id", id).maybeSingle();
  if (!row) return undefined;
  const { data: rows } = await supabase.from("theory_class_test_cards").select("id").eq("test_id", row.test_id).order("position").order("created_at");
  const list = rows ?? [];
  const i = list.findIndex((r) => r.id === id);
  const j = text(formData, "dir") === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= list.length) return undefined;
  [list[i], list[j]] = [list[j], list[i]];
  await Promise.all(list.map((r, n) => supabase.from("theory_class_test_cards").update({ position: n + 1 }).eq("id", r.id)));
  refresh();
  return undefined;
}
