import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { SUPABASE_KEY, SUPABASE_URL, supabaseIngesteld } from "@/supabase/omgeving";

/**
 * Alleen voor de pagina's van de samensteller: ververst zijn inlogsessie (cookies) en stuurt wie
 * niet is ingelogd naar /inloggen. Dit is gemak, geen beveiliging: wat iemand mag zien en doen
 * bepalen de policies in de database, en de pagina's controleren de gebruiker zelf nog eens.
 * De klantpagina (/k/…) komt hier niet langs.
 */
export async function proxy(request: NextRequest) {
  const pad = request.nextUrl.pathname;
  if (!supabaseIngesteld()) return pad === "/inloggen" ? NextResponse.next() : NextResponse.redirect(new URL("/inloggen", request.url));

  let antwoord = NextResponse.next({ request });
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (lijst) => {
        for (const { name, value } of lijst) request.cookies.set(name, value);
        antwoord = NextResponse.next({ request });
        for (const { name, value, options } of lijst) antwoord.cookies.set(name, value, options);
      },
    },
  });
  const { data } = await supabase.auth.getUser();
  const naar = (doel: string) => {
    const r = NextResponse.redirect(new URL(doel, request.url));
    // de ververste cookies gaan mee met de doorverwijzing
    for (const c of antwoord.cookies.getAll()) r.cookies.set(c);
    return r;
  };
  if (!data.user && pad.startsWith("/samensteller")) return naar("/inloggen");
  if (data.user && pad === "/inloggen") return naar("/samensteller");
  return antwoord;
}

export const config = { matcher: ["/samensteller/:path*", "/inloggen"] };
