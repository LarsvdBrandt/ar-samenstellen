import * as THREE from "three";
import { arLak } from "@/ar/materialen";
import { maakSchoon, type SchoonModel } from "@/ar/schoon";
import type { RolluikStand } from "./definitie";
import { cellenTextuur } from "./kit";
import { bouwRolluik, lamelGeometrie, type RolluikBouwKit } from "./model";
import { KLEUREN, type Raam } from "./options";

/**
 * De materialen van het rolluik voor AR: de echte RAL-kleur, zonder de laktextuur van de viewer.
 * De haaknaad tussen de lamellen is hier dicht (de viewer ponst er gaatjes in met een alphaMap, en
 * die neemt GLTFExporter niet mee): een donkere streep, zoals je hem van een afstand ziet.
 */
export function maakArKit() {
  const mat = new Map<string, THREE.Material>();
  const texturen: THREE.Texture[] = [];
  const een = <T extends THREE.Material>(sleutel: string, maak: () => T) => {
    if (!mat.has(sleutel)) mat.set(sleutel, maak());
    return mat.get(sleutel) as T;
  };
  const lamel = lamelGeometrie();
  const naadVlak = new THREE.PlaneGeometry(1, 1);
  const kit = {
    lamel,
    naadVlak,
    naadSchaduw: new THREE.MeshDepthMaterial(),
    rubber: new THREE.MeshStandardMaterial({ name: "rubber", color: "#151617", roughness: 0.85 }),
    paneelRand: new THREE.MeshStandardMaterial({ name: "zonnepaneel-rand", color: "#9aa0a6", roughness: 0.35, metalness: 0.85 }),
    lak: (hex: string, isLamel = false) => een(`lak:${hex}:${isLamel}`, () => arLak(isLamel ? "lamellen" : "kast-en-geleiders", hex, { ruwheid: isLamel ? 0.42 : 0.5 })),
    naad: (hex: string) => een(`naad:${hex}`, () => new THREE.MeshStandardMaterial({ name: "naden", color: new THREE.Color(hex).multiplyScalar(0.55), roughness: 0.7, side: THREE.DoubleSide })),
    cellen: (w: number, h: number) =>
      een("cellen", () => {
        const t = cellenTextuur(w, h);
        texturen.push(t);
        return new THREE.MeshStandardMaterial({ name: "zonnecellen", map: t, roughness: 0.2, metalness: 0 });
      }),
  };
  const opruimen = () => {
    lamel.dispose();
    naadVlak.dispose();
    kit.naadSchaduw.dispose();
    kit.rubber.dispose();
    kit.paneelRand.dispose();
    mat.forEach((m) => m.dispose());
    texturen.forEach((t) => t.dispose());
  };
  return { kit: kit as unknown as RolluikBouwKit, opruimen };
}

/**
 * Het rolluik voor AR: alleen `bouwRolluik` (kast, geleiders, pantser, onderlat, eventueel het
 * zonnepaneel), dus zonder kozijn, glas, gevel, kamer en tuin. Het pantser staat in de stand die de
 * klant ziet. In de viewer hangt het op raamhoogte; hier komt het nulpunt midden onder, met de
 * achterkant (het vlak van de gevel) op z = 0, zodat het in AR tegen een muur hangt.
 */
export async function bouwVoorAR(config: Raam, stand: RolluikStand): Promise<SchoonModel> {
  const { kit, opruimen } = maakArKit();
  const delen = bouwRolluik(kit, config, config.motor, KLEUREN.find((k) => k.id === config.kleur)!.hex);
  delen.zet(stand.dicht);
  try {
    // de lamellen en naden zijn een InstancedMesh: maakSchoon schrijft ze uit tot gewone geometrie
    return maakSchoon(delen.groep, { naam: "rolluik", plaatsing: "muur" });
  } finally {
    delen.groep.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh && mesh.geometry !== kit.lamel && mesh.geometry !== kit.naadVlak) mesh.geometry.dispose();
    });
    opruimen();
  }
}
