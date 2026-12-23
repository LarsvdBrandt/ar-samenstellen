/**
 * Dakkapel-configurator: keuzes, standaardwaarden en regels (één bron voor de stappen, het
 * 3D-model, de deellink en de aanvraag).
 *
 * De keuzes komen uit het Reuzenpanda-formulier "Dakkapel formulier"; de kopie die deze
 * configurator vult is "Dakkapel 3D offerte aanvragen (website)" (zie `lead.ts`). Maten in mm,
 * zoals op dat formulier.
 */

import type { Option } from "@/producten/veranda/options";

export type { Option };
export type TypeId = "traditioneel" | "kader";
export type MaterialId = "keralit" | "trespa";
export type RalId = "antraciet" | "creme" | "dennengroen" | "staalblauw" | "wit";
export type BoeideelId = "trespa" | "hout" | "zink";
export type TrimId = "aluminium" | "kraal";
export type TrimColorId = "antraciet" | "wit" | "zwart" | "blanco";
export type ZonweringId = "geen" | "zipscreen" | "rolluik";
export type DakId = "flauw" | "gemiddeld" | "steil" | "onbekend";

export interface DakkapelConfig {
  /** Buitenmaat breedte in mm. */
  width: number;
  /** Hoogte van de voorkant (dak tot daktrim) in mm. */
  height: number;
  type: TypeId;
  /** Bekleding van een traditionele dakkapel. */
  material: MaterialId;
  color: RalId;
  frame: RalId;
  /** Boeideel van een kadermodel. */
  boeideel: BoeideelId;
  trim: TrimId;
  trimColor: TrimColorId;
  zonwering: ZonweringId;
  /** Hoe het dak eruitziet: gemeten via het adres of door de klant gekozen (null = nog niet). */
  dak: DakId | null;
  /** Gemeten hoofdhelling in graden (PDOK, zie `dakhelling.ts`), of null. */
  helling: number | null;
}

export const RANGES = {
  width: { min: 1500, max: 6000, step: 500 },
  height: { min: 1000, max: 1750, step: 125 },
} as const;

export const TYPES: Option<TypeId>[] = [
  { id: "traditioneel", label: "Traditioneel", badge: "Meest gekozen" },
  { id: "kader", label: "Kadermodel" },
];

export const MATERIALS: Option<MaterialId>[] = [
  { id: "keralit", label: "Keralit" },
  { id: "trespa", label: "Trespa" },
];

export const COLORS: (Option<RalId> & { ral: string; hex: string })[] = [
  { id: "antraciet", label: "Antraciet", ral: "RAL 7016", hex: "#383e42", badge: "Meest gekozen" },
  { id: "creme", label: "Crème", ral: "RAL 9001", hex: "#e9e0d2" },
  { id: "dennengroen", label: "Dennengroen", ral: "RAL 6009", hex: "#2f3a30" },
  { id: "staalblauw", label: "Staalblauw", ral: "RAL 5011", hex: "#232c3f" },
  { id: "wit", label: "Wit", ral: "RAL 9010", hex: "#f1ede1" },
];

export const BOEIDELEN: Option<BoeideelId>[] = [
  { id: "trespa", label: "Trespa" },
  { id: "hout", label: "Hout" },
  { id: "zink", label: "Zink" },
];

export const TRIMS: Option<TrimId>[] = [
  { id: "aluminium", label: "Aluminium" },
  { id: "kraal", label: "Kraal" },
];

export const TRIM_COLORS: (Option<TrimColorId> & { ral?: string; hex: string })[] = [
  { id: "antraciet", label: "Antraciet", ral: "RAL 7016", hex: "#383e42" },
  { id: "wit", label: "Wit", ral: "RAL 9010", hex: "#f1ede1" },
  { id: "zwart", label: "Zwart", ral: "RAL 9005", hex: "#0e0e10" },
  { id: "blanco", label: "Blanco", hex: "#c9ccce" },
];

