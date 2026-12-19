import { NextResponse } from "next/server";
import { getCurrentUser } from "@/core/auth/session";
import { createAdminClient } from "@/core/supabase/admin";
import { createClient } from "@/core/supabase/server";

// Elevens dokument på et kursus: /api/kurser/dokument/<punkt>. Databasen afgør adgangen og gemmer, at eleven har
// åbnet det (student_training_open); så sendes eleven videre til linket eller et downloadlink, der virker i et minut.
export async function GET(request: Request, { params }: { params: Promise<{ item: string }> }) {
  const { item } = await params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.redirect(new URL("/", request.url));
  if (!/^[0-9a-f-]{36}$/i.test(item)) return new Response("Dokumentet findes ikke.", { status: 404 });

  const { data, error } = await (await createClient()).rpc("student_training_open", { p_item: item });
  if (error || !data) return new Response("Dokumentet findes ikke, eller det er ikke låst op endnu.", { status: 404 });
  const doc = data as {
    kind: string;
    url: string | null;
    storage_path: string | null;
    file_name: string | null;
  };
  if (doc.kind === "link" && doc.url) return NextResponse.redirect(doc.url);
  if (!doc.storage_path) return new Response("Dokumentet findes ikke.", { status: 404 });

  const download = new URL(request.url).searchParams.get("hent") !== null;
  const { data: signed } = await createAdminClient()
    .storage.from("materials")
    .createSignedUrl(doc.storage_path, 60, download ? { download: doc.file_name ?? true } : undefined);
  if (!signed?.signedUrl) return new Response("Filen kunne ikke hentes. Prøv igen.", { status: 500 });
  return NextResponse.redirect(signed.signedUrl);
}
