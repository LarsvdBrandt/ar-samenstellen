// Schrijft een .env.local waarmee de app tegen de lokale Supabase draait (`npm run db:start`).
// Gebruik: npm run db:env   (met --overschrijf om een bestaande .env.local te vervangen)
import { existsSync, writeFileSync } from "node:fs";
import { lokaleOmgeving } from "./lokaal.mjs";

if (existsSync(".env.local") && !process.argv.includes("--overschrijf")) {
  console.error(".env.local bestaat al. Gebruik --overschrijf om hem te vervangen door de lokale waarden.");
  process.exit(1);
}
const o = lokaleOmgeving();
writeFileSync(".env.local", `# Lokale Supabase (npm run db:start). Gemaakt door scripts/lokaal-env.mjs.\n${Object.entries(o).map(([k, v]) => `${k}=${v}`).join("\n")}\n`);
console.log(".env.local geschreven voor de lokale Supabase");
