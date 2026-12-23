/**
 * Het voorzetrolluik in 3D, met het raam en de gevel eromheen (die hangen van de maat af).
 *
 * Assen: de gevel is het vlak z = 0, buiten is +z, binnen −z; y omhoog; het raam staat midden op
 * x = 0. Maten in meters.
 *
 * Opbouw zoals een echt voorzetrolluik:
 *   - de kast (vierkant met een schuine onderkant van 45°) op de gevel boven het raam;
 *   - twee geleiders op de gevel naast het raam, tot op de waterslag (of de grond bij een deur);
 *   - het pantser: aluminium lamellen van 39 mm, die bij het zakken los hangen (dan zie je de
 *     lichtspleten) en pas helemaal onderaan op elkaar drukken (dicht, donker);
 *   - de onderlat met een rubber;
 *   - bij de solar motor een zonnepaneel op de voorkant van de kast.
 */

import * as THREE from "three";
import { rondeDoos } from "@/producten/dakkapel/rondeDoos";
import type { Raam, RolluikMotorId } from "./options";
import type { RolluikKit } from "./kit";

/**
 * Wat `bouwRolluik` van de materialen nodig heeft. De viewer geeft de RolluikKit; de AR-export een
 * eigen, lichte set (rolluik/ar.ts) zonder de texturen van de gevel en de kamer.
 */
export type RolluikBouwKit = Pick<RolluikKit, "lak" | "rubber" | "lamel" | "naad" | "naadVlak" | "naadSchaduw" | "paneelRand" | "cellen">;

/** Hoogte van één lamel als het pantser dicht is (m). */
export const LAMEL = 0.039;
/**
 * Lichtspleet tussen de lamellen als het pantser hangt (m): de klassieke geponste gaatjes. De naad
 * werpt wel een dichte schaduw (`kit.naadSchaduw`), zodat er binnen geen stippenpatroon van
 * lichtvlekjes op de vloer en de muren valt; door de gaatjes zie je het licht wel.
 */
export const SPLEET = 0.0065;
/** Lengte van één lichtspleetje plus de dam ernaast (m): de haaknaad is geponst, niet open over de hele breedte. */
export const SPLEET_STEEK = 0.032;
/** Tot hier zakt het pantser met open spleten; daarna drukt hij dicht. */
export const ZAK = 0.93;
export const GELEIDER = { b: 0.053, d: 0.062 };
export const ONDERLAT = 0.034;
/** Bovenkant van een gewoon raam (m boven de vloer). */
const RAAM_BOVEN = 2.35;
export const MUUR = 0.3;
/** Hoog genoeg voor het grootste rolluik (350 cm, kast tot 3,5 m) met de dakrand erboven. */
export const GEVEL = { x0: -12, x1: 12, top: 3.85 };
const KOZIJN = { b: 0.068, d: 0.09, z: -0.2 };
const MAX_LAMELLEN = 110;

/** Maat van de kast bij deze hoogte (hoe meer pantser, hoe dikker de rol). */
export function kastMaat(hoogte: number) {
  return hoogte <= 1.5 ? 0.137 : hoogte <= 2.2 ? 0.165 : 0.18;
}

/** Waar alles komt bij deze maat (m). */
export function maatvoering(raam: Pick<Raam, "breedte" | "hoogte">) {
  const B = raam.breedte / 100;
  const H = raam.hoogte / 100;
  const kast = kastMaat(H);
  const ow = Math.max(0.2, B - 2 * GELEIDER.b);
  const oh = Math.max(0.2, H - kast);
  // hoog genoeg voor een deur: tot op de grond; anders de bovenkant op de gewone raamhoogte
  const deur = oh >= 1.9;
  const yBot = deur ? 0 : Math.max(0.35, RAAM_BOVEN - oh);
  const yTop = yBot + oh;
  return { B, H, kast, ow, oh, deur, yBot, yTop, midden: yBot + (oh + kast) / 2 };
}
export type Maatvoering = ReturnType<typeof maatvoering>;

/** Onderkant van de onderlat bij deze stand (0 = open, 1 = dicht). */
export function onderlatY(m: Maatvoering, dicht: number) {
  const zak = Math.min(1, Math.max(0, dicht) / ZAK);
  return m.yTop - ONDERLAT - zak * (m.yTop - m.yBot - ONDERLAT);
}

/**
 * Een profiel (punten [z, y] in meters) over de breedte `lengte` langs x, gecentreerd op x = 0.
 * ExtrudeGeometry trekt langs z; een kwartslag om y legt dat langs x (shape-x wordt dan −z).
 */
