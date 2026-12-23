/**
 * Cube-configurator: keuzes, standaard en regels. De Cube is de BQB veranda uit de prijslijst van
 * OG Veranda (versie 2026-03): een strakke aluminium kubus met een plat glazen dak, staanders op de
 * vier hoeken en een rondlopende balk, tegen de gevel.
 *
 * Eén bron voor de stappen, het 3D-model, de link (URL) en de aanvraag. De prijzen staan in
 * `prijs.ts`, hoe elke keuze op het Reuzenpanda-formulier landt in `velden.ts`.
 */

export type CubeColorId = "antraciet" | "zwart";
export type CubeRoofId = "glas-helder" | "glas-opaal" | "glas-getint";
export type CubeWallId = "open" | "glas-helder" | "glas-getint" | "schuifpui";
export type CubeLightingId = "geen" | "led";

export interface CubeConfig {
  /** Breedte langs de gevel, in cm. */
  width: number;
  /** Diepte vanaf de gevel, in cm. */
  depth: number;
  color: CubeColorId;
  roof: CubeRoofId;
  leftSide: CubeWallId;
  rightSide: CubeWallId;
  front: CubeWallId;
  lighting: CubeLightingId;
}

export interface Option<T extends string> {
  id: T;
  label: string;
  text?: string;
  badge?: string;
}

/** Maten in cm: precies het bereik van de BQB-prijstabel (breedte 300–1200, diepte 300–450). */
export const RANGES = {
  width: { min: 300, max: 1200, step: 10 },
  depth: { min: 300, max: 450, step: 10 },
} as const;

/** De twee kleuren van de BQB veranda; dezelfde ids en kleuren als bij de veranda. */
export const COLORS: (Option<CubeColorId> & { ral: string; hex: string })[] = [
  { id: "antraciet", label: "Antraciet", ral: "RAL 7016", hex: "#383e42", badge: "Meest gekozen" },
  { id: "zwart", label: "Gitzwart", ral: "RAL 9005", hex: "#0e0e10" },
];

export const ROOFS: Option<CubeRoofId>[] = [
  { id: "glas-helder", label: "Glas helder", badge: "Meest gekozen" },
  { id: "glas-opaal", label: "Glas opaal" },
  { id: "glas-getint", label: "Glas getint" },
];

/** Wat er tussen de staanders kan, aan elke zijde en aan de voorkant. */
export const WALLS: Option<CubeWallId>[] = [
  { id: "open", label: "Open" },
  { id: "glas-helder", label: "Glazen schuifwand helder" },
  { id: "glas-getint", label: "Glazen schuifwand getint" },
  { id: "schuifpui", label: "Aluminium schuifpui" },
];

export const LIGHTING: Option<CubeLightingId>[] = [
  { id: "geen", label: "Geen verlichting" },
  { id: "led", label: "LED-spots", badge: "Aanrader" },
];

export const DEFAULT_CONFIG: CubeConfig = {
  width: 400,
  depth: 350,
  color: "antraciet",
  roof: "glas-helder",
  leftSide: "open",
  rightSide: "open",
  front: "open",
  lighting: "geen",
};

/* ---------------------------------------------------------------------------------------------
 * Indeling: staanders, wanden en spots (gedeeld door het 3D-model en de prijs)
 * ------------------------------------------------------------------------------------------- */

/**
 * De Cube is 270 cm hoog, even hoog als de glazen pui van het huis erachter: 235 cm vrij onder de
 * balk en een balk van 35 cm. Zo blijven de glazen schuifwanden binnen de standaardhoogte van de
 * prijslijst (ruiten tot 228 cm); een schuifpui boven 220 cm krijgt 10% meerprijs (zie prijs.ts).
 */
export const VRIJE_HOOGTE_CM = 235;
export const BALK_CM = 35;

/** Een schuifpui is er tot 600 cm breed; zo ver mogen de staanders aan de voorkant uit elkaar staan. */
export const MAX_VAK = 600;
/** De breedste ruit van een glazen schuifwand (98 en 103 cm; 103 is de bovengrens per ruit). */
const RUIT = 103;
/** Afstand tussen de dakliggers: hooguit 1 m, net als de glasplaten. */
const LIGGER_VAK = 100;
/** Ongeveer zoveel cm tussen de spots in een ligger. */
const SPOT_AFSTAND = 110;

/** Het aantal vakken aan de voorkant: tot 600 cm één, breder twee (met een staander in het midden). */
export function vakken(breedte: number) {
  return Math.max(1, Math.ceil(breedte / MAX_VAK - 1e-9));
}