export const ZONWERINGEN: Option<ZonweringId>[] = [
  { id: "geen", label: "Geen" },
  { id: "zipscreen", label: "Zipscreen" },
  { id: "rolluik", label: "Rolluik" },
];

/**
 * De dakhelling meten via het adres (PDOK). Terug naar alleen zelf kiezen: zet
 * NEXT_PUBLIC_DAKHELLING=uit (en herstart/deploy); de route en de meting staan dan stil.
 */
export const DAKHELLING_METEN = process.env.NEXT_PUBLIC_DAKHELLING !== "uit";

/**
 * Grenzen tussen flauw, gemiddeld en steil (graden). Stem af op de prijsklassen; binnen
 * DAK_TWIJFEL graden van een grens vraagt de configurator de klant om te kiezen.
 */
export const DAK_GRENZEN = { gemiddeld: 35, steil: 45 } as const;
export const DAK_TWIJFEL = 3;

export const DAKEN: (Option<Exclude<DakId, "onbekend">> & { graden: number })[] = [
  { id: "flauw", label: "Flauw dak", graden: 28 },
  { id: "gemiddeld", label: "Gemiddeld dak", badge: "Meest gekozen", graden: 40 },
  { id: "steil", label: "Steil dak", graden: 53 },
];

export function dakVoorHelling(graden: number): Exclude<DakId, "onbekend"> {
  return graden >= DAK_GRENZEN.steil ? "steil" : graden >= DAK_GRENZEN.gemiddeld ? "gemiddeld" : "flauw";
}

/**
 * De helling van het dak van de klant, voor de 3D en het label: de gemeten helling, tenzij de klant
 * daarna zelf een ander dak koos (dan de helling van dat dak). Onbekend of nog niet gevraagd: null.
 */
export function dakGraden(cfg: Pick<DakkapelConfig, "dak" | "helling">): number | null {
  if (cfg.helling != null && (cfg.dak == null || cfg.dak === dakVoorHelling(cfg.helling))) return cfg.helling;
  return DAKEN.find((d) => d.id === cfg.dak)?.graden ?? null;
}

/** De meting ligt zo dicht bij een grens dat de klant beter zelf kan kiezen. */
export function hellingTwijfel(graden: number) {
  return Object.values(DAK_GRENZEN).some((g) => Math.abs(graden - g) < DAK_TWIJFEL);
}

export const DEFAULT_CONFIG: DakkapelConfig = {
  width: 3500,
  height: 1500,
  type: "traditioneel",
  material: "keralit",
  color: "antraciet",
  frame: "antraciet",
  boeideel: "trespa",
  trim: "aluminium",
  trimColor: "antraciet",
  zonwering: "geen",
  dak: null,
  helling: null,
};

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
/** Past een wijziging toe en houdt de maten binnen het formulier (hele mm, tussen min en max). */
export function applyChange(cfg: DakkapelConfig, patch: Partial<DakkapelConfig>): DakkapelConfig {
  const next = { ...cfg, ...patch };
  next.width = clamp(Math.round(next.width), RANGES.width.min, RANGES.width.max);
  next.height = clamp(Math.round(next.height), RANGES.height.min, RANGES.height.max);
  next.helling = next.helling == null || !Number.isFinite(next.helling) ? null : Math.round(clamp(next.helling, 10, 75));
  return next;
}

/* ---------------------------------------------------------------------------------------------
 * Labels en samenvatting
 * ------------------------------------------------------------------------------------------- */

const label = <T extends string>(list: Option<T>[], id: T) => list.find((o) => o.id === id)?.label ?? id;

export function formatMm(mm: number) {
  return `${mm.toLocaleString("nl-NL")} mm`;
}

export function colorLabel(id: RalId) {
  const c = COLORS.find((o) => o.id === id)!;
  return `${c.label} (${c.ral})`;
}

export function trimColorLabel(id: TrimColorId) {
  const c = TRIM_COLORS.find((o) => o.id === id)!;
  return c.ral ? `${c.label} (${c.ral})` : c.label;
}

