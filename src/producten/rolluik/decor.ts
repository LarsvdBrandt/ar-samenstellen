/**
 * Wat vast staat rond het rolluik: de woonkamer achter het raam (eikenhouten vloer, bouclé bank,
 * travertin salontafel, kunst, planten, lampen) en buiten het terras, de dakrand met spots, het gras,
 * de haag en een paar bomen. De gevel met het raam hangt van de maat af (`model.ts`).
 *
 * De kamer: x −3,4 … 3,4, z −5,2 … −0,3 (achter de muur), 2,8 m hoog.
 */

import * as THREE from "three";
import { rondeDoos } from "@/producten/dakkapel/rondeDoos";
import { GEVEL, MUUR } from "./model";
import type { RolluikKit } from "./kit";
import { bouwInterieur, KAMER, type Interieur, type Lamp } from "./interieur";

export { KAMER };
/** De pot met de boom buiten, links van het raam tegen de gevel; de boom zelf komt uit tuin.ts. */
export const POT_BUITEN = { z: 0.5, maat: 1.45 };
/** Hoogte van de aarde in die pot (de voet van de boom). */
export const POT_AARDE = 0.49 * POT_BUITEN.maat;

export const DAKRAND = { onder: GEVEL.top, boven: GEVEL.top + 0.32, uit: 0.48 };

export interface Gloed {
  mat: THREE.MeshStandardMaterial;
  kleur: THREE.Color;
  sterkte: number;
}

export interface Decor {
  groep: THREE.Group;
  /** Lampen binnen: `zet(k)` met k = 0 (dag) … 1 (avond). */
  lampen: Lamp[];
  /** Raamwand-spullen naast het raam zetten. */
  plaats: Interieur["plaats"];
  /** Spots in de dakrand (aan in de avond). */
  spots: { licht: THREE.SpotLight; sterkte: number }[];
  /** Blad in de tuin (komt uit tuin.ts): overdag schijnt er licht doorheen (emissive), 's avonds niet. */
  loof: THREE.MeshStandardMaterial[];
  /** De plek van de pot links van het raam (schuift mee met de breedte); de boom uit tuin.ts komt erin. */
  boomPlek: THREE.Group;
  /** Wat in de avond zelf licht geeft (lampenkappen, de bol, de spotjes). */
  gloed: Gloed[];
  dispose: () => void;
}

