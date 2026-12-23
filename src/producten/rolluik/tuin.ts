/**
 * De tuin achter het terras, zoals je hem door het raam ziet: echte bomen en struiken uit EZ-Tree
 * (procedureel, met schors- en bladtexturen; zie `eztree/README.md`) en een haag van bladtakjes.
 *
 * Wordt pas opgebouwd als het rolluik al in beeld staat (de texturen, ~430 KB, komen dan binnen) en
 * staat stil: geen wind.
 */

import * as THREE from "three";
// EZ-Tree: overgenomen JavaScript (zie eztree/README.md); typen leidt TypeScript zelf af
import { Tree } from "./eztree/tree.js";
import { loadPreset } from "./eztree/presets/index.js";
import { getLeafTexture, laadVooraf, ruimTexturenOp } from "./eztree/textures.js";
import { POT_AARDE } from "./decor";

export interface Tuin {
  groep: THREE.Group;
  /** Blad: overdag schijnt er licht doorheen (emissive), 's avonds niet. */
  loof: THREE.MeshStandardMaterial[];
  /** De olijf voor de pot op het terras, op (0, 0, 0): hoort in `Decor.boomPlek`. */
  olijf: THREE.Object3D;
  dispose: () => void;
}

interface EzBoom extends THREE.Group {
  branchesMesh: THREE.Mesh;
  leavesMesh: THREE.Mesh;
  loadFromJson(json: unknown): void;
}

