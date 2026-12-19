// YouTube-links på kapitelsider. Kun videoens id (11 tegn) gemmes; afspilleren bygges her.

const ID = /^[A-Za-z0-9_-]{11}$/;

// Et link (watch, youtu.be, shorts, embed, live) eller et id → id. Tomt → null. Ikke YouTube → "invalid".
export function parseYouTubeId(input: string): string | null | "invalid" {
  const value = input.trim();
  if (!value) return null;
  if (ID.test(value)) return value;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
  } catch {
    return "invalid";
  }
  const host = url.hostname.replace(/^(www|m|music)\./, "");
  let id: string | null = null;
  if (host === "youtu.be") id = url.pathname.split("/")[1] ?? null;
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    const [, kind, rest] = url.pathname.split("/");
    id = kind === "watch" ? url.searchParams.get("v") : ["shorts", "embed", "live", "v"].includes(kind ?? "") ? (rest ?? null) : null;
  }
  return id && ID.test(id) ? id : "invalid";
}

export const youTubeEmbed = (id: string) => `https://www.youtube-nocookie.com/embed/${id}?rel=0`;
export const youTubeLink = (id: string) => `https://youtu.be/${id}`;
