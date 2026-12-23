import * as THREE from "three";
import { box, buildWall, mergeByMaterial, metGedeeldeDozen, type BuiltVeranda, type Geometry, type MaterialKit, type WallSpan } from "@/producten/veranda/model";
import { BALK_CM, dakvelden, spotsPerLigger, vakken, VRIJE_HOOGTE_CM, type CubeConfig, type CubeWallId } from "./options";

/**
 * De Cube (BQB veranda) als 3D-model, in meters, y omhoog; dezelfde assen als de veranda:
 * x = breedte (links → rechts vanuit de tuin), z = diepte (0 = de gevel, +z = de tuin), midden op x = 0.
 *
 * Een kubus: vier vierkante staanders, een rondlopende balk van gelijke dikte (ook langs de gevel)
 * en daarbinnen een vrijwel plat glazen dak op liggers van achter naar voor. De balk is hoog genoeg
 * om het dak erachter weg te laten vallen, zoals op de foto's van de BQB.
 */

/** Staander en balk: 15 × 15 cm. */
const STAANDER = 0.15;
/** Hoogte van de rondlopende balk en de vrije hoogte eronder: samen 270 cm, zo hoog als de pui van het huis. */
const BALK = BALK_CM / 100;
const VRIJE_HOOGTE = VRIJE_HOOGTE_CM / 100;
/** Dakliggers onder het glas. */
const LIGGER_B = 0.06;
const LIGGER_H = 0.12;
/** Het glas ligt zoveel onder de bovenkant van de balk: achter hoger dan voor, voor de afwatering. */
const GLAS_ONDER_BOVEN_ACHTER = 0.05;
const GLAS_ONDER_BOVEN_VOOR = 0.1;

export function cubeGeometry(cfg: Pick<CubeConfig, "width" | "depth">): Geometry {
  const W = cfg.width / 100;
  const D = cfg.depth / 100;
  const hf = VRIJE_HOOGTE;
  const top = hf + BALK;
  const postX = W / 2 - STAANDER / 2;
  const n = vakken(cfg.width);
  const postXs = Array.from({ length: n + 1 }, (_, i) => -postX + (2 * postX * i) / n);
  const velden = dakvelden(cfg.width);
  // binnenste liggers: tussen de zijbalken, op gelijke afstand
  const rafterXs = Array.from({ length: velden - 1 }, (_, i) => -W / 2 + (W * (i + 1)) / velden);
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
    postXs,
    rafterXs,
    roofTop: () => top,
    backHeight: top,
    /* de Cube staat altijd tegen de gevel */
    z0: 0,
    free: false,
  };
}

/** Bovenkant van het glas op diepte z (licht aflopend naar voren, binnen de balk). */
function glasTop(g: Geometry, z: number) {
  const t = Math.min(1, Math.max(0, z / g.D));
  return g.gutterTop - GLAS_ONDER_BOVEN_ACHTER - (GLAS_ONDER_BOVEN_VOOR - GLAS_ONDER_BOVEN_ACHTER) * t;
}

export function buildCube(cfg: CubeConfig, kit: MaterialKit): BuiltVeranda {
  return metGedeeldeDozen(() => bouw(cfg, kit));
}

