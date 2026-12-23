/**
 * De AR-export, per product, in een echte browser.
 *
 * Per product de kleinste, de standaard- en de grootste maat, en een samenstelling met alles erop.
 * Voor elk geval:
 *   1. bouwen met `bouwVoorAR` (via het productregister, zoals de app het doet);
 *   2. GLB exporteren, teruglezen en controleren: buitenmaten binnen 2% van de gebouwde
 *      productgeometrie op ware grootte, het nulpunt, alleen onderdelen van het product, geen
 *      InstancedMesh, geen extensies die een AR-app kan missen;
 *   3. USDZ exporteren zonder fouten of waarschuwingen;
 *   4. van de standaardmaat en de volle samenstelling een beeld van voren en van achteren bewaren
 *      (uitvoer/ar), samen met de bestanden zelf (voor `npm run controle:usdz`).
 */

import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { naarGLB, naarUSDZ } from "@/ar/exporteer";
import type { SchoonModel } from "@/ar/schoon";
import { PRODUCTEN as ALLE, product, type EnigProduct } from "@/producten";
import { buildCube } from "@/producten/cube/model";
import { maakArKit as dakkapelKit } from "@/producten/dakkapel/ar";
import { huisGraden } from "@/producten/dakkapel/huis";
import { buildDakkapel, TOON_SCHAAL } from "@/producten/dakkapel/model";
import type { DakkapelConfig } from "@/producten/dakkapel/options";
import { buildLamellendak } from "@/producten/lamellendak/model";
import { maakArKit as rolluikKit } from "@/producten/rolluik/ar";
import type { RolluikStand } from "@/producten/rolluik/definitie";
import { bouwRolluik } from "@/producten/rolluik/model";
import { KLEUREN, type Raam } from "@/producten/rolluik/options";
import { ArVerandaKit } from "@/producten/veranda/arkit";
import type { VerandaStand } from "@/producten/veranda/definitie";
import { roofAt } from "@/producten/veranda/environment";
import { buildVeranda } from "@/producten/veranda/model";
import type { VerandaConfig } from "@/producten/veranda/options";
import { beeld, bewaar, glbJson, leesGLB, leesUSDZ, maten, uiterste } from "./hulp";

type Maat = { x: number; y: number; z: number };
const PRODUCTEN: readonly EnigProduct[] = ALLE;

/**
 * De gebouwde productgeometrie op ware grootte: wat de bouwfunctie uit de bron oplevert, vóór de
 * AR-bewerking. Bij de dakkapel is dat de getekende maat gedeeld door 1,2 (de viewer tekent hem groter).
 */
const REFERENTIE: Record<string, (config: never, stand: never) => Promise<Maat>> = {
  veranda: async (c: VerandaConfig, s: VerandaStand) => {
    const b = buildVeranda(c, new ArVerandaKit());
    for (const scherm of b.screens ?? []) scherm.set(s.schermenOp ? 0 : 1);
    return maten(b.group);
  },
  cube: async (c: never) => maten(buildCube(c, new ArVerandaKit()).group),
  lamellendak: async (c: never) => maten(buildLamellendak(c, new ArVerandaKit()).group),
  rolluik: async (c: Raam, s: RolluikStand) => {
    const delen = bouwRolluik(rolluikKit().kit, c, c.motor, KLEUREN.find((k) => k.id === c.kleur)!.hex);
    delen.zet(s.dicht);
    return maten(delen.groep);
  },
  dakkapel: async (c: DakkapelConfig) => {
    const { kit } = await dakkapelKit(c);
    const getekend = maten(buildDakkapel(c, kit, new THREE.MeshStandardMaterial(), roofAt(huisGraden(c))).group);
    return { x: getekend.x / TOON_SCHAAL, y: getekend.y / TOON_SCHAAL, z: getekend.z / TOON_SCHAAL };
  },
};

/** Zo mogen de onderdelen heten: alles wat hier niet op past hoort niet bij het product. */
const ONDERDELEN: Record<string, RegExp> = {
  veranda: /^(aluminium(-donker)?-(antraciet|zwart|creme)|glas-(helder|getint|opaal)|polycarbonaat-(helder|opaal)|paneel-(antraciet|zwart|creme)|zonweringdoek|screendoek-(antraciet|zwart|wit)|led)$/,
  cube: /^(aluminium(-donker)?-(antraciet|zwart)|glas-(helder|getint|opaal)|led)$/,
  lamellendak: /^(aluminium(-donker)?-(antraciet|zwart|wit)|glas-(helder|getint)|led)$/,
  rolluik: /^(kast-en-geleiders|lamellen|naden|rubber|zonnepaneel-rand|zonnecellen)$/,
  dakkapel: /^(bekleding-(keralit|trespa)|kader-(hout|zink)(-staand)?|plaatwerk|kozijn|daktrim|beglazingsrubber|zonwering-cassette|dakbedekking|loodvervanger|zonweringdoek|glas)$/,
};

