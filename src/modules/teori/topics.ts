// Emner sorteres efter nummer som i undervisningsplanen (3.9 før 3.10), og emner uden nummer til sidst efter titel.
export type TopicBase = { id: string; parentId: string | null; number: string | null; title: string };

export function compareTopics(a: Pick<TopicBase, "number" | "title">, b: Pick<TopicBase, "number" | "title">): number {
  if (a.number && b.number) {
    const x = a.number.split(".").map((n) => parseInt(n, 10));
    const y = b.number.split(".").map((n) => parseInt(n, 10));
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
      const d = (x[i] ?? -1) - (y[i] ?? -1);
      if (d) return d;
    }
    if (a.number !== b.number) return a.number < b.number ? -1 : 1; // 1.3 før 1.3a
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
// EU-stof (kun Undervisning; prøverne ligger i Kurser). Et emne er enten kørekort eller EU.
export const EU_CODES = ["EUG", "EUB"] as const;
export const isEuTopic = (categories: string[]) => categories.length > 0 && categories.every((c) => (EU_CODES as readonly string[]).includes(c));
export const categoryShort = (code: string) => ({ CE: "C/E", EUG: "EU Gods", EUB: "EU Bus" })[code] ?? code;

// Numrene i en modulplans emnetekst ("Afsnit 7 (uddrag) – …", "7.13 Højresving …*").
export function planNumbers(text: string): string[] {
  return text
    .split("\n")
    .map((l) => l.trim().match(/^(?:Afsnit\s+)?(\d+(?:\.\d+)*)\b/)?.[1])
    .filter((n): n is string => !!n);
}

// Modulet, et afsnit hører til: det første modul, der nævner nummeret, ellers det første, der nævner et overafsnit.
export function moduleOf(number: string | null, modules: { number: number; topics: string }[]): number | null {
  if (!number) return null;
  const lists = modules.map((m) => ({ number: m.number, nums: planNumbers(m.topics) }));
  const parts = number.split(".");
  for (let n = parts.length; n >= 1; n--) {
    const key = parts.slice(0, n).join(".");
    const hit = lists.find((m) => m.nums.includes(key));
    if (hit) return hit.number;
  }
  return null;
}