/** "Gemiddeld dak (gemeten ca. 40°)", "Flauw dak (zelf gekozen; gemeten ca. 36°)", "Weet ik niet: graag inmeten". */
export function dakLabel(cfg: Pick<DakkapelConfig, "dak" | "helling">) {
  if (!cfg.dak) return cfg.helling != null ? `ca. ${cfg.helling}° (gemeten)` : "Niet ingevuld";
  if (cfg.dak === "onbekend") return cfg.helling != null ? `Weet ik niet (gemeten ca. ${cfg.helling}°)` : "Weet ik niet: graag inmeten";
  const naam = label(DAKEN, cfg.dak);
  if (cfg.helling == null) return `${naam} (zelf gekozen)`;
  return dakVoorHelling(cfg.helling) === cfg.dak ? `${naam} (gemeten ca. ${cfg.helling}°)` : `${naam} (zelf gekozen; gemeten ca. ${cfg.helling}°)`;
}

/** Leesbare samenvatting in de volgorde van de stappen; `group` is de stap. */
export function summaryRows(cfg: DakkapelConfig) {
  return [
    { group: "Type", label: "Type", value: label(TYPES, cfg.type) },
    cfg.type === "traditioneel"
      ? { group: "Type", label: "Materiaal", value: label(MATERIALS, cfg.material) }
      : { group: "Type", label: "Boeideel", value: label(BOEIDELEN, cfg.boeideel) },
    { group: "Kleuren", label: "Kleur dakkapel", value: colorLabel(cfg.color) },
    { group: "Kleuren", label: "Kleur kozijn", value: colorLabel(cfg.frame) },
    { group: "Afwerking", label: "Daktrim", value: `${label(TRIMS, cfg.trim)}, ${trimColorLabel(cfg.trimColor)}` },
    { group: "Afwerking", label: "Zonwering", value: label(ZONWERINGEN, cfg.zonwering) },
    { group: "Dak & maten", label: "Dak", value: dakLabel(cfg) },
    { group: "Dak & maten", label: "Breedte", value: formatMm(cfg.width) },
    { group: "Dak & maten", label: "Hoogte", value: formatMm(cfg.height) },
  ];
}

/* ---------------------------------------------------------------------------------------------
 * Deellink (?breedte=4000&type=kader&kleur=wit)
 * ------------------------------------------------------------------------------------------- */

const PARAMS: { key: keyof DakkapelConfig; param: string; values?: readonly string[] }[] = [
  { key: "width", param: "breedte" },
  { key: "height", param: "hoogte" },
  { key: "type", param: "type", values: TYPES.map((o) => o.id) },
  { key: "material", param: "materiaal", values: MATERIALS.map((o) => o.id) },
  { key: "color", param: "kleur", values: COLORS.map((o) => o.id) },
  { key: "frame", param: "kozijn", values: COLORS.map((o) => o.id) },
  { key: "boeideel", param: "boeideel", values: BOEIDELEN.map((o) => o.id) },
  { key: "trim", param: "daktrim", values: TRIMS.map((o) => o.id) },
  { key: "trimColor", param: "kleur_daktrim", values: TRIM_COLORS.map((o) => o.id) },
  { key: "zonwering", param: "zonwering", values: ZONWERINGEN.map((o) => o.id) },
  { key: "dak", param: "dak", values: [...DAKEN.map((o) => o.id), "onbekend"] },
  { key: "helling", param: "helling" },
];

export function configFromSearch(search: string): DakkapelConfig {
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
  return applyChange(DEFAULT_CONFIG, patch as Partial<DakkapelConfig>);
}

export function configToSearch(cfg: DakkapelConfig) {
  const q = new URLSearchParams();
  for (const p of PARAMS) {
    if (cfg[p.key] !== DEFAULT_CONFIG[p.key]) q.set(p.param, String(cfg[p.key]));
  }
  const s = q.toString();
  return s ? `?${s}` : "";
}
