// Maakt een samensteller aan (er is geen openbare registratie).
//
//   npm run gebruiker -- naam@bedrijf.nl            → maakt het account en toont één keer een wachtwoord
//   npm run gebruiker -- naam@bedrijf.nl --lokaal   → in de lokale Supabase (npm run db:start)
//
// Gebruikt de secret key uit .env.local (SUPABASE_SECRET_KEY). Die sleutel hoort alleen op de
// computer van de beheerder: de app zelf gebruikt hem niet en hij hoort niet in Vercel.
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";

const [email, ...rest] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const lokaal = process.argv.includes("--lokaal");
if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
  console.error("Gebruik: npm run gebruiker -- <e-mailadres> [wachtwoord] [--lokaal]");
  process.exit(1);
}

let url, geheim;
if (lokaal) {
  const { lokaleSupabase } = await import("./lokaal.mjs");
  ({ url, geheim } = lokaleSupabase());
} else {
  const env = Object.fromEntries(
    (existsSync(".env.local") ? readFileSync(".env.local", "utf8") : "").split("\n").map((r) => r.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/)).filter(Boolean).map((m) => [m[1], m[2].replace(/^["']|["']$/g, "")]),
  );
  url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? env.NEXT_PUBLIC_SUPABASE_URL;
  geheim = process.env.SUPABASE_SECRET_KEY ?? env.SUPABASE_SECRET_KEY;
}
if (!url || !geheim) {
  console.error("NEXT_PUBLIC_SUPABASE_URL en SUPABASE_SECRET_KEY ontbreken (zet ze in .env.local, zie .env.example).");
  process.exit(1);
}

const wachtwoord = rest[0] ?? randomBytes(15).toString("base64url");
const beheer = createClient(url, geheim, { auth: { persistSession: false, autoRefreshToken: false } });
const { data, error } = await beheer.auth.admin.createUser({ email, password: wachtwoord, email_confirm: true });
if (error) {
  console.error(`Aanmaken mislukt: ${error.message}`);
  process.exit(1);
}
console.log(`Samensteller aangemaakt: ${data.user.email}`);
if (!rest[0]) console.log(`Wachtwoord (wordt maar één keer getoond): ${wachtwoord}`);
