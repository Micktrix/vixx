import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { supabasePublishableKey, supabaseUrl } from "@/core/supabase/env";

// Klient for den indloggede bruger. Alt går gennem RLS. Opret en ny pr. forespørgsel.
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(supabaseUrl(), supabasePublishableKey(), {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Kaldt fra en Server Component, som ikke må sætte cookies. proxy.ts fornyer sessionen.
        }
      },
    },
  });
}
