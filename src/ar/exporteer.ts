/**
 * Van een schone groep (schoon.ts) naar de twee AR-bestanden:
 *   - GLB voor Scene Viewer (Android),
 *   - USDZ voor AR Quick Look (iPhone, iPad).
 */

import * as THREE from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { USDZExporter } from "three/examples/jsm/exporters/USDZExporter.js";
import type { ArPlaatsing } from "@/producten/types";
import { MAX_TEXTUUR } from "./schoon";

export const CONTENTTYPE = { glb: "model/gltf-binary", usdz: "model/vnd.usdz+zip" } as const;
export type ArSoort = keyof typeof CONTENTTYPE;

export async function naarGLB(groep: THREE.Object3D): Promise<ArrayBuffer> {
  const uit = await new GLTFExporter().parseAsync(groep, { binary: true, onlyVisible: true, maxTextureSize: MAX_TEXTUUR });
  if (!(uit instanceof ArrayBuffer)) throw new Error("AR-export: GLTFExporter gaf geen binair bestand");
  return uit;
}

/**
 * Het model zoals AR Quick Look het op een muur verwacht.
 *
 * Bij een verankering aan een verticaal vlak legt Quick Look de assen van het bestand op de muur:
 * +y wijst de kamer in (de normaal van de muur) en −z wijst langs de muur omhoog. Een rechtop
 * getekend model (y omhoog, +z de kamer in) steekt dan als een plank uit de muur. Daarom hier een
 * kwartslag om de x-as (zoals model-viewer doet): wat omhoog wees wijst daarna naar −z, wat de kamer
 * in stak naar +y. De achterkant blijft op het vlak van de muur (y = 0); het midden van de hoogte
 * komt op het ankerpunt, zodat het rolluik verschijnt waar de klant op de muur richt.
 *
 * Alleen voor de USDZ: Scene Viewer (Android) verwacht de GLB juist rechtop, met de achterkant
 * (−z) tegen de muur.
 */
export function voorMuurInQuickLook(groep: THREE.Object3D): { groep: THREE.Group; opruimen: () => void } {
  groep.updateMatrixWorld(true);
  const doos = new THREE.Box3().setFromObject(groep);
  const hoogte = doos.max.y - doos.min.y;
  const draai = new THREE.Matrix4().makeRotationX(-Math.PI / 2).multiply(new THREE.Matrix4().makeTranslation(0, -doos.min.y - hoogte / 2, 0));
  const uit = new THREE.Group();
  uit.name = groep.name;
  const geos: THREE.BufferGeometry[] = [];
  groep.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const g = mesh.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(draai, mesh.matrixWorld));
    geos.push(g);
    const kopie = new THREE.Mesh(g, mesh.material);
    kopie.name = mesh.name;
    uit.add(kopie);
  });
  return { groep: uit, opruimen: () => geos.forEach((g) => g.dispose()) };
}

/**
 * `quickLookCompatible`: de schrijfwijze die AR Quick Look goed leest. De verankering staat in het
 * bestand zelf: een rolluik zoekt een verticaal vlak (muur), de rest een horizontaal vlak (vloer).
 */
export async function naarUSDZ(bron: THREE.Object3D, plaatsing: ArPlaatsing): Promise<ArrayBuffer> {
  const muur = plaatsing === "muur" ? voorMuurInQuickLook(bron) : null;
  try {
    return await schrijfUSDZ(muur ? muur.groep : bron, plaatsing);
  } finally {
    muur?.opruimen();
  }
}

async function schrijfUSDZ(groep: THREE.Object3D, plaatsing: ArPlaatsing): Promise<ArrayBuffer> {
  const uit = await new USDZExporter().parseAsync(groep, {
    quickLookCompatible: true,
    maxTextureSize: MAX_TEXTUUR,
    includeAnchoringProperties: true,
    ar: { anchoring: { type: "plane" }, planeAnchoring: { alignment: plaatsing === "muur" ? "vertical" : "horizontal" } },
  });
  // three geeft een Uint8Array terug; wij willen precies die bytes
  const bytes = uit as unknown as Uint8Array | ArrayBuffer;
  if (bytes instanceof ArrayBuffer) return bytes;
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}
