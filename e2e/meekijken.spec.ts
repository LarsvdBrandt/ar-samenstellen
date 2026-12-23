/**
 * Twee browsers: de samensteller (computer) en de klant (staande telefoon), tegen de gebouwde app en
 * de lokale Supabase. Dit is de hele keten: inloggen, sessie starten, delen, live meekijken (ook na
 * verversen en na een verbroken verbinding), AR-bestanden klaarzetten en de sessie sluiten.
 */

import { devices, expect, test, type Page } from "@playwright/test";
import { TESTER } from "./voorbereiding";

/** Een wijziging moet binnen deze tijd bij de klant in beeld staan. */
const BINNEN_MS = 1000;

async function logIn(page: Page) {
  await page.goto("/samensteller");
  await expect(page).toHaveURL(/\/inloggen$/); // niet ingelogd: naar het inlogscherm
  await page.fill("input[name=email]", TESTER.email);
  await page.fill("input[name=wachtwoord]", TESTER.wachtwoord);
  await page.getByRole("button", { name: "Inloggen" }).click();
  await expect(page).toHaveURL(/\/samensteller$/);
}

/** Zet een maat bij de samensteller en meet hoe lang het duurt tot de klant hem ziet. */
async function wijzigEnMeet(samensteller: Page, klant: Page, veld: string, waarde: string, verwacht: string | RegExp) {
  await samensteller.fill(veld, waarde);
  const start = Date.now();
  await samensteller.press(veld, "Enter");
  await expect(klant.locator("[data-test=wat]")).toContainText(verwacht, { timeout: BINNEN_MS });
  const duur = Date.now() - start;
  console.log(`  ${waarde} bij de klant na ${duur} ms`);
  return duur;
}

