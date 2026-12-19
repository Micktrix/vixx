import { createAdminClient } from "@/core/supabase/admin";
import { sendAllBackups } from "@/modules/drift/backup-send";

// Natlig backup af timer (Vercel Cron, se vercel.json). Samme kørsel anonymiserer kursusresultater 3 år efter
// færdigmelding (training_anonymize). Vercel sender CRON_SECRET som Bearer-token;
// uden den gyldige nøgle sker der intet.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Ingen adgang", { status: 401 });
  }
  const results = await sendAllBackups();
  const { data: anonymized } = await createAdminClient().rpc("training_anonymize");
  return Response.json({
    sent: results.filter((r) => !r.error).length,
    failed: results.filter((r) => r.error).length,
    anonymized: anonymized ?? 0,
  });
}
