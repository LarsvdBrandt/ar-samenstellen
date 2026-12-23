import * as THREE from "three";

/**
 * Procedurele PBR-texturen: per pixel een hoogte (in meters), een kleur, een ruwheid en een
 * occlusie. Daaruit komen drie texturen voor MeshStandardMaterial:
 *
 * - `map`: kleur (sRGB);
 * - `normalMap`: uit de echte hoogte en de echte pixelmaat, dus een voeg van 4 mm diep is ook zo diep;
 * - `orm`: R = occlusie (aoMap), G = ruwheid (roughnessMap), B = metaal (metalnessMap).
 *
 * Alles is periodiek (de rand van de tegel sluit naadloos aan) en deterministisch (elke keer hetzelfde).
 * `v` loopt omhoog, zoals de UV's: v = 0 is de onderkant van het beeld.
 */

export interface Px {
  /** Hoogte in meters (relatief). */
  h: number;
  /** Kleur in sRGB, 0..255. */
  r: number;
  g: number;
  b: number;
  rough: number;
  ao: number;
  metal: number;
}

export interface PbrMaps {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  orm: THREE.Texture;
  textures: THREE.Texture[];
}

export function hash(x: number, y: number) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

export const frac = (x: number) => x - Math.floor(x);
export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const wrap = (i: number, p: number) => ((i % p) + p) % p;

/** Waarde-ruis 0..1 met periode px × py cellen (naadloos). */
export function pnoise(x: number, y: number, px: number, py: number, seed = 0) {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = x - x0, fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const w = (i: number, j: number) => hash(wrap(i, px) + seed * 7919, wrap(j, py) + seed * 104729);
  const a = w(x0, y0), b = w(x0 + 1, y0), c = w(x0, y0 + 1), d = w(x0 + 1, y0 + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

/** Fractale ruis 0..1, periodiek over de hele tegel: `fx`, `fy` = aantal cellen van de eerste octaaf. */
export function fbm(u: number, v: number, fx: number, fy: number, octaves = 4, seed = 0) {
  let s = 0, a = 0.5, n = 0;
  for (let o = 0; o < octaves; o++) {
    s += a * pnoise(u * fx, v * fy, fx, fy, seed + o);
    n += a;
    fx *= 2;
    fy *= 2;
    a *= 0.5;
  }
  return s / n;
}

/** Celruis (afstand tot het dichtstbijzijnde punt, 0..~1) met periode `n` cellen. */
export function worley(u: number, v: number, n: number, seed = 0) {
  const x = u * n, y = v * n;
  const cx = Math.floor(x), cy = Math.floor(y);
  let best = 9;
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const gx = cx + i, gy = cy + j;
      const px = gx + hash(wrap(gx, n) + seed * 31, wrap(gy, n));
      const py = gy + hash(wrap(gx, n), wrap(gy, n) + seed * 57 + 13);
      const d = (px - x) * (px - x) + (py - y) * (py - y);
      if (d < best) best = d;
    }
  }
  return Math.sqrt(best);
}

function canvasTex(canvas: HTMLCanvasElement, color: boolean, anisotropy: number) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = anisotropy;
  return t;
}

/**
 * Maakt kleur-, normaal- en ORM-textuur van `size` × `size` pixels voor een tegel van `meters` breed.
 * `fill(u, v, px)` vult per pixel de hoogte, kleur, ruwheid, occlusie en metaal.
 */
export function pbr(size: number, meters: number, fill: (u: number, v: number, p: Px) => void, anisotropy = 8): PbrMaps {
  const n = size * size;
  const H = new Float32Array(n);
  const make = () => {
    const c = document.createElement("canvas");
    c.width = c.height = size;
    return c;
  };
  const cMap = make(), cNor = make(), cOrm = make();
  const xMap = cMap.getContext("2d")!, xNor = cNor.getContext("2d")!, xOrm = cOrm.getContext("2d")!;
  const iMap = xMap.createImageData(size, size), iNor = xNor.createImageData(size, size), iOrm = xOrm.createImageData(size, size);
  const p: Px = { h: 0, r: 0, g: 0, b: 0, rough: 0.5, ao: 1, metal: 0 };
  for (let y = 0; y < size; y++) {
    const v = 1 - (y + 0.5) / size;
    for (let x = 0; x < size; x++) {
      p.h = 0; p.r = p.g = p.b = 128; p.rough = 0.5; p.ao = 1; p.metal = 0;
      fill((x + 0.5) / size, v, p);
      const i = y * size + x, o = i * 4;
      H[i] = p.h;
      iMap.data[o] = p.r; iMap.data[o + 1] = p.g; iMap.data[o + 2] = p.b; iMap.data[o + 3] = 255;
      iOrm.data[o] = 255 * clamp01(p.ao); iOrm.data[o + 1] = 255 * clamp01(p.rough); iOrm.data[o + 2] = 255 * clamp01(p.metal); iOrm.data[o + 3] = 255;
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
      iNor.data[o] = 127.5 + 127.5 * nx;
      iNor.data[o + 1] = 127.5 + 127.5 * ny;
      iNor.data[o + 2] = 127.5 + 127.5 * nz;
      iNor.data[o + 3] = 255;
    }
  }
  xMap.putImageData(iMap, 0, 0);
  xNor.putImageData(iNor, 0, 0);
  xOrm.putImageData(iOrm, 0, 0);
  const map = canvasTex(cMap, true, anisotropy);
  const normalMap = canvasTex(cNor, false, anisotropy);
  const orm = canvasTex(cOrm, false, anisotropy);
  return { map, normalMap, orm, textures: [map, normalMap, orm] };
}

