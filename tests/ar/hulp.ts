import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { USDLoader } from "three/examples/jsm/loaders/USDLoader.js";
import { commands } from "vitest/browser";
import { PRODUCTEN, product } from "@/producten";

export const UIT = "uitvoer/ar";

/**
 * De kleinste en de grootste maat van een product, via de regels van het product zelf: elke maat
 * (elk getal in de standaard) ver onder of boven de grens zetten, `applyChange` klemt hem vast.
 */
export function uiterste(productId: string, kant: "klein" | "groot"): object {
  const p = product(productId);
  const patch: Record<string, number> = {};
  for (const [k, v] of Object.entries(p.standaard)) if (typeof v === "number") patch[k] = kant === "klein" ? -1e9 : 1e9;
  return p.applyChange(p.standaard, patch);
}

/** Buitenmaten (m) van een object, InstancedMesh inbegrepen. */
export function maten(o: THREE.Object3D) {
  o.updateMatrixWorld(true);
  const doos = new THREE.Box3().setFromObject(o, true);
  const m = doos.getSize(new THREE.Vector3());
  return { doos, x: m.x, y: m.y, z: m.z };
}

export async function leesGLB(glb: ArrayBuffer) {
  const gltf = await new GLTFLoader().parseAsync(glb, "");
  return gltf.scene;
}

/** Leest de USDZ terug met de USD-lezer van three: een tweede, onafhankelijke blik op wat erin staat. */
export function leesUSDZ(usdz: ArrayBuffer): THREE.Object3D {
  return new USDLoader().parse(usdz.slice(0)) as THREE.Object3D;
}

/** De JSON-kop van een GLB (extensies, materialen, texturen). */
export function glbJson(glb: ArrayBuffer) {
  const v = new DataView(glb);
  const lengte = v.getUint32(12, true);
  return JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, lengte))) as {
    extensionsUsed?: string[];
    materials?: { name?: string; alphaMode?: string; doubleSided?: boolean }[];
    meshes?: { name?: string }[];
    nodes?: { name?: string; mesh?: number; children?: number[] }[];
    images?: unknown[];
  };
}

const base64 = (b: ArrayBuffer | Uint8Array) => {
  const u = b instanceof Uint8Array ? b : new Uint8Array(b);
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
};

/** Bewaart een bestand in uitvoer/ar (voor usdchecker en om de beelden na te kijken). */
export const bewaar = (naam: string, data: ArrayBuffer | Uint8Array) => commands.writeFile(`${UIT}/${naam}`, base64(data), "base64");

let renderer: THREE.WebGLRenderer | null = null;

/**
 * Een beeld van het exportmodel (de teruggelezen GLB), van voren of van achteren, op een effen
 * achtergrond: zo is te zien dat alleen het product erin zit en dat ook de achterkant dicht is.
 */
export async function beeld(scene: THREE.Object3D, kant: "voor" | "achter"): Promise<Uint8Array> {
  renderer ??= new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(900, 700);
  renderer.setClearColor("#e9edf0");
  const wereld = new THREE.Scene();
  wereld.add(new THREE.HemisphereLight("#ffffff", "#8a8f94", 2.2));
  const zon = new THREE.DirectionalLight("#ffffff", 2.4);
  zon.position.set(kant === "voor" ? 3 : -3, 6, kant === "voor" ? 5 : -5);
  wereld.add(zon);
  // een vloer op y = 0 en assen in het nulpunt: daar moet het product op staan
  const vloer = new THREE.GridHelper(12, 12, "#9aa3aa", "#c9d0d5");
  wereld.add(vloer, new THREE.AxesHelper(0.5));
  wereld.add(scene);
  const { doos } = maten(scene);
  const midden = doos.getCenter(new THREE.Vector3());
  const straal = doos.getSize(new THREE.Vector3()).length() / 2;
  const camera = new THREE.PerspectiveCamera(35, 900 / 700, 0.05, 200);
  const richting = new THREE.Vector3(0.55, 0.38, kant === "voor" ? 1 : -1).normalize();
  camera.position.copy(midden).addScaledVector(richting, (straal / Math.sin(THREE.MathUtils.degToRad(35 / 2))) * 1.05);
  camera.lookAt(midden);
  renderer.render(wereld, camera);
  wereld.remove(scene);
  const blob = await new Promise<Blob>((ok) => renderer!.domElement.toBlob((b) => ok(b!), "image/png"));
  return new Uint8Array(await blob.arrayBuffer());
}

export { PRODUCTEN };