/** Een samenstelling met alles erop, per product: zo komen alle materialen en onderdelen langs. */
const VOL: Record<string, { config: object; stand?: object }[]> = {
  veranda: [
    { config: { width: 700, depth: 400, color: "creme", roof: "polycarbonaat-opaal", gutter: "klassiek", leftSide: "glazen-schuifwanden", leftSpie: "glazen-spie", rightSide: "aluminium-zijwand", rightSpie: "aluminium-spie", front: "aluminium-openslaand", lighting: "warm-wit", sunshade: "ja" } },
    { config: { placement: "vrijstaand", color: "zwart", roof: "glas-opaal", leftSide: "geisoleerde-panelen", leftSpie: "polycarbonaat-helder", backSide: "aluminium-schuifpui", front: "glazen-schuifwanden", slidingGlass: "getint", screens: ["voor", "rechts"], screenColor: "wit" }, stand: { schermenOp: false } },
  ],
  cube: [{ config: { width: 800, depth: 450, color: "zwart", roof: "glas-getint", leftSide: "glas-helder", rightSide: "schuifpui", front: "glas-getint", lighting: "led" } }],
  lamellendak: [{ config: { plaatsing: "vrijstaand", color: "wit", width: 600, depth: 400, gebruik: "zon", leftSide: "glas-helder", rightSide: "glas-getint", back: "schuifpui", front: "glas-helder" } }],
  rolluik: [
    { config: { kleur: "wit", motor: "solar", breedte: 240, hoogte: 220 }, stand: { dicht: 1 } },
    { config: { kleur: "zwart" }, stand: { dicht: 0 } },
  ],
  dakkapel: [
    { config: { type: "kader", boeideel: "hout", color: "creme", frame: "wit", trim: "kraal", trimColor: "zwart", zonwering: "zipscreen", width: 5000, height: 1750, dak: "steil" } },
    { config: { type: "kader", boeideel: "zink", zonwering: "rolluik", trimColor: "blanco", dak: "flauw" } },
    { config: { material: "trespa", color: "wit", frame: "dennengroen" } },
  ],
};

interface Geval {
  naam: string;
  config: object;
  stand: object;
  beelden: boolean;
}

function gevallen(id: string): Geval[] {
  const p = product(id);
  return [
    { naam: "kleinste", config: uiterste(id, "klein"), stand: p.standaardStand, beelden: false },
    { naam: "standaard", config: p.standaard, stand: p.standaardStand, beelden: true },
    { naam: "grootste", config: uiterste(id, "groot"), stand: p.standaardStand, beelden: false },
    ...VOL[id].map((v, i) => ({ naam: `vol-${i + 1}`, config: p.applyChange(p.standaard, v.config), stand: { ...p.standaardStand, ...v.stand }, beelden: true })),
  ];
}

const binnen = (waarde: number, verwacht: number, marge = 0.02) => Math.abs(waarde - verwacht) <= Math.max(verwacht * marge, 0.002);

