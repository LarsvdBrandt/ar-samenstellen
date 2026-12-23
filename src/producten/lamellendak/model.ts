import * as THREE from "three";
import { box, buildWall, mergeByMaterial, metGedeeldeDozen, type BuiltVeranda, type Geometry, type MaterialKit, type WallSpan } from "@/producten/veranda/model";
import { AFSTAND_TOT_HUIS_CM, BALK_CM, lamelGraden, VRIJE_HOOGTE_CM, type LamellendakConfig, type LamelWallId } from "./options";

/**
 * Het lamellendak als 3D-model, in meters, y omhoog; dezelfde assen als de veranda en de Cube:
 * x = breedte (links → rechts vanuit de tuin), z = diepte (+z = de tuin, de gevel op z = 0), midden op x = 0.
 *
 * Een strak frame van vierkante staanders en een rondlopende balk, met daarbinnen draaibare lamellen
 * die van achter naar voor lopen (zoals op de foto's), en een LED-strip rondom onder de balk.
 *
 *   - tegen het huis: de achterste balk zit vast aan de gevel, alleen voor twee staanders;
 *   - vrijstaand: vier staanders, en het geheel staat `AFSTAND_TOT_HUIS_CM` van de gevel in de tuin.
 *
 * Net als de veranda: alle z in de geometrie zijn lokaal (vanaf de achterkant), `z0` is waar die
 * achterkant in de wereld staat. Het model wordt lokaal gebouwd en als geheel `z0` de tuin in gezet.
 * De meubels komen van de viewer (veranda/furniture.ts), zoals bij de veranda en de Cube.
 */

/** Staander en balk: 15 × 15 cm. */
const STAANDER = 0.15;
const BALK = BALK_CM / 100;
const VRIJE_HOOGTE = VRIJE_HOOGTE_CM / 100;
/** Lamel: 20 cm breed, hart op hart 18 cm: dicht overlappen ze, open valt er licht tussen. */
const LAMEL_B = 0.2;
const LAMEL_DIK = 0.028;
const LAMEL_HART = 0.18;
/** De lamellen hangen zoveel onder de bovenkant van de balk: van opzij zie je alleen de balk. */
const LAMEL_ONDER_BOVEN = 0.15;
/** Dicht liggen de lamellen niet helemaal plat: zo blijft de rij van onderen te lezen. */
const MIN_HOEK = 2;
/** Ongeveer zoveel meter tussen de lichtpunten van de LED-strip (voor het licht in de avondweergave). */
const LICHT_AFSTAND = 1.1;

export function lamellendakGeometry(cfg: Pick<LamellendakConfig, "width" | "depth" | "plaatsing">): Geometry {
  const W = cfg.width / 100;
  const D = cfg.depth / 100;
  const z0 = cfg.plaatsing === "vrijstaand" ? AFSTAND_TOT_HUIS_CM / 100 : 0;
  const hf = VRIJE_HOOGTE;
  const top = hf + BALK;
  const postX = W / 2 - STAANDER / 2;
  return {
    W,
    D,
    hf,
    gutterTop: top,
    wallTop: hf,
    gutterFront: D,
    rafterEndZ: D - STAANDER,
    postZ: D - STAANDER / 2,
    postX,
    postXs: [-postX, postX],
    rafterXs: [],
    roofTop: () => top,
    backHeight: top,
    z0,
    free: cfg.plaatsing === "vrijstaand",
  };
}

export function buildLamellendak(cfg: LamellendakConfig, kit: MaterialKit): BuiltVeranda {
  return metGedeeldeDozen(() => bouw(cfg, kit));
}

