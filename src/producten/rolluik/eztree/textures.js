// Vervangt textures.js van EZ-Tree (MIT, zie LICENSE). Het origineel importeert alle twintig texturen
// (in het npm-pakket als base64 in het script, ~4 MB). Hier laden we alleen de soorten die de tuin
// gebruikt, als kleine WebP's uit public/textures/eztree, en pas als een boom erom vraagt.
import * as THREE from 'three';

const BASIS = '/textures/eztree/';
const loader = new THREE.TextureLoader();
const cache = new Map();

function laad(naam, srgb) {
  let t = cache.get(naam);
  if (!t) {
    t = loader.load(`${BASIS}${naam}.webp`);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    cache.set(naam, t);
  }
  return t;
}

/** Wacht tot deze texturen binnen zijn (dan verschijnt de boom meteen af, niet eerst wit). */
export function laadVooraf(namen) {
  return Promise.all(
    namen.map(
      (naam) =>
        new Promise((klaar) => {
          const srgb = naam.endsWith('-color') || naam.startsWith('leaves-');
          const t = cache.get(naam);
          if (t?.image) return klaar(t);
          const nieuw = loader.load(`${BASIS}${naam}.webp`, klaar, undefined, klaar);
          if (srgb) nieuw.colorSpace = THREE.SRGBColorSpace;
          nieuw.anisotropy = 4;
          cache.set(naam, nieuw);
        }),
    ),
  );
}

/**
 * @param {string} barkType
 * @param {'ao' | 'color' | 'normal' | 'roughness'} fileType
 * @param {{x:number,y:number}} scale
 */
export function getBarkTexture(barkType, fileType, scale = { x: 1, y: 1 }) {
  // de bomen staan ver weg: occlusie- en ruwheidskaarten zie je daar niet (scheelt vier texturen)
  if (fileType === 'ao' || fileType === 'roughness') return null;
  // per boom een eigen kopie: de herhaling verschilt per soort (het origineel deelt en overschrijft)
  const texture = laad(`bark-${barkType}-${fileType}`, fileType === 'color').clone();
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.x = scale.x;
  texture.repeat.y = 1 / scale.y;
  return texture;
}

/** @param {string} leafType */
export function getLeafTexture(leafType) {
  return laad(`leaves-${leafType}`, true);
}

/** Alle texturen weer vrijgeven (als de viewer weggaat). */
export function ruimTexturenOp() {
  for (const t of cache.values()) t.dispose();
  cache.clear();
}
