import "server-only";
import { createAdminClient } from "@/core/supabase/admin";
import { createClient } from "@/core/supabase/server";
import { topicTree, type TopicBase } from "@/modules/teori/topics";

// Teoribanken læses kun af platformejeren og indholdsredaktører (RLS). Siderne kalder requireTheoryEditor først.

export type TheoryCategory = {
  code: string;
  name: string;
  published: boolean;
  hasTests: boolean;
  testImages: number;
  statementsMin: number;
  statementsMax: number;
  timeMinutes: number | null;
  maxErrors: number;
  images: number;
  statements: number;
};

export type Topic = TopicBase & { categories: string[]; images: number; statements: number; explained: number };

export async function loadBank(): Promise<{ categories: TheoryCategory[]; tree: (Topic & { children: Topic[] })[] }> {
  const supabase = await createClient();
  const [{ data: cats }, { data: rows }, { data: counts }] = await Promise.all([
    supabase.from("theory_categories").select("*").order("sort_order"),
    supabase.from("theory_topics").select("id, parent_id, number, title, categories"),
    supabase.rpc("theory_topic_counts"),
  ]);
  type Count = { topic_id: string; images: number; statements: number; explained: number };
  const count = new Map(((counts ?? []) as Count[]).map((c) => [c.topic_id, c]));
  const topics: Topic[] = (rows ?? []).map((t) => ({
    id: t.id,
    parentId: t.parent_id,
    number: t.number,
    title: t.title,
    categories: t.categories,
    images: count.get(t.id)?.images ?? 0,
    statements: count.get(t.id)?.statements ?? 0,
    explained: count.get(t.id)?.explained ?? 0,
  }));
  const categories = (cats ?? []).map((c) => {
    const mine = topics.filter((t) => t.categories.includes(c.code));
    return {
      code: c.code,
      name: c.name,
      published: c.published,
      hasTests: c.has_tests,
      testImages: c.test_images,
      statementsMin: c.statements_min,
      statementsMax: c.statements_max,
      timeMinutes: c.time_minutes,
      maxErrors: c.max_errors,
      images: mine.reduce((n, t) => n + t.images, 0),
      statements: mine.reduce((n, t) => n + t.statements, 0),
    };
  });
  return { categories, tree: topicTree(topics) };
}

export type Statement = { id: string; text: string; correct: boolean; explanation: string | null };
export type TheoryImage = { id: string; note: string | null; url: string | null; statements: Statement[] };

export type TopicPage = {
  topic: TopicBase & { categories: string[] };
  parent: (TopicBase & { categories: string[] }) | null;
  children: TopicBase[];
  images: TheoryImage[];
  loose: Statement[];
  allTopics: TopicBase[];
};

export async function loadTopic(id: string): Promise<TopicPage | null> {
  const supabase = await createClient();
  const [{ data: all }, { data: images }, { data: statements }] = await Promise.all([
    supabase.from("theory_topics").select("id, parent_id, number, title, categories"),
    supabase.from("theory_images").select("id, note, storage_path, created_at").eq("topic_id", id).order("created_at"),
    supabase.from("theory_statements").select("id, image_id, text, correct, explanation, created_at").eq("topic_id", id).order("created_at"),
  ]);
  const topics = (all ?? []).map((t) => ({ id: t.id, parentId: t.parent_id, number: t.number, title: t.title, categories: t.categories }));
  const topic = topics.find((t) => t.id === id);
  if (!topic) return null;
  const urls = await signTheoryImages((images ?? []).map((i) => i.storage_path));
  const toStatement = (s: { id: string; text: string; correct: boolean; explanation: string | null }): Statement => ({
    id: s.id,
    text: s.text,
    correct: s.correct,
    explanation: s.explanation,
  });
  return {
    topic,
    parent: topics.find((t) => t.id === topic.parentId) ?? null,
    children: topics.filter((t) => t.parentId === id),
    images: (images ?? []).map((i) => ({
      id: i.id,
      note: i.note,
      url: urls.get(i.storage_path) ?? null,
      statements: (statements ?? []).filter((s) => s.image_id === i.id).map(toStatement),
    })),
    loose: (statements ?? []).filter((s) => !s.image_id).map(toStatement),
    allTopics: topics,
  };
}

// Billederne ligger i den private bucket "theory"; links gælder en time.
async function signTheoryImages(paths: string[]): Promise<Map<string, string>> {
  if (!paths.length) return new Map();
  const { data } = await createAdminClient().storage.from("theory").createSignedUrls(paths, 3600);
  return new Map((data ?? []).filter((d) => d.signedUrl && d.path).map((d): [string, string] => [d.path!, d.signedUrl!]));
}

export type Editor = { userId: string; name: string; phone: string };

// Kun til platformejeren (siden tjekker det). Navne læses med admin-klienten, fordi redaktører ikke er på en skole.
export async function loadEditors(): Promise<Editor[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("theory_editors").select("user_id, created_at").order("created_at");
  const ids = (data ?? []).map((e) => e.user_id);
  if (!ids.length) return [];
  const { data: profiles } = await createAdminClient().from("profiles").select("id, full_name, phone").in("id", ids);
  return ids.map((id) => {
    const p = profiles?.find((x) => x.id === id);
    return { userId: id, name: p?.full_name ?? "Ukendt", phone: p?.phone ?? "" };
  });
}
