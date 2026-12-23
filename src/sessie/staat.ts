/**
 * De staat van een sessie: wat de samensteller nu samenstelt en hoe de viewer staat. Dit is precies
 * wat naar de klant gaat (geen video, geen screenshots): de telefoon rendert er hetzelfde model mee.
 *
 * Alle functies hier zijn zuiver (staat in, staat uit), zodat ze zonder browser te testen zijn.
 */

import { z } from "zod";
import { isProductId, product, PRODUCT_IDS, PRODUCTEN, type ProductId } from "@/producten";
import type { Focus } from "@/producten/types";

export interface SessieStaat {
  /** Het product dat nu in beeld is. */
  product: ProductId;
  /** Elk product onthoudt zijn eigen samenstelling. */
  configs: Record<ProductId, object>;
  /** Viewerstand per product (rolluik open/dicht, screens op/neer, dag/avond). */
  standen: Record<ProductId, object>;
  /** Naar welk onderdeel de camera springt. */
  focus: Focus | null;
}

/** Een sessie met een oplopend versienummer: oudere versies negeert de ontvanger. */
export interface Versie {
  staat: SessieStaat;
  versie: number;
}

export function beginStaat(productId: ProductId = PRODUCTEN[0].id): SessieStaat {
  return {
    product: productId,
    configs: Object.fromEntries(PRODUCTEN.map((p) => [p.id, p.standaard])) as Record<ProductId, object>,
    standen: Object.fromEntries(PRODUCTEN.map((p) => [p.id, p.standaardStand])) as Record<ProductId, object>,
    focus: null,
  };
}

const focusSchema = z.object({ id: z.string().max(40), n: z.number().int().nonnegative() }).nullable().catch(null);

/**
 * Leest een staat van buiten (database, kanaal). Elk product leest zijn eigen samenstelling met zijn
 * eigen schema en regels; wat niet klopt valt terug op de standaard. Alleen als het geheel geen object
 * is of het product niet bestaat, wordt de staat geweigerd.
 */
export const staatSchema: z.ZodType<SessieStaat> = z
  .object({
    product: z.enum(PRODUCT_IDS),
    configs: z.record(z.string(), z.unknown()).catch({}),
    standen: z.record(z.string(), z.unknown()).catch({}),
    focus: focusSchema,
  })
  .transform((s) => ({
    product: s.product,
    configs: Object.fromEntries(PRODUCTEN.map((p) => [p.id, p.schema.parse(s.configs[p.id])])) as Record<ProductId, object>,
    standen: Object.fromEntries(PRODUCTEN.map((p) => [p.id, p.standSchema.parse(s.standen[p.id])])) as Record<ProductId, object>,
    focus: s.focus,
  }));

export function leesStaat(ruw: unknown): SessieStaat | null {
  const r = staatSchema.safeParse(ruw);
  return r.success ? r.data : null;
}

const volgende = (staat: SessieStaat, id: string | undefined): Focus | null => (id ? { id, n: (staat.focus?.n ?? 0) + 1 } : staat.focus);

/** Een ander product: zijn eigen samenstelling komt terug, de camera begint in het overzicht. */
export function kiesProduct(staat: SessieStaat, id: string): SessieStaat {
  if (!isProductId(id) || id === staat.product) return staat;
  return { ...staat, product: id, focus: null };
}

/** Een keuze van de samensteller: de regels van het product, en wat er met camera en licht gebeurt. */
export function wijzigConfig(staat: SessieStaat, patch: object, focus?: string): { staat: SessieStaat; melding?: string } {
  const p = product(staat.product);
  const voor = staat.configs[staat.product];
  const na = p.applyChange(voor, patch);
  const gevolg = p.bijWijziging?.(voor, patch, na) ?? {};
  return {
    staat: {
      ...staat,
      configs: { ...staat.configs, [staat.product]: na },
      standen: gevolg.stand ? { ...staat.standen, [staat.product]: { ...staat.standen[staat.product], ...gevolg.stand } } : staat.standen,
      focus: volgende(staat, focus ?? gevolg.focus),
    },
    melding: gevolg.melding,
  };
}

/** De viewerstand van het product in beeld (een knop in de viewer of in het paneel). */
export function zetStand(staat: SessieStaat, patch: object): SessieStaat {
  const p = product(staat.product);
  const stand = p.standSchema.parse({ ...staat.standen[staat.product], ...patch });
  return { ...staat, standen: { ...staat.standen, [staat.product]: stand } };
}

/** De samensteller opent een andere stap: het product bepaalt of de camera of het licht meegaat. */
export function gaNaarStap(staat: SessieStaat, van: string, naar: string): SessieStaat {
  const p = product(staat.product);
  const gevolg = p.bijStap?.(staat.configs[staat.product], van, naar, staat.focus?.id ?? null) ?? {};
  if (!gevolg.focus && !gevolg.stand) return staat;
  return {
    ...staat,
    standen: gevolg.stand ? { ...staat.standen, [staat.product]: { ...staat.standen[staat.product], ...gevolg.stand } } : staat.standen,
    focus: volgende(staat, gevolg.focus),
  };
}

/** Het product in beeld, met zijn samenstelling en stand. */
export function inBeeld(staat: SessieStaat) {
  const p = product(staat.product);
  return { product: p, config: staat.configs[staat.product], stand: staat.standen[staat.product] };
}