function rng(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

/** Wacht even, zodat de pagina tussen twee bomen kan ademen. */
const adem = () => new Promise((r) => setTimeout(r, 0));

/**
 * Olijfboompje voor de pot op het terras: een korte, iets kronkelende stam die zich op ~40% in vijf
 * gesteltakken splitst, met fijne twijgjes waar het (grijsgroene) blad aan zit. Eenheden zijn vrij:
 * de boom wordt daarna op hoogte geschaald.
 */
const OLIJF = {
  seed: 0,
  type: "deciduous",
  bark: { type: "oak", tint: 0xb9b3a8, flatShading: false, textured: true, textureScale: { x: 0.5, y: 2 } },
  branch: {
    levels: 3,
    angle: { 1: 44, 2: 55, 3: 50 },
    children: { 0: 5, 1: 4, 2: 4 },
    force: { direction: { x: 0, y: 1, z: 0 }, strength: 0.015 },
    gnarliness: { 0: 0.12, 1: 0.22, 2: 0.25, 3: 0.12 },
    length: { 0: 9, 1: 9, 2: 4.2, 3: 1.8 },
    radius: { 0: 0.95, 1: 0.5, 2: 0.6, 3: 0.65 },
    sections: { 0: 8, 1: 6, 2: 4, 3: 2 },
    segments: { 0: 7, 1: 5, 2: 4, 3: 3 },
    start: { 1: 0.42, 2: 0.3, 3: 0.05 },
    taper: { 0: 0.65, 1: 0.7, 2: 0.7, 3: 0.7 },
    twist: { 0: 0.12, 1: 0.05, 2: 0, 3: 0 },
  },
  leaves: { type: "ash", billboard: "double", angle: 40, count: 8, start: 0.05, size: 2.1, sizeVariance: 0.45, tint: 0xffffff, alphaTest: 0.5 },
  trellis: { enabled: false },
};

/** Blad met de bladtextuur: uitgeknipt (alphaTest), dubbelzijdig, met wat doorschijnend licht. */
function bladMateriaal(map: THREE.Texture, tint: string) {
  return new THREE.MeshStandardMaterial({
    map,
    color: new THREE.Color(tint),
    alphaTest: 0.5,
    side: THREE.DoubleSide,
    roughness: 0.75,
    emissive: new THREE.Color("#4f6e2a"),
    emissiveMap: map,
    emissiveIntensity: 0,
  });
}

export async function bouwTuin(weg: () => boolean): Promise<Tuin | null> {
  const groep = new THREE.Group();
  groep.name = "tuin";
  const loof: THREE.MeshStandardMaterial[] = [];
  const opruimen: { dispose(): void }[] = [];
  const r = rng(77);

  await laadVooraf(["bark-oak-color", "bark-oak-normal", "bark-birch-color", "bark-birch-normal", "leaves-ash", "leaves-aspen", "leaves-oak"]);
  if (weg()) return null;

  /** Een EZ-Tree-boom op (x, y, z), geschaald naar `hoogte` meter, met onze (PBR-)materialen. */
  const plant = (preset: string | typeof OLIJF, seed: number, x: number, z: number, hoogte: number, draai: number, bladTint: string, y = 0, schaduw = false, gloed?: string) => {
    const json = (typeof preset === "string" ? loadPreset(preset) : structuredClone(preset)) as { seed: number };
    json.seed = seed;
    const t = new Tree() as EzBoom;
    t.loadFromJson(json);
    // schors: dezelfde texturen, maar als MeshStandard (past bij de rest van de scène)
    const oud = t.branchesMesh.material as THREE.MeshPhongMaterial & { roughnessMap?: THREE.Texture };
    const schors = new THREE.MeshStandardMaterial({ map: oud.map, normalMap: oud.normalMap, aoMap: oud.aoMap, roughnessMap: oud.roughnessMap ?? null, roughness: 1, color: oud.color });
    oud.dispose();
    t.branchesMesh.material = schors;
    const oudBlad = t.leavesMesh.material as THREE.MeshPhongMaterial;
    const blad = bladMateriaal(oudBlad.map!, bladTint);
    if (gloed) blad.emissive.set(gloed);
    oudBlad.dispose();
    t.leavesMesh.material = blad;
    loof.push(blad);
    opruimen.push(t.branchesMesh.geometry, t.leavesMesh.geometry, schors, blad);
    for (const m of [t.branchesMesh, t.leavesMesh]) {
      m.castShadow = schaduw;
      m.receiveShadow = true;
    }
    t.updateMatrixWorld(true);
    const h = new THREE.Box3().setFromObject(t).getSize(new THREE.Vector3()).y || 1;
    t.scale.setScalar(hoogte / h);
    t.position.set(x, y, z);
    t.rotation.y = draai;
    groep.add(t);
    return t;
  };

  /*
   * Bomen achter de haag, alleen waar je ze door het raam ziet. Vanuit de kamer kijk je door het raam
   * een band in van ruwweg 2,3 tot 5,5 m hoog (de haag is de onderkant, de bovenkant van het raam de
   * bovenkant) en x −3 … 7 (de camera staat links van het midden). Lagere bomen dichterbij: dan staan
   * de kruinen in het raam, niet alleen de stammen. Gemeten met scratchpad/pw/zicht.mjs.
   */
  const bomen: [string, number, number, number, number, string][] = [
    ["Ash Medium", 202, -2.4, 16.5, 7.5, "#eef5df"],
    ["Oak Medium", 404, 1.6, 18, 8.5, "#e6efd6"],
    ["Aspen Medium", 303, 4.4, 15.6, 7, "#f3f6dc"],
    ["Oak Medium", 101, 7.6, 17.2, 8, "#e9f2d9"],
  ];
  // de olijf in de pot links van het raam: dichtbij, dus wél schaduw (blad op de gevel)
  // grijsgroen: de tint haalt wat groen weg, het doorschijnende licht is grijzer dan bij de tuinbomen
  // (eerst in de tuin, zodat hij mee compileert; daarna gaat hij naar de pot, zie RolluikViewer)
  const olijf = plant(OLIJF, 5, 0, 0, 1.85, 1.1, "#e6dccf", POT_AARDE - 0.02, true, "#5d6450");
  await adem();
  if (weg()) return null;

  for (const [preset, seed, x, z, h, tint] of bomen) {
    plant(preset, seed, x, z, h, r() * Math.PI * 2, tint);
    await adem();
    if (weg()) return null;
  }
  // border van struiken voor de haag, ook alleen in het zicht van het raam
  for (let i = 0; i < 5; i++) {
    const x = -3.4 + i * 2.5 + (r() - 0.5) * 0.6;
    plant(i % 2 ? "Bush 1" : "Bush 2", 900 + i, x, 11.6 + r() * 0.4, 0.9 + r() * 0.5, r() * Math.PI * 2, "#f0f6e2");
  }
  await adem();
  if (weg()) return null;

  // haag: bladtakjes (de bladtextuur) op de voor- en bovenkant van de kern uit decor.ts
  // es-blad: fijn en echt groen (esp is te geel voor een beuken- of taxushaag)
  const haagBladTex = getLeafTexture("ash") as THREE.Texture;
  const haagBlad = bladMateriaal(haagBladTex, "#e4f0d4");
  loof.push(haagBlad);
  const kaart = new THREE.PlaneGeometry(1, 1);
  opruimen.push(kaart, haagBlad);
  const HAAG = { z: 13, top: 2.14, half: 0.55, rand: 0.25, breed: 30 };
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
  const voor = 7000, boven = 2600;
  const haag = new THREE.InstancedMesh(kaart, haagBlad, voor + boven);
  const kleur = new THREE.Color();
  for (let i = 0; i < voor + boven; i++) {
    if (i < voor) {
      p.set((r() - 0.5) * HAAG.breed, 0.1 + r() * (HAAG.top - 0.05), HAAG.z - HAAG.half - r() * 0.08);
      e.set((r() - 0.5) * 0.9, Math.PI + (r() - 0.5) * 0.9, r() * Math.PI * 2);
    } else {
      const dz = (r() - 0.5) * 2 * HAAG.half, rand = Math.max(0, Math.abs(dz) - (HAAG.half - HAAG.rand));
      const zak = HAAG.rand - Math.sqrt(Math.max(0, HAAG.rand * HAAG.rand - rand * rand));
      p.set((r() - 0.5) * HAAG.breed, HAAG.top - zak + r() * 0.05, HAAG.z + dz);
      e.set(-Math.PI / 2 + (r() - 0.5) * 1.1, 0, r() * Math.PI * 2);
    }
    q.setFromEuler(e);
    const l = 0.32 + r() * 0.18;
    s.set(l, l, l);
    m4.compose(p, q, s);
    haag.setMatrixAt(i, m4);
    haag.setColorAt(i, kleur.setHSL(0.27 + r() * 0.05, 0.32 + r() * 0.18, 0.36 + r() * 0.14));
  }
  haag.receiveShadow = true;
  haag.computeBoundingSphere();
  groep.add(haag);
  await adem();
  if (weg()) return null;

  return {
    groep,
    loof,
    olijf,
    dispose: () => {
      opruimen.forEach((x) => x.dispose());
      ruimTexturenOp();
    },
  };
}
