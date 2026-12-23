import * as THREE from "three";
import { arBeeld, arGlas, arLak } from "@/ar/materialen";
import { maakSchoon, type SchoonModel } from "@/ar/schoon";
import { roofAt } from "@/producten/veranda/environment";
import { disposeGroup } from "@/producten/veranda/model";
import { huisGraden } from "./huis";
import { buildDakkapel, type DakkapelBouwKit } from "./model";
import { COLORS, TRIM_COLORS, type DakkapelConfig, type RalId } from "./options";

const hex = (id: RalId) => COLORS.find((c) => c.id === id)!.hex;
const MAP = "/textures/dakkapel";

/**
 * De materialen van de dakkapel voor AR. De bekleding houdt haar tekening (de rabatdelen van Keralit,
 * de naden van Trespa, de nerf van hout): de kleurtextuur van de viewer op 512 px, gekleurd met de
 * echte RAL-kleur. Normaal- en ruwheidskaarten gaan niet mee (klein bestand, leest elke AR-app).
 */
export async function maakArKit(cfg: DakkapelConfig) {
  const mat = new Map<string, THREE.Material>();
  const texturen = new Map<string, THREE.Texture>();
  const een = <T extends THREE.Material>(sleutel: string, maak: () => T) => {
    if (!mat.has(sleutel)) mat.set(sleutel, maak());
    return mat.get(sleutel) as T;
  };
  // alleen wat deze samenstelling gebruikt
  const nodig = new Set<string>([cfg.type === "traditioneel" ? cfg.material : "trespa"]);
  if (cfg.type === "kader" && cfg.boeideel !== "trespa") nodig.add(cfg.boeideel === "hout" ? "hout" : "zink");
  await Promise.all([...nodig].map(async (naam) => texturen.set(naam, await arBeeld(`${MAP}/${naam}-kleur.webp`, 512))));
  /** Dezelfde textuur een kwartslag gedraaid, voor de staande delen van het kader (schoon.ts bakt dat in de UV's). */
  const staand = (naam: string) => {
    if (!texturen.has(`${naam}:staand`)) {
      const t = texturen.get(naam)!.clone();
      t.rotation = Math.PI / 2;
      t.needsUpdate = true;
      texturen.set(`${naam}:staand`, t);
    }
    return texturen.get(`${naam}:staand`)!;
  };

  const kit = {
    cladding: (materiaal: DakkapelConfig["material"], kleur: RalId) =>
      een(`clad:${materiaal}:${kleur}`, () => new THREE.MeshStandardMaterial({ name: `bekleding-${materiaal}`, color: hex(kleur), map: texturen.get(materiaal), roughness: 0.5, metalness: 0 })),
    boeideel: (soort: DakkapelConfig["boeideel"], kleur: RalId, staat = false) => {
      if (soort === "trespa") return kit.cladding("trespa", kleur);
      return een(`boei:${soort}:${staat}`, () =>
        new THREE.MeshStandardMaterial({ name: `kader-${soort}${staat ? "-staand" : ""}`, map: staat ? staand(soort) : texturen.get(soort), roughness: soort === "hout" ? 0.65 : 0.5, metalness: soort === "zink" ? 0.5 : 0 }),
      );
    },
    smooth: (kleur: RalId) => een(`smooth:${kleur}`, () => arLak("plaatwerk", hex(kleur), { ruwheid: 0.45 })),
    frame: (kleur: RalId) => een(`frame:${kleur}`, () => arLak("kozijn", hex(kleur), { ruwheid: 0.45 })),
    trim: (id: DakkapelConfig["trimColor"]) =>
      een(`trim:${id}`, () => {
        const m = arLak("daktrim", TRIM_COLORS.find((o) => o.id === id)!.hex, id === "blanco" ? { ruwheid: 0.3, metaal: 0.85 } : { ruwheid: 0.4 });
        // de trim is een open getrokken profiel: van binnen en van buiten te zien
        m.side = THREE.DoubleSide;
        return m;
      }),
    beglazing: () => een("beglazing", () => new THREE.MeshStandardMaterial({ name: "beglazingsrubber", color: "#121314", roughness: 0.62 })),
    dark: () => een("dark", () => new THREE.MeshStandardMaterial({ name: "zonwering-cassette", color: "#2b2e31", roughness: 0.6 })),
    epdm: () => een("epdm", () => new THREE.MeshStandardMaterial({ name: "dakbedekking", color: "#28282a", roughness: 0.85 })),
    lead: () => een("lead", () => new THREE.MeshStandardMaterial({ name: "loodvervanger", color: "#32363a", roughness: 0.6 })),
    screen: () => een("screen", () => new THREE.MeshStandardMaterial({ name: "zonweringdoek", color: "#34383c", roughness: 0.95, transparent: true, opacity: 0.88 })),
  };
  const opruimen = () => {
    mat.forEach((m) => m.dispose());
    texturen.forEach((t) => t.dispose());
  };
  return { kit: kit as unknown as DakkapelBouwKit, opruimen };
}

/**
 * De dakkapel voor AR: alleen `buildDakkapel`, zonder huis en dak. Twee dingen anders dan in de viewer:
 *
 *   - schaal 1: de viewer tekent de dakkapel 1,2 keer zo groot (SHOW_SCALE), in AR is hij op ware grootte;
 *   - eigen glas: het glas van de viewer laat een nagemaakte zolderkamer zien (shader), dat valt in AR weg.
 *
 * De wangen houden de schuinte van het dak (de gekozen of standaard dakhelling); in AR staat de
 * dakkapel op de vloer, met het nulpunt midden onder.
 */
export async function bouwVoorAR(config: DakkapelConfig): Promise<SchoonModel> {
  const { kit, opruimen } = await maakArKit(config);
  const glas = arGlas("helder", "glas");
  const gebouwd = buildDakkapel(config, kit, glas, roofAt(huisGraden(config)), 1);
  try {
    return maakSchoon(gebouwd.group, { naam: "dakkapel", plaatsing: "vloer" });
  } finally {
    disposeGroup(gebouwd.group);
    glas.dispose();
    opruimen();
  }
}