function profiel(punten: [number, number][], lengte: number, bochten?: (s: THREE.Shape) => void) {
  const s = new THREE.Shape();
  if (bochten) bochten(s);
  else {
    s.moveTo(-punten[0][0], punten[0][1]);
    for (const [z, y] of punten.slice(1)) s.lineTo(-z, y);
    s.closePath();
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: lengte, bevelEnabled: false, curveSegments: 10 });
  g.rotateY(Math.PI / 2);
  g.translate(-lengte / 2, 0, 0);
  return g;
}

/** Eén lamel, 1 m breed (geschaald per instantie): bol aan de buitenkant, vlak binnen. */
function lamelGeometrie() {
  return profiel([], 1, (s) => {
    s.moveTo(0.0042, 0.0015); // binnen onder (shape-x = −z)
    s.lineTo(0.0042, LAMEL - 0.0015);
    s.quadraticCurveTo(0.0042, LAMEL, 0.002, LAMEL);
    s.lineTo(-0.0012, LAMEL);
    s.quadraticCurveTo(-0.0072, LAMEL * 0.5, -0.0012, 0);
    s.lineTo(0.002, 0);
    s.quadraticCurveTo(0.0042, 0, 0.0042, 0.0015);
  });
}

export interface RolluikDelen {
  groep: THREE.Group;
  /** De lamellen; `zet` legt ze voor een stand neer. */
  pantser: THREE.InstancedMesh;
  onderlat: THREE.Group;
  /** Zonnepaneel (alleen bij solar), om in te laten schuiven. */
  paneel: THREE.Object3D | null;
  maat: Maatvoering;
  /** Legt het pantser neer bij `dicht` (0 = open, 1 = dicht). */
  zet: (dicht: number) => void;
}

const m4 = new THREE.Matrix4();
const pos = new THREE.Vector3();
const quat = new THREE.Quaternion();
const schaal = new THREE.Vector3();

