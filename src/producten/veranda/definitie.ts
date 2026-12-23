/**
 * De veranda in het productregister. Keuzes, grenzen en regels komen uit `options.ts` (Bouw Team
 * Nederland, aangevuld met de openslaande deuren van OG Veranda); hier staat alleen wat AR
 * Samenstellen erbij nodig heeft: het schema, de stappen, de viewerstand en wat een keuze met de
 * camera en het licht doet (in de bron stond dat in VerandaConfigurator.tsx).
 */

import { z } from "zod";
import { configSchema, keuze, maat, standSchema } from "@/producten/gedeeld/schema";
import type { Gevolg, Product } from "@/producten/types";
import {
  applyChange,
  COLORS,
  DEFAULT_CONFIG,
  formatSize,
  FRONTS,
  GUTTERS,
  LIGHTING,
  PLACEMENTS,
  ROOFS,
  SCREEN_COLORS,
  SCREENS,
  SIDES,
  SLIDING_GLASS,
  SPIES,
  SUNSHADES,
  summaryRows,
  type ScreenId,
  type VerandaConfig,
} from "./options";

export interface VerandaStand {
  avond: boolean;
  /** De screens zijn opgerold (alleen van belang als er screens zijn). */
  schermenOp: boolean;
}

export const VERANDA_STAND: VerandaStand = { avond: false, schermenOp: false };

/** Welk deel van de 3D in beeld komt als een keuze verandert (uit VerandaConfigurator.tsx). */
const FOCUS_FOR: Partial<Record<keyof VerandaConfig, string>> = {
  roof: "dak",
  gutter: "goot",
  sunshade: "dak",
  leftSide: "links",
  leftSpie: "links",
  rightSide: "rechts",
  rightSpie: "rechts",
  backSide: "achterkant",
  front: "voor",
  lighting: "licht",
  placement: "overzicht",
};
const SCREEN_FOCUS: Record<ScreenId, string> = { voor: "voor", links: "links", rechts: "rechts" };

function bijWijziging(voor: VerandaConfig, patch: Partial<VerandaConfig>): Gevolg<VerandaStand> {
  const gevolg: Gevolg<VerandaStand> = {};
  if (patch.color === "creme" && [voor.leftSide, voor.rightSide, voor.backSide].includes("geisoleerde-panelen")) {
    gevolg.melding = "Geïsoleerde panelen zijn niet leverbaar in Crème. Die zijde staat nu op ‘Geen zijwand’.";
  }
  let focus = (Object.keys(patch) as (keyof VerandaConfig)[]).map((k) => FOCUS_FOR[k]).find(Boolean);
  const stand: Partial<VerandaStand> = {};
  if (patch.screens) {
    const erbij = patch.screens.find((s) => !voor.screens.includes(s));
    const anders = erbij ?? voor.screens.find((s) => !patch.screens!.includes(s));
    if (anders) focus = SCREEN_FOCUS[anders];
    // een screen erbij: ze rollen allemaal weer omlaag, zodat je hem ziet
    if (erbij) stand.schermenOp = false;
  }
  // een andere doekkleur: kijk naar het eerste screen, en rol ze omlaag
  if (patch.screenColor) {
    if (voor.screens.length) focus = SCREEN_FOCUS[voor.screens[0]];
    stand.schermenOp = false;
  }
  // LED gekozen: avond, zodat de spots branden; "Geen" weer dag. Zonwering en screens gaan over de zon: dag.
  if (patch.sunshade !== undefined || patch.screens !== undefined || patch.screenColor !== undefined) stand.avond = false;
  else if (patch.lighting !== undefined) stand.avond = patch.lighting !== "geen";
  if (focus) gevolg.focus = focus;
  if (Object.keys(stand).length) gevolg.stand = stand;
  return gevolg;
}

export const veranda: Product<VerandaConfig, VerandaStand> = {
  id: "veranda",
  naam: "Veranda",
  omschrijving: "Aluminium veranda met glas of polycarbonaat, tegen de gevel of losstaand.",
  standaard: DEFAULT_CONFIG,
  schema: configSchema<VerandaConfig>(
    {
      width: maat,
      depth: maat,
      placement: keuze(PLACEMENTS),
      color: keuze(COLORS),
      roof: keuze(ROOFS),
      gutter: keuze(GUTTERS),
      leftSide: keuze(SIDES),
      leftSpie: keuze(SPIES),
      rightSide: keuze(SIDES),
      rightSpie: keuze(SPIES),
      backSide: keuze(SIDES),
      front: keuze(FRONTS),
      slidingGlass: keuze(SLIDING_GLASS),
      lighting: keuze(LIGHTING),
      sunshade: keuze(SUNSHADES),
      screens: z.array(keuze(SCREENS)),
      screenColor: keuze(SCREEN_COLORS),
    },
    DEFAULT_CONFIG,
    applyChange,
  ),
  applyChange,
  standaardStand: VERANDA_STAND,
  standSchema: standSchema<VerandaStand>({ avond: z.boolean(), schermenOp: z.boolean() }, VERANDA_STAND),
  stappen: [
    { id: "dak", titel: "Kleur, dak & plaatsing" },
    { id: "zijkanten", titel: "Zijkanten" },
    { id: "voorkant", titel: (c) => (c.placement === "vrijstaand" ? "Voorkant & achterkant" : "Voorkant") },
    { id: "afmetingen", titel: "Afmetingen" },
    { id: "comfort", titel: "Comfort" },
  ],
  bijWijziging,
  // weg uit de close-up van de goot: de volgende stap begint met de hele veranda in beeld
  bijStap: (_c, _van, _naar, focusNu) => (focusNu === "goot" ? { focus: "overzicht" } : {}),
  maat: (c) => `${formatSize(c.width).replace(" cm", "")} × ${formatSize(c.depth)}`,
  samenvatting: summaryRows,
  ar: {
    plaatsing: "vloer",
    // alles telt mee voor het model; de screens alleen in hun stand als ze er zijn
    invoer: (c, s) => ({ ...c, schermenOp: c.screens.length > 0 && s.schermenOp }),
    bouw: (c, s) => import("./ar").then((m) => m.bouwVoorAR(c, s)),
  },
  laadViewer: () => import("./Viewer"),
  laadStappen: () => import("./stappen"),
};
