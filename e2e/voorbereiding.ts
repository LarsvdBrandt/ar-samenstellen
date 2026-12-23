import { createClient } from "@supabase/supabase-js";
import { lokaleSupabase } from "../scripts/lokaal.mjs";

/** Een samensteller voor de test, in de lokale Supabase. */
export const TESTER = { email: "e2e-samensteller@test.invalid", wachtwoord: "E2e-wachtwoord-voor-de-lokale-stack" };

export default async function voorbereiding() {
  const { url, geheim } = lokaleSupabase() as { url: string; geheim: string };
  const beheer = createClient(url, geheim, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await beheer.auth.admin.createUser({ email: TESTER.email, password: TESTER.wachtwoord, email_confirm: true });
  if (error && !/already|registered|exists/i.test(error.message)) throw error;
}
