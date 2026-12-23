/**
 * De woonkamer achter het raam, gestyled als een villa: warme kalkverf, een visgraatvloer (Hongaarse
 * punt) in licht eiken, een lage bouclé bank naar het raam toe, travertin, een cluster opaal glazen
 * bollen, linnen gordijnen van plafond tot vloer, een ronde bronzen spiegel boven een zwevend walnoten
 * dressoir met een kaars, een wandlamp die de muur in een warme gloed zet en olijfbomen in zwarte
 * potten.
 *
 * Wat aan de raamwand hangt (gordijnen, spiegel, dressoir, wandlamp) schuift mee met de breedte van
 * het raam (`plaats`); de rest staat vast. Lampen hebben een sterkte overdag (`dag`, 0 … 1 van de
 * avondsterkte): wandlamp en kaars branden ook overdag zacht, zoals in een gestylde woning.
 */

import * as THREE from "three";
import { rondeDoos } from "@/producten/dakkapel/rondeDoos";
import { MUUR, type Maatvoering } from "./model";
import type { RolluikKit } from "./kit";

/** 3,6 m hoog: ook een pui van 350 cm past eronder (een villa-plafond). */
export const KAMER = { x0: -3.4, x1: 3.4, z0: -5.2, z1: -MUUR, h: 3.6 };

/** Iets dat 's avonds (en soms overdag zacht) licht geeft. */
export interface Lamp {
  zet: (k: number) => void;
}

export interface Interieur {
  groep: THREE.Group;
  lampen: Lamp[];
  /** Raamwand-spullen naast dit raam zetten (of verbergen als er geen plek is). */
  plaats: (m: Maatvoering) => void;
}

type Houd = <T extends { dispose(): void }>(x: T) => T;

