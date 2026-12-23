/**
 * De dakkapel in het productregister. Keuzes, grenzen en regels komen uit `options.ts` (Bouw Team
 * Nederland); de stappen en de camera per keuze stonden in DakkapelConfigurator.tsx.
 *
 * Niet overgenomen: de dakhelling meten via het adres (PDOK). Dat vraagt een adres van de klant, en
 * dit project slaat geen persoonsgegevens op. De samensteller kiest het dak zelf.
 */

import { z } from "zod";
import { configSchema, keuze, maat, standSchema } from "@/producten/gedeeld/schema";
import type { Product } from "@/producten/types";
import { huisGraden } from "./huis";
import { applyChange, BOEIDELEN, COLORS, DAKEN, DEFAULT_CONFIG, formatMm, MATERIALS, summaryRows, TRIM_COLORS, TRIMS, TYPES, ZONWERINGEN, type DakkapelConfig } from "./options";

/** De dakkapel-viewer heeft geen eigen stand: alleen de samenstelling en de camera. */
export type DakkapelStand = Record<never, never>;

const FOCUS_FOR: Partial<Record<keyof DakkapelConfig, string>> = {
  type: "voor",
  material: "voor",
  boeideel: "voor",
  color: "voor",
  frame: "voor",
  zonwering: "voor",
  trim: "trim",
  trimColor: "trim",
};
/** Waar de camera naartoe gaat bij het openen van een stap. */
const FOCUS_ON_STEP: Record<string, string> = { afwerking: "trim", afmetingen: "overzicht" };

export const dakkapel: Product<DakkapelConfig, DakkapelStand> = {
  id: "dakkapel",
  naam: "Dakkapel",
  omschrijving: "Traditionele dakkapel of kadermodel, met kozijn, daktrim en zonwering.",
  standaard: DEFAULT_CONFIG,
  schema: configSchema<DakkapelConfig>(
    {
      width: maat,
      height: maat,
      type: keuze(TYPES),
      material: keuze(MATERIALS),
      color: keuze(COLORS),
      frame: keuze(COLORS),
      boeideel: keuze(BOEIDELEN),
      trim: keuze(TRIMS),
      trimColor: keuze(TRIM_COLORS),
      zonwering: keuze(ZONWERINGEN),
      dak: z.enum([...DAKEN.map((d) => d.id), "onbekend"] as ["flauw", "gemiddeld", "steil", "onbekend"]).nullable(),
      helling: z.number().finite().nullable(),
    },
    DEFAULT_CONFIG,
    applyChange,
  ),
  applyChange,
  standaardStand: {},
  standSchema: standSchema<DakkapelStand>({}, {}),
  stappen: [
    { id: "type", titel: "Type" },
    { id: "kleuren", titel: "Kleuren" },
    { id: "afwerking", titel: "Afwerking" },
    { id: "afmetingen", titel: "Dak & maten" },
  ],
  bijWijziging: (_voor, patch) => ({ focus: (Object.keys(patch) as (keyof DakkapelConfig)[]).map((k) => FOCUS_FOR[k]).find(Boolean) }),
  bijStap: (_c, van, naar) => (naar !== van && FOCUS_ON_STEP[naar] ? { focus: FOCUS_ON_STEP[naar] } : {}),
  maat: (c) => `${formatMm(c.width).replace(" mm", "")} × ${formatMm(c.height)}`,
  samenvatting: summaryRows,
  ar: {
    plaatsing: "vloer",
    // het dak telt alleen mee via de helling waar de wangen op aansluiten
    invoer: ({ dak: _dak, helling: _helling, ...rest }) => ({ ...rest, graden: huisGraden({ dak: _dak, helling: _helling } as DakkapelConfig) }),
    bouw: (c) => import("./ar").then((m) => m.bouwVoorAR(c)),
  },
  laadViewer: () => import("./Viewer"),
  laadStappen: () => import("./stappen"),
};
