import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { SUPABASE_KEY, SUPABASE_URL } from "./omgeving";

/** De client van de ingelogde samensteller op de server (pagina's en route handlers), via de cookies. */
export async function serverClient() {
  const jar = await cookies();
  return createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (lijst) => {
        try {
          for (const { name, value, options } of lijst) jar.set(name, value, options);
        } catch {
          // in een Server Component mag je geen cookies zetten; de proxy ververst de sessie al
        }
      },
    },
  });
}