/** Glazen schuifwand: zoveel rails (= ruiten) voor een opening van `cm` breed, 3 tot 6. */
export function rails(cm: number) {
  return Math.min(6, Math.max(3, Math.ceil(cm / RUIT - 1e-9)));
}

/** Aluminium schuifpui: de kleinste maat uit de prijslijst (300, 400, 500, 600 cm) waar de opening in past. */
export function puiMaat(cm: number) {
  return [300, 400, 500, 600].find((m) => cm <= m + 1e-9) ?? 600;
}

/** Het aantal velden in het dak (tussen de liggers). */
export function dakvelden(breedte: number) {
  return Math.max(1, Math.ceil(breedte / LIGGER_VAK - 1e-9));
}

/** LED-spots: in elke binnenste ligger, ongeveer elke 110 cm één. */
export function spotsPerLigger(diepte: number) {
  return Math.max(1, Math.round(diepte / SPOT_AFSTAND));
}

export function aantalSpots(cfg: Pick<CubeConfig, "width" | "depth" | "lighting">) {
  if (cfg.lighting === "geen") return 0;
  return Math.max(1, dakvelden(cfg.width) - 1) * spotsPerLigger(cfg.depth);
}

/* ---------------------------------------------------------------------------------------------
 * Regels
 * ------------------------------------------------------------------------------------------- */

export function clamp(v: number, min: number, max: number) {
  return Math.min(max, Math.max(min, v));
}

/** Zet een wijziging door en houdt de maten binnen de prijstabel. */
export function applyChange(cfg: CubeConfig, patch: Partial<CubeConfig>): CubeConfig {
  const next = { ...cfg, ...patch };
  next.width = clamp(Math.round(next.width), RANGES.width.min, RANGES.width.max);
  next.depth = clamp(Math.round(next.depth), RANGES.depth.min, RANGES.depth.max);
  return next;
}

/* ---------------------------------------------------------------------------------------------
 * Teksten en samenvatting
 * ------------------------------------------------------------------------------------------- */

const label = <T extends string>(list: Option<T>[], id: T) => list.find((o) => o.id === id)?.label ?? id;

export function formatSize(cm: number) {
  return `${cm} cm`;
}

export function colorLabel(id: CubeColorId) {
  const c = COLORS.find((o) => o.id === id)!;
  return `${c.label} (${c.ral})`;
}

/** Regels voor de samenvatting en de aanvraag, in de volgorde van de stappen. */
export function summaryRows(cfg: CubeConfig) {
  const spots = aantalSpots(cfg);
  return [
    { group: "Kleur & dak", label: "Kleur", value: colorLabel(cfg.color) },
    { group: "Kleur & dak", label: "Dak", value: label(ROOFS, cfg.roof) },
    { group: "Zijkanten", label: "Linkerzijde", value: label(WALLS, cfg.leftSide) },
    { group: "Zijkanten", label: "Rechterzijde", value: label(WALLS, cfg.rightSide) },
    { group: "Voorkant", label: "Voorkant", value: label(WALLS, cfg.front) },
    { group: "Afmetingen", label: "Breedte", value: formatSize(cfg.width) },
    { group: "Afmetingen", label: "Diepte", value: formatSize(cfg.depth) },
    { group: "Verlichting", label: "Verlichting", value: spots ? `${label(LIGHTING, cfg.lighting)} (${spots} stuks)` : label(LIGHTING, cfg.lighting) },
  ];
}

/* ---------------------------------------------------------------------------------------------
 * Link (URL), zoals ?breedte=600&diepte=400&voorkant=schuifpui
 * ------------------------------------------------------------------------------------------- */

const PARAMS: { key: keyof CubeConfig; param: string; values?: readonly string[] }[] = [
  { key: "width", param: "breedte" },
  { key: "depth", param: "diepte" },
  { key: "color", param: "kleur", values: COLORS.map((o) => o.id) },
  { key: "roof", param: "dak", values: ROOFS.map((o) => o.id) },
  { key: "leftSide", param: "links", values: WALLS.map((o) => o.id) },
  { key: "rightSide", param: "rechts", values: WALLS.map((o) => o.id) },
  { key: "front", param: "voorkant", values: WALLS.map((o) => o.id) },
  { key: "lighting", param: "verlichting", values: LIGHTING.map((o) => o.id) },
];

export function configFromSearch(search: string): CubeConfig {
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
  return applyChange(DEFAULT_CONFIG, patch as Partial<CubeConfig>);
}

export function configToSearch(cfg: CubeConfig) {
  const q = new URLSearchParams();
  for (const p of PARAMS) {
    if (cfg[p.key] !== DEFAULT_CONFIG[p.key]) q.set(p.param, String(cfg[p.key]));
  }
  const s = q.toString();
  return s ? `?${s}` : "";
}
