// Eenmalig hulpmiddel: maakt scripts/verboden.json, de lijst waarmee `npm run controle:bundel`
// nagaat dat er niets uit de prijs-, lead- en formuliercode van Bouw Team Nederland en OG Veranda in
// de browserbundel zit.
//
// Er komen alleen SHA-256-hashes in de lijst, geen ID's of teksten zelf:
//   - van elk UUID (formulier- en funnel-ID's) uit de bronnen;
//   - van elke tekst (12 tekens of meer) uit de bestanden die we niet mochten overnemen, voor zover
//     die tekst niet óók in de wel overgenomen code staat (labels van opties komen in beide voor).
//
// Gebruik (de bronnen worden alleen gelezen):
//   node scripts/verboden-maken.mjs <map met BTN-bron (git archive van origin/main)> <map van OG Veranda>
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

const [btn, og] = process.argv.slice(2);
if (!btn || !og) {
  console.error("Gebruik: node scripts/verboden-maken.mjs <BTN-bron> <OG-bron>");
  process.exit(1);
}
// 64 bits van de hash is ruim genoeg om een toevallige treffer uit te sluiten, en houdt het bestand klein
const sha = (t) => createHash("sha256").update(t).digest("hex").slice(0, 16);
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const TEKST = /"((?:[^"\\\n]|\\.){12,})"|'((?:[^'\\\n]|\\.){12,})'|`((?:[^`\\$]|\\.){12,})`/g;

function bestanden(map, filter) {
  if (!existsSync(map)) return [];
  const uit = [];
  for (const naam of readdirSync(map)) {
    if (naam.startsWith(".")) continue;
    const p = path.join(map, naam);
    if (statSync(p).isDirectory()) uit.push(...bestanden(p, filter));
    else if (/\.(ts|tsx|js|mjs|json)$/.test(naam) && !/\.env/.test(naam) && filter(p)) uit.push(p);
  }
  return uit;
}

// wat we niet mochten overnemen: prijzen, leads, formuliervelden, aanvragen, tracking
const VERBODEN = /(prijs|pricing|serverprijs|lead|velden|aanvraag|reuzenpanda|send-request|send\.ts|mand\.ts|beveiliging|belmoment|tracking|funnels|company)/i;
const verboden = [...bestanden(path.join(btn, "src"), (p) => VERBODEN.test(p)), ...bestanden(path.join(og, "components"), (p) => VERBODEN.test(p)), ...bestanden(path.join(og, "lib"), () => true), ...bestanden(path.join(og, "app", "api"), () => true)];
// alles wat ID's kan bevatten
const metIds = [...bestanden(path.join(btn, "src"), () => true), ...bestanden(path.join(og, "components"), () => true), ...bestanden(path.join(og, "lib"), () => true), ...bestanden(path.join(og, "app"), () => true)];
// wat we wel hebben overgenomen (dit project), en de bibliotheken die in de browserbundel zitten:
// algemene teksten daaruit ("content-type") zeggen niets over prijs- of leadcode
const eigen = [
  ...bestanden("src", () => true),
  ...bestanden("node_modules/@supabase", (p) => p.includes(`${path.sep}dist${path.sep}`) && p.endsWith(".js")),
  ...bestanden("node_modules/next/dist/client", (p) => p.endsWith(".js")),
  ...bestanden("node_modules/next/dist/shared", (p) => p.endsWith(".js")),
  ...bestanden("node_modules/zod", (p) => p.endsWith(".js")),
  "node_modules/three/build/three.module.js",
  "node_modules/three/build/three.core.js",
]
  .filter((p) => existsSync(p))
  .map((p) => readFileSync(p, "utf8"))
  .join("\n");

const ids = new Set();
for (const p of metIds) for (const m of readFileSync(p, "utf8").matchAll(UUID)) ids.add(m[0].toLowerCase());
const teksten = new Set();
for (const p of verboden) {
  for (const m of readFileSync(p, "utf8").matchAll(TEKST)) {
    const t = m[1] ?? m[2] ?? m[3];
    if (!eigen.includes(t)) teksten.add(t);
  }
}
writeFileSync(
  "scripts/verboden.json",
  JSON.stringify({ uitleg: "SHA-256 van ID's en teksten uit de niet-overgenomen prijs-, lead- en formuliercode. Gemaakt door scripts/verboden-maken.mjs.", ids: [...ids].map(sha).sort(), teksten: [...teksten].map(sha).sort() }, null, 1) + "\n",
);
console.log(`${verboden.length} verboden bestanden gelezen; ${ids.size} ID's en ${teksten.size} teksten als hash bewaard`);