/** Vaste toevalsreeks: elke keer dezelfde kamer. */
function rng(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

function mesh(g: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0, schaduw = true) {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  o.castShadow = o.receiveShadow = schaduw;
  return o;
}

/** Een gladde draaivorm uit een paar profielpunten [straal, hoogte]. */
function draai(punten: [number, number][], segmenten = 64) {
  const curve = new THREE.SplineCurve(punten.map(([r, y]) => new THREE.Vector2(r, y)));
  return new THREE.LatheGeometry(curve.getPoints(48), segmenten);
}

/** Een grote ronde pot met aarde, `maat` keer 53 cm hoog. */
function grotePot(maat: number, pot: THREE.Material) {
  const g = new THREE.Group();
  const potGeo = draai([[0.0, 0.0], [0.2, 0.0], [0.26, 0.06], [0.3, 0.3], [0.31, 0.5], [0.29, 0.53], [0.27, 0.52]]);
  g.add(mesh(potGeo, pot));
  const aardeGeo = new THREE.CircleGeometry(0.27, 32).rotateX(-Math.PI / 2);
  const aarde = new THREE.MeshStandardMaterial({ color: "#3a2d22", roughness: 1 });
  g.add(mesh(aardeGeo, aarde, 0, 0.49, 0));
  g.scale.setScalar(maat);
  return { groep: g, dispose: () => [potGeo, aardeGeo, aarde].forEach((x) => x.dispose()) };
}

/** Olijfboom in een grote pot: drie stammetjes, ~900 smalle blaadjes (één InstancedMesh). */
function olijfboom(kit: RolluikKit, maat: number, pot: THREE.Material, binnen: boolean, seed: number) {
  const g = new THREE.Group();
  const r = rng(seed);
  const potGeo = draai([[0.0, 0.0], [0.2, 0.0], [0.26, 0.06], [0.3, 0.3], [0.31, 0.5], [0.29, 0.53], [0.27, 0.52]]);
  g.add(mesh(potGeo, pot));
  const aarde = new THREE.MeshStandardMaterial({ color: "#3a2d22", roughness: 1 });
  if (binnen) kit.binnenMat(aarde);
  g.add(mesh(new THREE.CircleGeometry(0.27, 32).rotateX(-Math.PI / 2), aarde, 0, 0.49, 0));
  const schors = new THREE.MeshStandardMaterial({ color: "#6b6152", roughness: 0.9 });
  if (binnen) kit.binnenMat(schors);
  const kruinen: THREE.Vector3[] = [];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + r();
    const top = new THREE.Vector3(Math.cos(a) * 0.3, 1.35 + r() * 0.35, Math.sin(a) * 0.3);
    const pad = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(a) * 0.04, 0.45, Math.sin(a) * 0.04),
      new THREE.Vector3(Math.cos(a) * 0.12 + 0.05, 0.85, Math.sin(a) * 0.12),
      top,
    ]);
    g.add(mesh(new THREE.TubeGeometry(pad, 16, 0.028 - i * 0.004, 8), schors));
    kruinen.push(top);
  }
  const blad = new THREE.IcosahedronGeometry(1, 0);
  const n = 950;
  const mat = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.62, side: THREE.DoubleSide });
  if (binnen) kit.binnenMat(mat);
  const bladeren = new THREE.InstancedMesh(blad, mat, n);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
  const boven = new THREE.Color("#5e6d48"), onder = new THREE.Color("#9aa386"), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const k = kruinen[i % 3];
    // in een platte bol rond elke kruin, dichter naar buiten
    const th = r() * Math.PI * 2, ph = Math.acos(2 * r() - 1), rr = 0.25 + 0.75 * Math.cbrt(r());
    p.set(k.x + Math.sin(ph) * Math.cos(th) * 0.42 * rr, k.y + Math.cos(ph) * 0.28 * rr, k.z + Math.sin(ph) * Math.sin(th) * 0.42 * rr);
    e.set(r() * Math.PI, r() * Math.PI * 2, r() * Math.PI);
    q.setFromEuler(e);
    const l = 0.03 + r() * 0.018;
    s.set(l, l * 0.09, l * 0.22);
    m4.compose(p, q, s);
    bladeren.setMatrixAt(i, m4);
    bladeren.setColorAt(i, c.copy(boven).lerp(onder, r() * r()));
  }
  // binnen geen zonschaduw (zie interieur.ts), buiten wel: het blad op de gevel is mooi
  bladeren.castShadow = !binnen;
  bladeren.receiveShadow = true;
  if (binnen) g.traverse((o) => o instanceof THREE.Mesh && (o.castShadow = false));
  g.add(bladeren);
  g.scale.setScalar(maat);
  return { groep: g, dispose: () => [potGeo, blad, aarde, schors, mat].forEach((x) => x.dispose()) };
}