test("de klant kijkt live mee, ook na verversen en na een verbroken verbinding; AR staat klaar; sluiten maakt de link dood", async ({ browser }) => {
  const bureau = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const telefoon = await browser.newContext({ ...devices["Pixel 7"] });
  const samensteller = await bureau.newPage();
  const klant = await telefoon.newPage();
  const fouten: string[] = [];
  for (const [wie, p] of [["samensteller", samensteller], ["klant", klant]] as const) p.on("pageerror", (e) => fouten.push(`${wie}: ${e.message}`));

  // ---- samensteller: inloggen en een sessie starten
  await logIn(samensteller);
  await samensteller.getByRole("button", { name: /^Veranda/ }).click();
  await expect(samensteller).toHaveURL(/\/samensteller\/[0-9a-f-]{36}$/);
  await expect(samensteller.locator("[data-test=klant-status]")).toHaveText("Klant kijkt nog niet mee");

  // ---- delen: QR en een kopieerbare link met een token van minstens 128 bits
  await samensteller.getByRole("button", { name: "Delen met klant" }).click();
  await expect(samensteller.getByRole("img", { name: "QR-code van de klantlink" })).toBeVisible();
  const link = await samensteller.locator("[data-test=klantlink]").inputValue();
  expect(link).toMatch(/\/k\/[0-9a-f]{48}$/); // 48 hex-tekens = 192 bits
  await samensteller.getByRole("button", { name: "Sluiten", exact: true }).click();

  // ---- klant: opent de link zonder account
  const antwoord = await klant.goto(link);
  expect(antwoord!.headers()["x-robots-tag"]).toContain("noindex");
  await expect(klant.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await expect(klant.locator("[data-test=wat]")).toHaveText("Veranda · 400 × 300 cm");
  await expect(klant.locator("[data-test=verbinding]")).toHaveText("Live");
  await expect(klant.locator(".og-vc-viewer__canvas canvas")).toBeVisible();
  // alleen de 3D: geen opties, geen formulier, geen prijzen, geen knoppen van de viewer
  await expect(klant.locator(".og-vc-tile, .og-dk-kleur, .og-vc-size, input, select, textarea, .og-vc-viewer__bottom")).toHaveCount(0);
  expect(await klant.locator("body").innerText()).not.toMatch(/€|prijs|offerte/i);
  await expect(samensteller.locator("[data-test=klant-status]")).toHaveText("Klant kijkt mee", { timeout: 15_000 });

  // ---- live: een wijziging staat binnen een seconde bij de klant
  await samensteller.getByRole("tab", { name: /Afmetingen/ }).click();
  await wijzigEnMeet(samensteller, klant, "#vc-width", "550", "550 × 300 cm");
  await wijzigEnMeet(samensteller, klant, "#vc-depth", "420", "550 × 420 cm");

  // ---- slepen aan de maatschuif: de klant eindigt op de eindstand
  const schuif = samensteller.getByRole("slider", { name: "Breedte schuifregelaar" });
  await schuif.focus();
  for (let i = 0; i < 25; i++) await schuif.press("ArrowRight"); // 25 stappen van 10 cm, snel achter elkaar
  await expect(klant.locator("[data-test=wat]")).toContainText("800 × 420 cm", { timeout: BINNEN_MS });

  // ---- van product wisselen: elk product onthoudt zijn eigen samenstelling
  await samensteller.getByRole("button", { name: "Rolluik", exact: true }).click();
  await expect(klant.locator("[data-test=wat]")).toHaveText("Rolluik · 180 × 160 cm", { timeout: BINNEN_MS });
  await samensteller.getByRole("button", { name: "Veranda", exact: true }).click();
  await expect(klant.locator("[data-test=wat]")).toHaveText("Veranda · 800 × 420 cm", { timeout: BINNEN_MS });

  // ---- na verversen: de klant haalt de actuele staat op, en kijkt daarna weer live mee
  await klant.reload();
  await expect(klant.locator("[data-test=wat]")).toHaveText("Veranda · 800 × 420 cm");
  await expect(klant.locator("[data-test=verbinding]")).toHaveText("Live");
  await samensteller.getByRole("tab", { name: /Afmetingen/ }).click();
  await wijzigEnMeet(samensteller, klant, "#vc-width", "610", "610 × 420 cm");

  // ---- verbroken verbinding (telefoon op slot, tunnel): bij terugkomst is de klant weer bij
  await telefoon.setOffline(true);
  await samensteller.fill("#vc-width", "720");
  await samensteller.press("#vc-width", "Enter");
  await samensteller.fill("#vc-depth", "350");
  await samensteller.press("#vc-depth", "Enter");
  await klant.waitForTimeout(2500);
  await expect(klant.locator("[data-test=wat]")).toContainText("610 × 420 cm"); // nog het oude beeld: hij is echt weg
  await telefoon.setOffline(false);
  await expect(klant.locator("[data-test=wat]")).toContainText("720 × 350 cm", { timeout: 15_000 });
  await expect(klant.locator("[data-test=verbinding]")).toHaveText("Live", { timeout: 30_000 });
  await wijzigEnMeet(samensteller, klant, "#vc-width", "500", "500 × 350 cm");

  // ---- AR: de computer van de samensteller zet de bestanden klaar; de knop bij de klant hoort bij dit model
  const arStatus = samensteller.locator("[data-test=ar-status]");
  await expect(arStatus).toHaveText("AR staat klaar", { timeout: 30_000 });
  const arKnop = klant.locator("[data-test=ar-knop]");
  await expect(arKnop).toHaveAttribute("data-klaar", "ja", { timeout: 15_000 });
  await expect(arKnop).toHaveText("In AR tonen");
  await expect(arKnop).toBeEnabled();
  const hash = await arStatus.getAttribute("data-hash");
  expect(hash).toMatch(/^[0-9a-f]{64}$/);
  expect(await arKnop.getAttribute("data-hash")).toBe(hash);
  const knop = await arKnop.boundingBox();
  expect(knop!.height).toBeGreaterThanOrEqual(44);

  // de bestanden staan op een openbare URL met het juiste contenttype (Scene Viewer en Quick Look halen ze zelf op)
  const opslag = await samensteller.evaluate(async (h) => {
    const bron = performance.getEntriesByType("resource").map((r) => r.name).find((n) => n.includes(`/${h}.glb`));
    return bron ? bron.replace(/\/object\/ar\//, "/object/public/ar/").replace(/\.glb.*$/, "") : null;
  }, hash);
  expect(opslag, "de upload van de GLB is gezien").not.toBeNull();
  const glb = await klant.request.get(`${opslag}.glb`);
  const usdz = await klant.request.get(`${opslag}.usdz`);
  expect(glb.status()).toBe(200);
  expect(glb.headers()["content-type"]).toBe("model/gltf-binary");
  expect((await glb.body()).subarray(0, 4).toString()).toBe("glTF");
  expect(usdz.status()).toBe(200);
  expect(usdz.headers()["content-type"]).toBe("model/vnd.usdz+zip");
  expect((await usdz.body()).subarray(0, 2).toString()).toBe("PK");

  // nooit een oud model: na een wijziging is de knop meteen uit tot het nieuwe bestand er is
  await samensteller.getByRole("tab", { name: /Kleur, dak/ }).click();
  await samensteller.getByRole("radio", { name: "Crème" }).click();
  await expect(arKnop).toHaveAttribute("data-klaar", "nee", { timeout: BINNEN_MS });
  await expect(arKnop).toHaveText("AR wordt klaargezet…");
  await expect(arKnop).toBeDisabled();
  await expect(arKnop).toHaveAttribute("data-klaar", "ja", { timeout: 30_000 });
  expect(await arKnop.getAttribute("data-hash")).not.toBe(hash);
  // terug naar een samenstelling die er al staat: geen nieuwe export nodig, de knop is direct weer actief
  await samensteller.getByRole("radio", { name: "Antraciet" }).click();
  await expect(arKnop).toHaveAttribute("data-hash", hash!, { timeout: BINNEN_MS });
  await expect(arKnop).toHaveAttribute("data-klaar", "ja", { timeout: BINNEN_MS });

  // ---- sluiten: de klant ziet het meteen, de link werkt niet meer en de bestanden zijn weg
  await samensteller.getByRole("button", { name: "Sessie sluiten" }).click();
  await samensteller.getByRole("alertdialog").getByRole("button", { name: "Sessie sluiten" }).click();
  await expect(klant.getByRole("heading", { name: "Deze sessie is gesloten" })).toBeVisible();
  await expect(samensteller).toHaveURL(/\/samensteller$/);
  await klant.reload();
  await expect(klant.getByRole("heading", { name: "Deze sessie is gesloten" })).toBeVisible();
  await expect.poll(async () => (await klant.request.get(`${opslag}.glb`, { headers: { "cache-control": "no-cache" } })).status(), { timeout: 15_000 }).toBeGreaterThanOrEqual(400);
  expect((await klant.request.get(`${opslag}.usdz`)).status()).toBeGreaterThanOrEqual(400);
  await expect(samensteller.getByText("Gesloten sessies")).toBeVisible();

  expect(fouten, "geen fouten in de pagina's").toEqual([]);
  await bureau.close();
  await telefoon.close();
});

test("mislukt de AR-export, dan ziet de samensteller dat en kan hij het opnieuw proberen; de klant krijgt nooit een oud model", async ({ browser }) => {
  const bureau = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const telefoon = await browser.newContext({ ...devices["Pixel 7"] });
  const samensteller = await bureau.newPage();
  const klant = await telefoon.newPage();
  // Storage is even onbereikbaar: elke upload van een AR-bestand mislukt
  let kapot = true;
  await samensteller.route("**/storage/v1/object/ar/**", (route) => (kapot ? route.abort("failed") : route.continue()));

  await logIn(samensteller);
  await samensteller.getByRole("button", { name: /^Cube/ }).click();
  await expect(samensteller).toHaveURL(/\/samensteller\/[0-9a-f-]{36}$/);
  await samensteller.getByRole("button", { name: "Delen met klant" }).click();
  const link = await samensteller.locator("[data-test=klantlink]").inputValue();
  await samensteller.getByRole("button", { name: "Sluiten", exact: true }).click();
  await klant.goto(link);
  await expect(klant.locator("[data-test=wat]")).toHaveText("Cube · 400 × 350 cm");

  const arStatus = samensteller.locator("[data-test=ar-status]");
  await expect(arStatus).toHaveText("AR klaarzetten mislukt", { timeout: 30_000 });
  // de klant ziet geen actieve knop: er is geen bestand voor dit model
  const arKnop = klant.locator("[data-test=ar-knop]");
  await expect(arKnop).toHaveAttribute("data-klaar", "nee");
  await expect(arKnop).toBeDisabled();
  await expect(arKnop).toHaveText("AR wordt klaargezet…");

  // Storage is terug: opnieuw proberen lukt, en nu mag de klant
  kapot = false;
  await samensteller.getByRole("button", { name: "Opnieuw proberen" }).click();
  await expect(arStatus).toHaveText("AR staat klaar", { timeout: 30_000 });
  await expect(arKnop).toHaveAttribute("data-klaar", "ja", { timeout: 15_000 });
  await expect(arKnop).toBeEnabled();

  // op een computer zonder AR: de knop toont een QR-code om de sessie op de telefoon te openen
  const computer = await bureau.newPage();
  await computer.goto(link);
  await computer.locator("[data-test=ar-knop]").click();
  await expect(computer.getByRole("img", { name: "QR-code om deze sessie op een telefoon te openen" })).toBeVisible();
  await expect(computer.getByText("AR werkt op een telefoon of tablet")).toBeVisible();

  // opruimen: de sessie sluiten
  await samensteller.getByRole("button", { name: "Sessie sluiten" }).click();
  await samensteller.getByRole("alertdialog").getByRole("button", { name: "Sessie sluiten" }).click();
  await expect(klant.getByRole("heading", { name: "Deze sessie is gesloten" })).toBeVisible();
  await bureau.close();
  await telefoon.close();
});

test("een onbekende link en een niet-ingelogde bezoeker komen nergens", async ({ page }) => {
  await page.goto(`/k/${"0".repeat(48)}`);
  await expect(page.getByRole("heading", { name: "Deze sessie is gesloten" })).toBeVisible();
  await page.goto("/samensteller/00000000-0000-4000-8000-000000000000");
  await expect(page).toHaveURL(/\/inloggen$/);
});