function rng(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

/**
 * Binnen werpen alleen de wanden schaduw (die maken de lichtvlek van het raam op de vloer). Meubels en
 * planten werpen geen zonschaduw: met één zon door één raam geeft dat harde, onrustige vlekken op
 * muren en meubels. Ontvangen doen ze wel, anders schijnt de zon dwars door de muur op de bank.
 */
function mesh(g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, schaduw = true) {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  o.castShadow = false;
  o.receiveShadow = schaduw;
  return o;
}

function draai(punten: [number, number][], segmenten = 64) {
  const curve = new THREE.SplineCurve(punten.map(([r, y]) => new THREE.Vector2(r, y)));
  return new THREE.LatheGeometry(curve.getPoints(48), segmenten);
}

/** Zachte lichtvlek (radiaal verloop) voor de gloed van een lamp op de muur. */
function gloedTextuur() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const x = c.getContext("2d")!;
  const g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.25, "rgba(255,255,255,0.55)");
  g.addColorStop(0.6, "rgba(255,255,255,0.14)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * Visgraat als Hongaarse punt: kolommen van 36 cm met planken onder 45°, om en om gespiegeld, zodat
 * de punten naar het raam wijzen. Eén geometrie; elke plank een eigen stuk hout en een eigen toon.
 */
function visgraat(r: () => number) {
  const K = KAMER;
  const Wc = 0.36, w = 0.09, h = w * Math.SQRT2, T = 1.35, voeg = 0.0016;
  const pos: number[] = [], uv: number[] = [], kleur: number[] = [], idx: number[] = [];
  const kolommen = Math.ceil((K.x1 - K.x0) / Wc);
  for (let j = 0; j < kolommen; j++) {
    const xa = K.x0 + j * Wc + voeg / 2, xb = K.x0 + (j + 1) * Wc - voeg / 2;
    const s = j % 2 === 0 ? 1 : -1;
    const off = s === 1 ? 0 : Wc;
    const dx = Math.SQRT1_2, dz = s * Math.SQRT1_2;
    for (let z = K.z0 - Wc - h; z < K.z1 + Wc; z += h) {
      const zl = z + off, zr = zl + s * Wc;
      // tegen de muren recht afgezaagd, zoals een parketteur dat doet
      const zMax = K.z1 - 0.004, zMin = K.z0 + 0.004;
      const ruw: [number, number][] = [[xa, zl], [xb, zr], [xb, zr + h - voeg], [xa, zl + h - voeg]];
      if (ruw.every(([, zz]) => zz >= zMax) || ruw.every(([, zz]) => zz <= zMin)) continue;
      const q = ruw.map(([x, zz]) => [x, Math.min(zMax, Math.max(zMin, zz))] as [number, number]);
      const du = r() * 7, dv = r() * 7, t = 0.88 + r() * 0.2;
      const basis = pos.length / 3;
      for (const [x, zz] of q) {
        pos.push(x, 0, zz);
        uv.push((x * dx + zz * dz) / T + du, (-x * dz + zz * dx) / T + dv);
        kleur.push(t, t * (0.98 + 0.02 * r()), t * (0.95 + 0.05 * r()));
      }
      idx.push(basis, basis + 2, basis + 1, basis, basis + 3, basis + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("color", new THREE.Float32BufferAttribute(kleur, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // de normaal moet omhoog wijzen; de volgorde van de punten hangt van de richting van de kolom af
  const n = g.attributes.normal;
  for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
  return g;
}

/** Linnen gordijn van plafond tot vloer, in zachte plooien. */
function gordijnGeo(breed: number, hoog: number) {
  const g = new THREE.PlaneGeometry(breed, hoog, 64, 8);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    const golf = Math.sin((x / 0.115) * Math.PI * 2) * 0.034 + Math.sin((x / 0.37) * Math.PI * 2 + 1.3) * 0.012;
    p.setZ(i, golf * (0.85 + 0.15 * (0.5 - y / hoog)));
  }
  g.computeVertexNormals();
  return g;
}

export function bouwInterieur(kit: RolluikKit, houd: Houd, olijfboom: (maat: number, pot: THREE.Material, seed: number) => THREE.Group): Interieur {
  const K = KAMER;
  const groep = new THREE.Group();
  groep.name = "interieur";
  const r = rng(23);
  const lampen: Lamp[] = [];
  const pl = kit.pleister;
  const hout = kit.set("hout");
  const wolSet = kit.set("boucle");
  const binnen = <T extends THREE.MeshStandardMaterial>(m: T) => houd(kit.binnenMat(m));

  /* -------------------------------------------------------------- vloer, wanden, plafond -- */
  // licht eiken: de warme houttextuur iets ontkleurd en naar honing getint, per plank een eigen toon
  const eiken = binnen(new THREE.MeshStandardMaterial({ map: hout.map, normalMap: hout.normalMap, roughnessMap: hout.orm, roughness: 0.9, vertexColors: true }));
  eiken.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      "#include <map_fragment>",
      `#ifdef USE_MAP
        vec4 ogHout = texture2D( map, vMapUv );
        float ogL = dot( ogHout.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
        ogHout.rgb = mix( vec3( ogL ), ogHout.rgb, 0.4 ) * vec3( 1.75, 1.6, 0.82 );
        diffuseColor *= ogHout;
      #endif`,
    );
  };
  eiken.customProgramCacheKey = () => "og-rolluik-eiken";
  const vloer = mesh(houd(visgraat(r)), eiken);
  vloer.castShadow = false;
  groep.add(vloer);
  // onder de voegen: donker
  groep.add(mesh(houd(new THREE.PlaneGeometry(K.x1 - K.x0, K.z1 - K.z0).rotateX(-Math.PI / 2)), houd(new THREE.MeshBasicMaterial({ color: "#2a1f16" })), 0, -0.002, (K.z0 + K.z1) / 2, false));

  const wand = (w: number, h: number, d: number, x: number, y: number, z: number) => {
    const g = houd(new THREE.BoxGeometry(w, h, d));
    g.translate(x, y, z);
    kit.wereldUV(g, 1.6);
    const muur = mesh(g, pl);
    muur.castShadow = true;
    groep.add(muur);
  };
  wand(K.x1 - K.x0 + 0.4, K.h + 0.2, 0.2, 0, K.h / 2, K.z0 - 0.1);
  wand(0.2, K.h + 0.2, K.z1 - K.z0, K.x0 - 0.1, K.h / 2, (K.z0 + K.z1) / 2);
  wand(0.2, K.h + 0.2, K.z1 - K.z0, K.x1 + 0.1, K.h / 2, (K.z0 + K.z1) / 2);
  wand(K.x1 - K.x0 + 0.4, 0.2, K.z1 - K.z0 + 0.4, 0, K.h + 0.1, (K.z0 + K.z1) / 2);
  // hoge plinten in de wandkleur
  const plint = binnen(new THREE.MeshStandardMaterial({ color: "#d2bea8", roughness: 0.55 }));
  groep.add(mesh(houd(new THREE.BoxGeometry(K.x1 - K.x0, 0.1, 0.014)), plint, 0, 0.05, K.z0 + 0.007));
  for (const s of [-1, 1]) groep.add(mesh(houd(new THREE.BoxGeometry(0.014, 0.1, K.z1 - K.z0)), plint, s * (K.x1 - 0.007), 0.05, (K.z0 + K.z1) / 2));
  groep.add(mesh(houd(new THREE.BoxGeometry(K.x1 - K.x0, 0.1, 0.014)), plint, 0, 0.05, K.z1 - 0.007));

  // inbouwspots in het plafond
  const spotMat = binnen(new THREE.MeshStandardMaterial({ color: "#fffaf2", roughness: 0.3, emissive: "#fff0dc", emissiveIntensity: 0 }));
  for (const x of [-1.8, 1.8]) for (const z of [-1.3, -2.9, -4.4]) groep.add(mesh(houd(new THREE.CylinderGeometry(0.04, 0.04, 0.004, 24)), spotMat, x, K.h - 0.002, z, false));
  lampen.push({ zet: (k) => (spotMat.emissiveIntensity = 4 * k) });

  /* -------------------------------------------------------------- zithoek ---------------- */
  // stoffen: de bouclé-tegel is 8 cm; die geometrieën krijgen onderaan wereld-UV's (anders rekt de stof uit)
  const textiel = new Set<THREE.Material>();
  const stof = <T extends THREE.Material>(m: T) => (textiel.add(m), m);
  const boucle = stof(binnen(kit.pbrMat(wolSet, { color: new THREE.Color("#efe4d2"), normaal: 0.8 })));
  const linnen = (k: string) => stof(binnen(kit.pbrMat(wolSet, { color: new THREE.Color(k), normaal: 0.3 })));

  // vloerkleed met een rand
  groep.add(mesh(houd(rondeDoos(3.5, 0.012, 2.7, 2, 0.006)), linnen("#c9b8a2"), 0, 0.006, -2.7));
  groep.add(mesh(houd(rondeDoos(3.2, 0.014, 2.4, 2, 0.006)), linnen("#ddd0bd"), 0, 0.007, -2.7));

  // lage bank met ronde vormen, naar het raam
  const bank = new THREE.Group();
  const bw = 2.7;
  bank.add(mesh(houd(rondeDoos(bw - 0.12, 0.06, 0.86, 2, 0.02)), binnen(new THREE.MeshStandardMaterial({ color: "#3a2e26", roughness: 0.6 })), 0, 0.03, 0));
  bank.add(mesh(houd(rondeDoos(bw, 0.26, 1.0, 4, 0.1)), boucle, 0, 0.06 + 0.13, 0));
  for (const s of [-1, 1]) {
    bank.add(mesh(houd(rondeDoos(bw / 2 - 0.03, 0.18, 0.74, 5, 0.085)), boucle, s * (bw / 4), 0.32 + 0.09, 0.11));
    const rug = mesh(houd(rondeDoos(bw / 2 - 0.03, 0.46, 0.28, 5, 0.13)), boucle, s * (bw / 4), 0.32 + 0.24, -0.35);
    rug.rotation.x = -0.12;
    bank.add(rug);
  }
  const kussen = (x: number, k: string, rot: number) => {
    const c = mesh(houd(rondeDoos(0.5, 0.48, 0.16, 5, 0.08)), linnen(k), x, 0.7, -0.17);
    c.rotation.set(-0.25, rot, 0.07 * Math.sign(x));
    bank.add(c);
  };
  kussen(-1.0, "#9c6a43", 0.1);
  kussen(0.62, "#a4552f", -0.08);
  kussen(1.05, "#cfb79a", -0.14);
  bank.position.set(0, 0, -3.55);
  groep.add(bank);

  // salontafel in travertin, rond, met boeken, een schaal en een vaas met takken
  const trav = binnen(kit.pbrMat(kit.set("travertin"), {}));
  // wereld-UV's: anders rekt de draaivorm de steen rondom uit
  const tafelGeo = houd(draai([[0, 0], [0.32, 0], [0.34, 0.02], [0.33, 0.27], [0.62, 0.29], [0.63, 0.33], [0, 0.34]], 96));
  tafelGeo.translate(0, 0, -2.25);
  kit.wereldUV(tafelGeo, 0.6);
  groep.add(mesh(tafelGeo, trav));
  const zwart = binnen(new THREE.MeshStandardMaterial({ color: "#1d1b1a", roughness: 0.4 }));
  const b1 = mesh(houd(new THREE.BoxGeometry(0.32, 0.035, 0.24)), binnen(new THREE.MeshStandardMaterial({ color: "#ddd2c0", roughness: 0.85 })), -0.25, 0.357, -2.2);
  b1.rotation.y = 0.35;
  const b2 = mesh(houd(new THREE.BoxGeometry(0.28, 0.03, 0.21)), binnen(new THREE.MeshStandardMaterial({ color: "#2d3a3a", roughness: 0.8 })), -0.24, 0.39, -2.2);
  b2.rotation.y = 0.2;
  groep.add(b1, b2);
  const keramiek = binnen(new THREE.MeshStandardMaterial({ color: "#3a332d", roughness: 0.78 }));
  groep.add(mesh(houd(draai([[0, 0], [0.08, 0], [0.17, 0.03], [0.21, 0.065], [0.2, 0.069], [0.15, 0.042], [0.06, 0.027], [0, 0.026]])), keramiek, 0.22, 0.34, -2.32));
  const tak = binnen(new THREE.MeshStandardMaterial({ color: "#4b3b2c", roughness: 0.9 }));
  groep.add(mesh(houd(draai([[0, 0], [0.06, 0], [0.09, 0.07], [0.08, 0.16], [0.04, 0.23], [0.035, 0.26]])), binnen(new THREE.MeshStandardMaterial({ color: "#cdbfa9", roughness: 0.5 })), -0.4, 0.34, -2.35));
  for (let i = 0; i < 4; i++) {
    const a = i * 1.7;
    const c = new THREE.CatmullRomCurve3([new THREE.Vector3(-0.4, 0.55, -2.35), new THREE.Vector3(-0.4 + Math.cos(a) * 0.07, 0.8, -2.35 + Math.sin(a) * 0.07), new THREE.Vector3(-0.4 + Math.cos(a) * 0.2, 1.02, -2.35 + Math.sin(a) * 0.17)]);
    groep.add(mesh(houd(new THREE.TubeGeometry(c, 12, 0.0045, 5)), tak));
  }

  const walnoot = binnen(new THREE.MeshStandardMaterial({ map: hout.map, normalMap: hout.normalMap, roughnessMap: hout.orm, roughness: 0.75, color: new THREE.Color(0.5, 0.38, 0.3) }));
  // lounge chair met hocker in de hoek: walnoten schalen, zwart leer, vijfteenvoet, op een schapenvacht
  const lounge = loungeStoel(binnen, houd, walnoot);
  lounge.stoel.position.set(1.95, 0, -1.7);
  lounge.stoel.rotation.y = Math.PI - 0.75;
  lounge.hocker.position.set(1.35, 0, -2.25);
  lounge.hocker.rotation.y = Math.PI - 0.75;
  groep.add(lounge.stoel, lounge.hocker);
  const vacht = mesh(houd(vachtGeo(r)), binnen(kit.pbrMat(wolSet, { color: new THREE.Color("#f4efe6"), normaal: 1.4 })), 1.6, 0.004, -2.0, false);
  vacht.receiveShadow = true;
  vacht.rotation.y = 0.5;
  groep.add(vacht);

  // kunst boven het dressoir tegen de achterwand (van buiten door het raam te zien)
  const lijst = binnen(new THREE.MeshStandardMaterial({ color: "#2a2522", roughness: 0.6 }));
  groep.add(mesh(houd(rondeDoos(1.5, 1.1, 0.035, 1, 0.004)), lijst, 0, 1.65, K.z0 + 0.02));
  groep.add(mesh(houd(new THREE.PlaneGeometry(1.42, 1.02)), houd(kit.schilderij()), 0, 1.65, K.z0 + 0.0385, false));
  const dressoir = mesh(houd(rondeDoos(2.2, 0.55, 0.45, 2, 0.01)), walnoot, 0, 0.12 + 0.275, K.z0 + 0.23);
  groep.add(dressoir);

  // dressoir in walnoot tegen de linkerwand
  groep.add(mesh(houd(rondeDoos(0.45, 0.58, 1.8, 2, 0.008)), walnoot, K.x0 + 0.24, 0.1 + 0.29, -2.95));
  groep.add(mesh(houd(draai([[0, 0], [0.09, 0], [0.13, 0.12], [0.08, 0.3], [0.04, 0.34]])), binnen(new THREE.MeshStandardMaterial({ color: "#d9d2c5", roughness: 0.5 })), K.x0 + 0.24, 0.68, -3.4));

  // olijfbomen in zwarte potten
  const potZwart = binnen(new THREE.MeshPhysicalMaterial({ color: "#151413", roughness: 0.35, clearcoat: 0.4, clearcoatRoughness: 0.3 }));
  const boomL = olijfboom(1.25, potZwart, 5);
  boomL.position.set(K.x0 + 0.55, 0, -1.25);
  const boomR = olijfboom(1.15, potZwart, 7);
  boomR.position.set(K.x1 - 0.5, 0, -0.85);
  boomR.rotation.y = 2.2;
  groep.add(boomL, boomR);

  /* -------------------------------------------------------------- licht ------------------ */
  // cluster opaal glazen bollen boven de salontafel
  const opaal = binnen(new THREE.MeshStandardMaterial({ color: "#f3ece2", roughness: 0.3, emissive: "#ffd9b0", emissiveIntensity: 0 }));
  const snoer = binnen(new THREE.MeshStandardMaterial({ color: "#1a1a1a", roughness: 0.6 }));
  for (const [x, y, z, rr] of [[0.0, 2.05, -2.3, 0.12], [-0.3, 2.25, -2.08, 0.1], [0.26, 2.36, -2.02, 0.085]] as const) {
    groep.add(mesh(houd(new THREE.SphereGeometry(rr, 48, 24)), opaal, x, y, z, false));
    groep.add(mesh(houd(new THREE.CylinderGeometry(0.0025, 0.0025, K.h - y - rr, 6)), snoer, x, (K.h + y + rr) / 2, z, false));
  }
  const pendel = new THREE.PointLight("#ffd8ae", 0, 4.6, 1.4);
  pendel.position.set(0, 2.1, -2.15);
  groep.add(pendel);
  // overdag gloeien de bollen zacht (aan, zoals in een gestylde woning); 's avonds vol
  lampen.push({ zet: (k) => ((pendel.intensity = 7 * k), (opaal.emissiveIntensity = 0.5 + 2.5 * k)) });

  // booglamp naast de bank
  const messing = binnen(new THREE.MeshStandardMaterial({ color: "#b58b4c", roughness: 0.3, metalness: 1 }));
  const lx = 1.75, lz = -3.75;
  groep.add(mesh(houd(new THREE.CylinderGeometry(0.15, 0.16, 0.025, 40)), messing, lx, 0.0125, lz));
  groep.add(mesh(houd(new THREE.CylinderGeometry(0.01, 0.01, 1.5, 10)), messing, lx, 0.77, lz));
  const kap = binnen(new THREE.MeshStandardMaterial({ color: "#ece3d2", roughness: 0.9, side: THREE.DoubleSide, emissive: "#ffcb8a", emissiveIntensity: 0 }));
  groep.add(mesh(houd(new THREE.CylinderGeometry(0.17, 0.22, 0.28, 48, 1, true)), kap, lx, 1.6, lz, false));
  const vloerlamp = new THREE.PointLight("#ffdcb6", 0, 3.6, 1.4);
  vloerlamp.position.set(lx, 1.6, lz);
  groep.add(vloerlamp);
  lampen.push({ zet: (k) => ((vloerlamp.intensity = 4 * k), (kap.emissiveIntensity = 1.6 * k)) });

  /* -------------------------------------------------------------- de raamwand ------------ */
  const wz = K.z1; // binnenkant van de gevelmuur
  const gloedTex = houd(gloedTextuur());
  const gloed = (kleur: string) =>
    houd(new THREE.MeshBasicMaterial({ map: gloedTex, color: kleur, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));

  // gordijnen: linnen, van plafond tot vloer, aan een rail
  const linnenGordijn = binnen(new THREE.MeshStandardMaterial({ color: "#efe7da", roughness: 1, side: THREE.DoubleSide }));
  const gordijnB = 0.5, gordijnH = K.h - 0.05;
  const gGeo = houd(gordijnGeo(gordijnB, gordijnH));
  const gordijnen = [-1, 1].map((s) => {
    const g = mesh(gGeo, linnenGordijn, 0, gordijnH / 2 + 0.01, wz - 0.14);
    g.userData.kant = s;
    groep.add(g);
    return g;
  });
  const rail = mesh(houd(new THREE.BoxGeometry(1, 0.025, 0.04)), zwart, 0, K.h - 0.0125, wz - 0.14, false);
  groep.add(rail);

  // links: zwevend dressoir met kaars en zwarte bol, ronde bronzen spiegel erboven
  const links = new THREE.Group();
  const dressB = 1.5;
  links.add(mesh(houd(rondeDoos(dressB, 0.36, 0.42, 2, 0.008)), walnoot, 0, 0.62, -0.21));
  for (const x of [-dressB / 6, dressB / 6]) links.add(mesh(houd(new THREE.BoxGeometry(0.003, 0.3, 0.003)), zwart, x, 0.62, -0.42, false));
  links.add(mesh(houd(new THREE.SphereGeometry(0.12, 48, 24)), zwart, -0.38, 0.8 + 0.12, -0.2));
  const kaarsMat = binnen(new THREE.MeshStandardMaterial({ color: "#f1e9dc", roughness: 0.6, emissive: "#ffb766", emissiveIntensity: 0 }));
  links.add(mesh(houd(new THREE.CylinderGeometry(0.045, 0.045, 0.13, 32)), kaarsMat, 0.32, 0.8 + 0.065, -0.2));
  const vlamMat = houd(new THREE.MeshBasicMaterial({ color: "#ffc477" }));
  const vlam = mesh(houd(new THREE.SphereGeometry(1, 16, 12)), vlamMat, 0.32, 0.8 + 0.155, -0.2, false);
  vlam.scale.set(0.008, 0.022, 0.008);
  links.add(vlam);
  const kaarsGloed = gloed("#ffb468");
  const kaarsVlek = mesh(houd(new THREE.PlaneGeometry(0.7, 0.7)), kaarsGloed, 0.32, 0.98, -0.003, false);
  kaarsVlek.rotation.y = Math.PI;
  links.add(kaarsVlek);
  const spiegel = binnen(new THREE.MeshStandardMaterial({ color: "#cdb9a2", metalness: 1, roughness: 0.1 }));
  links.add(mesh(houd(new THREE.CircleGeometry(0.47, 96)), spiegel, -0.05, 1.62, -0.012, false));
  links.children[links.children.length - 1].rotation.y = Math.PI;
  links.add(mesh(houd(new THREE.TorusGeometry(0.475, 0.008, 12, 96)), zwart, -0.05, 1.62, -0.012, false));
  links.position.z = wz;
  groep.add(links);
  lampen.push({ zet: (k) => ((kaarsMat.emissiveIntensity = 0.5 + 0.8 * k), (kaarsGloed.opacity = 0.25 + 0.45 * k), (vlam.visible = true)) });

  // rechts: wandlamp (licht omhoog en omlaag) met een grote warme gloed op de kalkverf
  const rechts = new THREE.Group();
  rechts.add(mesh(houd(rondeDoos(0.075, 0.3, 0.075, 2, 0.008)), zwart, 0, 1.78, -0.04));
  const wandGloed = gloed("#ffc283");
  const wandVlek = mesh(houd(new THREE.PlaneGeometry(1.1, 2.5)), wandGloed, 0, 1.78, -0.003, false);
  wandVlek.rotation.y = Math.PI;
  rechts.add(wandVlek);
  const wandlamp = new THREE.PointLight("#ffc98f", 0, 2.6, 1.6);
  wandlamp.position.set(0, 1.78, -0.16);
  rechts.add(wandlamp);
  rechts.position.z = wz;
  groep.add(rechts);
  lampen.push({ zet: (k) => ((wandGloed.opacity = 0.35 + 0.6 * k), (wandlamp.intensity = 0.6 + 2.2 * k)) });

  // hoek links achter: staande lamp met linnen kap (gloed op beide wanden), bijzettafel en een vloervaas met takken
  const hoekX = K.x0 + 0.62, hoekZ = K.z0 + 0.5;
  groep.add(mesh(houd(new THREE.CylinderGeometry(0.17, 0.18, 0.025, 40)), zwart, hoekX, 0.0125, hoekZ));
  groep.add(mesh(houd(new THREE.CylinderGeometry(0.011, 0.011, 1.62, 10)), zwart, hoekX, 0.82, hoekZ));
  const hoekKap = binnen(new THREE.MeshStandardMaterial({ color: "#efe6d6", roughness: 0.95, side: THREE.DoubleSide, emissive: "#ffcf96", emissiveIntensity: 0 }));
  groep.add(mesh(houd(new THREE.CylinderGeometry(0.25, 0.27, 0.38, 64, 1, true)), hoekKap, hoekX, 1.74, hoekZ, false));
  const hoekLicht = new THREE.PointLight("#ffd3a0", 0, 3.4, 1.5);
  hoekLicht.position.set(hoekX, 1.7, hoekZ);
  groep.add(hoekLicht);
  const hoekGloedA = houd(new THREE.MeshBasicMaterial({ map: gloedTex, color: "#ffc283", transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  const vlekAchter = mesh(houd(new THREE.PlaneGeometry(1.7, 2.6)), hoekGloedA, hoekX, 1.75, K.z0 + 0.004, false);
  const vlekZij = mesh(houd(new THREE.PlaneGeometry(1.7, 2.6)), hoekGloedA, K.x0 + 0.004, 1.75, hoekZ, false);
  vlekZij.rotation.y = Math.PI / 2;
  groep.add(vlekAchter, vlekZij);
  lampen.push({ zet: (k) => ((hoekLicht.intensity = 0.5 + 3.5 * k), (hoekKap.emissiveIntensity = 0.35 + 1.4 * k), (hoekGloedA.opacity = 0.3 + 0.55 * k)) });

  // ronde bijzettafel in walnoot naast de bank, met boeken en een kleine vaas
  const bijX = -1.82, bijZ = -4.0;
  groep.add(mesh(houd(new THREE.CylinderGeometry(0.27, 0.27, 0.035, 64)), walnoot, bijX, 0.53, bijZ));
  groep.add(mesh(houd(new THREE.CylinderGeometry(0.06, 0.08, 0.5, 32)), walnoot, bijX, 0.26, bijZ));
  groep.add(mesh(houd(new THREE.CylinderGeometry(0.17, 0.18, 0.02, 48)), walnoot, bijX, 0.01, bijZ));
  const bijBoek = mesh(houd(new THREE.BoxGeometry(0.24, 0.04, 0.18)), binnen(new THREE.MeshStandardMaterial({ color: "#d8cdb9", roughness: 0.85 })), bijX - 0.04, 0.567, bijZ + 0.02);
  bijBoek.rotation.y = 0.4;
  groep.add(bijBoek, mesh(houd(draai([[0, 0], [0.045, 0], [0.065, 0.06], [0.05, 0.13], [0.022, 0.17], [0.025, 0.19]])), keramiek, bijX + 0.12, 0.547, bijZ - 0.06));

  // hoge vloervaas met takken in de hoek
  const vaasX = K.x0 + 0.28, vaasZ = K.z0 + 1.15;
  groep.add(mesh(houd(draai([[0, 0], [0.12, 0], [0.17, 0.12], [0.16, 0.34], [0.09, 0.52], [0.07, 0.58], [0.075, 0.6]])), binnen(new THREE.MeshStandardMaterial({ color: "#c9b79e", roughness: 0.7 })), vaasX, 0, vaasZ));
  for (let i = 0; i < 7; i++) {
    const hoek = i * 0.9 + 0.3, uit = 0.12 + 0.1 * (i % 3);
    const c = new THREE.CatmullRomCurve3([
      new THREE.Vector3(vaasX, 0.5, vaasZ),
      new THREE.Vector3(vaasX + Math.cos(hoek) * uit * 0.5, 1.05, vaasZ + Math.sin(hoek) * uit * 0.4),
      new THREE.Vector3(vaasX + Math.cos(hoek) * uit, 1.55 + 0.15 * (i % 2), vaasZ + Math.sin(hoek) * uit * 0.8),
    ]);
    groep.add(mesh(houd(new THREE.TubeGeometry(c, 16, 0.0055, 5)), tak));
  }

  // laag walnoten bankje onder het raam, met een bouclé kussen en boeken (alleen als het raam hoog genoeg zit)
  const bankje = new THREE.Group();
  const bankBlad = mesh(houd(rondeDoos(1, 0.06, 0.42, 2, 0.008)), walnoot, 0, 0.36, 0);
  const bankKussen = mesh(houd(rondeDoos(1, 0.08, 0.38, 4, 0.035)), boucle, 0, 0.43, 0.01);
  const pootL = mesh(houd(rondeDoos(0.05, 0.33, 0.4, 2, 0.006)), walnoot, 0, 0.165, 0);
  const pootR = pootL.clone();
  const boekA = mesh(houd(new THREE.BoxGeometry(0.26, 0.04, 0.2)), binnen(new THREE.MeshStandardMaterial({ color: "#e2d8c6", roughness: 0.85 })), 0, 0.49, 0.02);
  const boekB = mesh(houd(new THREE.BoxGeometry(0.22, 0.035, 0.17)), binnen(new THREE.MeshStandardMaterial({ color: "#5c3a26", roughness: 0.8 })), 0, 0.527, 0.02);
  boekA.rotation.y = 0.15;
  boekB.rotation.y = -0.1;
  const kruik = mesh(houd(draai([[0, 0], [0.05, 0], [0.075, 0.08], [0.06, 0.17], [0.03, 0.22], [0.032, 0.25]])), keramiek, 0, 0.47, 0.03);
  bankje.add(bankBlad, bankKussen, pootL, pootR, boekA, boekB, kruik);
  bankje.position.z = K.z1 - 0.27;
  groep.add(bankje);

  const plaats = (m: Maatvoering) => {
    const bw = Math.min(m.ow + 0.1, 2.2);
    bankje.visible = !m.deur && m.yBot >= 0.58 && bw >= 0.8;
    bankBlad.scale.x = bw;
    bankKussen.scale.x = bw - 0.5;
    bankKussen.position.x = -0.22;
    pootL.position.x = -bw / 2 + 0.07;
    pootR.position.x = bw / 2 - 0.07;
    boekA.position.x = boekB.position.x = bw / 2 - 0.2;
    kruik.position.x = bw / 2 - 0.42;
    kruik.visible = bw > 1.3;
    const half = m.ow / 2;
    // gordijnen net naast het raam (open), rail van gordijn tot gordijn
    for (const g of gordijnen) {
      const s = g.userData.kant as number;
      const x = s * (half + 0.1 + gordijnB / 2);
      g.position.x = x;
      g.visible = Math.abs(x) + gordijnB / 2 < K.x1 - 0.05;
    }
    rail.scale.x = Math.min(K.x1 - K.x0 - 0.1, m.ow + 2 * (0.1 + gordijnB) + 0.2);
    // dressoir en spiegel links van het linkergordijn, als er plek is
    const lx0 = -(half + 0.1 + gordijnB + 0.15);
    links.position.x = lx0 - dressB / 2;
    links.visible = lx0 - dressB > K.x0 + 0.05;
    // wandlamp rechts van het rechtergordijn
    rechts.position.x = half + 0.1 + gordijnB + 0.35;
    rechts.visible = rechts.position.x < K.x1 - 0.4;
  };

  groep.traverse((o) => {
    if (o instanceof THREE.Mesh && textiel.has(o.material as THREE.Material)) kit.wereldUV(o.geometry, 0.08);
  });

  return { groep, lampen, plaats };
}

/** Een schapenvacht: onregelmatige ronde vorm, dun, met zachte rand. */
function vachtGeo(r: () => number) {
  const vorm = new THREE.Shape();
  const n = 48;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rr = (0.62 + 0.08 * Math.sin(a * 3 + 1) + 0.05 * Math.sin(a * 7) + 0.03 * (r() - 0.5)) * (1 + 0.25 * Math.cos(a) ** 2);
    const x = Math.cos(a) * rr * 1.2, y = Math.sin(a) * rr * 0.85;
    if (i === 0) vorm.moveTo(x, y);
    else vorm.lineTo(x, y);
  }
  const g = new THREE.ExtrudeGeometry(vorm, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.02, bevelSegments: 3, curveSegments: 4 });
  g.rotateX(-Math.PI / 2);
  // UV's in meters (de bouclé-tegel is 8 cm): planair van boven
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 0.08, p.getZ(i) / 0.08);
  return g;
}

/**
 * Buigt een vorm om de lengteas (x): `z`: de zijkanten naar voren (een kuip, zoals een gevormde schaal),
 * `y`: de zijkanten omhoog. De normalen draaien analytisch mee, zodat de afronding glad blijft.
 */
function buig(g: THREE.BufferGeometry, as: "y" | "z", c: number) {
  const p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const f = Math.atan(2 * c * x), cs = Math.cos(f), sn = Math.sin(f);
    if (as === "z") {
      p.setZ(i, p.getZ(i) + c * x * x);
      const nx = n.getX(i), nz = n.getZ(i);
      n.setX(i, nx * cs - nz * sn);
      n.setZ(i, nx * sn + nz * cs);
    } else {
      p.setY(i, p.getY(i) + c * x * x);
      const nx = n.getX(i), ny = n.getY(i);
      n.setX(i, nx * cs - ny * sn);
      n.setY(i, nx * sn + ny * cs);
    }
  }
  p.needsUpdate = n.needsUpdate = true;
  g.computeBoundingSphere();
  return g;
}

/**
 * Een mid-century lounge chair met hocker: gebogen walnoten schalen met zwarte leren kussens, armleggers
 * en een zwarte vijfteenvoet. Voorkant = +z.
 */
function loungeStoel(binnen: <T extends THREE.MeshStandardMaterial>(m: T) => T, houd: Houd, walnoot: THREE.Material) {
  // niet bij de binnen-materialen: het extra omgevingslicht daarvan maakt zwart leer grijsblauw
  const leer = houd(new THREE.MeshPhysicalMaterial({ color: "#100d0b", roughness: 0.5, clearcoat: 0.22, clearcoatRoughness: 0.4 }));
  const voet = binnen(new THREE.MeshStandardMaterial({ color: "#1b1b1c", roughness: 0.4, metalness: 0.4 }));
  const kruisvoet = (armen: number, lengte: number, hoogte: number) => {
    const v = new THREE.Group();
    v.add(mesh(houd(new THREE.CylinderGeometry(0.028, 0.032, hoogte, 20)), voet, 0, hoogte / 2 + 0.03, 0));
    for (let i = 0; i < armen; i++) {
      const arm = new THREE.Group();
      const balk = mesh(houd(rondeDoos(0.034, 0.03, lengte, 2, 0.01)), voet, 0, 0.05, lengte / 2);
      balk.rotation.x = 0.06;
      arm.add(balk, mesh(houd(new THREE.CylinderGeometry(0.02, 0.022, 0.025, 16)), voet, 0, 0.0125, lengte - 0.02));
      arm.rotation.y = (i / armen) * Math.PI * 2 + 0.3;
      v.add(arm);
    }
    return v;
  };

  const stoel = new THREE.Group();
  stoel.add(kruisvoet(5, 0.4, 0.28));
  // zitting: schaal + kussen, iets achterover
  const zit = new THREE.Group();
  zit.add(mesh(houd(buig(rondeDoos(0.78, 0.05, 0.64, 3, 0.022), "y", 0.35)), walnoot, 0, 0, 0));
  zit.add(mesh(houd(buig(rondeDoos(0.68, 0.14, 0.6, 6, 0.065), "y", 0.35)), leer, 0, 0.09, 0.01));
  zit.position.set(0, 0.38, 0.05);
  zit.rotation.x = -0.12;
  stoel.add(zit);
  // armleggers
  for (const s of [-1, 1]) {
    const arm = mesh(houd(rondeDoos(0.1, 0.065, 0.46, 4, 0.03)), leer, s * 0.38, 0.6, 0.05);
    arm.rotation.x = -0.08;
    stoel.add(arm, mesh(houd(new THREE.BoxGeometry(0.012, 0.2, 0.05)), voet, s * 0.38, 0.5, -0.05));
  }
  // rug en hoofdsteun: twee schalen met kussens, ver achterover
  const rug = new THREE.Group();
  // rug en hoofdsteun gebogen als een kuip om de zitter heen
  rug.add(mesh(houd(buig(rondeDoos(0.74, 0.5, 0.05, 3, 0.022), "z", 0.6)), walnoot, 0, 0.25, 0));
  rug.add(mesh(houd(buig(rondeDoos(0.66, 0.46, 0.15, 6, 0.07), "z", 0.6)), leer, 0, 0.25, 0.09));
  rug.add(mesh(houd(buig(rondeDoos(0.7, 0.33, 0.05, 3, 0.022), "z", 0.6)), walnoot, 0, 0.7, -0.02));
  rug.add(mesh(houd(buig(rondeDoos(0.62, 0.3, 0.15, 6, 0.07), "z", 0.6)), leer, 0, 0.7, 0.07));
  rug.position.set(0, 0.47, -0.3);
  rug.rotation.x = -0.42;
  stoel.add(rug);
  stoel.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = false;
      o.receiveShadow = true;
    }
  });

  const hocker = new THREE.Group();
  hocker.add(kruisvoet(4, 0.32, 0.22));
  hocker.add(mesh(houd(buig(rondeDoos(0.64, 0.05, 0.52, 3, 0.022), "y", 0.15)), walnoot, 0, 0.32, 0));
  hocker.add(mesh(houd(buig(rondeDoos(0.58, 0.13, 0.48, 6, 0.06), "y", 0.15)), leer, 0, 0.4, 0));
  return { stoel, hocker };
}