for (const p of PRODUCTEN) {
  describe(`AR-export: ${p.naam}`, () => {
    let waarschuw: ReturnType<typeof vi.spyOn>;
    let fout: ReturnType<typeof vi.spyOn>;
    beforeEach(() => {
      waarschuw = vi.spyOn(console, "warn");
      fout = vi.spyOn(console, "error");
    });
    afterEach(() => {
      waarschuw.mockRestore();
      fout.mockRestore();
    });

    for (const g of gevallen(p.id)) {
      it(`${g.naam}: GLB klopt (maat, nulpunt, alleen het product) en USDZ komt zonder waarschuwingen`, async () => {
        const model = (await p.ar.bouw(g.config as never, g.stand as never)) as SchoonModel;
        try {
          // ---- de schone groep: alleen wat de AR-apps lezen
          model.groep.traverse((o) => {
            expect((o as THREE.InstancedMesh).isInstancedMesh, `${o.name}: geen InstancedMesh`).toBeFalsy();
            const mesh = o as THREE.Mesh;
            if (!mesh.isMesh) return;
            const m = mesh.material as THREE.MeshStandardMaterial;
            expect(m.type, `${o.name}: gewoon MeshStandardMaterial`).toBe("MeshStandardMaterial");
            expect(m.side, `${o.name}: enkelzijdig (de achterkant is geometrie)`).toBe(THREE.FrontSide);
            expect(m.alphaMap, `${o.name}: geen alphaMap`).toBeNull();
            expect(m.normalMap, `${o.name}: geen normaalkaart`).toBeNull();
            if (m.map) {
              const canvas = m.map.image as HTMLCanvasElement;
              expect(canvas instanceof HTMLCanvasElement, `${o.name}: textuur is een canvas`).toBe(true);
              expect(Math.max(canvas.width, canvas.height)).toBeLessThanOrEqual(1024);
              expect([m.map.repeat.x, m.map.repeat.y, m.map.offset.x, m.map.offset.y, m.map.rotation], `${o.name}: herhaling zit in de UV's`).toEqual([1, 1, 0, 0, 0]);
            }
            expect(mesh.matrixWorld.equals(new THREE.Matrix4()), `${o.name}: geen eigen transformatie`).toBe(true);
          });

          // ---- GLB: exporteren en teruglezen
          const glb = await naarGLB(model.groep);
          expect(glb.byteLength).toBeLessThan(10 * 1024 * 1024);
          const json = glbJson(glb);
          expect(json.extensionsUsed ?? [], "geen extensies").toEqual([]);
          const scene = await leesGLB(glb);
          const namen: string[] = [];
          scene.traverse((o) => {
            expect((o as THREE.InstancedMesh).isInstancedMesh).toBeFalsy();
            if ((o as THREE.Mesh).isMesh) namen.push(o.name);
          });
          expect(namen.length).toBeGreaterThan(0);
          // geen onderdelen uit de omgeving: elke mesh is een bekend onderdeel van dit product
          for (const naam of namen) expect(naam, `onderdeel "${naam}" hoort bij ${p.naam}`).toMatch(ONDERDELEN[p.id]);

          // buitenmaten binnen 2% van de gebouwde productgeometrie op ware grootte
          const ref = await REFERENTIE[p.id](g.config as never, g.stand as never);
          const uit = maten(scene);
          for (const as of ["x", "y", "z"] as const) {
            expect(binnen(uit[as], ref[as]), `${as}: export ${uit[as].toFixed(4)} m, product ${ref[as].toFixed(4)} m`).toBe(true);
          }
          // en ten opzichte van de samenstelling zelf: het rolluik is precies zo breed en hoog als gekozen
          if (p.id === "rolluik") {
            const r = g.config as Raam;
            expect(binnen(uit.x, r.breedte / 100)).toBe(true);
            // de hoogte: de geleiders lopen 12 mm door tot op de waterslag en de zijkap steekt 2 mm boven de kast uit
            expect(Math.abs(uit.y - r.hoogte / 100)).toBeLessThanOrEqual(0.015);
          } else if (p.id === "dakkapel") {
            const d = g.config as DakkapelConfig;
            // breedte: de buitenmaat van de wangen, plus hooguit het overstek en de daktrim (niet 20% meer)
            expect(uit.x).toBeGreaterThanOrEqual(d.width / 1000 - 0.001);
            expect(uit.x).toBeLessThan(d.width / 1000 + 0.45);
          } else {
            const v = g.config as { width: number; depth: number };
            expect(uit.x).toBeGreaterThanOrEqual(v.width / 100 - 0.001);
            expect(uit.x).toBeLessThan(v.width / 100 + 0.3);
            expect(uit.z).toBeGreaterThanOrEqual(v.depth / 100 - 0.001);
            expect(uit.z).toBeLessThan(v.depth / 100 + 0.3);
          }

          // nulpunt: midden onder; tegen de muur ligt de achterkant op z = 0
          const eps = 0.002;
          expect(Math.abs(uit.doos.min.y), "onderkant op y = 0").toBeLessThan(eps);
          expect(Math.abs(uit.doos.min.x + uit.doos.max.x) / 2, "midden op x = 0").toBeLessThan(eps);
          if (p.ar.plaatsing === "muur") expect(Math.abs(uit.doos.min.z), "achterkant op z = 0").toBeLessThan(eps);
          else expect(Math.abs(uit.doos.min.z + uit.doos.max.z) / 2, "midden op z = 0").toBeLessThan(eps);

          // ---- USDZ
          const usdz = await naarUSDZ(model.groep, p.ar.plaatsing);
          const kop = new Uint8Array(usdz, 0, 4);
          expect([kop[0], kop[1]], "een zip").toEqual([0x50, 0x4b]);
          const tekst = new TextDecoder("latin1").decode(usdz);
          expect(tekst).toContain("model.usda");
          expect(tekst).toContain("metersPerUnit = 1");
          expect(tekst).toContain('upAxis = "Y"');
          expect(tekst).toContain(`preliminary:planeAnchoring:alignment = "${p.ar.plaatsing === "muur" ? "vertical" : "horizontal"}"`);
          expect(usdz.byteLength).toBeLessThan(10 * 1024 * 1024);
          // teruglezen: dezelfde maat en hetzelfde nulpunt als de GLB, en evenveel onderdelen
          const usd = leesUSDZ(usdz);
          const usdMaat = maten(usd);
          if (p.ar.plaatsing === "muur") {
            /*
             * Op een muur legt AR Quick Look +y langs de normaal (de kamer in) en −z langs de muur omhoog.
             * De USDZ is daarom een kwartslag gedraaid ten opzichte van de GLB: de diepte staat langs y,
             * de hoogte langs z, de achterkant ligt op y = 0 en het midden van de hoogte op het ankerpunt.
             */
            expect(binnen(usdMaat.x, uit.x), "USDZ breedte langs x").toBe(true);
            expect(binnen(usdMaat.y, uit.z), `USDZ diepte langs y: ${usdMaat.y.toFixed(4)} m, GLB z ${uit.z.toFixed(4)} m`).toBe(true);
            expect(binnen(usdMaat.z, uit.y), `USDZ hoogte langs z: ${usdMaat.z.toFixed(4)} m, GLB y ${uit.y.toFixed(4)} m`).toBe(true);
            expect(Math.abs(usdMaat.doos.min.y), "USDZ: achterkant op het vlak van de muur (y = 0)").toBeLessThan(eps);
            expect(Math.abs(usdMaat.doos.min.z + usdMaat.doos.max.z) / 2, "USDZ: midden van de hoogte op het ankerpunt").toBeLessThan(eps);
            expect(Math.abs(usdMaat.doos.min.x + usdMaat.doos.max.x) / 2, "USDZ: midden op x = 0").toBeLessThan(eps);
            // de goede kant op: de kast (het deel dat het verst van de muur steekt) zit boven, dus aan de kant van −z,
            // en steekt de kamer in (+y). Andersom zou het rolluik ondersteboven of met de rug naar de kamer hangen.
            const punt = new THREE.Vector3();
            let ver = 0, boven = 0;
            usd.traverse((o) => {
              const mesh = o as THREE.Mesh;
              if (!mesh.isMesh) return;
              const pos = mesh.geometry.attributes.position;
              for (let i = 0; i < pos.count; i++) {
                punt.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
                if (punt.y > usdMaat.doos.max.y * 0.6) {
                  ver++;
                  if (punt.z < 0) boven++;
                }
              }
            });
            expect(ver, "er steekt iets de kamer in").toBeGreaterThan(0);
            expect(boven, "de kast zit boven (−z) en steekt de kamer in (+y)").toBe(ver);
            // en de GLB voor Scene Viewer blijft rechtop: de kast boven langs +y, de kamer in langs +z
            let glbVer = 0, glbBoven = 0;
            scene.traverse((o) => {
              const mesh = o as THREE.Mesh;
              if (!mesh.isMesh) return;
              const pos = mesh.geometry.attributes.position;
              for (let i = 0; i < pos.count; i++) {
                punt.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
                if (punt.z > uit.doos.max.z * 0.6) {
                  glbVer++;
                  if (punt.y > uit.y / 2) glbBoven++;
                }
              }
            });
            expect(glbBoven, "GLB: de kast zit boven (+y)").toBe(glbVer);
          } else {
            for (const as of ["x", "y", "z"] as const) {
              expect(binnen(usdMaat[as], uit[as]), `USDZ ${as}: ${usdMaat[as].toFixed(4)} m, GLB ${uit[as].toFixed(4)} m`).toBe(true);
            }
            expect(Math.abs(usdMaat.doos.min.y), "USDZ: onderkant op y = 0").toBeLessThan(eps);
          }
          let usdMeshes = 0;
          usd.traverse((o) => {
            if ((o as THREE.Mesh).isMesh) usdMeshes++;
          });
          expect(usdMeshes, "USDZ: elk onderdeel van de GLB zit er ook in").toBe(namen.length);

          expect(waarschuw.mock.calls, "geen waarschuwingen").toEqual([]);
          expect(fout.mock.calls, "geen fouten").toEqual([]);

          // ---- bewaren om na te kijken
          await bewaar(`${p.id}-${g.naam}.glb`, glb);
          await bewaar(`${p.id}-${g.naam}.usdz`, usdz);
          if (g.beelden) {
            await bewaar(`${p.id}-${g.naam}-voor.png`, await beeld(scene, "voor"));
            await bewaar(`${p.id}-${g.naam}-achter.png`, await beeld(scene, "achter"));
            await bewaar(`${p.id}-${g.naam}-usdz.png`, await beeld(usd, "voor"));
          }
          console.info(`${p.id} ${g.naam}: ${uit.x.toFixed(2)} × ${uit.y.toFixed(2)} × ${uit.z.toFixed(2)} m, ${model.driehoeken} driehoeken, GLB ${(glb.byteLength / 1024).toFixed(0)} kB, USDZ ${(usdz.byteLength / 1024).toFixed(0)} kB`);
        } finally {
          model.opruimen();
        }
      });
    }
  });
}
