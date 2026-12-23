/**
 * Van "wat de bouwfunctie van een product oplevert" naar een schone groep voor AR.
 *
 * De viewers zijn gemaakt om er op een scherm goed uit te zien; de AR-apps (AR Quick Look op iOS,
 * Scene Viewer op Android) lezen maar een klein, vast deel van wat three.js kan. Deze functie zet
 * alles om naar dat deel, zodat GLB en USDZ hetzelfde tonen:
 *
 *   - alleen zichtbare meshes; elke transformatie (plaats, draaiing, schaal) is in de punten gebakken;
 *   - een InstancedMesh (de lamellen van het rolluik) is uitgeschreven tot gewone geometrie: USDZ
 *     toont er anders één, en GLB krijgt een extensie die niet elke AR-app leest;
 *   - elk materiaal is een gewoon MeshStandardMaterial: geen onBeforeCompile, geen glanslaag, geen
 *     alphaMap (GLTFExporter neemt die niet mee), geen normaalkaart;
 *   - texturen zijn canvassen van hooguit 1024 px (een DataTexture geeft in USDZExporter een fout) en
 *     hun herhaling/draaiing zit in de UV's (Quick Look rekent een textuurtransformatie verkeerd uit);
 *   - dubbelzijdige materialen: USDZ kent ze niet, dus de achterkant komt erbij als omgedraaide kopie;
 *   - per materiaal één mesh, zonder eigen transformatie;
 *   - het nulpunt: midden onder op de vloer, of (muur) midden onder met de achterkant op z = 0.
 *
 * 1 eenheid = 1 meter, y omhoog.
 */

import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { ArModel, ArPlaatsing } from "@/producten/types";

export const MAX_TEXTUUR = 1024;

export interface SchoonModel extends ArModel {
  /** Buitenmaten in meters: breedte (x), hoogte (y), diepte (z). */
  maten: { x: number; y: number; z: number };
  driehoeken: number;
}

const KENMERKEN = ["position", "normal", "uv"] as const;

/** Een textuur als canvas van hooguit MAX_TEXTUUR, rechtop (flipY), zonder eigen transformatie. */
function schoneTextuur(bron: THREE.Texture): THREE.CanvasTexture {
  const beeld = bron.image as { width: number; height: number; data?: ArrayLike<number> } | undefined;
  if (!beeld || !beeld.width || !beeld.height) throw new Error("AR-export: een textuur heeft geen beeld");
  const schaal = Math.min(1, MAX_TEXTUUR / Math.max(beeld.width, beeld.height));
  const w = Math.max(1, Math.round(beeld.width * schaal));
  const h = Math.max(1, Math.round(beeld.height * schaal));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  // een bron met flipY = false heeft zijn eerste rij onderaan: omdraaien, want het canvas wordt met flipY getoond
  if (!bron.flipY) {
    ctx.translate(0, h);
    ctx.scale(1, -1);
  }
  if (beeld.data) {
    // DataTexture: de pixels eerst op ware grootte in een canvas, dan (eventueel verkleind) overnemen
    const vol = document.createElement("canvas");
    vol.width = beeld.width;
    vol.height = beeld.height;
    const rgba = new Uint8ClampedArray(beeld.width * beeld.height * 4);
    rgba.set(beeld.data as ArrayLike<number>);
    vol.getContext("2d")!.putImageData(new ImageData(rgba, beeld.width, beeld.height), 0, 0);
    ctx.drawImage(vol, 0, 0, w, h);
  } else {
    ctx.drawImage(beeld as unknown as CanvasImageSource, 0, 0, w, h);
  }
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = bron.wrapS;
  t.wrapT = bron.wrapT;
  t.name = bron.name;
  return t;
}

interface ArMateriaal {
  materiaal: THREE.MeshStandardMaterial;
  /** De herhaling en draaiing van de textuur, om in de UV's te bakken (null = geen). */
  uv: THREE.Matrix3 | null;
  dubbel: boolean;
  achterkant: boolean;
}

