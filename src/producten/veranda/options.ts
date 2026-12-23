/**
 * Veranda configurator: options, defaults and business rules (single source of truth for the
 * step UI, the 3D model, the URL state and the quote request).
 *
 * Overgenomen uit de OG Veranda-configurator: dezelfde stappen en keuzes. Gutter styles and the
 * profile sizes used by the 3D model come from the ALUFILE veranda catalogue (series 2001–2015).
 * Hoe elke keuze op het Reuzenpanda-formulier landt staat in `lead.ts`.
 */

export type PlacementId = "gevel" | "vrijstaand";
export type ColorId = "antraciet" | "zwart" | "creme";
export type RoofId = "glas-helder" | "glas-opaal" | "polycarbonaat-helder" | "polycarbonaat-opaal";
export type GutterId = "recht" | "facet" | "klassiek";
/** `aluminium-openslaand` (openslaande deuren) komt uit de configurator van OG Veranda; BTN heeft hem niet. */
export type SideId = "geen-zijwand" | "aluminium-zijwand" | "glazen-schuifwanden" | "aluminium-schuifpui" | "aluminium-openslaand" | "geisoleerde-panelen";
export type SpieId = "geen-spie" | "aluminium-spie" | "glazen-spie" | "polycarbonaat-opaal" | "polycarbonaat-helder";
export type FrontId = "open-voorkant" | "glazen-schuifwanden" | "aluminium-schuifpui" | "aluminium-openslaand";
export type LightingId = "geen" | "warm-wit" | "warm-wit-dimbaar";
export type SunshadeId = "nee" | "ja";
/** Vertical screens (RS screen, Serge Ferrari fabric, Somfy io motor): front and/or each side. */
export type ScreenId = "voor" | "links" | "rechts";
/** Fabric colour of the screens; the cassette and guides follow the veranda colour. */
export type ScreenColorId = "antraciet" | "zwart" | "wit";
/** Glass of the glazen schuifwanden (front and sides together): clear, or tinted for € 60 per metre extra. */
export type SlidingGlassId = "helder" | "getint";

export interface VerandaConfig {
  /** Outer width in cm. */
  width: number;
  /** Depth from the house wall to the front of the gutter, in cm. */
  depth: number;
  /** Against the house wall, or free-standing in the garden (own posts and beam at the back). */
  placement: PlacementId;
  color: ColorId;
  roof: RoofId;
  gutter: GutterId;
  leftSide: SideId;
  leftSpie: SpieId;
  rightSide: SideId;
  rightSpie: SpieId;
  /**
   * Wall at the back, only on a free-standing veranda (against the house the façade is the back):
   * the same walls as the sides, between the back posts. No wedge: the back is the high side.
   * Like OG Veranda (14-12-2026).
   */
  backSide: SideId;
  front: FrontId;
  /** Glass of every glazen schuifwand (front, sides and back); only asked when there is one. */
  slidingGlass: SlidingGlassId;
  lighting: LightingId;
  sunshade: SunshadeId;
  /** Screens, in the order of SCREENS; empty = none. */
  screens: ScreenId[];
  /** Fabric colour of the screens (only asked when there are screens). */
  screenColor: ScreenColorId;
}

export interface Option<T extends string> {
  id: T;
  label: string;
  text?: string;
  badge?: string;
}

/** Dimension ranges in cm, binnen de grenzen van het Reuzenpanda-formulier (breedte 300–1200, diepte 200–700). */
export const RANGES = {
  width: { min: 300, max: 1200, step: 10 },
  depth: { min: 200, max: 600, step: 10 },
} as const;

/** Zoals bij OG Veranda; op het formulier "Tegen de gevel van de woning" of "Vrijstaand in de tuin". */
export const PLACEMENTS: Option<PlacementId>[] = [
  { id: "gevel", label: "Tegen de gevel", badge: "Meest gekozen" },
  { id: "vrijstaand", label: "Losstaand" },
];

export const COLORS: (Option<ColorId> & { ral: string; hex: string })[] = [
  { id: "antraciet", label: "Antraciet", ral: "RAL 7016", hex: "#383e42", badge: "Meest gekozen" },
  { id: "zwart", label: "Gitzwart", ral: "RAL 9005", hex: "#0e0e10" },
  { id: "creme", label: "Crème", ral: "RAL 9001", hex: "#e9e0d2" },
];