/** Normaal- en ORM-textuur afgeleid uit de helderheid van een bestaande kleurtextuur (gras, grind). */
export function pbrUitKleur(
  image: HTMLCanvasElement,
  meters: number,
  { diepte, rough, roughVar, aoKracht }: { diepte: number; rough: number; roughVar: number; aoKracht: number },
  anisotropy = 8,
) {
  const size = image.width;
  const src = image.getContext("2d")!.getImageData(0, 0, size, size).data;
  const lum = new Float32Array(size * size);
  for (let i = 0; i < lum.length; i++) lum[i] = (0.2126 * src[i * 4] + 0.7152 * src[i * 4 + 1] + 0.0722 * src[i * 4 + 2]) / 255;
  // wazige versie: wat lager ligt dan zijn omgeving zit in de schaduw
  const blur = new Float32Array(lum.length), tmp = new Float32Array(lum.length);
  const R = Math.max(2, Math.round(size / 128));
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let s = 0;
    for (let k = -R; k <= R; k++) s += lum[y * size + wrap(x + k, size)];
    tmp[y * size + x] = s / (2 * R + 1);
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let s = 0;
    for (let k = -R; k <= R; k++) s += tmp[wrap(y + k, size) * size + x];
    blur[y * size + x] = s / (2 * R + 1);
  }
  return pbr(size, meters, (u, v, p) => {
    const x = Math.min(size - 1, Math.floor(u * size)), y = Math.min(size - 1, Math.floor((1 - v) * size));
    const i = y * size + x;
    p.h = lum[i] * diepte;
    p.r = src[i * 4]; p.g = src[i * 4 + 1]; p.b = src[i * 4 + 2];
    const holte = clamp01((blur[i] - lum[i]) * 4);
    p.ao = 1 - aoKracht * holte;
    p.rough = clamp01(rough + roughVar * (0.5 - lum[i]));
  }, anisotropy);
}

/** Een standaard PBR-materiaal met deze maps. */
export function pbrMateriaal(m: PbrMaps, opts: THREE.MeshStandardMaterialParameters & { normaal?: number } = {}) {
  const { normaal = 1, ...rest } = opts;
  return new THREE.MeshStandardMaterial({
    map: m.map,
    normalMap: m.normalMap,
    normalScale: new THREE.Vector2(normaal, normaal),
    aoMap: m.orm,
    aoMapIntensity: 1,
    roughnessMap: m.orm,
    roughness: 1,
    metalness: 0,
    ...rest,
  });
}

/* ---------------------------------------------------------------------------------------------
 * Vooraf gemaakt: dezelfde texturen als hierboven, één keer uitgerekend en als WebP meegeleverd
 * (public/textures/dakkapel, gemaakt met het bakscript). Laden kost de browser bijna niets;
 * uitrekenen kost op een telefoon seconden. Ontbreekt een bestand, dan rekenen we het alsnog
 * uit, dus het beeld is altijd hetzelfde.
 * ------------------------------------------------------------------------------------------- */

const MAP = "/textures/dakkapel";

/**
 * WebP uitpakken buiten de hoofdthread (createImageBitmap). Met een gewone <img> gebeurt dat pas bij
 * het eerste gebruik, óp de hoofdthread, en dat hapert. Al omgedraaid zoals three het verwacht (flipY).
 * Zonder kleurconversie: dat doet three bij sRGB- en lineaire texturen ook niet (zelfde primaries).
 */
export function laadBeeld(url: string): Promise<THREE.Texture> {
  if (typeof createImageBitmap !== "function") return new THREE.TextureLoader().loadAsync(url);
  return fetch(url)
    .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(url))))
    .then((b) => createImageBitmap(b, { imageOrientation: "flipY", premultiplyAlpha: "none", colorSpaceConversion: "none" }))
    .then((bmp) => {
      const t = new THREE.Texture(bmp);
      t.flipY = false;
      t.needsUpdate = true;
      return t;
    });
}

function laadTex(url: string, kleur: boolean, anisotropy: number) {
  return laadBeeld(url).then((t) => {
    t.colorSpace = kleur ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = anisotropy;
    return t;
  });
}

/**
 * `naam`: bestandsnaam zonder achtervoegsel (bijv. "dakpannen-laag"). `kleur`: de kleurtextuur is
 * er al (gras, grind en vlonder tekent de omgeving zelf), dan laden we alleen normaal en ORM.
 */
export async function laadOfMaak(naam: string, maak: () => PbrMaps, anisotropy = 8, kleur?: THREE.Texture): Promise<PbrMaps> {
  try {
    const [map, normalMap, orm] = await Promise.all([
      kleur ?? laadTex(`${MAP}/${naam}-kleur.webp`, true, anisotropy),
      laadTex(`${MAP}/${naam}-normaal.webp`, false, anisotropy),
      laadTex(`${MAP}/${naam}-orm.webp`, false, anisotropy),
    ]);
    return { map, normalMap, orm, textures: [map, normalMap, orm] };
  } catch {
    return maak();
  }
}
