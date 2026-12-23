import { defineConfig } from "@playwright/test";
import { lokaleOmgeving } from "./scripts/lokaal.mjs";

/**
 * De test met twee browsers (samensteller en klant) tegen de echte app en de lokale Supabase
 * (`npm run db:start`). De app wordt eerst gebouwd en dan gestart, zodat de test draait op wat er
 * ook in productie staat.
 */
const POORT = 3111;

export default defineConfig({
  testDir: "e2e",
  timeout: 180_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  globalSetup: "./e2e/voorbereiding.ts",
  use: {
    baseURL: `http://localhost:${POORT}`,
    // de 3D-weergave heeft WebGL nodig, ook zonder scherm
    launchOptions: { args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] },
    trace: "retain-on-failure",
  },
  webServer: {
    command: `npm run build && npx next start -p ${POORT}`,
    url: `http://localhost:${POORT}/inloggen`,
    timeout: 300_000,
    reuseExistingServer: !process.env.CI,
    // altijd de lokale Supabase, wat er ook in .env.local staat
    env: { ...lokaleOmgeving(), NEXT_PUBLIC_SITE_URL: "", PROEF: "1" },
  },
});
