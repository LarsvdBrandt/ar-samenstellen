import { z } from "zod";

/** Een keuzelijst uit `options.ts` ({ id, label }[]) als zod-enum: `options.ts` blijft de enige bron. */
export function keuze<T extends string>(opties: readonly { id: T }[]) {
  return z.enum(opties.map((o) => o.id) as [T, ...T[]]);
}

/**
 * Schema voor een samenstelling die van buiten komt (database, Realtime-kanaal).
 *
 * Vergevingsgezind per veld: een veld dat ontbreekt of niet (meer) bestaat valt terug op de standaard,
 * zodat een sessie van vóór een wijziging in de opties gewoon opent. Daarna gaan de regels van het
 * product eroverheen (`applyChange`), dus wat eruit komt is altijd een geldige samenstelling.
 */
export function configSchema<C extends object>(
  velden: { [K in keyof C]-?: z.ZodType<C[K]> },
  standaard: C,
  regels: (config: C, patch: Partial<C>) => C,
): z.ZodType<C> {
  const vorm: Record<string, z.ZodType> = {};
  for (const k of Object.keys(velden) as (keyof C & string)[]) vorm[k] = (velden[k] as z.ZodType).catch(standaard[k]);
  return z.preprocess((v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {}), z.object(vorm)).transform((c) => regels(standaard, c as Partial<C>)) as unknown as z.ZodType<C>;
}

/** Schema voor de viewerstand: per veld terug naar de standaard als het niet klopt. */
export function standSchema<S extends object>(velden: { [K in keyof S]-?: z.ZodType<S[K]> }, standaard: S): z.ZodType<S> {
  const vorm: Record<string, z.ZodType> = {};
  for (const k of Object.keys(velden) as (keyof S & string)[]) vorm[k] = (velden[k] as z.ZodType).catch(standaard[k]);
  return z.preprocess((v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {}), z.object(vorm)) as unknown as z.ZodType<S>;
}

/** Een maat: een eindig getal (de grenzen bewaakt `applyChange`). */
export const maat = z.number().finite();
