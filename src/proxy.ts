import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isStudentHost, isStudentOnlyPath, isStudentPath, staffHostFor } from "@/core/hosts";
import { supabasePublishableKey, supabaseUrl } from "@/core/supabase/env";

const PROTECTED = ["/kontor", "/undervisning", "/laerer", "/elev", "/timeseddel", "/quiz", "/storskaerm", "/platform", "/ny-kode", "/vaelg-skole", "/ingen-skole"];

// Fornyer Supabase-sessionen ved hver navigation og sender ikke-indloggede til forsiden.
// Rollerne tjekkes i layouts på serveren (src/core/auth/session.ts) og i databasen (RLS).
export async function proxy(request: NextRequest) {
  // vixx.dk og www.vixx.dk viser den offentlige forside; selve appen ligger på sit eget domæne.
  const host = (request.headers.get("host") ?? "").split(":")[0];
  if ((host === "vixx.dk" || host === "www.vixx.dk") && request.nextUrl.pathname === "/") {
    return NextResponse.rewrite(new URL("/om", request.url));
  }

  // Elevens indgang (elev.vixx.dk) har kun elevens sider; resten sendes til personalets indgang (app.vixx.dk).
  // Når STUDENT_HOST er sat, sendes elevens sider på personalets indgang den anden vej.
  const path0 = request.nextUrl.pathname;
  if (isStudentHost(host) && !isStudentPath(path0)) {
    return NextResponse.redirect(otherHost(request, staffHostFor(host)));
  }
  const studentHost = process.env.STUDENT_HOST;
  if (studentHost && !isStudentHost(host) && host !== "localhost" && isStudentOnlyPath(path0)) {
    return NextResponse.redirect(otherHost(request, studentHost));
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(supabaseUrl(), supabasePublishableKey(), {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value));
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const path = request.nextUrl.pathname;

  if (!data?.claims && PROTECTED.some((p) => path === p || path.startsWith(`${p}/`))) {
    const redirect = NextResponse.redirect(new URL("/", request.url));
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    return redirect;
  }

  // Husk hvilken del man bruger, så personer med både kontor og lærer lander samme sted næste gang.
  const under = (p: string) => path === p || path.startsWith(`${p}/`);
  const part = under("/kontor") || under("/undervisning") ? "kontor" : under("/laerer") ? "laerer" : null;
  if (data?.claims && part && request.cookies.get("vixx_part")?.value !== part) {
    response.cookies.set("vixx_part", part, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax", httpOnly: true });
  }

  return response;
}

// Samme side og søgning på en anden indgang.
function otherHost(request: NextRequest, host: string) {
  const url = request.nextUrl.clone();
  const port = url.port;
  url.host = host;
  url.port = host.endsWith("localhost") ? port : "";
  return url;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
