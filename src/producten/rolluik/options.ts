/**
 * Rolluiken-configurator: keuzes, standaard en regels. De rolluiken zijn voorzetrolluiken van Rolsun
 * (kast boven het raam op de gevel, geleiders opzij), altijd elektrisch: met een standaard motor of
 * met een solar motor (zonnepaneel op de kast, geen stroomkabel nodig).
 *
 * Je stelt één rolluik samen (in welke gevel en op welke verdieping, kleur, motor, maat) en zet het in het
 * mandje van de kozijnen (zie `mand.ts`). De prijzen staan in `prijs.ts` (de klant ziet ze niet).
 */

export type RolluikMotorId = "standaard" | "solar";
export type RolluikKleurId = "antraciet" | "zwart" | "wit";
export type RolluikEtageId = "begane" | "eerste" | "tweede";
export type RolluikGevelId = "voorgevel" | "achtergevel" | "zijgevel_links" | "zijgevel_rechts";

export interface Raam {
  /** In welke gevel het raam zit; alleen voor de klant en de offerte. */
  gevel: RolluikGevelId;
  /** Op welke verdieping: daar hangt de montagetoeslag van af. */
  etage: RolluikEtageId;
  kleur: RolluikKleurId;
  motor: RolluikMotorId;
  /** Breedte van het rolluik in cm (kast en geleiders inbegrepen). */
  breedte: number;
  /** Hoogte van het rolluik in cm (kast inbegrepen). */
  hoogte: number;
}

export interface Option<T extends string> {
  id: T;
  label: string;
  text?: string;
  badge?: string;
}

/**
 * Maten in cm. De prijslijst loopt van 100 tot 240 breed en 100 tot 260 hoog; kleiner kan (dan de
 * prijs van 100), groter ook, maar dan zonder prijs (op aanvraag).
 */
export const RANGES = {
  breedte: { min: 40, max: 400, step: 1 },
  hoogte: { min: 40, max: 350, step: 1 },
} as const;

/** In de prijslijst: tot hier is er een vaste prijs. */
export const LIJST_MAX = { breedte: 240, hoogte: 260 } as const;

export const KLEUREN: (Option<RolluikKleurId> & { ral: string; hex: string })[] = [
  { id: "antraciet", label: "Antraciet", ral: "RAL 7016", hex: "#383e42", badge: "Meest gekozen" },
  { id: "zwart", label: "Gitzwart", ral: "RAL 9005", hex: "#0e0e10" },
  { id: "wit", label: "Wit", ral: "RAL 9016", hex: "#f1f0ea" },
];

export const MOTOREN: Option<RolluikMotorId>[] = [
  { id: "standaard", label: "Standaard motor", text: "Elektrisch, aangesloten op het stroomnet" },
  { id: "solar", label: "Solar motor", text: "Zonnepaneel op de kast: geen kabel, geen elektricien" },
];

export const ETAGES: Option<RolluikEtageId>[] = [
  { id: "begane", label: "Begane grond" },
  { id: "eerste", label: "1e verdieping" },
  { id: "tweede", label: "2e verdieping" },
];

/** Waar het rolluik komt: dezelfde gevels als bij de kozijnen. */
export const GEVELS: Option<RolluikGevelId>[] = [
  { id: "voorgevel", label: "Voorgevel" },
  { id: "achtergevel", label: "Achtergevel" },
  { id: "zijgevel_links", label: "Zijgevel links" },
  { id: "zijgevel_rechts", label: "Zijgevel rechts" },
];

/** De naam bij een id uit een van de lijsten hierboven. */
export const label = <T extends string>(lijst: Option<T>[], id: T) => lijst.find((o) => o.id === id)!.label;

export const DEFAULT_RAAM: Raam = { gevel: "voorgevel", etage: "begane", kleur: "antraciet", motor: "standaard", breedte: 180, hoogte: 160 };

const klem = (n: number, r: { min: number; max: number }) => Math.min(r.max, Math.max(r.min, Math.round(n)));

/** Een rolluik binnen de regels: alleen keuzes die bestaan, maten binnen de grenzen. */
export function schoonRaam(r: Partial<Raam> | undefined): Raam {
  const b = Number(r?.breedte), h = Number(r?.hoogte);
  return {
    gevel: GEVELS.some((o) => o.id === r?.gevel) ? r!.gevel! : DEFAULT_RAAM.gevel,
    etage: ETAGES.some((e) => e.id === r?.etage) ? r!.etage! : DEFAULT_RAAM.etage,
    kleur: KLEUREN.some((k) => k.id === r?.kleur) ? r!.kleur! : DEFAULT_RAAM.kleur,
    motor: MOTOREN.some((m) => m.id === r?.motor) ? r!.motor! : DEFAULT_RAAM.motor,
    breedte: klem(Number.isFinite(b) ? b : DEFAULT_RAAM.breedte, RANGES.breedte),
    hoogte: klem(Number.isFinite(h) ? h : DEFAULT_RAAM.hoogte, RANGES.hoogte),
  };
}