/** Het rolluik zelf (kast, geleiders, pantser, onderlat, eventueel zonnepaneel). */
export function bouwRolluik(kit: RolluikBouwKit, raam: Pick<Raam, "breedte" | "hoogte">, motor: RolluikMotorId, kleur: string): RolluikDelen {
  const maat = maatvoering(raam);
  const { B, kast, yBot, yTop } = maat;
  const groep = new THREE.Group();
  groep.name = "rolluik";
  const lak = kit.lak(kleur);
  const lakMat = kit.lak(kleur, true);

  // kast: vierkant, onder voor 45° afgeschuind; de lamellen komen er achter onder uit
  const k = kast, af = kast * 0.34;
  const kastGeo = profiel([[0, 0.004], [0, k], [k - 0.006, k], [k, k - 0.006], [k, af], [k - af, 0], [0.004, 0]], B - 0.008);
  const kastMesh = new THREE.Mesh(kastGeo, lak);
  kastMesh.position.set(0, yTop, 0);
  groep.add(kastMesh);
  // zijkappen: iets groter dan het profiel, met een fijne naad
  for (const s of [-1, 1]) {
    const kap = new THREE.Mesh(profiel([[0, 0], [0, k + 0.002], [k - 0.005, k + 0.002], [k + 0.002, k - 0.005], [k + 0.002, af], [k - af, -0.002], [0, -0.002]], 0.004), lakMat);
    kap.position.set(s * (B / 2 - 0.002), yTop, 0);
    groep.add(kap);
  }

  // geleiders, tot op de waterslag of de grond
  const gOnder = maat.deur ? 0 : yBot - 0.012;
  const gLen = yTop - gOnder;
  for (const s of [-1, 1]) {
    const g = new THREE.Mesh(rondeDoos(GELEIDER.b, gLen, GELEIDER.d, 2, 0.004), lak);
    g.position.set(s * (B / 2 - GELEIDER.b / 2), gOnder + gLen / 2, GELEIDER.d / 2);
    groep.add(g);
    // de borstel aan de binnenkant, waar het pantser in loopt
    const borstel = new THREE.Mesh(new THREE.BoxGeometry(0.004, gLen, 0.016), kit.rubber);
    borstel.position.set(s * (B / 2 - GELEIDER.b - 0.0015), gOnder + gLen / 2, GELEIDER.d / 2);
    groep.add(borstel);
  }

  // pantser: de lamellen lopen 2 cm in elke geleider
  const breedte = B - 2 * GELEIDER.b + 0.04;
  const pantser = new THREE.InstancedMesh(kit.lamel, lakMat, MAX_LAMELLEN);
  pantser.name = "pantser";
  pantser.castShadow = true;
  pantser.receiveShadow = true;
  pantser.frustumCulled = false;
  groep.add(pantser);
  // de haaknaden tussen de lamellen: dicht metaal met geponste spleetjes (alphaMap), alleen te zien als hij hangt
  const naadMat = kit.naad(kleur);
  // de AR-naad heeft geen alphaMap (dichte naden): GLTFExporter neemt die niet mee
  naadMat.alphaMap?.repeat.set(breedte / SPLEET_STEEK, 1);
  const naden = new THREE.InstancedMesh(kit.naadVlak, naadMat, MAX_LAMELLEN);
  naden.castShadow = true;
  // schaduw zonder de gaatjes: geen lichtvlekjes binnen
  naden.customDepthMaterial = kit.naadSchaduw;
  naden.frustumCulled = false;
  groep.add(naden);

  const onderlat = new THREE.Group();
  const lat = new THREE.Mesh(rondeDoos(breedte, ONDERLAT - 0.006, 0.016, 2, 0.004), lak);
  lat.position.y = 0.006 + (ONDERLAT - 0.006) / 2;
  const rubber = new THREE.Mesh(new THREE.BoxGeometry(breedte, 0.006, 0.011), kit.rubber);
  rubber.position.y = 0.003;
  onderlat.add(lat, rubber);
  onderlat.position.z = GELEIDER.d / 2;
  for (const o of [lat, rubber]) o.castShadow = o.receiveShadow = true;
  groep.add(onderlat);

  let paneel: THREE.Object3D | null = null;
  if (motor === "solar") {
    // zonnepaneel op de voorkant van de kast, rechts; met een dun aluminium randje
    const pw = Math.min(0.46, Math.max(0.24, B * 0.3)), ph = (k - af) * 0.82;
    const p = new THREE.Group();
    const rand = new THREE.Mesh(rondeDoos(pw, ph, 0.008, 1, 0.0015), kit.paneelRand);
    const cellen = new THREE.Mesh(new THREE.PlaneGeometry(pw - 0.012, ph - 0.012), kit.cellen(pw - 0.012, ph - 0.012));
    cellen.position.z = 0.0042;
    p.add(rand, cellen);
    p.position.set(B / 2 - 0.05 - pw / 2, yTop + af + (k - af) / 2, k + 0.004);
    p.name = "zonnepaneel";
    groep.add(p);
    paneel = p;
  }

  groep.traverse((o) => {
    if (o instanceof THREE.Mesh && o !== naden) o.castShadow = o.receiveShadow = true;
  });

  const zet = (dicht: number) => {
    const c = Math.min(1, Math.max(0, dicht));
    // onderkant van de onderlat: van net onder de kast tot op de waterslag
    const yOnder = onderlatY(maat, c);
    onderlat.position.y = yOnder;
    /*
     * Zoals een echt rolluik: zolang hij zakt hangen alle spleetjes open. Staat de onderlat op de
     * waterslag (vanaf ZAK), dan drukt de motor het pantser van onder naar boven dicht: eerst de
     * onderste naad, dan de volgende, tot er bovenaan geen gaatje meer over is.
     */
    const knijp = c <= ZAK ? 0 : (c - ZAK) / (1 - ZAK);
    const dichtTot = knijp * Math.ceil((yTop - yOnder - ONDERLAT) / LAMEL);
    let n = 0;
    quat.identity();
    schaal.set(breedte, 1, 1);
    const naadSchaal = new THREE.Vector3(breedte, 1, 1);
    for (let y = yOnder + ONDERLAT; n < MAX_LAMELLEN; n++) {
      // n = 0 is de onderste lamel; de naad eronder gaat dicht als hij aan de beurt is
      const spleet = SPLEET * Math.min(1, Math.max(0, n + 1 - dichtTot));
      y += spleet;
      if (y >= yTop) break;
      pos.set(0, y, GELEIDER.d / 2);
      m4.compose(pos, quat, schaal);
      pantser.setMatrixAt(n, m4);
      naadSchaal.y = Math.max(spleet, 1e-5);
      pos.set(0, y - spleet / 2, GELEIDER.d / 2 - 0.0015);
      m4.compose(pos, quat, naadSchaal);
      naden.setMatrixAt(n, m4);
      y += LAMEL;
    }
    pantser.count = n;
    naden.count = SPLEET > 0 ? n : 0;
    pantser.instanceMatrix.needsUpdate = true;
    naden.instanceMatrix.needsUpdate = true;
  };
  zet(0.5);

  return { groep, pantser, onderlat, paneel, maat, zet };
}

/**
 * Het raam (kozijn, glas, waterslag, vensterbank) en de gevel met het gat erin. Hangt alleen van de
 * maat af; de kamer en de tuin staan vast (`decor.ts`).
 */
