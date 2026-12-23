/**
 * Het rolluik in het productregister. Keuzes, grenzen en regels komen uit `options.ts` (Bouw Team
 * Nederland); de stappen en de camera per stap stonden in RolluikConfigurator.tsx.
 */

import { z } from "zod";
import { configSchema, keuze, maat, standSchema } from "@/producten/gedeeld/schema";
import type { Product } from "@/producten/types";
import { DEFAULT_RAAM, ETAGES, GEVELS, KLEUREN, label, MOTOREN, schoonRaam, type Raam } from "./options";

export interface RolluikStand {
  /** Waar de motor heen loopt: 0 = open, 1 = dichtgedrukt. De bron begint halfdicht. */
  dicht: number;
  avond: boolean;
  /** Vanuit de kamer kijken. */
  binnen: boolean;
}

export const ROLLUIK_STAND: RolluikStand = { dicht: 0.55, avond: false, binnen: false };

const applyChange = (raam: Raam, patch: Partial<Raam>) => schoonRaam({ ...raam, ...patch });

export const rolluik: Product<Raam, RolluikStand> = {
  id: "rolluik",
  naam: "Rolluik",
  omschrijving: "Elektrisch voorzetrolluik met de kast op de gevel, met standaard of solar motor.",
  klasse: "og-rl",
  standaard: DEFAULT_RAAM,
  schema: configSchema<Raam>(
    { gevel: keuze(GEVELS), etage: keuze(ETAGES), kleur: keuze(KLEUREN), motor: keuze(MOTOREN), breedte: maat, hoogte: maat },
    DEFAULT_RAAM,
    applyChange,
  ),
  applyChange,
  standaardStand: ROLLUIK_STAND,
  standSchema: standSchema<RolluikStand>({ dicht: z.number().min(0).max(1), avond: z.boolean(), binnen: z.boolean() }, ROLLUIK_STAND),
  stappen: [
    { id: "raam", titel: "Raam" },
    { id: "kleur", titel: "Kleur" },
    { id: "motor", titel: "Motor" },
    { id: "maat", titel: "Afmetingen" },
  ],
  /*
   * Een stap openen kijkt altijd van buiten. Bij de kleur bij daglicht en met het rolluik helemaal
   * omlaag, zodat de kleur over het hele pantser te zien is; bij de motor dicht op de kast.
   */
  bijStap: (_c, van, naar) => {
    if (naar === van) return {};
    if (naar === "kleur") return { focus: "kleur", stand: { binnen: false, avond: false, dicht: 1 } };
    return { focus: naar === "motor" ? "kast" : "overzicht", stand: { binnen: false } };
  },
  maat: (c) => `${c.breedte} × ${c.hoogte} cm`,
  samenvatting: (c) => [
    { group: "Raam", label: "Gevel", value: label(GEVELS, c.gevel) },
    { group: "Raam", label: "Verdieping", value: label(ETAGES, c.etage) },
    { group: "Kleur", label: "Kleur", value: `${label(KLEUREN, c.kleur)} (${KLEUREN.find((k) => k.id === c.kleur)!.ral})` },
    { group: "Motor", label: "Motor", value: label(MOTOREN, c.motor) },
    { group: "Afmetingen", label: "Breedte", value: `${c.breedte} cm` },
    { group: "Afmetingen", label: "Hoogte", value: `${c.hoogte} cm` },
  ],
  ar: {
    plaatsing: "muur",
    // gevel en verdieping veranderen het rolluik niet; de stand van het pantser wel
    invoer: (c, s) => ({ breedte: c.breedte, hoogte: c.hoogte, kleur: c.kleur, motor: c.motor, dicht: Math.round(s.dicht * 100) / 100 }),
    bouw: (c, s) => import("./ar").then((m) => m.bouwVoorAR(c, s)),
  },
  laadViewer: () => import("./Viewer"),
  laadStappen: () => import("./stappen"),
};
