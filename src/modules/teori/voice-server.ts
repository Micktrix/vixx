import "server-only";
import { createHash } from "node:crypto";
import { createAdminClient } from "@/core/supabase/admin";
import { speechText } from "@/modules/teori/voice";

// Naturlig stemme (trin E12 f, Michael 20. dec. 2026): Azure AI Speech i EU med den danske stemme Christel. Kun
// bankens tekst sendes (lektionssider og påstande), aldrig elevdata. Lyden laves én gang, når teksten gemmes, og
// gemmes i fillageret "theory" under audio/<hash>.mp3. Uden nøgle (AZURE_SPEECH_KEY) bruges browserens stemme.

export const VOICE = "da-DK-ChristelNeural";
const BUCKET = "theory";

export const voiceConfigured = () => Boolean(process.env.AZURE_SPEECH_KEY && process.env.AZURE_SPEECH_REGION);

export function audioPath(text: string) {
  const hash = createHash("sha256").update(`${VOICE}|${speechText(text)}`).digest("hex");
  return `audio/${hash}.mp3`;
}

const escapeXml = (s: string) =>
  s.replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]!);

export function ssml(text: string) {
  return `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="da-DK"><voice name="${VOICE}">${escapeXml(speechText(text))}</voice></speak>`;
}

async function synthesize(text: string): Promise<ArrayBuffer> {
  const res = await fetch(`https://${process.env.AZURE_SPEECH_REGION}.tts.speech.microsoft.com/cognitiveservices/v1`, {
    method: "POST",
    headers: {
      "Ocp-Apim-Subscription-Key": process.env.AZURE_SPEECH_KEY!,
      "Content-Type": "application/ssml+xml",
      "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
      "User-Agent": "vixx",
    },
    body: ssml(text),
  });
  if (!res.ok) throw new Error(`Azure Speech svarede ${res.status}`);
  return res.arrayBuffer();
}

// Hvilke af teksterne har ingen lydfil endnu?
async function missing(texts: string[]): Promise<string[]> {
  const unique = [...new Map(texts.filter((t) => speechText(t)).map((t) => [audioPath(t), t])).entries()];
  if (!unique.length) return [];
  const { data } = await createAdminClient()
    .storage.from(BUCKET)
    .createSignedUrls(
      unique.map(([p]) => p),
      60,
    );
  const found = new Set((data ?? []).filter((d) => !d.error && d.signedUrl).map((d) => d.path));
  return unique.filter(([p]) => !found.has(p)).map(([, t]) => t);
}

// Laver de manglende lydfiler (højst `limit`). Returnerer antal lavet og antal, der stadig mangler.
export async function ensureAudio(texts: string[], limit = 50): Promise<{ made: number; left: number }> {
  if (!voiceConfigured()) return { made: 0, left: 0 };
  const todo = await missing(texts);
  const storage = createAdminClient().storage.from(BUCKET);
  let made = 0;
  for (const text of todo.slice(0, limit)) {
    try {
      const audio = await synthesize(text);
      const { error } = await storage.upload(audioPath(text), audio, { contentType: "audio/mpeg", upsert: true });
      if (!error) made++;
    } catch (e) {
      console.error("Naturlig stemme:", e instanceof Error ? e.message : e);
      break; // fx forkert nøgle eller kvote: prøv igen senere
    }
  }
  return { made, left: todo.length - made };
}

// Tidsbegrænsede links til lydfilerne (null, hvor der ingen fil er; så bruges browserens stemme).
export async function audioUrls(texts: string[]): Promise<Map<string, string>> {
  const paths = [...new Set(texts.filter((t) => speechText(t)).map(audioPath))];
  if (!paths.length) return new Map();
  const { data } = await createAdminClient().storage.from(BUCKET).createSignedUrls(paths, 3 * 3600);
  const byPath = new Map((data ?? []).filter((d) => !d.error && d.signedUrl).map((d) => [d.path!, d.signedUrl]));
  return new Map(texts.map((t) => [t, byPath.get(audioPath(t))]).filter((e): e is [string, string] => Boolean(e[1])));
}
