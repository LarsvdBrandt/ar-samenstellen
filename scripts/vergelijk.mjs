// Legt de 3D van dit project naast het origineel (de ongewijzigde BTN-viewers op three 0.181).
//
// Nodig: `npm run dev` (dit project) en het proefproject met de originele viewers (zie README,
// "Vergelijken met het origineel"). Per geval komen er drie beelden: nieuw, origineel en naast elkaar.
// Gebruik: node scripts/vergelijk.mjs <url-nieuw> <url-origineel> <uitvoermap> [geval,geval]
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";

const [nieuw = "http://localhost:3000", origineel = "http://localhost:3200", uit = "uitvoer/vergelijk", kies] = process.argv.slice(2);
mkdirSync(uit, { recursive: true });

/** `config`: afwijkingen van de standaard; `focus`/`avond`: de camerasprong en het licht die erbij horen. */
const GEVALLEN = [
  { naam: "veranda-standaard", product: "veranda" },
  { naam: "veranda-vol", product: "veranda", config: { width: 700, depth: 400, color: "creme", roof: "polycarbonaat-opaal", gutter: "klassiek", leftSide: "glazen-schuifwanden", leftSpie: "glazen-spie", rightSide: "aluminium-zijwand", rightSpie: "aluminium-spie", front: "aluminium-schuifpui", sunshade: "ja" } },
  { naam: "veranda-vrijstaand-screens", product: "veranda", config: { placement: "vrijstaand", color: "zwart", screens: ["voor", "links"], screenColor: "wit", backSide: "glazen-schuifwanden", slidingGlass: "getint" } },
  { naam: "veranda-led-avond", product: "veranda", config: { lighting: "warm-wit" }, focus: "licht", avond: true },
  { naam: "cube-standaard", product: "cube" },
  { naam: "cube-vol", product: "cube", config: { width: 800, depth: 450, color: "zwart", roof: "glas-getint", leftSide: "glas-helder", rightSide: "schuifpui", front: "glas-getint" } },
  { naam: "cube-led-avond", product: "cube", config: { lighting: "led" }, focus: "licht", avond: true },
  { naam: "lamellendak-standaard", product: "lamellendak" },
  { naam: "lamellendak-vrijstaand", product: "lamellendak", config: { plaatsing: "vrijstaand", color: "wit", width: 600, depth: 400, gebruik: "zon", leftSide: "glas-helder", back: "schuifpui" } },
  { naam: "lamellendak-onder", product: "lamellendak", config: { gebruik: "regen" }, focus: "onder" },
  { naam: "rolluik-standaard", product: "rolluik", wacht: 9000 },
  { naam: "rolluik-solar-wit", product: "rolluik", config: { kleur: "wit", motor: "solar", breedte: 240, hoogte: 220 }, wacht: 9000 },
  { naam: "dakkapel-standaard", product: "dakkapel" },
  { naam: "dakkapel-kader-hout", product: "dakkapel", config: { type: "kader", boeideel: "hout", color: "creme", frame: "wit", trim: "kraal", trimColor: "zwart", zonwering: "zipscreen", width: 5000, height: 1750, dak: "steil" }, wacht: 9000 },
  { naam: "dakkapel-trim", product: "dakkapel", config: { material: "trespa", color: "dennengroen", zonwering: "rolluik", trimColor: "blanco" }, focus: "trim" },
].filter((g) => !kies || kies.split(",").some((k) => g.naam.startsWith(k)));

const browser = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const fouten = [];

async function beeld(url, pad, wacht) {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
  page.on("pageerror", (e) => fouten.push(`${pad}: ${e.message}`));
  await page.goto(url, { waitUntil: "load" });
  await page.waitForSelector(".og-vc-viewer__canvas canvas", { timeout: 60_000 });
  await page.waitForFunction(() => !document.querySelector(".og-vc-viewer__msg"), null, { timeout: 90_000 });
  await page.waitForTimeout(wacht);
  await page.locator(".og-vc-viewer").first().screenshot({ path: pad });
  await page.close();
}

const rijen = [];
for (const g of GEVALLEN) {
  const wacht = g.wacht ?? 7000;
  // dit project: de staat zoals de samensteller hem zou hebben (focus en avond horen bij de staat)
  const staat = {
    product: g.product,
    configs: { [g.product]: g.config ?? {} },
    standen: { [g.product]: g.avond ? { avond: true } : {} },
    focus: g.focus ? { id: g.focus, n: 1 } : null,
  };
  const q = new URLSearchParams({ product: g.product });
  if (g.config) q.set("config", JSON.stringify(g.config));
  if (g.focus) q.set("focus", g.focus);
  if (g.avond) q.set("avond", "1");
  await Promise.all([
    beeld(`${nieuw}/proef?staat=${encodeURIComponent(JSON.stringify(staat))}`, `${uit}/${g.naam}-nieuw.png`, wacht),
    beeld(`${origineel}/?${q}`, `${uit}/${g.naam}-origineel.png`, wacht),
  ]);
  rijen.push(`<tr><th colspan="2">${g.naam}</th></tr><tr><td><img src="${g.naam}-origineel.png"><br>origineel (three 0.181)</td><td><img src="${g.naam}-nieuw.png"><br>dit project (three 0.186)</td></tr>`);
  console.log("klaar", g.naam);
}
writeFileSync(`${uit}/index.html`, `<!doctype html><meta charset="utf-8"><title>Vergelijking</title><style>body{font-family:system-ui;background:#f5f4f1}img{width:100%;border-radius:8px}td{width:50%;padding:8px;text-align:center;font-size:13px}th{text-align:left;padding:16px 8px 0}</style><table>${rijen.join("")}</table>`);

// naast elkaar in één beeld, om snel na te kijken
const page = await browser.newPage({ viewport: { width: 1960, height: 860 } });
for (const g of GEVALLEN) {
  await page.goto(`file://${process.cwd().startsWith("/") && uit.startsWith("/") ? uit : `${process.cwd()}/${uit}`}/index.html`);
  await page.setContent(`<body style="margin:0;display:flex;gap:8px;background:#222"><img src="file://${uit.startsWith("/") ? uit : `${process.cwd()}/${uit}`}/${g.naam}-origineel.png" style="width:976px"><img src="file://${uit.startsWith("/") ? uit : `${process.cwd()}/${uit}`}/${g.naam}-nieuw.png" style="width:976px"></body>`);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${uit}/${g.naam}-naast.png` });
}
await browser.close();
if (fouten.length) console.log("FOUTEN:\n" + fouten.join("\n"));
