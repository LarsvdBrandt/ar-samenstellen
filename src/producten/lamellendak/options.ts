/**
 * Lamellendak-configurator: keuzes, standaard en regels. Het lamellendak uit de prijslijst van
 * OG Veranda (versie 2026-03, pagina 18): een aluminium frame met draaibare lamellen in het dak,
 * LED-verlichting en elektrische bediening met afstandsbediening altijd inbegrepen.
 *
 * Het staat tegen het huis (vast aan de gevel, twee staanders voor) of vrijstaand in de tuin (vier
 * staanders). Dat is de eerste keuze: hij bepaalt het 3D-model en of er een achterkant te kiezen is.
 *
 * Eén bron voor de stappen, het 3D-model, de link (URL) en de aanvraag. De prijzen staan in
 * `prijs.ts`, hoe elke keuze op het Reuzenpanda-formulier landt in `velden.ts`.
 */

import { BALK_CM as CUBE_BALK_CM, VRIJE_HOOGTE_CM as CUBE_VRIJE_HOOGTE_CM, WALLS as CUBE_WALLS, type CubeWallId } from "@/producten/cube/options";

export type LamelPlaatsingId = "gevel" | "vrijstaand";
export type LamelColorId = "antraciet" | "zwart" | "wit";
/** Dezelfde wanden als bij de Cube, met dezelfde prijzen. */
export type LamelWallId = CubeWallId;
/** Waar de klant het dak vooral voor gebruikt: bepaalt de stand van de lamellen in de 3D. */
export type LamelGebruikId = "zon" | "schaduw" | "regen";
/** Wanneer de klant er vooral zit: 's avonds laat de 3D de LED-verlichting zien. */
export type LamelMomentId = "dag" | "avond";

export interface LamellendakConfig {
  /** Breedte, langs het huis, in cm. */
  width: number;
  /** Diepte, van het huis af, in cm. */
  depth: number;
  plaatsing: LamelPlaatsingId;
  color: LamelColorId;
  leftSide: LamelWallId;
  rightSide: LamelWallId;
  front: LamelWallId;
  /** De kant naar het huis: alleen bij vrijstaand; tegen de gevel is hij altijd "open" (de gevel). */
  back: LamelWallId;
  /** Gaat mee in de samenvatting voor de adviseur, niet in de prijs; in de 3D de stand van de lamellen. */
  gebruik: LamelGebruikId;
  /** Gaat mee in de samenvatting voor de adviseur, niet in de prijs; in de 3D dag of avond. */
  moment: LamelMomentId;
}

export interface Option<T extends string> {
  id: T;
  label: string;
  text?: string;
  badge?: string;
}

/** Maten in cm: precies het bereik van de prijstabel (breedte 200–600, diepte 200–400). */
export const RANGES = {
  width: { min: 200, max: 600, step: 10 },
  depth: { min: 200, max: 400, step: 10 },
} as const;

export const PLAATSINGEN: Option<LamelPlaatsingId>[] = [
  { id: "gevel", label: "Tegen het huis", text: "Vast aan de gevel, met twee staanders aan de voorkant.", badge: "Meest gekozen" },
  { id: "vrijstaand", label: "Vrijstaand in de tuin", text: "Los in de tuin, op vier staanders." },
];

/** De drie kleuren van de prijslijst. */
export const COLORS: (Option<LamelColorId> & { ral: string; hex: string })[] = [
  { id: "antraciet", label: "Antraciet", ral: "RAL 7016", hex: "#383e42", badge: "Meest gekozen" },
  { id: "zwart", label: "Gitzwart", ral: "RAL 9005", hex: "#0e0e10" },
  { id: "wit", label: "Wit", ral: "RAL 9016", hex: "#eeede7" },
];

export const WALLS: Option<LamelWallId>[] = CUBE_WALLS;

/** Met de stand van de lamellen (graden: 0 = dicht, 90 = open) die de 3D erbij laat zien. */
export const GEBRUIK: (Option<LamelGebruikId> & { graden: number })[] = [
  { id: "zon", label: "Zon en licht", text: "Lamellen open", graden: 85 },
  { id: "schaduw", label: "Schaduw", text: "Lamellen half open", graden: 40, badge: "Meest gekozen" },
  { id: "regen", label: "Droog bij regen", text: "Lamellen dicht", graden: 0 },
];

export const MOMENTEN: Option<LamelMomentId>[] = [
  { id: "dag", label: "Vooral overdag" },
  { id: "avond", label: "Ook 's avonds" },
];

/** De stand van de lamellen in de 3D, in graden. */
export function lamelGraden(gebruik: LamelGebruikId) {
  return GEBRUIK.find((g) => g.id === gebruik)!.graden;
}

export const DEFAULT_CONFIG: LamellendakConfig = {
  width: 400,
  depth: 300,
  plaatsing: "gevel",
  color: "antraciet",
  leftSide: "open",
  rightSide: "open",
  front: "open",
  back: "open",
  gebruik: "schaduw",
  moment: "avond",
};

/* ---------------------------------------------------------------------------------------------
 * Maten van het model (gedeeld door het 3D-model en de prijs)
 * ------------------------------------------------------------------------------------------- */

/**
 * Zo hoog als de Cube: 235 cm vrij onder de balk en een balk van 35 cm, samen 270 cm, zo hoog als de
 * pui van het huis. Dan passen de glazen schuifwanden en de schuifpui van de Cube ook hier, met
 * dezelfde prijzen (de schuifpui met 10% meerprijs boven 220 cm; zie cube/prijs.ts).
 */
