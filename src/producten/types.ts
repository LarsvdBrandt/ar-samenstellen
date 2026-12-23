/**
 * Wat een product moet leveren om in AR Samenstellen mee te doen.
 *
 * De portalen (samensteller, klant) en de AR-code kennen alleen dit contract en het register in
 * `index.ts`. Een product toevoegen is: één map met een `definitie.ts`, en één regel in het register.
 */

import type { ComponentType } from "react";
import type * as THREE from "three";
import type { ZodType } from "zod";

/** Naar welk onderdeel de camera springt. `n` loopt op, zodat dezelfde sprong nog eens kan. */
export interface Focus {
  id: string;
  n: number;
}

/** Wat er nog meer gebeurt als de samensteller iets kiest of naar een andere stap gaat. */
export interface Gevolg<S> {
  /** De camera springt hierheen. */
  focus?: string;
  /** De viewerstand verandert mee (LED gekozen: het wordt avond). */
  stand?: Partial<S>;
  /** Een regel heeft een keuze aangepast: dit zeggen we tegen de samensteller. */
  melding?: string;
}

export interface Stap<C> {
  id: string;
  titel: string | ((config: C) => string);
}

/** De 3D-weergave. Bij de klant ontbreekt `onStand` en staat `alleenKijken` aan. */
export interface ViewerProps<C, S> {
  config: C;
  stand: S;
  focus: Focus | null;
  /** De knoppen in de viewer (rolluik omlaag, screens omhoog, dag/avond) melden hier een wijziging. */
  onStand?: (patch: Partial<S>) => void;
  alleenKijken?: boolean;
}

/** De keuzes van één stap, links in het scherm van de samensteller. */
export interface StappenProps<C, S> {
  stap: string;
  config: C;
  stand: S;
  /** `focus`: de camera gaat hierheen in plaats van naar het onderdeel dat bij de keuze hoort. */
  wijzig: (patch: Partial<C>, focus?: string) => void;
  zetStand: (patch: Partial<S>) => void;
}

/** Waar het product in AR op staat: op de vloer, of tegen een muur (het rolluik). */
export type ArPlaatsing = "vloer" | "muur";

/**
 * Het product voor AR: alleen het product, op ware grootte (1 eenheid = 1 meter, y omhoog), met het
 * nulpunt midden onder (vloer) of midden onder tegen de muur (muur: de achterkant ligt op z = 0, het
 * product steekt naar +z de kamer in). Zie src/ar/schoon.ts voor wat er verder met de groep gebeurt.
 */
export interface ArModel {
  groep: THREE.Group;
  /** Geeft geometrie, materialen en texturen vrij. */
  opruimen: () => void;
}

export interface Product<C extends object = object, S extends object = object> {
  id: string;
  naam: string;
  /** Eén regel voor in de productkiezer. */
  omschrijving: string;
  /** CSS-klasse uit de bron die om de opties en de viewer van dit product hoort (het rolluik: "og-rl"). */
  klasse?: string;
  standaard: C;
  /** Leest een samenstelling van buiten (database, kanaal) en zet hem binnen de regels van het product. */
  schema: ZodType<C>;
  /** Zet een wijziging door en herstelt wat ervan afhangt (uit `options.ts` van de bron). */
  applyChange: (config: C, patch: Partial<C>) => C;
  standaardStand: S;
  standSchema: ZodType<S>;
  stappen: Stap<C>[];
  bijWijziging?: (voor: C, patch: Partial<C>, na: C) => Gevolg<S>;
  bijStap?: (config: C, van: string, naar: string, focusNu: string | null) => Gevolg<S>;
  /** De maat zoals de klant hem leest: "400 × 300 cm". */
  maat: (config: C) => string;
  /** Samenvatting in regels (groep, naam, waarde), in de volgorde van de stappen. */
  samenvatting: (config: C) => { group: string; label: string; value: string }[];
  ar: {
    plaatsing: ArPlaatsing;
    /**
     * Alles waar het AR-model van afhangt, en niets meer: hieruit komt de hash in de bestandsnaam.
     * Dag/avond en de kijkrichting horen er dus niet bij, de stand van screens en rolluik wel.
     */
    invoer: (config: C, stand: S) => unknown;
    /** Buitenmaten (m) van het product bij deze samenstelling: breedte (x), hoogte (y), diepte (z). Voor de controle van de export. */
    bouw: (config: C, stand: S) => Promise<ArModel>;
  };
  laadViewer: () => Promise<{ default: ComponentType<ViewerProps<C, S>> }>;
  laadStappen: () => Promise<{ default: ComponentType<StappenProps<C, S>> }>;
}

/** Een keuzelijst uit `options.ts` als zod-enum. */
export type Keuze<T extends string> = readonly { id: T }[];