/** Draait de driehoeken om (en de normalen mee): de achterkant wordt voorkant. */
function keerOm(g: THREE.BufferGeometry) {
  for (const naam of KENMERKEN) {
    const a = g.attributes[naam] as THREE.BufferAttribute | undefined;
    if (!a) continue;
    const n = a.itemSize;
    const arr = a.array as Float32Array;
    for (let i = 0; i + 3 * n <= arr.length; i += 3 * n) {
      for (let k = 0; k < n; k++) {
        const t = arr[i + n + k];
        arr[i + n + k] = arr[i + 2 * n + k];
        arr[i + 2 * n + k] = t;
      }
    }
    if (naam === "normal") for (let i = 0; i < arr.length; i++) arr[i] = -arr[i];
    a.needsUpdate = true;
  }
  return g;
}

/** Bouwt de schone groep. `bron` blijft zoals hij is; de aanroeper ruimt hem zelf op. */
export function maakSchoon(bron: THREE.Object3D, opties: { naam: string; plaatsing: ArPlaatsing }): SchoonModel {
  bron.updateMatrixWorld(true);
  const texturen = new Map<string, THREE.CanvasTexture>();
  const materialen = new Map<string, ArMateriaal>();
  const emmers = new Map<string, { ar: ArMateriaal; geos: THREE.BufferGeometry[] }>();

  const arMateriaal = (m: THREE.Material): ArMateriaal => {
    let ar = materialen.get(m.uuid);
    if (ar) return ar;
    const b = m as THREE.MeshStandardMaterial;
    const materiaal = new THREE.MeshStandardMaterial({
      name: m.name || `materiaal-${materialen.size + 1}`,
      color: b.color ? b.color.clone() : new THREE.Color("#ffffff"),
      roughness: typeof b.roughness === "number" ? b.roughness : 0.6,
      metalness: typeof b.metalness === "number" ? b.metalness : 0,
      transparent: m.transparent && m.opacity < 1,
      opacity: m.transparent ? m.opacity : 1,
      side: THREE.FrontSide,
    });
    if (b.emissive && b.emissive.getHex() > 0) {
      // de sterkte in de kleur zelf (hooguit 1): een losse sterkte wordt in GLB een extensie die niet elke AR-app leest
      materiaal.emissive.copy(b.emissive).multiplyScalar(Math.min(1, b.emissiveIntensity ?? 1));
      materiaal.emissiveIntensity = 1;
    }
    let uv: THREE.Matrix3 | null = null;
    if (b.map) {
      let t = texturen.get(b.map.source.uuid);
      if (!t) {
        t = schoneTextuur(b.map);
        texturen.set(b.map.source.uuid, t);
      }
      materiaal.map = t;
      b.map.updateMatrix();
      const e = b.map.matrix.elements;
      const eenheid = e[0] === 1 && e[4] === 1 && e[1] === 0 && e[3] === 0 && e[6] === 0 && e[7] === 0;
      if (!eenheid) uv = b.map.matrix.clone();
    }
    ar = { materiaal, uv, dubbel: m.side === THREE.DoubleSide, achterkant: m.side === THREE.BackSide };
    materialen.set(m.uuid, ar);
    return ar;
  };

  const voegToe = (geometry: THREE.BufferGeometry, bronMateriaal: THREE.Material, matrix: THREE.Matrix4, van = 0, aantal = Infinity) => {
    const los = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    const g = new THREE.BufferGeometry();
    const totaal = los.attributes.position.count;
    const eind = Math.min(totaal, van + aantal);
    if (eind - van < 3) {
      los.dispose();
      return;
    }
    for (const naam of KENMERKEN) {
      const a = los.attributes[naam] as THREE.BufferAttribute | undefined;
      if (!a) continue;
      const stuk = new Float32Array((eind - van) * a.itemSize);
      for (let i = 0; i < stuk.length; i++) stuk[i] = (a.array as ArrayLike<number>)[van * a.itemSize + i];
      g.setAttribute(naam, new THREE.BufferAttribute(stuk, a.itemSize));
    }
    los.dispose();
    g.applyMatrix4(matrix);
    if (matrix.determinant() < 0) {
      // gespiegeld: de driehoeken staan nu andersom; terugdraaien (de normalen heeft applyMatrix4 al goed gezet)
      keerOm(g);
      const n = g.attributes.normal as THREE.BufferAttribute | undefined;
      if (n) for (let i = 0; i < n.array.length; i++) (n.array as Float32Array)[i] = -n.array[i];
    }
    if (!g.attributes.normal) g.computeVertexNormals();
    // ontaard (een naad van het rolluik die dichtgedrukt is, is een lijn): overslaan
    g.computeBoundingBox();
    const maat = g.boundingBox!.getSize(new THREE.Vector3()).toArray().sort((a, b) => a - b);
    if (maat[1] < 5e-5) {
      g.dispose();
      return;
    }
    const ar = arMateriaal(bronMateriaal);
    const pos = g.attributes.position.count;
    if (!g.attributes.uv) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(pos * 2), 2));
    else if (ar.uv) (g.attributes.uv as THREE.BufferAttribute).applyMatrix3(ar.uv);
    if (ar.achterkant) keerOm(g);
    let emmer = emmers.get(bronMateriaal.uuid);
    if (!emmer) emmers.set(bronMateriaal.uuid, (emmer = { ar, geos: [] }));
    emmer.geos.push(g);
    if (ar.dubbel) emmer.geos.push(keerOm(g.clone()));
  };

  const zichtbaar = (o: THREE.Object3D) => {
    for (let p: THREE.Object3D | null = o; p; p = p.parent) {
      if (!p.visible) return false;
      if (p === bron) break;
    }
    return true;
  };

  const m4 = new THREE.Matrix4();
  bron.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !zichtbaar(o)) return;
    const inst = (mesh as THREE.InstancedMesh).isInstancedMesh ? (mesh as THREE.InstancedMesh) : null;
    const keer = inst ? inst.count : 1;
    for (let i = 0; i < keer; i++) {
      if (inst) {
        inst.getMatrixAt(i, m4);
        m4.premultiply(mesh.matrixWorld);
      } else m4.copy(mesh.matrixWorld);
      if (Array.isArray(mesh.material)) {
        // meerdere materialen: per groep van de geometrie zijn eigen materiaal
        const groepen = mesh.geometry.groups.length ? mesh.geometry.groups : [{ start: 0, count: Infinity, materialIndex: 0 }];
        for (const gr of groepen) voegToe(mesh.geometry, mesh.material[gr.materialIndex ?? 0], m4, gr.start, gr.count);
      } else voegToe(mesh.geometry, mesh.material, m4);
    }
  });

  const groep = new THREE.Group();
  groep.name = opties.naam;
  const doos = new THREE.Box3();
  const meshes: THREE.Mesh[] = [];
  let driehoeken = 0;
  for (const { ar, geos } of emmers.values()) {
    const los = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!los) continue;
    // gelijke punten delen (zelfde plek, normaal en UV): de bestanden worden er een paar keer kleiner van
    const samen = mergeVertices(los, 1e-5);
    los.dispose();
    samen.computeBoundingBox();
    doos.union(samen.boundingBox!);
    driehoeken += (samen.index ? samen.index.count : samen.attributes.position.count) / 3;
    const mesh = new THREE.Mesh(samen, ar.materiaal);
    mesh.name = ar.materiaal.name;
    meshes.push(mesh);
    groep.add(mesh);
  }
  if (!meshes.length) throw new Error("AR-export: het model is leeg");

  // nulpunt: midden onder; tegen de muur ligt de achterkant op z = 0 en steekt het product naar +z
  const midden = doos.getCenter(new THREE.Vector3());
  const dz = opties.plaatsing === "muur" ? doos.min.z : midden.z;
  for (const mesh of meshes) {
    mesh.geometry.translate(-midden.x, -doos.min.y, -dz);
    mesh.geometry.computeBoundingBox();
    mesh.geometry.computeBoundingSphere();
  }
  const maat = doos.getSize(new THREE.Vector3());

  return {
    groep,
    maten: { x: maat.x, y: maat.y, z: maat.z },
    driehoeken,
    opruimen() {
      for (const mesh of meshes) mesh.geometry.dispose();
      for (const { materiaal } of materialen.values()) materiaal.dispose();
      for (const t of texturen.values()) t.dispose();
    },
  };
}