export const ROOFS: Option<RoofId>[] = [
  { id: "glas-helder", label: "Glas helder", badge: "Meest gekozen" },
  { id: "glas-opaal", label: "Glas opaal" },
  { id: "polycarbonaat-helder", label: "Polycarbonaat helder" },
  { id: "polycarbonaat-opaal", label: "Polycarbonaat opaal" },
];

/** Gutter cover profiles from the ALUFILE catalogue: 2002 straight, 2003 3-folding, 2015 semi-oval. */
export const GUTTERS: Option<GutterId>[] = [
  { id: "recht", label: "Recht" },
  { id: "facet", label: "Facet" },
  { id: "klassiek", label: "Klassiek" },
];

export const SIDES: Option<SideId>[] = [
  { id: "geen-zijwand", label: "Geen zijwand" },
  { id: "aluminium-zijwand", label: "Aluminium zijwand" },
  { id: "glazen-schuifwanden", label: "Glazen schuifwanden" },
  { id: "aluminium-schuifpui", label: "Aluminium schuifpui" },
  { id: "aluminium-openslaand", label: "Aluminium openslaande deuren" },
  { id: "geisoleerde-panelen", label: "Geïsoleerde panelen" },
];

/** The back wall (free-standing only): the same walls as the sides, named for the back. */
const BACK_NAMES: Partial<Record<SideId, string>> = { "geen-zijwand": "Geen achterwand", "aluminium-zijwand": "Aluminium achterwand" };
export const BACKS: Option<SideId>[] = SIDES.map((o) => ({ ...o, label: BACK_NAMES[o.id] ?? o.label }));

export const SPIES: Option<SpieId>[] = [
  { id: "geen-spie", label: "Geen spie" },
  { id: "aluminium-spie", label: "Aluminium spie" },
  { id: "glazen-spie", label: "Glazen spie" },
  { id: "polycarbonaat-opaal", label: "Polycarbonaat opaal" },
  { id: "polycarbonaat-helder", label: "Polycarbonaat helder" },
];

export const FRONTS: Option<FrontId>[] = [
  { id: "open-voorkant", label: "Open voorkant" },
  { id: "glazen-schuifwanden", label: "Glazen schuifwanden" },
  { id: "aluminium-schuifpui", label: "Aluminium schuifpui" },
  { id: "aluminium-openslaand", label: "Aluminium openslaande deuren" },
];

export const SLIDING_GLASS: (Option<SlidingGlassId> & { hex: string })[] = [
  { id: "helder", label: "Helder", hex: "#dbe7ea" },
  { id: "getint", label: "Getint", hex: "#4a5357" },
];

export const LIGHTING: Option<LightingId>[] = [
  { id: "geen", label: "Geen verlichting" },
  { id: "warm-wit", label: "LED warm-wit" },
  { id: "warm-wit-dimbaar", label: "LED warm-wit dimbaar", text: "Inclusief afstandsbediening.", badge: "Aanrader" },
];

export const SUNSHADES: Option<SunshadeId>[] = [
  { id: "nee", label: "Geen zonwering" },
  { id: "ja", label: "Zonwering op het dak" },
];

export const SCREENS: Option<ScreenId>[] = [
  { id: "voor", label: "Voorkant" },
  { id: "links", label: "Linkerzijde" },
  { id: "rechts", label: "Rechterzijde" },
];

export const SCREEN_COLORS: (Option<ScreenColorId> & { ral: string; hex: string })[] = [
  { id: "antraciet", label: "Antraciet", ral: "RAL 7016", hex: "#383e42" },
  { id: "zwart", label: "Zwart", ral: "RAL 9005", hex: "#0e0e10" },
  { id: "wit", label: "Wit", ral: "RAL 9016", hex: "#f1f0ea" },
];

export const DEFAULT_CONFIG: VerandaConfig = {
  width: 400,
  depth: 300,
  placement: "gevel",
  color: "antraciet",
  roof: "glas-helder",
  gutter: "recht",
  leftSide: "geen-zijwand",
  leftSpie: "geen-spie",
  rightSide: "geen-zijwand",
  rightSpie: "geen-spie",
  backSide: "geen-zijwand",
  front: "open-voorkant",
  slidingGlass: "helder",
  lighting: "geen",
  sunshade: "nee",
  screens: [],
  screenColor: "antraciet",
};

/* ---------------------------------------------------------------------------------------------
 * Business rules (from the original quote flow)
 * ------------------------------------------------------------------------------------------- */