export function bouwGevel(kit: RolluikKit, m: Maatvoering) {
  const groep = new THREE.Group();
  groep.name = "gevel";
  const { ow, yBot, yTop } = m;
  const x0 = -ow / 2, x1 = ow / 2;
  // gevel in vier blokken om het gat; buiten stuc, binnen pleister, de dagkanten stuc
  const blok = (a: number, b: number, c: number, d: number) => {
    if (b - a < 0.001 || d - c < 0.001) return;
    const g = new THREE.BoxGeometry(b - a, d - c, MUUR);
    g.translate((a + b) / 2, (c + d) / 2, -MUUR / 2);
    kit.wereldUV(g, 1);
    const mesh = new THREE.Mesh(g, [kit.stuc, kit.stuc, kit.stuc, kit.stuc, kit.stuc, kit.pleister]);
    mesh.castShadow = mesh.receiveShadow = true;
    groep.add(mesh);
  };
  blok(GEVEL.x0, x0, 0, GEVEL.top);
  blok(x1, GEVEL.x1, 0, GEVEL.top);
  blok(x0, x1, yTop, GEVEL.top);
  blok(x0, x1, 0, yBot);

  // zwart gebeitst gevelhout rechts van het raam, 2 cm voor de stuc, met een schaduwnaad eromheen
  const hx0 = m.B / 2 + 0.42, hx1 = hx0 + 2.3;
  const hout = new THREE.BoxGeometry(hx1 - hx0, GEVEL.top, 0.024);
  hout.translate((hx0 + hx1) / 2, GEVEL.top / 2, 0.012);
  kit.wereldUV(hout, 0.6);
  const houtMesh = new THREE.Mesh(hout, kit.gevelhout);
  houtMesh.castShadow = houtMesh.receiveShadow = true;
  groep.add(houtMesh);

  // kozijn: rondom, en bij een breed raam een middenstijl (twee vakken)
  const kozijn = new THREE.Group();
  const kb = KOZIJN.b, kd = KOZIJN.d, kz = KOZIJN.z;
  const stijl = (x: number, y: number, w: number, h: number) => {
    const s = new THREE.Mesh(rondeDoos(w, h, kd, 2, 0.003), kit.kozijn);
    s.position.set(x, y, kz);
    kozijn.add(s);
  };
  stijl(x0 + kb / 2, yBot + m.oh / 2, kb, m.oh);
  stijl(x1 - kb / 2, yBot + m.oh / 2, kb, m.oh);
  stijl(0, yTop - kb / 2, ow - 2 * kb, kb);
  stijl(0, yBot + kb / 2, ow - 2 * kb, kb);
  const vakken = ow > 1.5 ? 2 : 1;
  if (vakken === 2) stijl(0, yBot + m.oh / 2, kb * 1.3, m.oh - 2 * kb);
  // glas per vak (dubbel glas: twee ruiten met een spouw), met een dunne glaslat
  const vakW = (ow - 2 * kb - (vakken === 2 ? kb * 1.3 : 0)) / vakken;
  for (let i = 0; i < vakken; i++) {
    const cx = vakken === 1 ? 0 : (i === 0 ? -1 : 1) * (kb * 0.65 + vakW / 2);
    for (const dz of [0.012, -0.012]) {
      const ruit = new THREE.Mesh(new THREE.PlaneGeometry(vakW, m.oh - 2 * kb), kit.glas);
      ruit.position.set(cx, yBot + m.oh / 2, kz + dz);
      ruit.renderOrder = 2;
      kozijn.add(ruit);
    }
  }
  kozijn.traverse((o) => {
    if (o instanceof THREE.Mesh && o.material !== kit.glas) o.castShadow = o.receiveShadow = true;
  });
  groep.add(kozijn);

  if (!m.deur) {
    // waterslag buiten (iets aflopend), vensterbank binnen
    const slag = new THREE.Mesh(rondeDoos(ow + 0.05, 0.018, 0.2, 1, 0.003), kit.kozijn);
    slag.position.set(0, yBot - 0.009, -0.06);
    slag.rotation.x = 0.06;
    const bank = new THREE.Mesh(rondeDoos(ow + 0.1, 0.022, 0.2, 2, 0.004), kit.vensterbank);
    bank.position.set(0, yBot - 0.011, -MUUR + 0.07);
    for (const o of [slag, bank]) o.castShadow = o.receiveShadow = true;
    groep.add(slag, bank);
  } else {
    const dorpel = new THREE.Mesh(rondeDoos(ow, 0.02, MUUR, 1, 0.003), kit.kozijn);
    dorpel.position.set(0, 0.01, -MUUR / 2);
    dorpel.receiveShadow = true;
    groep.add(dorpel);
  }
  return groep;
}

/** Alles van één maat opruimen (gedeelde geometrie en materialen blijven). */
export function ruimOp(groep: THREE.Object3D, gedeeld: Set<THREE.BufferGeometry>) {
  groep.traverse((o) => {
    if (o instanceof THREE.Mesh && !gedeeld.has(o.geometry)) o.geometry.dispose();
  });
  groep.removeFromParent();
}

export { lamelGeometrie };
