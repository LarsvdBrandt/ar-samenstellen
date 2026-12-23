/**
 * Het productregister: de enige plek waar de portalen en de AR-code producten vandaan halen.
 *
 * Een product toevoegen: maak een map met een `definitie.ts` (zie `types.ts`), importeer hem hier en
 * zet hem in `PRODUCTEN`. Kozijnen en deuren (die `@reuzenpanda/3d-client-configurator` gebruiken,
 * React 18) kunnen er later op dezelfde manier bij.
 */

import { cube } from "./cube/definitie";
import { dakkapel } from "./dakkapel/definitie";
import { lamellendak } from "./lamellendak/definitie";
import { rolluik } from "./rolluik/definitie";
import type { Product } from "./types";
import { veranda } from "./veranda/definitie";

/** In de volgorde van de productkiezer. */
export const PRODUCTEN = [veranda, cube, lamellendak, rolluik, dakkapel] as const;

export type ProductId = (typeof PRODUCTEN)[number]["id"];

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- het register is de plek waar de typen per product samenkomen
export type EnigProduct = Product<any, any>;

export const PRODUCT_IDS = PRODUCTEN.map((p) => p.id) as [ProductId, ...ProductId[]];

const perId = new Map<string, EnigProduct>(PRODUCTEN.map((p) => [p.id, p as EnigProduct]));

export function product(id: string): EnigProduct {
  const p = perId.get(id);
  if (!p) throw new Error(`Onbekend product: ${id}`);
  return p;
}

export const isProductId = (id: unknown): id is ProductId => typeof id === "string" && perId.has(id);

export type { ArModel, ArPlaatsing, Focus, Gevolg, Product, Stap, StappenProps, ViewerProps } from "./types";