/** Insulated panels are not available in Crème (RAL 9001). */
export function sideAvailable(side: SideId, color: ColorId) {
  return !(side === "geisoleerde-panelen" && color === "creme");
}

/** "Geen spie" is only possible when that side has no wall; a wall always needs its wedge closed. */
export function spieAvailable(spie: SpieId, side: SideId) {
  return spie !== "geen-spie" || side === "geen-zijwand";
}

/** The wedge that matches a wall best, used when a wall is added to a side without a wedge. */
export function matchingSpie(side: SideId): SpieId {
  switch (side) {
    case "glazen-schuifwanden":
    case "aluminium-schuifpui":
    case "aluminium-openslaand":
      return "glazen-spie";
    case "aluminium-zijwand":
    case "geisoleerde-panelen":
      return "aluminium-spie";
    default:
      return "geen-spie";
  }
}

/** A closed wall (aluminium or insulated panels) leaves nothing to screen: no side screen there. */
export function screenAvailable(screen: ScreenId, cfg: Pick<VerandaConfig, "leftSide" | "rightSide">) {
  if (screen === "voor") return true;
  const side = screen === "links" ? cfg.leftSide : cfg.rightSide;
  return side !== "aluminium-zijwand" && side !== "geisoleerde-panelen";
}

/** True when the front, a side or the back is a glazen schuifwand (then the glass is asked). */
export function hasSlidingGlass(cfg: Pick<VerandaConfig, "front" | "leftSide" | "rightSide" | "backSide">) {
  return [cfg.front, cfg.leftSide, cfg.rightSide, cfg.backSide].includes("glazen-schuifwanden");
}

/** Applies a change and repairs the dependent fields so the configuration is always valid. */
export function applyChange(cfg: VerandaConfig, patch: Partial<VerandaConfig>): VerandaConfig {
  const next = { ...cfg, ...patch };
  for (const side of ["left", "right"] as const) {
    const sideKey = `${side}Side` as const;
    const spieKey = `${side}Spie` as const;
    if (!sideAvailable(next[sideKey], next.color)) next[sideKey] = "geen-zijwand";
    if (!spieAvailable(next[spieKey], next[sideKey])) next[spieKey] = matchingSpie(next[sideKey]);
  }
  // a back wall only on a free-standing veranda (against the house the façade is the back)
  if (next.placement !== "vrijstaand" || !sideAvailable(next.backSide, next.color)) next.backSide = "geen-zijwand";
  // known screens only, possible on that side, once each, front-left-right
  next.screens = SCREENS.map((o) => o.id).filter((id) => next.screens.includes(id) && screenAvailable(id, next));
  next.width = clamp(Math.round(next.width), RANGES.width.min, RANGES.width.max);
  next.depth = clamp(Math.round(next.depth), RANGES.depth.min, RANGES.depth.max);
  return next;
}

export function clamp(v: number, min: number, max: number) {
  return Math.min(max, Math.max(min, v));
}

/* ---------------------------------------------------------------------------------------------
 * Labels and summaries
 * ------------------------------------------------------------------------------------------- */

const label = <T extends string>(list: Option<T>[], id: T) => list.find((o) => o.id === id)?.label ?? id;

export function formatSize(cm: number) {
  return `${cm} cm`;
}

export function colorLabel(id: ColorId) {
  const c = COLORS.find((o) => o.id === id)!;
  return `${c.label} (${c.ral})`;
}

