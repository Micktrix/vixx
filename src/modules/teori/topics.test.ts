import { describe, expect, it } from "vitest";
import { compareTopics, topicLabel, topicTree } from "@/modules/teori/topics";

const t = (id: string, number: string | null, title: string, parentId: string | null = null) => ({ id, number, title, parentId });

describe("compareTopics", () => {
  it("sorterer numre som i undervisningsplanen", () => {
    const sorted = [t("a", "3.10", "B"), t("b", "3.9", "A"), t("c", "3", "C"), t("d", "10", "D")].sort(compareTopics);
    expect(sorted.map((x) => x.number)).toEqual(["3", "3.9", "3.10", "10"]);
  });
  it("sætter emner uden nummer sidst efter titel", () => {
    const sorted = [t("a", null, "Øvrigt"), t("b", null, "Andet"), t("c", "1", "Først")].sort(compareTopics);
    expect(sorted.map((x) => x.title)).toEqual(["Først", "Andet", "Øvrigt"]);
  });
});

describe("topicTree", () => {
  it("samler underemner under hovedemnet", () => {
    const tree = topicTree([t("s2", "3.2", "Højresving", "m"), t("m", "3", "Vigepligt"), t("s1", "3.1", "Ubetinget", "m"), t("x", "2", "Skilte")]);
    expect(tree.map((x) => x.id)).toEqual(["x", "m"]);
    expect(tree[1].children.map((x) => x.id)).toEqual(["s1", "s2"]);
  });
  it("viser nummer og titel", () => {
    expect(topicLabel(t("a", "3.2", "Højresving"))).toBe("3.2 Højresving");
    expect(topicLabel(t("a", null, "Højresving"))).toBe("Højresving");
  });
});
