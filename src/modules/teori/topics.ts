// Emner sorteres efter nummer som i undervisningsplanen (3.9 før 3.10), og emner uden nummer til sidst efter titel.
export type TopicBase = { id: string; parentId: string | null; number: string | null; title: string };

export function compareTopics(a: Pick<TopicBase, "number" | "title">, b: Pick<TopicBase, "number" | "title">): number {
  if (a.number && b.number) {
    const x = a.number.split(".").map(Number);
    const y = b.number.split(".").map(Number);
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
      const d = (x[i] ?? -1) - (y[i] ?? -1);
      if (d) return d;
    }
  } else if (a.number || b.number) {
    return a.number ? -1 : 1;
  }
  return a.title.localeCompare(b.title, "da");
}

export const topicLabel = (t: Pick<TopicBase, "number" | "title">) => (t.number ? `${t.number} ${t.title}` : t.title);

// Hovedemner med deres underemner, begge sorteret.
export function topicTree<T extends TopicBase>(topics: T[]): (T & { children: T[] })[] {
  return topics
    .filter((t) => !t.parentId)
    .sort(compareTopics)
    .map((t) => ({ ...t, children: topics.filter((c) => c.parentId === t.id).sort(compareTopics) }));
}

export const CATEGORY_CODES = ["C", "CE", "D"] as const;
export const categoryShort = (code: string) => (code === "CE" ? "C/E" : code);
