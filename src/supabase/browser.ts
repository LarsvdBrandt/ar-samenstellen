"use client";

import { createBrowserClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_KEY, SUPABASE_URL } from "./omgeving";

let samensteller: SupabaseClient | null = null;

/** De client van de ingelogde samensteller: de sessie staat in cookies, zodat ook de server hem kent. */
export function samenstellerClient(): SupabaseClient {
  samensteller ??= createBrowserClient(SUPABASE_URL, SUPABASE_KEY);
  return samensteller;
}

let klant: SupabaseClient | null = null;

/**
 * De client van de klant: altijd anoniem. Hij bewaart en leest geen inlogsessie, dus ook als op
 * hetzelfde toestel een samensteller is ingelogd, kijkt de klantpagina met de rechten van een klant.
 */
export function klantClient(): SupabaseClient {
  klant ??= createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "ar-samenstellen-klant" },
  });
  return klant;
}
