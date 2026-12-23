// De adressen en sleutels van de lokale Supabase (`npm run db:start`), rechtstreeks uit de CLI.
// De tests gebruiken altijd deze lokale stack, nooit het echte project uit .env.local.
import { execFileSync } from "node:child_process";

let bewaard;

export function lokaleSupabase() {
  if (bewaard) return bewaard;
  let uit;
  try {
    uit = execFileSync("npx", ["supabase", "status", "-o", "json"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  } catch {
    throw new Error("De lokale Supabase draait niet. Start hem met `npm run db:start` (Docker moet aan staan).");
  }
  const s = JSON.parse(uit.slice(uit.indexOf("{")));
  bewaard = { url: s.API_URL, sleutel: s.PUBLISHABLE_KEY ?? s.ANON_KEY, geheim: s.SECRET_KEY ?? s.SERVICE_ROLE_KEY, db: s.DB_URL };
  return bewaard;
}

/** De omgevingsvariabelen waarmee de app tegen de lokale stack draait (voor de e2e-tests). */
export function lokaleOmgeving() {
  const s = lokaleSupabase();
  return { NEXT_PUBLIC_SUPABASE_URL: s.url, NEXT_PUBLIC_SUPABASE_KEY: s.sleutel };
}
