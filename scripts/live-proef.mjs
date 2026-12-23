// Proef op de gepubliceerde site: de hele keten met twee browsers, tegen het echte Supabase-project.
//
//   node scripts/live-proef.mjs https://ar-samenstellen.vercel.app
//
// Maakt met de secret key uit .env.local een tijdelijke samensteller aan (een adres op .invalid, geen
// echt postvak), loopt de keten door en verwijdert het account weer; de sessie gaat daarbij mee weg.
import { chromium, devices } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";

const basis = (process.argv[2] ?? "").replace(/\/$/, "");
if (!/^https:\/\//.test(basis)) {
  console.error("Gebruik: node scripts/live-proef.mjs https://<adres van de site>");
  process.exit(1);
}
const env = Object.fromEntries(readFileSync(".env.local", "utf8").split("\n").filter((r) => r.includes("=") && !r.startsWith("#")).map((r) => [r.slice(0, r.indexOf("=")), r.slice(r.indexOf("=") + 1)]));
const beheer = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const email = `live-proef-${Date.now()}@test.invalid`;
const wachtwoord = randomBytes(18).toString("base64url");
const { data: gebruiker, error } = await beheer.auth.admin.createUser({ email, password: wachtwoord, email_confirm: true });
if (error) throw error;

const stappen = [];
const goed = (wat) => (stappen.push(wat), console.log("goed ", wat));
const eis = (voorwaarde, wat) => {
  if (!voorwaarde) throw new Error(`MISLUKT: ${wat}`);
  goed(wat);
};
const browser = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
let uitkomst = 0;
try {
  const s = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, baseURL: basis })).newPage();
  const k = await (await browser.newContext({ ...devices["Pixel 7"] })).newPage();
  const wat = k.locator("[data-test=wat]");
  const tekst = (verwacht, ms) => wat.filter({ hasText: verwacht }).waitFor({ timeout: ms });

  await s.goto("/samensteller");
  await s.waitForURL(/\/inloggen$/);
  await s.fill("input[name=email]", email);
  await s.fill("input[name=wachtwoord]", wachtwoord);
  await s.getByRole("button", { name: "Inloggen" }).click();
  await s.waitForURL(/\/samensteller$/);
  goed("inloggen");
  await s.getByRole("button", { name: /^Veranda/ }).click();
  await s.waitForURL(/\/samensteller\/[0-9a-f-]{36}$/);
  await s.getByRole("button", { name: "Delen met klant" }).click();
  const link = await s.locator("[data-test=klantlink]").inputValue();
  await s.getByRole("button", { name: "Sluiten", exact: true }).click();
  eis(new RegExp(`^${basis}/k/[0-9a-f]{48}$`).test(link), "sessie gestart, klantlink op het publieke https-adres");

  await k.goto(link);
  await tekst("Veranda · 400 × 300 cm", 30_000);
  await k.locator("[data-test=verbinding]").filter({ hasText: "Live" }).waitFor({ timeout: 30_000 });
  goed("klant opent de link zonder account en is live verbonden");
  await s.locator("[data-test=klant-status]").filter({ hasText: "Klant kijkt mee" }).waitFor({ timeout: 20_000 });
  goed("samensteller ziet dat de klant meekijkt");

  await s.getByRole("tab", { name: /Afmetingen/ }).click();
  const tijden = [];
  for (const [veld, waarde, verwacht] of [["#vc-width", "550", "550 × 300 cm"], ["#vc-depth", "420", "550 × 420 cm"], ["#vc-width", "600", "600 × 420 cm"]]) {
    await s.fill(veld, waarde);
    const start = Date.now();
    await s.press(veld, "Enter");
    await tekst(verwacht, 1000);
    tijden.push(Date.now() - start);
  }
  goed(`wijzigingen bij de klant na ${tijden.join(", ")} ms`);

  await s.locator("[data-test=ar-status]").filter({ hasText: "AR staat klaar" }).waitFor({ timeout: 60_000 });
  const knop = k.locator("[data-test=ar-knop]");
  await k.locator('[data-test=ar-knop][data-klaar="ja"]').waitFor({ timeout: 30_000 });
  const hash = await knop.getAttribute("data-hash");
  eis(hash === (await s.locator("[data-test=ar-status]").getAttribute("data-hash")), "AR staat klaar; de knop bij de klant hoort bij het getoonde model");
  const opslag = await s.evaluate((h) => performance.getEntriesByType("resource").map((r) => r.name).find((n) => n.includes(`/${h}.glb`))?.replace(/\/object\/ar\//, "/object/public/ar/").replace(/\.glb.*$/, ""), hash);
  for (const [soort, type, kop] of [["glb", "model/gltf-binary", "glTF"], ["usdz", "model/vnd.usdz+zip", "PK"]]) {
    const r = await fetch(`${opslag}.${soort}`);
    const begin = Buffer.from(await r.arrayBuffer()).subarray(0, kop.length).toString();
    eis(opslag.startsWith("https://") && r.status === 200 && r.headers.get("content-type") === type && begin === kop, `${soort.toUpperCase()} op een openbare https-URL met contenttype ${type}`);
  }

  await s.getByRole("button", { name: "Sessie sluiten" }).click();
  await s.getByRole("alertdialog").getByRole("button", { name: "Sessie sluiten" }).click();
  await k.getByRole("heading", { name: "Deze sessie is gesloten" }).waitFor({ timeout: 15_000 });
  goed("sluiten: de klant ziet het direct");
  let status = 200;
  for (let i = 0; i < 20 && status < 400; i++) {
    status = (await fetch(`${opslag}.glb?${i}`, { cache: "no-store" })).status;
    if (status < 400) await new Promise((ok) => setTimeout(ok, 1000));
  }
  eis(status >= 400, `na sluiten is het AR-bestand weg (status ${status})`);
  await k.reload();
  await k.getByRole("heading", { name: "Deze sessie is gesloten" }).waitFor({ timeout: 15_000 });
  goed("de link werkt niet meer na verversen");
} catch (e) {
  console.error(String(e.message ?? e).split("\n")[0]);
  uitkomst = 1;
} finally {
  await browser.close();
  // het tijdelijke account weg; de sessies gaan mee (on delete cascade)
  const weg = await beheer.auth.admin.deleteUser(gebruiker.user.id);
  console.log(weg.error ? `LET OP: testaccount ${email} niet verwijderd: ${weg.error.message}` : "tijdelijk testaccount verwijderd");
}
console.log(uitkomst ? "Live proef MISLUKT" : `Live proef geslaagd (${stappen.length} stappen)`);
process.exit(uitkomst);
