import { mkdirSync } from "node:fs";
import path from "node:path";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

/**
 * Drie soorten tests:
 *   - unit: zuivere logica (regels, sessiestaat, hash), in Node;
 *   - ar:   de AR-export in een echte browser (Chromium via Playwright): de exporters van three
 *           hebben een canvas en WebGL nodig, en zo draait precies de code die de samensteller draait;
 *   - db:   de policies van Supabase, tegen de lokale Supabase (`npm run db:start`).
 */
const alias = { "@": path.resolve(import.meta.dirname, "src") };

// hier bewaren de AR-tests hun bestanden en beelden (zie tests/ar/hulp.ts)
mkdirSync(path.resolve(import.meta.dirname, "uitvoer/ar"), { recursive: true });

export default defineConfig({
  resolve: { alias },
  test: {
    projects: [
      {
        resolve: { alias },
        test: { name: "unit", environment: "node", include: ["src/**/*.test.ts", "tests/unit/**/*.test.ts"] },
      },
      {
        resolve: { alias },
        publicDir: "public",
        // dezelfde omgevingsvariabele als Next zet: de overgenomen code leest hem
        define: { "process.env.NODE_ENV": JSON.stringify("test"), "process.env.NEXT_PUBLIC_DAKHELLING": JSON.stringify("uit") },
        optimizeDeps: { include: ["three", "three/examples/jsm/exporters/GLTFExporter.js", "three/examples/jsm/exporters/USDZExporter.js", "three/examples/jsm/loaders/GLTFLoader.js", "three/examples/jsm/loaders/USDLoader.js", "three/examples/jsm/utils/BufferGeometryUtils.js", "three/examples/jsm/geometries/RoundedBoxGeometry.js", "zod"] },
        test: {
          name: "ar",
          include: ["tests/ar/**/*.test.ts"],
          testTimeout: 120_000,
          browser: {
            enabled: true,
            headless: true,
            screenshotFailures: false,
            provider: playwright({ launchOptions: { args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] } }),
            instances: [{ browser: "chromium" }],
          },
        },
      },
      {
        resolve: { alias },
        test: { name: "db", environment: "node", include: ["tests/db/**/*.test.ts"], testTimeout: 30_000, fileParallelism: false },
      },
    ],
  },
});
