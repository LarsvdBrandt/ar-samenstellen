/**
 * De zelf uitgerekende texturen van de rolluik-viewer (stuc, kalkverf, bouclé, travertin, haag en
 * gras): per pixel dezelfde formules als `pbr()` in dakkapel/pbr.ts, maar zonder canvas of three, zodat
 * ze ook in een Web Worker kunnen draaien (`texturen.worker.ts`). Op een telefoon kost dit uitrekenen
 * seconden; in de worker gebeurt het terwijl de rest nog binnenkomt, en blijft de pagina bedienbaar.
 *
 * `pixels()` is een letterlijke kopie van de lus in `pbr()` (zelfde volgorde, zelfde afronding via
 * Uint8ClampedArray, net als ImageData), dus het beeld is byte voor byte hetzelfde.
 */

import { clamp01, fbm, pnoise, smooth, worley, type Px } from "@/producten/dakkapel/pbr";

export type Vul = (u: number, v: number, p: Px) => void;

export interface SetDef {
  /** Pixels per kant. */
  size: number;
  /** Breedte van de tegel in meters (voor de diepte van de normal map). */
  meters: number;
  fill: Vul;
}

export const SETS = {
  stuc: {
    // fijne korrel (sierpleister 1 mm) met een rustige wolk; tegel 1 m
    size: 512,
    meters: 1,
    fill: (u, v, p) => {
      const korrel = pnoise(u * 260, v * 260, 260, 260, 3);
      const fijn = fbm(u, v, 60, 60, 2, 5);
      const wolk = fbm(u, v, 3, 3, 3, 9);
      p.h = 0.00045 * (korrel - 0.5) + 0.0003 * (fijn - 0.5);
      const l = 236 * (0.975 + 0.04 * (wolk - 0.5)) * (0.985 + 0.03 * (fijn - 0.5));
      p.r = l;
      p.g = l * 0.985;
      p.b = l * 0.955;
      p.rough = 0.9;
      p.ao = 1 - 0.12 * smooth(0.55, 0.85, 1 - korrel);
    },
  },
  kalk: {
    // kalkverf: zachte wolken in de toon (kwaststreken in alle richtingen) en een fijne korrel; tegel 1,6 m
    size: 512,
    meters: 1.6,
    fill: (u, v, p) => {
      const wolk = fbm(u, v, 3, 3, 4, 51);
      const streek = fbm(u + 0.3 * fbm(u, v, 2, 2, 2, 53), v, 9, 7, 3, 55);
      const korrel = pnoise(u * 300, v * 300, 300, 300, 57);
      p.h = 0.00018 * (korrel - 0.5) + 0.00025 * (streek - 0.5);
      const l = 236 * (0.93 + 0.1 * (wolk - 0.5) * 2 * 0.7 + 0.04 * (streek - 0.5)) * (0.99 + 0.02 * (korrel - 0.5));
      p.r = l;
      p.g = l;
      p.b = l;
      p.rough = 0.95;
    },
  },
  boucle: {
    // bouclé: kleine lusjes (worley), tegel 8 cm
    size: 256,
    meters: 0.08,
    fill: (u, v, p) => {
      const w = worley(u, v, 22, 4);
      const lus = smooth(0.0, 0.5, w);
      const n = pnoise(u * 44, v * 44, 44, 44, 2);
      p.h = 0.0012 * lus + 0.0004 * (n - 0.5);
      const l = 228 * (0.95 + 0.06 * lus) * (0.97 + 0.04 * (n - 0.5));
      p.r = l;
      p.g = l * 0.965;
      p.b = l * 0.91;
      p.rough = 0.95;
      p.ao = 0.88 + 0.12 * lus;
    },
  },
  travertin: {
    // travertin: warme lagen met kleine poriën; tegel 0,6 m
    size: 512,
    meters: 0.6,
    fill: (u, v, p) => {
      const laag = fbm(u * 0.4, v, 2, 14, 4, 13);
      const ader = Math.sin((v * 22 + laag * 5) * Math.PI);
      const porie = smooth(0.82, 0.9, pnoise(u * 90, v * 30, 90, 30, 17));
      p.h = -0.0006 * porie + 0.00008 * ader;
      const l = (0.92 + 0.06 * ader + 0.05 * (laag - 0.5)) * (1 - 0.25 * porie);
      p.r = 222 * l;
      p.g = 204 * l;
      p.b = 178 * l;
      p.rough = 0.42 + 0.3 * porie;
      p.ao = 1 - 0.4 * porie;
    },
  },
  haag: {
    // taxus/beuk: dicht bladerdek, tegel 0,7 m
    size: 512,
    meters: 0.7,
    fill: (u, v, p) => {
      const b1 = worley(u, v, 26, 31);
      const b2 = worley(u + 0.37, v + 0.11, 40, 37);
      const blad = Math.max(smooth(0.55, 0.05, b1), 0.8 * smooth(0.5, 0.05, b2));
      const gat = smooth(0.7, 0.95, fbm(u, v, 8, 8, 3, 41));
      const toon = fbm(u, v, 5, 5, 3, 43);
      p.h = 0.012 * blad - 0.02 * gat;
      const l = (0.5 + 0.6 * blad) * (1 - 0.7 * gat);
      p.r = 46 * l * (0.85 + 0.3 * toon);
      p.g = 74 * l * (0.9 + 0.2 * toon);
      p.b = 38 * l;
      p.rough = 0.7;
      p.ao = 1 - 0.6 * gat;
    },
  },
  gras: {
    // gazon met maaibanen: banen van 60 cm licht/donker (zoals na het maaien), fijne sprieten en wat
    // kleurverschil; tegel 1,2 m
    size: 512,
    meters: 1.2,
    fill: (u, v, p) => {
      const baan = 0.5 + 0.5 * Math.tanh(Math.sin(u * Math.PI * 2) * 6);
      const spr = pnoise(u * 420, v * 160, 420, 160, 5);
      const fijn = pnoise(u * 900, v * 900, 900, 900, 6);
      const pol = fbm(u, v, 3, 3, 3, 7);
      p.h = 0.003 * spr + 0.001 * fijn;
      const l = (0.72 + 0.4 * spr + 0.12 * (fijn - 0.5)) * (0.9 + 0.2 * pol) * (0.9 + 0.16 * baan);
      p.r = 66 * l * (0.95 + 0.1 * pol);
      p.g = 104 * l;
      p.b = 42 * l;
      p.rough = 0.93;
      p.ao = 0.72 + 0.28 * spr;
    },
  },
} satisfies Record<string, SetDef>;