function bouw(cfg: LamellendakConfig, kit: MaterialKit): BuiltVeranda {
  const g = lamellendakGeometry(cfg);
  const { W, D, hf, postX } = g;
  // lokaal gebouwd (achterkant op z = 0), aan het eind als geheel naar g.z0
  const z0 = 0;
  const vrij = g.free;
  const alu = kit.alu(cfg.color);
  const aluDark = kit.aluDark(cfg.color);
  const group = new THREE.Group();
  group.name = "lamellendak";
  const top = hf + BALK;
  const balkY = hf + BALK / 2;
  const achterZ = z0 + STAANDER / 2;
  const voorZ = z0 + D - STAANDER / 2;

  // staanders met voetplaat: voor altijd, achter alleen vrijstaand (tegen het huis draagt de gevel)
  const staander = (x: number, z: number) => {
    group.add(box(STAANDER, hf, STAANDER, alu, x, hf / 2, z));
    group.add(box(STAANDER + 0.03, 0.01, STAANDER + 0.03, aluDark, x, 0.005, z));
  };
  for (const x of [-postX, postX]) {
    staander(x, voorZ);
    if (vrij) staander(x, achterZ);
  }

  // de rondlopende balk: voor en achter over de volle breedte, de zijkanten ertussen
  group.add(box(W, BALK, STAANDER, alu, 0, balkY, voorZ));
  group.add(box(W, BALK, STAANDER, alu, 0, balkY, achterZ));
  for (const sx of [-1, 1]) group.add(box(STAANDER, BALK, D - 2 * STAANDER, alu, sx * postX, balkY, z0 + D / 2));
  // tegen het huis: een muurprofiel tussen balk en gevel
  if (!vrij) group.add(box(W, BALK - 0.04, 0.02, aluDark, 0, balkY, 0.01));

  // de lamellen: van achter naar voor, naast elkaar over de breedte, draaiend om hun lengteas
  const zA = z0 + STAANDER;
  const zB = z0 + D - STAANDER;
  const lengte = zB - zA;
  const midZ = (zA + zB) / 2;
  const xa = -W / 2 + STAANDER + 0.02;
  const xb = W / 2 - STAANDER - 0.02;
  const n = Math.max(1, Math.round((xb - xa) / LAMEL_HART));
  const hart = (xb - xa) / n;
  const lamelY = top - LAMEL_ONDER_BOVEN;
  const hoek = (Math.max(MIN_HOEK, lamelGraden(cfg.gebruik)) * Math.PI) / 180;
  for (let i = 0; i < n; i++) {
    const lamel = box(LAMEL_B, LAMEL_DIK, lengte, alu, xa + hart * (i + 0.5), lamelY, midZ);
    lamel.rotation.z = hoek;
    group.add(lamel);
  }
  // de dragers waar de lamellen in draaien, binnen langs de voor- en achterbalk
  for (const z of [zA + 0.025, zB - 0.025]) group.add(box(xb - xa + 0.04, 0.05, 0.05, aluDark, 0, lamelY - 0.06, z));

  // LED-strip rondom, binnen langs de onderkant van de balk; licht in de avondweergave
  // (een strip van 3 cm die net onder de balk uitsteekt: van onderen en van opzij zichtbaar)
  const ledMat = kit.led();
  const strip = 0.03;
  const inX = W / 2 - STAANDER - strip / 2 - 0.005;
  const inVoor = zB - strip / 2 - 0.005;
  const inAchter = zA + strip / 2 + 0.005;
  const sy = hf - 0.004;
  group.add(box(W - 2 * STAANDER, 0.016, strip, ledMat, 0, sy, inVoor, false));
  group.add(box(W - 2 * STAANDER, 0.016, strip, ledMat, 0, sy, inAchter, false));
  for (const sx of [-1, 1]) group.add(box(strip, 0.016, lengte, ledMat, sx * inX, sy, midZ, false));
  const ledPoints: THREE.Vector3[] = [];
  const langs = (van: THREE.Vector3, naar: THREE.Vector3) => {
    const k = Math.max(1, Math.round(van.distanceTo(naar) / LICHT_AFSTAND));
    for (let i = 0; i < k; i++) ledPoints.push(van.clone().lerp(naar, (i + 0.5) / k));
  };
  const ly = hf - 0.03;
  langs(new THREE.Vector3(-inX, ly, inVoor), new THREE.Vector3(inX, ly, inVoor));
  langs(new THREE.Vector3(-inX, ly, inAchter), new THREE.Vector3(inX, ly, inAchter));
  for (const sx of [-1, 1]) langs(new THREE.Vector3(sx * inX, ly, zA), new THREE.Vector3(sx * inX, ly, zB));

  // wanden tussen de staanders: links en rechts tot aan de gevel (tegen het huis) of de achterste staander
  const wand = (type: LamelWallId, span: WallSpan) => {
    if (type === "open") return;
    const glas = type === "glas-getint" ? kit.glassTinted() : kit.glass();
    group.add(buildWall(type === "schuifpui" ? "aluminium-schuifpui" : "glazen-schuifwanden", kit, cfg.color, span, glas));
  };
  const zijVan = vrij ? z0 + STAANDER : 0;
  wand(cfg.leftSide, { axis: "z", fixed: -postX, from: zijVan, to: z0 + D - STAANDER, height: hf, outward: -1 });
  wand(cfg.rightSide, { axis: "z", fixed: postX, from: zijVan, to: z0 + D - STAANDER, height: hf, outward: 1 });
  wand(cfg.front, { axis: "x", fixed: voorZ, from: -postX + STAANDER / 2, to: postX - STAANDER / 2, height: hf, outward: 1 });
  if (vrij) wand(cfg.back, { axis: "x", fixed: achterZ, from: -postX + STAANDER / 2, to: postX - STAANDER / 2, height: hf, outward: -1 });

  // vrijstaand: het hele dak staat g.z0 de tuin in (de merge bakt dat in)
  group.position.z = g.z0;
  for (const p of ledPoints) p.z += g.z0;
  return { group: mergeByMaterial(group), geometry: g, ledPoints, rondom: true };
}
