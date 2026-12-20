import "server-only";
import { createAdminClient } from "@/core/supabase/admin";
import { createClient } from "@/core/supabase/server";
import { compareTopics, topicLabel } from "@/modules/teori/topics";

// Faste klasseprøver i teoribanken (trin E12 c1), læst som redaktør (RLS).

export type ClassTestSummary = { id: string; category: string; title: string; published: boolean; cards: number; statements: number };

export async function loadClassTests(): Promise<ClassTestSummary[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("theory_class_tests")
    .select("id, category, title, published, created_at, theory_class_test_cards(id, theory_class_test_items(count))")
    .order("created_at");
  return (data ?? []).map((t) => {
    const cards = (t.theory_class_test_cards ?? []) as unknown as { theory_class_test_items: { count: number }[] }[];
    return {
      id: t.id,
      category: t.category,
      title: t.title,
      published: t.published,
      cards: cards.length,
      statements: cards.reduce((n, c) => n + (c.theory_class_test_items?.[0]?.count ?? 0), 0),
    };
  });
}

export type PickStatement = { id: string; text: string; correct: boolean; explained: boolean };
export type ClassCard = { id: string; imageId: string | null; imageUrl: string | null; topic: string; chosen: PickStatement[]; all: PickStatement[] };
export type PickImage = { id: string; url: string | null; note: string | null; statements: PickStatement[]; used: boolean };
export type PickTopic = { id: string; label: string; depth: number };

export type ClassTestPage = {
  test: { id: string; category: string; categoryName: string; title: string; published: boolean; testImages: number };
  cards: ClassCard[];
  topics: PickTopic[];
  pick: { topicId: string; images: PickImage[]; loose: (PickStatement & { used: boolean })[] } | null;
};

async function sign(paths: string[]): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  if (!paths.length) return map;
  const { data } = await createAdminClient().storage.from("theory").createSignedUrls(paths, 3600);
  for (const d of data ?? []) if (d.path && d.signedUrl) map.set(d.path, d.signedUrl);
  return map;
}

const toPick = (s: { id: string; text: string; correct: boolean; explanation: string | null }): PickStatement => ({
  id: s.id,
  text: s.text,
  correct: s.correct,
  explained: !!s.explanation?.trim(),
});

export async function loadClassTest(id: string, pickTopic: string | null): Promise<ClassTestPage | null> {
  const supabase = await createClient();
  const { data: test } = await supabase.from("theory_class_tests").select("id, category, title, published").eq("id", id).maybeSingle();
  if (!test) return null;
  const [{ data: cat }, { data: cards }, { data: topics }] = await Promise.all([
    supabase.from("theory_categories").select("name, test_images").eq("code", test.category).single(),
    supabase
      .from("theory_class_test_cards")
      .select("id, position, created_at, image_id, theory_class_test_items(statement_id, position)")
      .eq("test_id", id)
      .order("position")
      .order("created_at"),
    supabase.from("theory_topics").select("id, parent_id, number, title").contains("categories", [test.category]),
  ]);
  const topicList = (topics ?? []).map((t) => ({ id: t.id, parentId: t.parent_id, number: t.number, title: t.title }));
  const label = new Map(topicList.map((t) => [t.id, topicLabel(t)]));

  // Kortenes billeder og påstande.
  const cardRows = cards ?? [];
  const imageIds = cardRows.map((c) => c.image_id).filter((x): x is string => !!x);
  const chosenIds = cardRows.flatMap((c) => ((c.theory_class_test_items ?? []) as { statement_id: string }[]).map((i) => i.statement_id));
  const [{ data: images }, { data: statements }] = await Promise.all([
    imageIds.length ? supabase.from("theory_images").select("id, topic_id, storage_path").in("id", imageIds) : Promise.resolve({ data: [] }),
    supabase
      .from("theory_statements")
      .select("id, topic_id, image_id, text, correct, explanation, created_at")
      .or([imageIds.length ? `image_id.in.(${imageIds.join(",")})` : null, chosenIds.length ? `id.in.(${chosenIds.join(",")})` : null].filter(Boolean).join(",") || "id.is.null")
      .order("created_at"),
  ]);
  const imageMap = new Map((images ?? []).map((i) => [i.id, i]));

  // Valgmuligheder: billeder og løse påstande i det valgte emne.
  let pick: ClassTestPage["pick"] = null;
  if (pickTopic && label.has(pickTopic)) {
    const [{ data: pImages }, { data: pStatements }] = await Promise.all([
      supabase.from("theory_images").select("id, note, storage_path, created_at").eq("topic_id", pickTopic).order("created_at"),
      supabase.from("theory_statements").select("id, image_id, text, correct, explanation, created_at").eq("topic_id", pickTopic).order("created_at"),
    ]);
    const paths = (pImages ?? []).map((i) => i.storage_path);
    const urls = await sign([...paths, ...(images ?? []).map((i) => i.storage_path)]);
    pick = {
      topicId: pickTopic,
      images: (pImages ?? [])
        .map((i) => ({
          id: i.id,
          url: urls.get(i.storage_path) ?? null,
          note: i.note,
          statements: (pStatements ?? []).filter((s) => s.image_id === i.id).map(toPick),
          used: imageIds.includes(i.id),
        }))
        .filter((i) => i.statements.length > 0),
      loose: (pStatements ?? []).filter((s) => !s.image_id).map((s) => ({ ...toPick(s), used: chosenIds.includes(s.id) })),
    };
    return { test: testInfo(), cards: buildCards(urls), topics: pickTopics(), pick };
  }
  const urls = await sign((images ?? []).map((i) => i.storage_path));
  return { test: testInfo(), cards: buildCards(urls), topics: pickTopics(), pick };

  function testInfo() {
    return { id: test!.id, category: test!.category, categoryName: cat?.name ?? test!.category, title: test!.title, published: test!.published, testImages: cat?.test_images ?? 25 };
  }
  function buildCards(urls: Map<string, string>): ClassCard[] {
    return cardRows.map((c) => {
      const items = ((c.theory_class_test_items ?? []) as { statement_id: string; position: number }[]).sort((a, b) => a.position - b.position);
      const img = c.image_id ? imageMap.get(c.image_id) : undefined;
      const all = (statements ?? []).filter((s) => (c.image_id ? s.image_id === c.image_id : items.some((i) => i.statement_id === s.id))).map(toPick);
      const first = (statements ?? []).find((s) => s.id === items[0]?.statement_id);
      return {
        id: c.id,
        imageId: c.image_id,
        imageUrl: img ? (urls.get(img.storage_path) ?? null) : null,
        topic: label.get(img?.topic_id ?? first?.topic_id ?? "") ?? "",
        chosen: items.map((i) => all.find((s) => s.id === i.statement_id)).filter((s): s is PickStatement => !!s),
        all,
      };
    });
  }
  function pickTopics(): PickTopic[] {
    const roots = topicList.filter((t) => !t.parentId).sort(compareTopics);
    return roots.flatMap((r) => [
      { id: r.id, label: topicLabel(r), depth: 0 },
      ...topicList
        .filter((t) => t.parentId === r.id)
        .sort(compareTopics)
        .map((c) => ({ id: c.id, label: topicLabel(c), depth: 1 })),
    ]);
  }
}
