/**
 * De hash in de naam van een AR-bestand: product, alles waar het model van afhangt (samenstelling en
 * de stand van screens of rolluik) en de exportversie. Dezelfde invoer geeft dezelfde naam, dus een
 * bestand dat er al staat hoeft niet opnieuw gemaakt te worden, en de klant weet zeker dat het
 * bestand bij het getoonde model hoort.
 *
 * Verhoog EXPORT_VERSIE als de export zelf verandert (materialen, nulpunt, opbouw): dan worden alle
 * bestanden opnieuw gemaakt.
 */

import { product } from "@/producten";

// 2: de USDZ van een muurproduct (rolluik) is gedraaid voor AR Quick Look (zie exporteer.ts)
export const EXPORT_VERSIE = 2;

/** JSON met de sleutels op volgorde: dezelfde inhoud geeft altijd dezelfde tekst. */
export function vasteJson(v: unknown): string {
  if (v === null || typeof v !== "object") return JSON.stringify(v ?? null);
  if (Array.isArray(v)) return `[${v.map(vasteJson).join(",")}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o).sort().filter((k) => o[k] !== undefined).map((k) => `${JSON.stringify(k)}:${vasteJson(o[k])}`).join(",")}}`;
}

const K = new Uint32Array(64);
{
  // de eerste 32 bits van de derdemachtswortels van de eerste 64 priemgetallen
  let n = 0;
  for (let p = 2; n < 64; p++) {
    let priem = true;
    for (let d = 2; d * d <= p; d++) if (p % d === 0) priem = false;
    if (priem) K[n++] = (Math.cbrt(p) % 1) * 2 ** 32;
  }
}

/**
 * SHA-256 als hex. Zelf uitgeschreven en synchroon: `crypto.subtle` is er alleen op https (niet op
 * een telefoon die tijdens het ontwikkelen via het lokale netwerk meekijkt), en zo kan de klantpagina
 * de hash gewoon tijdens het tekenen uitrekenen.
 */
export function sha256(tekst: string): string {
  const bytes = new TextEncoder().encode(tekst);
  const lengte = bytes.length;
  const blokken = new Uint8Array((((lengte + 8) >> 6) + 1) << 6);
  blokken.set(bytes);
  blokken[lengte] = 0x80;
  const zicht = new DataView(blokken.buffer);
  zicht.setUint32(blokken.length - 8, Math.floor((lengte * 8) / 2 ** 32));
  zicht.setUint32(blokken.length - 4, (lengte * 8) >>> 0);
  const h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const w = new Uint32Array(64);
  const rot = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  for (let blok = 0; blok < blokken.length; blok += 64) {
    for (let i = 0; i < 16; i++) w[i] = zicht.getUint32(blok + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rot(w[i - 15], 7) ^ rot(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rot(w[i - 2], 17) ^ rot(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const t1 = (hh + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0;
      const t2 = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      hh = g;
      g = f;
      f = e;
      e = (d + t1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) >>> 0;
    }
    h[0] += a;
    h[1] += b;
    h[2] += c;
    h[3] += d;
    h[4] += e;
    h[5] += f;
    h[6] += g;
    h[7] += hh;
  }
  return [...h].map((x) => x.toString(16).padStart(8, "0")).join("");
}

/** De hash van het AR-model bij deze samenstelling en stand. */
export function arHash(productId: string, config: object, stand: object): string {
  const p = product(productId);
  return sha256(vasteJson({ v: EXPORT_VERSIE, product: p.id, invoer: p.ar.invoer(config, stand) }));
}

export const arPad = (opslag: string, hash: string, soort: "glb" | "usdz") => `${opslag}/${hash}.${soort}`;
