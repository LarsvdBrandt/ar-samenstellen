// Maakt schermbeelden van de portalen (inloggen, overzicht, sessie, delen, klant op een telefoon),
// tegen een draaiende app met de lokale Supabase. Voor de README en om de vormgeving na te kijken.
// Gebruik: node scripts/schermen.mjs [basis-url] [uitvoermap] [e-mail] [wachtwoord]
import { chromium, devices } from "@playwright/test";
import { mkdirSync } from "node:fs";

const [basis = "http://localhost:3111", uit = "uitvoer/schermen", email = "e2e-samensteller@test.invalid", wachtwoord = "E2e-wachtwoord-voor-de-lokale-stack"] = process.argv.slice(2);
mkdirSync(uit, { recursive: true });
const browser = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const bureau = await browser.newContext({ viewport: { width: 1440, height: 900 }, baseURL: basis });
const s = await bureau.newPage();
await s.goto("/inloggen");
await s.screenshot({ path: `${uit}/1-inloggen.png` });
await s.fill("input[name=email]", email);
await s.fill("input[name=wachtwoord]", wachtwoord);
await s.getByRole("button", { name: "Inloggen" }).click();
await s.waitForURL(/\/samensteller$/);
await s.waitForTimeout(500);
await s.screenshot({ path: `${uit}/2-overzicht.png` });
await s.getByRole("button", { name: /^Veranda/ }).click();
await s.waitForURL(/\/samensteller\/[0-9a-f-]{36}$/);
await s.waitForFunction(() => document.querySelector(".og-vc-viewer__canvas canvas") && !document.querySelector(".og-vc-viewer__msg"), null, { timeout: 90_000 });
await s.getByRole("button", { name: "Delen met klant" }).click();
const link = await s.locator("[data-test=klantlink]").inputValue();
await s.waitForTimeout(300);
await s.screenshot({ path: `${uit}/4-delen.png` });
await s.getByRole("button", { name: "Sluiten", exact: true }).click();

const telefoon = await browser.newContext({ ...devices["iPhone 14"], defaultBrowserType: undefined });
const k = await telefoon.newPage();
await k.goto(link);
await k.waitForFunction(() => document.querySelector(".og-vc-viewer__canvas canvas") && !document.querySelector(".og-vc-viewer__msg"), null, { timeout: 90_000 });

// een paar keuzes, zodat er iets te zien is
await s.getByRole("tab", { name: /Zijkanten/ }).click();
await s.getByRole("radiogroup", { name: "Linkerzijde: zijwand" }).getByRole("radio", { name: "Glazen schuifwanden" }).click();
await s.waitForTimeout(9000);
await s.screenshot({ path: `${uit}/3-sessie.png` });
await k.screenshot({ path: `${uit}/5-klant.png` });

// rolluik bij de klant
await s.getByRole("button", { name: "Rolluik", exact: true }).click();
await k.waitForFunction(() => document.querySelector("[data-test=wat]")?.textContent?.includes("Rolluik"));
await k.waitForTimeout(12000);
await s.screenshot({ path: `${uit}/6-sessie-rolluik.png` });
await k.screenshot({ path: `${uit}/7-klant-rolluik.png` });

// sluiten
await s.getByRole("button", { name: "Sessie sluiten" }).click();
await s.waitForTimeout(300);
await s.screenshot({ path: `${uit}/8-sluiten.png` });
await s.getByRole("alertdialog").getByRole("button", { name: "Sessie sluiten" }).click();
await k.getByRole("heading", { name: "Deze sessie is gesloten" }).waitFor();
await k.screenshot({ path: `${uit}/9-klant-gesloten.png` });
await browser.close();
console.log("schermbeelden in", uit);
