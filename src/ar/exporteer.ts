/**
 * Van een schone groep (schoon.ts) naar de twee AR-bestanden:
 *   - GLB voor Scene Viewer (Android),
 *   - USDZ voor AR Quick Look (iPhone, iPad).
 */

import type * as THREE from "three";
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
 * `quickLookCompatible`: de schrijfwijze die AR Quick Look goed leest. De verankering staat in het
 * bestand zelf: een rolluik zoekt een verticaal vlak (muur), de rest een horizontaal vlak (vloer).
 */
export async function naarUSDZ(groep: THREE.Object3D, plaatsing: ArPlaatsing): Promise<ArrayBuffer> {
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
