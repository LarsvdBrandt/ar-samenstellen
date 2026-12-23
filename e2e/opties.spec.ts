/**
 * Alle producten, alle stappen, alle keuzes: op de proefpagina (zonder sessie) elke tegel, elke
 * kleurstaal en elke maatknop één keer aanklikken, en controleren dat de 3D blijft staan en er geen
 * fout optreedt. Vangt een keuze die de viewer of de regels van een product laat struikelen.
 */

import { expect, test } from "@playwright/test";

const PRODUCTEN = [
  { naam: "Veranda", stappen: 5 },
  { naam: "Cube", stappen: 5 },
  { naam: "Lamellendak", stappen: 6 },
  { naam: "Rolluik", stappen: 4 },
  { naam: "Dakkapel", stappen: 4 },
];

test("elke keuze van elk product is te maken zonder fouten", async ({ page }) => {
  const fouten: string[] = [];
  page.on("pageerror", (e) => fouten.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") fouten.push(m.text());
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/proef");

  let keuzes = 0;
  for (const p of PRODUCTEN) {
    await page.locator(".as-producten").getByRole("button", { name: p.naam, exact: true }).click();
    await expect(page.locator(".as-maat")).toContainText(p.naam);
    await page.waitForFunction(() => document.querySelector(".og-vc-viewer__canvas canvas") && !document.querySelector(".og-vc-viewer__msg"), null, { timeout: 90_000 });
    const tabs = page.getByRole("tab");
    await expect(tabs).toHaveCount(p.stappen);

    for (let s = 0; s < p.stappen; s++) {
      await tabs.nth(s).click();
      const paneel = page.locator(".og-vc__steps");
      // elke tegel en kleurstaal (het aantal kan veranderen: een keuze kan er een kaart bij zetten)
      for (let i = 0; i < 80; i++) {
        const knoppen = paneel.locator('[role="radio"]:not([disabled]), [role="checkbox"]:not([disabled]), .og-dk-weetniet');
        if (i >= (await knoppen.count())) break;
        await knoppen.nth(i).click();
        keuzes++;
      }
      // maten: één stap groter en weer kleiner, en een getypte maat buiten de grenzen
      for (const veld of await paneel.locator(".og-vc-size").all()) {
        await veld.getByRole("button", { name: /vergroten/ }).click();
        await veld.getByRole("button", { name: /verkleinen/ }).click();
        const invoer = veld.locator("input:not([type=range])");
        await invoer.fill("99999");
        await invoer.press("Enter");
        await expect(veld.getByRole("alert")).toContainText("maximaal");
        await invoer.press("Escape");
        keuzes += 2;
      }
    }
    // de 3D staat er nog, en de maat onder de keuzes klopt met een geldige samenstelling
    await expect(page.locator(".og-vc-viewer__canvas canvas")).toBeVisible();
    await expect(page.locator(".as-maat")).toContainText(/\d+ × [\d.]+ (cm|mm)/);
  }
  console.log(`  ${keuzes} keuzes gemaakt bij ${PRODUCTEN.length} producten`);
  expect(keuzes).toBeGreaterThan(100);
  expect(fouten, "geen fouten in de pagina").toEqual([]);
});
