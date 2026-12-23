// Maakt schermbeelden van de proefpagina (npm run dev moet draaien), per product en per stand.
// Gebruik: node scripts/beelden.mjs [basis-url] [uitvoermap] [product,product]
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";

const basis = process.argv[2] ?? "http://localhost:3000";
const uit = process.argv[3] ?? "uitvoer/beelden";
const kies = process.argv[4]?.split(",");
mkdirSync(uit, { recursive: true });

/** Per beeld: het product, en eventueel een hele staat (zie /proef?staat=…). */
const BEELDEN = [
  { naam: "veranda", product: "veranda" },
  { naam: "cube", product: "cube" },
  { naam: "lamellendak", product: "lamellendak" },
  { naam: "rolluik", product: "rolluik" },
  { naam: "dakkapel", product: "dakkapel" },
].filter((b) => !kies || kies.includes(b.product));

const browser = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
page.on("pageerror", (e) => console.log("PAGINAFOUT", e.message));
page.on("console", (m) => m.type() === "error" && console.log("CONSOLE", m.text().slice(0, 300)));
for (const b of BEELDEN) {
  const url = `${basis}/proef?product=${b.product}${b.staat ? `&staat=${encodeURIComponent(JSON.stringify(b.staat))}` : ""}`;
  await page.goto(url, { waitUntil: "load" });
  // de viewer meldt zelf wanneer het eerste beeld staat: dan verdwijnt "3D-weergave laden…"
  await page.waitForSelector(".og-vc-viewer__canvas canvas", { timeout: 60_000 });
  await page.waitForFunction(() => !document.querySelector(".og-vc-viewer__msg"), null, { timeout: 90_000 });
  await page.waitForTimeout(b.wacht ?? 6000);
  await page.screenshot({ path: `${uit}/${b.naam}.png` });
  console.log("beeld", b.naam);
}
await browser.close();