function bouw(cfg: CubeConfig, kit: MaterialKit): BuiltVeranda {
  const g = cubeGeometry(cfg);
  const { W, D, hf, postX, postXs, rafterXs } = g;
  const alu = kit.alu(cfg.color);
  const aluDark = kit.aluDark(cfg.color);
  const group = new THREE.Group();
  group.name = "cube";
  const balkY = hf + BALK / 2;
  const achterZ = STAANDER / 2;
  const voorZ = D - STAANDER / 2;

  // staanders met voetplaat: de hoeken langs de gevel, en voor op elke vakgrens
  const staander = (x: number, z: number) => {
    group.add(box(STAANDER, hf, STAANDER, alu, x, hf / 2, z));
    group.add(box(STAANDER + 0.03, 0.01, STAANDER + 0.03, aluDark, x, 0.005, z));
  };
  for (const x of postXs) staander(x, voorZ);
  staander(-postX, achterZ);
  staander(postX, achterZ);

  // de rondlopende balk: voor en achter over de volle breedte, de zijkanten ertussen
  group.add(box(W, BALK, STAANDER, alu, 0, balkY, voorZ));
  group.add(box(W, BALK, STAANDER, alu, 0, balkY, achterZ));
  for (const sx of [-1, 1]) group.add(box(STAANDER, BALK, D - 2 * STAANDER, alu, sx * postX, balkY, D / 2));
  // een smalle schaduwnaad onder de balk, zoals de kopse aansluiting op de staanders
  group.add(box(W - 0.01, 0.008, STAANDER - 0.01, aluDark, 0, hf - 0.004, voorZ, false));

  // liggers van achter naar voor, onder het glas
  const z0 = STAANDER;
  const z1 = D - STAANDER;
  const len = z1 - z0;
  const midZ = (z0 + z1) / 2;
  const helling = Math.atan2(glasTop(g, z0) - glasTop(g, z1), len);
  for (const x of rafterXs) {
    const r = box(LIGGER_B, LIGGER_H, len, alu, x, glasTop(g, midZ) - LIGGER_H / 2, midZ);
    r.rotation.x = helling;
    group.add(r);
  }

  // glas tussen de liggers en de zijbalken: alle velden even breed, één gedeelde vorm
  const velden = rafterXs.length + 1;
  const randen = [-W / 2 + STAANDER, ...rafterXs, W / 2 - STAANDER];
  const glasDik = 0.01;
  const dakMat = kit.roof(cfg.roof);
  for (let i = 0; i < velden; i++) {
    const a = randen[i] + (i === 0 ? 0 : LIGGER_B / 2);
    const b = randen[i + 1] - (i === velden - 1 ? 0 : LIGGER_B / 2);
    const p = box(Math.max(0.05, b - a), glasDik, len, dakMat, (a + b) / 2, glasTop(g, midZ) + glasDik / 2, midZ);
    p.rotation.x = helling;
    // zelfde volgorde als de glazen wanden: dan sorteert three ze op afstand, en ligt het dak van bovenaf
    // over de wanden (eerder werd het dak altijd eerst getekend en schenen de wanden door het opaal glas)
    p.renderOrder = 3;
    p.castShadow = cfg.roof !== "glas-helder";
    p.receiveShadow = false;
    group.add(p);
  }

  // wanden: links en rechts tussen de staanders, voor per vak
  const wand = (type: CubeWallId, span: WallSpan) => {
    if (type === "open") return;
    const glas = type === "glas-getint" ? kit.glassTinted() : kit.glass();
    group.add(buildWall(type === "schuifpui" ? "aluminium-schuifpui" : "glazen-schuifwanden", kit, cfg.color, span, glas));
  };
  wand(cfg.leftSide, { axis: "z", fixed: -postX, from: STAANDER, to: D - STAANDER, height: hf, outward: -1 });
  wand(cfg.rightSide, { axis: "z", fixed: postX, from: STAANDER, to: D - STAANDER, height: hf, outward: 1 });
  for (let i = 0; i < postXs.length - 1; i++) {
    wand(cfg.front, { axis: "x", fixed: voorZ, from: postXs[i] + STAANDER / 2, to: postXs[i + 1] - STAANDER / 2, height: hf, outward: 1 });
  }

  // LED-spots onder de binnenste liggers (evenveel als in de prijs: zie aantalSpots)
  const ledPoints: THREE.Vector3[] = [];
  if (cfg.lighting !== "geen") {
    const ledMat = kit.led();
    const per = spotsPerLigger(cfg.depth);
    const spotGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.01, 20);
    for (const x of rafterXs) {
      for (let k = 0; k < per; k++) {
        const z = z0 + (len * (k + 0.5)) / per;
        const y = glasTop(g, z) - LIGGER_H - 0.005;
        const spot = new THREE.Mesh(spotGeo, ledMat);
        spot.position.set(x, y, z);
        spot.name = "led";
        group.add(spot);
        ledPoints.push(new THREE.Vector3(x, y - 0.02, z));
      }
    }
  }

  return { group: mergeByMaterial(group), geometry: g, ledPoints };
}
