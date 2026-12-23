// Controleert na `npm run build` dat de browserbundel (.next/static) en public/ niets bevatten dat er
// niet in hoort:
//   - geen geheime sleutels (Supabase secret/service_role, tokens);
//   - geen formulier- of funnel-ID's van Bouw Team Nederland of OG Veranda;
//   - geen teksten uit hun prijs-, lead- en formuliercode (inkoopprijzen, opslagen, veldnamen).
// De lijst met hashes staat in scripts/verboden.json (zie scripts/verboden-maken.mjs).
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const sha = (t) => createHash("sha256").update(t).digest("hex").slice(0, 16);
const lijst = JSON.parse(readFileSync(new URL("./verboden.json", import.meta.url), "utf8"));
const verbodenIds = new Set(lijst.ids);
const verbodenTeksten = new Set(lijst.teksten);

const PATRONEN = [
  [/sb_secret_[A-Za-z0-9_-]{8,}/, "Supabase secret key"],
  [/SUPABASE_SECRET_KEY|SUPABASE_SERVICE_ROLE/, "naam van de geheime sleutel"],
  [/phc_[A-Za-z0-9]{20,}/, "PostHog-sleutel"],
  [/GTM-[A-Z0-9]{5,}/, "Google Tag Manager-ID"],
  [/\binkoop(prijs|prijzen)?\b/i, "inkoopprijs"],
  [/\b(leadprijs|serverprijs|prijsopbouw)\b/i, "prijscode"],
  [/reuzenpanda/i, "verwijzing naar de formulieren van Reuzenpanda"],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, "privésleutel"],
];

function bestanden(map) {
  if (!existsSync(map)) return [];
  return readdirSync(map).flatMap((naam) => {
    const p = path.join(map, naam);
    return statSync(p).isDirectory() ? bestanden(p) : /\.(js|mjs|css|html|json|txt|map)$/.test(naam) ? [p] : [];
  });
}

if (!existsSync(".next/static")) {
  console.error("Geen .next/static: draai eerst `npm run build`.");
  process.exit(1);
}
const fouten = [];
let aantal = 0;
for (const p of [...bestanden(".next/static"), ...bestanden("public")]) {
  if (p.includes(`${path.sep}draco${path.sep}`)) continue; // Draco-decoder van derden (geminificeerd)
  aantal++;
  const inhoud = readFileSync(p, "utf8");
  for (const [patroon, wat] of PATRONEN) {
    const m = inhoud.match(patroon);
    if (m) fouten.push(`${p}: ${wat} ("${m[0].slice(0, 12)}…")`);
  }
  // een JWT met de rol service_role (de oude vorm van de geheime sleutel)
  for (const m of inhoud.matchAll(/eyJ[A-Za-z0-9_-]{10,}\.(eyJ[A-Za-z0-9_-]{10,})\.[A-Za-z0-9_-]{10,}/g)) {
    try {
      if (/service_role/.test(Buffer.from(m[1], "base64url").toString("utf8"))) fouten.push(`${p}: service_role-sleutel`);
    } catch {
      // geen geldige base64: geen JWT
    }
  }
  for (const m of inhoud.matchAll(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi)) {
    if (verbodenIds.has(sha(m[0].toLowerCase()))) fouten.push(`${p}: formulier- of funnel-ID van BTN/OG (${m[0].slice(0, 8)}…)`);
  }
  for (const m of inhoud.matchAll(/"((?:[^"\\\n]|\\.){12,})"|'((?:[^'\\\n]|\\.){12,})'|`((?:[^`\\$]|\\.){12,})`/g)) {
    const t = m[1] ?? m[2] ?? m[3];
    if (verbodenTeksten.has(sha(t))) fouten.push(`${p}: tekst uit de prijs-, lead- of formuliercode ("${t.slice(0, 16)}…")`);
  }
}
if (fouten.length) {
  console.error(`De bundel bevat iets dat er niet in hoort:\n${[...new Set(fouten)].join("\n")}`);
  process.exit(1);
}
console.log(`Bundel schoon: ${aantal} bestanden nagekeken op sleutels, ${verbodenIds.size} ID's en ${verbodenTeksten.size} teksten van BTN/OG.`);
