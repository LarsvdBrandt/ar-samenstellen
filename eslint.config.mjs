import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    ".next/**",
    "out/**",
    "next-env.d.ts",
    "uitvoer/**",
    "test-results/**",
    // het proefproject met de originele viewers (eigen afhankelijkheden, zie hulp/origineel/README.md)
    "hulp/**",
    "playwright-report/**",
    // Draco-decoder uit three/examples/jsm/libs/draco/gltf (van derden, geminificeerd)
    "public/draco/**",
    // ez-tree (MIT, Daniel Greenheck): van derden, ongewijzigd overgenomen
    "src/producten/rolluik/eztree/**",
  ]),
]);

export default eslintConfig;
