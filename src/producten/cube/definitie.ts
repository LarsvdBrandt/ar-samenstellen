/**
 * De Cube in het productregister. Keuzes, grenzen en regels komen uit `options.ts` (Bouw Team
 * Nederland); camera en licht bij een keuze stonden in CubeConfigurator.tsx.
 */

import { z } from "zod";
import { configSchema, keuze, maat, standSchema } from "@/producten/gedeeld/schema";
import type { Product } from "@/producten/types";
import { applyChange, COLORS, DEFAULT_CONFIG, formatSize, LIGHTING, ROOFS, summaryRows, WALLS, type CubeConfig } from "./options";

export interface CubeStand {
  avond: boolean;
}

export const CUBE_STAND: CubeStand = { avond: false };

const FOCUS_FOR: Partial<Record<keyof CubeConfig, string>> = {
  roof: "dak",
  leftSide: "links",
  rightSide: "rechts",
  front: "voor",
  lighting: "licht",
};

export const cube: Product<CubeConfig, CubeStand> = {
  id: "cube",
  naam: "Cube",
  omschrijving: "Strakke aluminium kubus met een plat glazen dak, tegen de gevel.",
  standaard: DEFAULT_CONFIG,
  schema: configSchema<CubeConfig>(
    { width: maat, depth: maat, color: keuze(COLORS), roof: keuze(ROOFS), leftSide: keuze(WALLS), rightSide: keuze(WALLS), front: keuze(WALLS), lighting: keuze(LIGHTING) },
    DEFAULT_CONFIG,
    applyChange,
  ),
  applyChange,
  standaardStand: CUBE_STAND,
  standSchema: standSchema<CubeStand>({ avond: z.boolean() }, CUBE_STAND),
  stappen: [
    { id: "dak", titel: "Kleur & dak" },
    { id: "zijkanten", titel: "Zijkanten" },
    { id: "voorkant", titel: "Voorkant" },
    { id: "afmetingen", titel: "Afmetingen" },
    { id: "verlichting", titel: "Verlichting" },
  ],
  bijWijziging: (_voor, patch) => {
    const focus = (Object.keys(patch) as (keyof CubeConfig)[]).map((k) => FOCUS_FOR[k]).find(Boolean);
    // LED gekozen: de 3D gaat naar de avond, zodat de spots te zien zijn; "Geen" weer naar de dag
    return { focus, stand: patch.lighting === undefined ? undefined : { avond: patch.lighting !== "geen" } };
  },
  // weg uit de stap verlichting: terug naar de dag en het overzicht
  bijStap: (_c, van, naar) => (van === "verlichting" && naar !== van ? { focus: "overzicht", stand: { avond: false } } : {}),
  maat: (c) => `${c.width} × ${formatSize(c.depth)}`,
  samenvatting: summaryRows,
  ar: {
    plaatsing: "vloer",
    invoer: (c) => c,
    bouw: (c) => import("./ar").then((m) => m.bouwVoorAR(c)),
  },
  laadViewer: () => import("./Viewer"),
  laadStappen: () => import("./stappen"),
};
