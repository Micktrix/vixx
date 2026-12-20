import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("@/core/supabase/admin", () => ({ createAdminClient: () => ({}) }));
import { lessonParts, speechText } from "@/modules/teori/voice";
import { audioPath, ssml } from "@/modules/teori/voice-server";

describe("naturlig stemme", () => {
  it("deler en lektionsside i overskrift og afsnit", () => {
    expect(lessonParts("Vigepligt", "Første afsnit.\n\n  \n\nAndet\nafsnit.")).toEqual(["Vigepligt", "Første afsnit.", "Andet\nafsnit."]);
  });
  it("samme tekst giver samme lydfil uanset mellemrum", () => {
    expect(audioPath("Andet\nafsnit. ")).toBe(audioPath("Andet afsnit."));
    expect(audioPath("Ja")).not.toBe(audioPath("Nej"));
    expect(audioPath("Ja")).toMatch(/^audio\/[0-9a-f]{64}\.mp3$/);
  });
  it("escaper teksten i SSML", () => {
    expect(ssml("A < B & \"C\"")).toContain("A &lt; B &amp; &quot;C&quot;");
    expect(ssml("x")).toContain('name="da-DK-ChristelNeural"');
    expect(speechText("  a \n b ")).toBe("a b");
  });
});