export type SetNaam = keyof typeof SETS;

export interface Pixels {
  size: number;
  map: Uint8ClampedArray<ArrayBuffer>;
  nor: Uint8ClampedArray<ArrayBuffer>;
  orm: Uint8ClampedArray<ArrayBuffer>;
}

const wrap = (i: number, p: number) => ((i % p) + p) % p;

/** De pixels van kleur-, normaal- en ORM-textuur, precies zoals `pbr()` ze in zijn ImageData's zet. */
export function pixels({ size, meters, fill }: SetDef): Pixels {
  const n = size * size;
  const H = new Float32Array(n);
  const map = new Uint8ClampedArray(n * 4), nor = new Uint8ClampedArray(n * 4), orm = new Uint8ClampedArray(n * 4);
  const p: Px = { h: 0, r: 0, g: 0, b: 0, rough: 0.5, ao: 1, metal: 0 };
  for (let y = 0; y < size; y++) {
    const v = 1 - (y + 0.5) / size;
    for (let x = 0; x < size; x++) {
      p.h = 0; p.r = p.g = p.b = 128; p.rough = 0.5; p.ao = 1; p.metal = 0;
      fill((x + 0.5) / size, v, p);
      const i = y * size + x, o = i * 4;
      H[i] = p.h;
      map[o] = p.r; map[o + 1] = p.g; map[o + 2] = p.b; map[o + 3] = 255;
      orm[o] = 255 * clamp01(p.ao); orm[o + 1] = 255 * clamp01(p.rough); orm[o + 2] = 255 * clamp01(p.metal); orm[o + 3] = 255;
    }
  }
  // normaal uit de hoogte: helling = hoogteverschil / echte afstand tussen de pixels
  const texel = meters / size;
  for (let y = 0; y < size; y++) {
    const yu = wrap(y - 1, size) * size, yd = wrap(y + 1, size) * size, yr = y * size;
    for (let x = 0; x < size; x++) {
      const dhdu = (H[yr + wrap(x + 1, size)] - H[yr + wrap(x - 1, size)]) / (2 * texel);
      // rij y+1 ligt lager in het beeld, dus lager in v
      const dhdv = (H[yu + x] - H[yd + x]) / (2 * texel);
      let nx = -dhdu, ny = -dhdv, nz = 1;
      const l = Math.hypot(nx, ny, nz);
      nx /= l; ny /= l; nz /= l;
      const o = (yr + x) * 4;
      nor[o] = 127.5 + 127.5 * nx;
      nor[o + 1] = 127.5 + 127.5 * ny;
      nor[o + 2] = 127.5 + 127.5 * nz;
      nor[o + 3] = 255;
    }
  }
  return { size, map, nor, orm };
}
