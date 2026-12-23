// Controleert de USDZ-bestanden uit `npm run test:ar` (uitvoer/ar) met de gereedschappen van Apple:
// `usdchecker --arkit`: voldoet het bestand aan wat AR Quick Look verwacht?
// Alleen op macOS; elders slaat het script zichzelf over.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";

const map = path.resolve("uitvoer/ar");
if (process.platform !== "darwin" || !existsSync("/usr/bin/usdchecker")) {
  console.log("usdchecker is er niet (alleen macOS): overgeslagen");
  process.exit(0);
}
const bestanden = readdirSync(map).filter((f) => f.endsWith(".usdz")).sort();
if (!bestanden.length) {
  console.error("Geen USDZ-bestanden in uitvoer/ar: draai eerst `npm run test:ar`.");
  process.exit(1);
}
let fouten = 0;
for (const f of bestanden) {
  const r = spawnSync("/usr/bin/usdchecker", ["--arkit", path.join(map, f)], { encoding: "utf8" });
  const uit = `${r.stdout}${r.stderr}`.trim();
  const goed = r.status === 0 && /Success/i.test(uit);
  if (!goed) fouten++;
  console.log(`${goed ? "goed " : "FOUT "} ${f}${goed ? "" : `\n${uit}`}`);
}
console.log(fouten ? `${fouten} van ${bestanden.length} bestanden afgekeurd` : `alle ${bestanden.length} USDZ-bestanden goedgekeurd door usdchecker --arkit`);
process.exit(fouten ? 1 : 0);