/** Human-readable summary rows, in the order of the steps. Used on screen and in the request. */
export function summaryRows(cfg: VerandaConfig) {
  return [
    { group: "Afmetingen", label: "Breedte", value: formatSize(cfg.width) },
    { group: "Afmetingen", label: "Diepte", value: formatSize(cfg.depth) },
    // asked in the first step (before the sides and the back, which depend on it)
    { group: "Kleur & dak", label: "Plaatsing", value: label(PLACEMENTS, cfg.placement) },
    { group: "Kleur & dak", label: "Kleur", value: colorLabel(cfg.color) },
    { group: "Kleur & dak", label: "Dak", value: label(ROOFS, cfg.roof) },
    { group: "Kleur & dak", label: "Goot", value: label(GUTTERS, cfg.gutter) },
    { group: "Zijkanten", label: "Linker zijwand", value: label(SIDES, cfg.leftSide) },
    { group: "Zijkanten", label: "Linker spie", value: label(SPIES, cfg.leftSpie) },
    { group: "Zijkanten", label: "Rechter zijwand", value: label(SIDES, cfg.rightSide) },
    { group: "Zijkanten", label: "Rechter spie", value: label(SPIES, cfg.rightSpie) },
    { group: "Voorkant", label: "Voorkant", value: label(FRONTS, cfg.front) },
    ...(cfg.placement === "vrijstaand" ? [{ group: "Voorkant", label: "Achterwand", value: label(BACKS, cfg.backSide) }] : []),
    ...(hasSlidingGlass(cfg) ? [{ group: "Voorkant", label: "Glas schuifwanden", value: label(SLIDING_GLASS, cfg.slidingGlass) }] : []),
    { group: "Comfort", label: "Verlichting", value: label(LIGHTING, cfg.lighting) },
    { group: "Comfort", label: "Zonwering", value: label(SUNSHADES, cfg.sunshade) },
    { group: "Comfort", label: "Screens", value: screensLabel(cfg.screens) },
    ...(cfg.screens.length ? [{ group: "Comfort", label: "Kleur doek", value: screenColorLabel(cfg.screenColor) }] : []),
  ];
}

/** "Antraciet (RAL 7016)". */
export function screenColorLabel(id: ScreenColorId) {
  const c = SCREEN_COLORS.find((o) => o.id === id)!;
  return `${c.label} (${c.ral})`;
}

/** "Voorkant, Linkerzijde", or "Geen screens". */
export function screensLabel(screens: readonly ScreenId[]) {
  return screens.length ? screens.map((id) => label(SCREENS, id)).join(", ") : "Geen screens";
}

/* ---------------------------------------------------------------------------------------------
 * URL state (shareable links, like ?breedte=600&diepte=350&kleur=zwart)
 * ------------------------------------------------------------------------------------------- */

const PARAMS: { key: keyof VerandaConfig; param: string; values?: readonly string[]; list?: boolean }[] = [
  { key: "width", param: "breedte" },
  { key: "depth", param: "diepte" },
  { key: "placement", param: "plaatsing", values: PLACEMENTS.map((o) => o.id) },
  { key: "color", param: "kleur", values: COLORS.map((o) => o.id) },
  { key: "roof", param: "dak", values: ROOFS.map((o) => o.id) },
  { key: "gutter", param: "goot", values: GUTTERS.map((o) => o.id) },
  { key: "leftSide", param: "links", values: SIDES.map((o) => o.id) },
  { key: "leftSpie", param: "spie_links", values: SPIES.map((o) => o.id) },
  { key: "rightSide", param: "rechts", values: SIDES.map((o) => o.id) },
  { key: "rightSpie", param: "spie_rechts", values: SPIES.map((o) => o.id) },
  { key: "backSide", param: "achter", values: SIDES.map((o) => o.id) },
  { key: "front", param: "voorkant", values: FRONTS.map((o) => o.id) },
  { key: "slidingGlass", param: "schuifglas", values: SLIDING_GLASS.map((o) => o.id) },
  { key: "lighting", param: "verlichting", values: LIGHTING.map((o) => o.id) },
  { key: "sunshade", param: "zonwering", values: SUNSHADES.map((o) => o.id) },
  { key: "screens", param: "screens", values: SCREENS.map((o) => o.id), list: true },
  { key: "screenColor", param: "doek", values: SCREEN_COLORS.map((o) => o.id) },
];

export function configFromSearch(search: string): VerandaConfig {
  const q = new URLSearchParams(search);
  const patch: Record<string, string | number | string[]> = {};
  for (const p of PARAMS) {
    const raw = q.get(p.param);
    if (raw == null) continue;
    if (p.list) {
      patch[p.key] = raw.split(",").filter((v) => p.values?.includes(v));
    } else if (p.values) {
      if (p.values.includes(raw)) patch[p.key] = raw;
    } else {
      const n = Number(raw);
      if (Number.isFinite(n)) patch[p.key] = n;
    }
  }
  return applyChange(DEFAULT_CONFIG, patch as Partial<VerandaConfig>);
}

export function configToSearch(cfg: VerandaConfig) {
  const q = new URLSearchParams();
  for (const p of PARAMS) {
    // String() also compares the lists: ["a", "b"] → "a,b"
    if (String(cfg[p.key]) !== String(DEFAULT_CONFIG[p.key])) q.set(p.param, String(cfg[p.key]));
  }
  const s = q.toString();
  return s ? `?${s}` : "";
}
