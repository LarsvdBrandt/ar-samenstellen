import * as THREE from "three";

/**
 * Snelle `RoundedBoxGeometry` (three/examples) met precies dezelfde getallen.
 *
 * Het origineel rekent bij elke doos opnieuw een BoxGeometry uit, maakt die niet-geïndexeerd en
 * doet per hoekpunt een `acos` voor de UV's; en `clone()` draait die hele constructor nog eens.
 * Bij een nieuwe maat (de schuif) bouwen we de dakkapel elk beeld opnieuw, dus dat haperde.
 *
 * Alles wat niet van de maat afhangt (de eenheidsdoos, de normalen en de hoeken voor de UV's)
 * rekenen we één keer uit per aantal segmenten; per doos blijft alleen optellen en vermenigvuldigen
 * over, in dezelfde volgorde als het origineel, zodat de Float32-waarden bit-gelijk zijn (zie test).
 */

interface Sjabloon {
  /** Teken van de eenheidspositie per as (−1, 0, 1). */
  teken: Float64Array;
  /** Genormaliseerde normaal (in double, zoals het origineel ermee rekent). */
  normaal: Float64Array;
  /** Per hoekpunt voor u en v: de hoekverhouding en of het teken positief is (1) of niet (0). */
  hoek: Float64Array;
  positief: Uint8Array;
  /** Kant (0 … 5) per hoekpunt. */
  kant: Uint8Array;
  groepen: { start: number; count: number; materialIndex: number }[];
}

const sjablonen = new Map<number, Sjabloon>();

/** As voor u/v en de projectie-as per kant, zoals in de switch van RoundedBoxGeometry. */
const ASSEN: [THREE.Vector3, ["x" | "y" | "z", "x" | "y" | "z"], ["x" | "y" | "z", "x" | "y" | "z"]][] = [
  [new THREE.Vector3(1, 0, 0), ["z", "y"], ["y", "z"]],
  [new THREE.Vector3(-1, 0, 0), ["z", "y"], ["y", "z"]],
  [new THREE.Vector3(0, 1, 0), ["x", "z"], ["z", "x"]],
  [new THREE.Vector3(0, -1, 0), ["x", "z"], ["z", "x"]],
  [new THREE.Vector3(0, 0, 1), ["x", "y"], ["y", "x"]],
  [new THREE.Vector3(0, 0, -1), ["x", "y"], ["y", "x"]],
];

function sjabloon(segments: number): Sjabloon {
  let s = sjablonen.get(segments);
  if (s) return s;
  const totaal = segments * 2 + 1;
  const box = new THREE.BoxGeometry(1, 1, 1, totaal, totaal, totaal);
  const plat = box.toNonIndexed();
  const pos = plat.attributes.position.array as Float32Array;
  const n = pos.length / 3;
  const half = 0.5 / totaal;
  const faceTris = pos.length / 6;
  s = {
    teken: new Float64Array(n * 3),
    normaal: new Float64Array(n * 3),
    hoek: new Float64Array(n * 2),
    positief: new Uint8Array(n * 2),
    kant: new Uint8Array(n),
    groepen: box.groups.map((g) => ({ ...g, materialIndex: g.materialIndex ?? 0 })),
  };
  const p = new THREE.Vector3(), normal = new THREE.Vector3(), tmp = new THREE.Vector3();
  const halfArc = Math.PI / 4;
  for (let i = 0, k = 0; i < pos.length; i += 3, k++) {
    p.fromArray(pos, i);
    normal.copy(p);
    normal.x -= Math.sign(normal.x) * half;
    normal.y -= Math.sign(normal.y) * half;
    normal.z -= Math.sign(normal.z) * half;
    normal.normalize();
    s.teken[i] = Math.sign(p.x);
    s.teken[i + 1] = Math.sign(p.y);
    s.teken[i + 2] = Math.sign(p.z);
    s.normaal[i] = normal.x;
    s.normaal[i + 1] = normal.y;
    s.normaal[i + 2] = normal.z;
    const kant = Math.floor(i / faceTris);
    s.kant[k] = kant;
    const [dir, u, v] = ASSEN[kant];
    for (const [j, [uvAxis, projAxis]] of [u, v].entries()) {
      tmp.copy(normal);
      tmp[projAxis] = 0;
      tmp.normalize();
      s.hoek[k * 2 + j] = 1.0 - tmp.angleTo(dir) / halfArc;
      s.positief[k * 2 + j] = Math.sign(tmp[uvAxis]) === 1 ? 1 : 0;
    }
  }
  box.dispose();
  plat.dispose();
  sjablonen.set(segments, s);
  return s;
}

/** Zelfde parameters en uitkomst als `new RoundedBoxGeometry(width, height, depth, segments, radius)`. */
export function rondeDoos(width: number, height: number, depth: number, segments = 2, radius = 0.1, metUV = true) {
  radius = Math.min(width / 2, height / 2, depth / 2, radius);
  const s = sjabloon(segments);
  const n = s.kant.length;
  const bx = width / 2 - radius, by = height / 2 - radius, bz = depth / 2 - radius;
  const positions = new Float32Array(n * 3);
  const normals = new Float32Array(n * 3);
  const { teken, normaal } = s;
  for (let i = 0; i < n * 3; i += 3) {
    positions[i] = bx * teken[i] + normaal[i] * radius;
    positions[i + 1] = by * teken[i + 1] + normaal[i + 1] * radius;
    positions[i + 2] = bz * teken[i + 2] + normaal[i + 2] * radius;
    normals[i] = normaal[i];
    normals[i + 1] = normaal[i + 1];
    normals[i + 2] = normaal[i + 2];
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  if (metUV) g.setAttribute("uv", new THREE.BufferAttribute(uvs(s, radius, width, height, depth), 2));
  for (const gr of s.groepen) g.addGroup(gr.start, gr.count, gr.materialIndex);
  return g;
}

function uvs(s: Sjabloon, radius: number, width: number, height: number, depth: number) {
  const totArcLength = (2 * Math.PI * radius) / 4;
  // getUv uit RoundedBoxGeometry, met de hoek al uitgerekend
  const deel = (k: number, sideLength: number) => {
    const centerLength = Math.max(sideLength - 2 * radius, 0);
    const arcUvRatio = (0.5 * totArcLength) / (totArcLength + centerLength);
    const arcAngleRatio = s.hoek[k];
    if (s.positief[k]) return arcAngleRatio * arcUvRatio;
    const lenUv = centerLength / (totArcLength + centerLength);
    return lenUv + arcUvRatio + arcUvRatio * (1.0 - arcAngleRatio);
  };
  const n = s.kant.length;
  const uv = new Float32Array(n * 2);
  for (let k = 0, j = 0; k < n; k++, j += 2) {
    switch (s.kant[k]) {
      case 0:
        uv[j] = deel(j, depth);
        uv[j + 1] = 1.0 - deel(j + 1, height);
        break;
      case 1:
        uv[j] = 1.0 - deel(j, depth);
        uv[j + 1] = 1.0 - deel(j + 1, height);
        break;
      case 2:
        uv[j] = 1.0 - deel(j, width);
        uv[j + 1] = deel(j + 1, depth);
        break;
      case 3:
        uv[j] = 1.0 - deel(j, width);
        uv[j + 1] = 1.0 - deel(j + 1, depth);
        break;
      case 4:
        uv[j] = 1.0 - deel(j, width);
        uv[j + 1] = 1.0 - deel(j + 1, height);
        break;
      case 5:
        uv[j] = deel(j, width);
        uv[j + 1] = 1.0 - deel(j + 1, height);
        break;
    }
  }
  return uv;
}