export const VRIJE_HOOGTE_CM = CUBE_VRIJE_HOOGTE_CM;
export const BALK_CM = CUBE_BALK_CM;

/**
 * Een vrijstaand lamellendak staat zoveel cm van de gevel, in de tuin: ruim genoeg om er in de 3D
 * ook van achteren (vanaf het huis) naar te kijken.
 */
export const AFSTAND_TOT_HUIS_CM = 350;

/* ---------------------------------------------------------------------------------------------
 * Regels
 * ------------------------------------------------------------------------------------------- */

export function clamp(v: number, min: number, max: number) {
  return Math.min(max, Math.max(min, v));
}

/** Zet een wijziging door: maten binnen de prijstabel; tegen de gevel is er geen achterkant. */
export function applyChange(cfg: LamellendakConfig, patch: Partial<LamellendakConfig>): LamellendakConfig {
  const next = { ...cfg, ...patch };
  next.width = clamp(Math.round(next.width), RANGES.width.min, RANGES.width.max);
  next.depth = clamp(Math.round(next.depth), RANGES.depth.min, RANGES.depth.max);
  if (next.plaatsing === "gevel") next.back = "open";
  return next;
}

/* ---------------------------------------------------------------------------------------------
 * Teksten en samenvatting
 * ------------------------------------------------------------------------------------------- */

const label = <T extends string>(list: Option<T>[], id: T) => list.find((o) => o.id === id)?.label ?? id;

export function formatSize(cm: number) {
  return `${cm} cm`;
}

export function colorLabel(id: LamelColorId) {
  const c = COLORS.find((o) => o.id === id)!;
  return `${c.label} (${c.ral})`;
}

export function plaatsingLabel(id: LamelPlaatsingId) {
  return label(PLAATSINGEN, id);
}

/** Regels voor de samenvatting en de aanvraag, in de volgorde van de stappen. */
export function summaryRows(cfg: LamellendakConfig) {
  const rows = [
    { group: "Plaatsing", label: "Plaatsing", value: plaatsingLabel(cfg.plaatsing) },
    { group: "Kleur & lamellen", label: "Kleur", value: colorLabel(cfg.color) },
    { group: "Kleur & lamellen", label: "Vooral voor", value: label(GEBRUIK, cfg.gebruik) },
    { group: "Zijkanten", label: "Linkerzijde", value: label(WALLS, cfg.leftSide) },
    { group: "Zijkanten", label: "Rechterzijde", value: label(WALLS, cfg.rightSide) },
  ];
  if (cfg.plaatsing === "vrijstaand") rows.push({ group: "Zijkanten", label: "Achterkant", value: label(WALLS, cfg.back) });
  rows.push(
    { group: "Voorkant", label: "Voorkant", value: label(WALLS, cfg.front) },
    { group: "Afmetingen", label: "Breedte", value: formatSize(cfg.width) },
    { group: "Afmetingen", label: "Diepte", value: formatSize(cfg.depth) },
    { group: "Verlichting", label: "Zit er vooral", value: label(MOMENTEN, cfg.moment).toLowerCase() },
    { group: "Verlichting", label: "Inbegrepen", value: "LED-verlichting rondom en elektrische bediening met afstandsbediening" },
  );
  return rows;
}

/* ---------------------------------------------------------------------------------------------
 * Link (URL), zoals ?plaatsing=vrijstaand&breedte=500&achterkant=glas-helder
 * ------------------------------------------------------------------------------------------- */

const PARAMS: { key: keyof LamellendakConfig; param: string; values?: readonly string[] }[] = [
  { key: "width", param: "breedte" },
  { key: "depth", param: "diepte" },
  { key: "plaatsing", param: "plaatsing", values: PLAATSINGEN.map((o) => o.id) },
  { key: "color", param: "kleur", values: COLORS.map((o) => o.id) },
  { key: "leftSide", param: "links", values: WALLS.map((o) => o.id) },
  { key: "rightSide", param: "rechts", values: WALLS.map((o) => o.id) },
  { key: "front", param: "voorkant", values: WALLS.map((o) => o.id) },
  { key: "back", param: "achterkant", values: WALLS.map((o) => o.id) },
  { key: "gebruik", param: "gebruik", values: GEBRUIK.map((o) => o.id) },
  { key: "moment", param: "moment", values: MOMENTEN.map((o) => o.id) },
];

export function configFromSearch(search: string): LamellendakConfig {
  const q = new URLSearchParams(search);
  const patch: Record<string, string | number> = {};
  for (const p of PARAMS) {
    const raw = q.get(p.param);
    if (raw == null) continue;
    if (p.values) {
      if (p.values.includes(raw)) patch[p.key] = raw;
    } else {
      const n = Number(raw);
      if (Number.isFinite(n)) patch[p.key] = n;
    }
  }
  return applyChange(DEFAULT_CONFIG, patch as Partial<LamellendakConfig>);
}

export function configToSearch(cfg: LamellendakConfig) {
  const q = new URLSearchParams();
  for (const p of PARAMS) {
    if (cfg[p.key] !== DEFAULT_CONFIG[p.key]) q.set(p.param, String(cfg[p.key]));
  }
  const s = q.toString();
  return s ? `?${s}` : "";
}
