// Zet de beelden van de AR-exportmodellen (uitvoer/ar, gemaakt door `npm run test:ar`) per product op
// één blad: uitvoer/ar/index.html en uitvoer/ar/blad-<product>.png.
import { chromium } from "@playwright/test";
import { readdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const map = path.resolve("uitvoer/ar");
const beelden = readdirSync(map).filter((f) => /-(voor|achter)\.png$/.test(f)).sort();
const producten = [...new Set(beelden.map((f) => f.split("-")[0]))];
const blok = (p) => {
  const gevallen = [...new Set(beelden.filter((f) => f.startsWith(p + "-")).map((f) => f.replace(/-(voor|achter)\.png$/, "")))];
  return `<h2>${p}</h2>${gevallen.map((g) => `<div class="rij"><figure><img src="${g}-voor.png"><figcaption>${g} · van voren</figcaption></figure><figure><img src="${g}-achter.png"><figcaption>${g} · van achteren</figcaption></figure><figure><img src="${g}-usdz.png"><figcaption>${g} · USDZ teruggelezen</figcaption></figure></div>`).join("")}`;
};
const html = (inhoud) => `<!doctype html><meta charset="utf-8"><title>AR-exportmodellen</title><style>body{font:13px system-ui;margin:12px;background:#fff}h2{margin:8px 0 4px}.rij{display:flex;gap:8px;margin-bottom:8px}figure{margin:0;flex:1}img{width:100%;border:1px solid #ccd}figcaption{color:#556}</style>${inhoud}`;
writeFileSync(`${map}/index.html`, html(producten.map(blok).join("")));

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1500, height: 800 } });
for (const p of producten) {
  writeFileSync(`${map}/_blad.html`, html(blok(p)));
  await page.goto(`file://${map}/_blad.html`);
  await page.waitForLoadState("load");
  await page.screenshot({ path: `${map}/blad-${p}.png`, fullPage: true });
}
await browser.close();
console.log("bladen:", producten.join(", "));
