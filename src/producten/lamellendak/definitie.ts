/**
 * Het lamellendak in het productregister. Keuzes, grenzen en regels komen uit `options.ts` (Bouw Team
 * Nederland); camera en licht bij een keuze stonden in LamellendakConfigurator.tsx.
 */

import { z } from "zod";
import { configSchema, keuze, maat, standSchema } from "@/producten/gedeeld/schema";
import type { Product } from "@/producten/types";
import { applyChange, COLORS, DEFAULT_CONFIG, formatSize, GEBRUIK, MOMENTEN, PLAATSINGEN, summaryRows, WALLS, type LamellendakConfig } from "./options";

export interface LamellendakStand {
  avond: boolean;
}

/** De standaardkeuze is "ook 's avonds", maar het eerste beeld is overdag (zoals in de bron). */
export const LAMELLENDAK_STAND: LamellendakStand = { avond: false };

const FOCUS_FOR: Partial<Record<keyof LamellendakConfig, string>> = {
  plaatsing: "overzicht",
  leftSide: "links",
  rightSide: "rechts",
  front: "voor",
  back: "achter",
  gebruik: "onder",
  moment: "licht",
};

export const lamellendak: Product<LamellendakConfig, LamellendakStand> = {
  id: "lamellendak",
  naam: "Lamellendak",
  omschrijving: "Aluminium overkapping met draaibare lamellen en LED rondom, tegen het huis of vrijstaand.",
  standaard: DEFAULT_CONFIG,
  schema: configSchema<LamellendakConfig>(
    {
      width: maat,
      depth: maat,
      plaatsing: keuze(PLAATSINGEN),
      color: keuze(COLORS),
      leftSide: keuze(WALLS),
      rightSide: keuze(WALLS),
      front: keuze(WALLS),
      back: keuze(WALLS),
      gebruik: keuze(GEBRUIK),
      moment: keuze(MOMENTEN),
    },
    DEFAULT_CONFIG,
    applyChange,
  ),
  applyChange,
  standaardStand: LAMELLENDAK_STAND,
  standSchema: standSchema<LamellendakStand>({ avond: z.boolean() }, LAMELLENDAK_STAND),
  stappen: [
    { id: "plaatsing", titel: "Plaatsing" },
    { id: "kleur", titel: "Kleur & lamellen" },
    { id: "zijkanten", titel: "Zijkanten" },
    { id: "voorkant", titel: "Voorkant" },
    { id: "afmetingen", titel: "Afmetingen" },
    { id: "verlichting", titel: "Verlichting" },
  ],
  bijWijziging: (_voor, patch) => {
    const focus = (Object.keys(patch) as (keyof LamellendakConfig)[]).map((k) => FOCUS_FOR[k]).find(Boolean);
    // 's avonds: de 3D gaat (zacht) naar de avond, zodat de LED-verlichting te zien is; overdag weer terug
    return { focus, stand: patch.moment === undefined ? undefined : { avond: patch.moment === "avond" } };
  },
  bijStap: (config, van, naar, focusNu) => {
    if (naar === van) return {};
    // de stap verlichting laat de keuze zien (avond of dag); daarbuiten altijd overdag, en het overzicht
    if (naar === "verlichting") return { focus: "licht", stand: { avond: config.moment === "avond" } };
    if (van === "verlichting") return { focus: "overzicht", stand: { avond: false } };
    // weg van onder het dak (de lamellen): weer het overzicht
    return focusNu === "onder" ? { focus: "overzicht" } : {};
  },
  maat: (c) => `${c.width} × ${formatSize(c.depth)}`,
  samenvatting: summaryRows,
  ar: {
    plaatsing: "vloer",
    // `moment` (dag of avond) verandert het model niet
    invoer: (c) => Object.fromEntries(Object.entries(c).filter(([k]) => k !== "moment")),
    bouw: (c) => import("./ar").then((m) => m.bouwVoorAR(c)),
  },
  laadViewer: () => import("./Viewer"),
  laadStappen: () => import("./stappen"),
};
