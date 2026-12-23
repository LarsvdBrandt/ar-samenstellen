/**
 * Materialen voor AR. De viewers gebruiken materialen die op een scherm mooi zijn maar die de
 * AR-apps niet (goed) lezen; hier staan de eenvoudige tegenhangers:
 *
 *   - lak: de echte RAL-kleur uit options.ts. De viewers dempen lichte kleuren (`verf()`), omdat wit
 *     en crème anders in de felle zon van de viewer uitbijten; in AR zou dat ze grijs maken.
 *   - glas: een gewoon doorzichtig materiaal van ongeveer 25% dekking. Het glas van de viewers
 *     (onBeforeCompile, 10% dekking, of bij de dakkapel een nagemaakte kamer) is in AR bijna
 *     onzichtbaar of valt weg.
 *   - texturen: altijd een canvas, nooit een DataTexture.
 *
 * Elk materiaal heeft een naam; zo heet in het AR-bestand ook de mesh (zie schoon.ts), en daarmee
 * controleren de tests dat er alleen onderdelen van het product in zitten.
 */

import * as THREE from "three";

/** Gepoedercoat aluminium, kunststof of plaatwerk in een RAL-kleur. */
export function arLak(naam: string, hex: string, opties: { donkerder?: number; ruwheid?: number; metaal?: number } = {}) {
  const color = new THREE.Color(hex);
  if (opties.donkerder) color.multiplyScalar(opties.donkerder);
  return new THREE.MeshStandardMaterial({ name: naam, color, roughness: opties.ruwheid ?? 0.5, metalness: opties.metaal ?? 0 });
}

export type GlasSoort = "helder" | "getint" | "opaal";

const GLAS: Record<GlasSoort, { kleur: string; dekking: number; ruwheid: number }> = {
  // licht groenig, zoals de snijkant van gelaagd glas; je kijkt erdoor maar ziet dat er glas zit
  helder: { kleur: "#c3d6d1", dekking: 0.25, ruwheid: 0.05 },
  getint: { kleur: "#2b3134", dekking: 0.6, ruwheid: 0.05 },
  opaal: { kleur: "#f4f6f6", dekking: 0.85, ruwheid: 0.55 },
};

/**
 * Glas voor AR. Enkelzijdig: de ruiten zijn dichte dozen, dus van elke kant zie je één laag (met een
 * dubbelzijdig materiaal zouden het er twee zijn, en dan is helder glas te donker).
 */
export function arGlas(soort: GlasSoort, naam = `glas-${soort}`) {
  const g = GLAS[soort];
  return new THREE.MeshStandardMaterial({ name: naam, color: g.kleur, roughness: g.ruwheid, metalness: 0, transparent: true, opacity: g.dekking });
}

/** Een herhalende canvastextuur (sRGB). */
export function arCanvas(w: number, h: number, teken: (ctx: CanvasRenderingContext2D, w: number, h: number) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  teken(canvas.getContext("2d")!, w, h);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Pixels (RGBA, eerste rij onderaan zoals in een DataTexture) als canvastextuur. */
export function arCanvasUitPixels(data: ArrayLike<number>, grootte: number) {
  return arCanvas(grootte, grootte, (ctx) => {
    const rgba = new Uint8ClampedArray(grootte * grootte * 4);
    // rij voor rij omdraaien: het canvas heeft zijn eerste rij bovenaan
    for (let y = 0; y < grootte; y++) {
      const van = (grootte - 1 - y) * grootte * 4;
      for (let i = 0; i < grootte * 4; i++) rgba[y * grootte * 4 + i] = data[van + i];
    }
    ctx.putImageData(new ImageData(rgba, grootte, grootte), 0, 0);
  });
}

/** Een beeld uit /public als canvastextuur van hooguit `max` px (de AR-bestanden blijven klein). */
export async function arBeeld(url: string, max = 512) {
  const antwoord = await fetch(url);
  if (!antwoord.ok) throw new Error(`AR-export: ${url} laadt niet (${antwoord.status})`);
  const bitmap = await createImageBitmap(await antwoord.blob());
  const schaal = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const t = arCanvas(Math.round(bitmap.width * schaal), Math.round(bitmap.height * schaal), (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h));
  bitmap.close();
  return t;
}