export function bouwDecor(kit: RolluikKit): Decor {
  const groep = new THREE.Group();
  groep.name = "decor";
  const weg: { dispose(): void }[] = [];
  const houd = <T extends { dispose(): void }>(x: T) => (weg.push(x), x);

  /* ---------------------------------------------------------------- binnen ---------------- */
  const T = 1.35;
  const hout = kit.set("hout");
  const gloed: Gloed[] = [];
  const binnen = bouwInterieur(kit, houd, (maat, pot, seed) => {
    const b = olijfboom(kit, maat, pot, true, seed);
    weg.push(b);
    return b.groep;
  });
  groep.add(binnen.groep);

  /* ---------------------------------------------------------------- buiten ---------------- */
  // terras: licht natuursteen
  const terrasMat = houd(kit.pbrMat(kit.set("terras"), {}));
  const terras = houd(new THREE.BoxGeometry(GEVEL.x1 - GEVEL.x0, 0.12, 5.6));
  terras.translate(0, -0.06, 2.8);
  kit.wereldUV(terras, 2);
  const terrasMesh = mesh(terras, terrasMat);
  terrasMesh.castShadow = false;
  groep.add(terrasMesh);
  // cortenstalen rand en gazon
  groep.add(mesh(houd(new THREE.BoxGeometry(GEVEL.x1 - GEVEL.x0, 0.03, 0.008)), houd(new THREE.MeshStandardMaterial({ color: "#6b3a1f", roughness: 0.8 })), 0, 0.0, 5.6));
  const grasSetje = kit.gras;
  weg.push({ dispose: () => grasSetje.textures.forEach((t) => t.dispose()) });
  const grasMat = houd(kit.pbrMat(grasSetje, {}));
  const gazon = houd(new THREE.PlaneGeometry(120, 60).rotateX(-Math.PI / 2));
  gazon.translate(0, -0.005, 5.6 + 30);
  kit.wereldUV(gazon, 0.5);
  const gazonMesh = mesh(gazon, grasMat);
  gazonMesh.castShadow = false;
  groep.add(gazonMesh);

  // haag: alleen de kern; de bladtakjes, de bomen, de struiken en de graspollen komen uit tuin.ts
  // (EZ-Tree), die pas wordt opgebouwd als het rolluik al in beeld staat
  const kern = houd(kit.pbrMat(kit.set("haag"), { color: new THREE.Color(0.9, 1.0, 0.8) }));
  const haagZ = 13, haagH = 2.2, haagB = 30;
  const haagKern = houd(rondeDoos(haagB, haagH - 0.06, 1.1, 3, 0.25));
  kit.wereldUV(haagKern, 0.7);
  groep.add(mesh(haagKern, kern, 0, haagH / 2 - 0.03, haagZ, false));

  // een grote pot links van het raam; de boom erin komt met de tuin mee (een echte boom met takken,
  // zie tuin.ts)
  const potBuiten = houd(new THREE.MeshStandardMaterial({ color: "#2a2b2c", roughness: 0.7 }));
  const potB = grotePot(POT_BUITEN.maat, potBuiten);
  const boomPlek = new THREE.Group();
  boomPlek.position.set(-2.55, 0, POT_BUITEN.z);
  boomPlek.add(potB.groep);
  groep.add(boomPlek);
  weg.push(potB);

  // dakrand: strakke zwarte boeiboord met een eiken onderkant en spots
  const dakMat = houd(new THREE.MeshPhysicalMaterial({ color: "#1f2224", roughness: 0.5, clearcoat: 0.3, clearcoatRoughness: 0.3 }));
  const D = DAKRAND;
  groep.add(mesh(houd(new THREE.BoxGeometry(GEVEL.x1 - GEVEL.x0, D.boven - D.onder, D.uit + MUUR + 6)), dakMat, 0, (D.onder + D.boven) / 2, D.uit - (D.uit + MUUR + 6) / 2));
  const onderkantGeo = houd(new THREE.BoxGeometry(GEVEL.x1 - GEVEL.x0, 0.02, D.uit - 0.03));
  onderkantGeo.translate(0, D.onder - 0.01, (D.uit - 0.03) / 2);
  const ou = onderkantGeo.attributes.uv, op = onderkantGeo.attributes.position;
  for (let i = 0; i < op.count; i++) ou.setXY(i, op.getX(i) / T, op.getZ(i) / T);
  groep.add(mesh(onderkantGeo, houd(new THREE.MeshStandardMaterial({ map: hout.map, normalMap: hout.normalMap, roughnessMap: hout.orm, roughness: 0.85, color: new THREE.Color(0.95, 0.85, 0.72) }))));
  const spotMat = houd(new THREE.MeshStandardMaterial({ color: "#d8d4cc", roughness: 0.3, emissive: "#ffd7a0", emissiveIntensity: 0 }));
  gloed.push({ mat: spotMat, kleur: new THREE.Color("#ffd7a0"), sterkte: 6 });
  const spots: Decor["spots"] = [];
  for (const x of [-3.1, -1.55, 1.55, 3.1]) {
    groep.add(mesh(houd(new THREE.CylinderGeometry(0.035, 0.035, 0.006, 24)), spotMat, x, D.onder - 0.021, 0.2, false));
    const l = new THREE.SpotLight("#ffd6a8", 0, 7, 0.62, 0.9, 1.6);
    l.position.set(x, D.onder - 0.03, 0.2);
    l.target.position.set(x, 0, 0.02);
    groep.add(l, l.target);
    spots.push({ licht: l, sterkte: 9 });
  }

  return {
    groep,
    lampen: binnen.lampen,
    plaats: (m) => {
      binnen.plaats(m);
      // half in het beginbeeld, en bij een breed raam niet voor het rolluik
      boomPlek.position.x = Math.min(-2.55, -m.B / 2 - 1.3);
    },
    boomPlek,
    spots,
    gloed,
    loof: [],
    dispose: () => weg.forEach((x) => x.dispose()),
  };
}
