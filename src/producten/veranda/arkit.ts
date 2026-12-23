/**
 * De materialen van veranda, Cube en lamellendak voor AR: dezelfde MaterialKit als de viewer, met de
 * materialen vervangen door wat de AR-apps lezen (zie src/ar/materialen.ts). De bouwfuncties
 * (buildVeranda, buildCube, buildLamellendak) blijven zo ongewijzigd bruikbaar.
 */

import * as THREE from "three";
import { arCanvasUitPixels, arGlas, arLak } from "@/ar/materialen";
import { kleurHex, MaterialKit, SCREEN_FABRIC, weefsel, type AluKleur } from "./model";
import { COLORS, type VerandaConfig } from "./options";

export class ArVerandaKit extends MaterialKit {
  constructor() {
    super(1, true);
  }

  /** De echte RAL-kleur (de viewer dempt lichte kleuren voor zijn zon). */
  alu(kleur: AluKleur) {
    return this.get(`alu-${kleur}`, () => arLak(`aluminium-${kleur}`, kleurHex(kleur))) as unknown as THREE.MeshPhysicalMaterial;
  }

  /** Rails, voetplaten en naden: iets donkerder dan het profiel. */
  aluDark(kleur: AluKleur) {
    return this.get(`aludark-${kleur}`, () => arLak(`aluminium-donker-${kleur}`, kleurHex(kleur), { donkerder: kleur === "creme" || kleur === "wit" ? 0.82 : 0.7 })) as unknown as THREE.MeshPhysicalMaterial;
  }

  glass() {
    return this.get("glass", () => arGlas("helder")) as unknown as THREE.MeshPhysicalMaterial;
  }

  glassTinted() {
    return this.get("glass-tinted", () => arGlas("getint")) as unknown as THREE.MeshPhysicalMaterial;
  }

  glassOpal() {
    return this.get("glass-opal", () => arGlas("opaal")) as unknown as THREE.MeshPhysicalMaterial;
  }

  /** Kanaalplaat: de fijne kanalen als strepen, enkelzijdig (de platen zijn dozen). */
  poly(opal: boolean) {
    return this.get(opal ? "poly-opal" : "poly-clear", () => {
      const tex = this.canvasTexture(64, 8, (ctx, w, h) => {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = opal ? "rgba(0,0,0,0.07)" : "rgba(0,0,0,0.16)";
        for (let x = 0; x < w; x += 8) ctx.fillRect(x, 0, 1, h);
      });
      return new THREE.MeshStandardMaterial({
        name: opal ? "polycarbonaat-opaal" : "polycarbonaat-helder",
        color: opal ? "#fbfbf9" : "#dfecef",
        map: tex,
        roughness: opal ? 0.6 : 0.25,
        metalness: 0,
        transparent: true,
        opacity: opal ? 0.86 : 0.4,
      });
    });
  }

  /** Geïsoleerde panelen: de RAL-kleur met de liggende ribbels. */
  sandwich(kleur: VerandaConfig["color"]) {
    return this.get(`sandwich-${kleur}`, () => {
      const tex = this.canvasTexture(8, 128, (ctx, w, h) => {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "rgba(0,0,0,0.13)";
        for (let y = 0; y < h; y += 32) ctx.fillRect(0, y, w, 2);
      });
      return new THREE.MeshStandardMaterial({ name: `paneel-${kleur}`, color: COLORS.find((o) => o.id === kleur)!.hex, map: tex, roughness: 0.6, metalness: 0 });
    });
  }

  /** Doek van de zonwering op het dak: een vlak, dus dubbelzijdig (schoon.ts maakt er twee kanten van). */
  fabric() {
    return this.get("fabric", () => new THREE.MeshStandardMaterial({ name: "zonweringdoek", color: "#6d7174", roughness: 0.95, metalness: 0, side: THREE.DoubleSide }));
  }

  /**
   * Screendoek: het weefsel van de viewer, maar als canvastextuur (USDZExporter geeft een fout op een
   * DataTexture) en in de echte doekkleur. Een vlak, dus dubbelzijdig.
   */
  screenFabric(kleur: VerandaConfig["screenColor"]) {
    return this.get(`screen-${kleur}`, () => {
      const w = weefsel(256, 1);
      const tex = arCanvasUitPixels(w.map.image.data as ArrayLike<number>, 256);
      w.map.dispose();
      w.normal.dispose();
      this.textures.push(tex);
      // het weefsel is gemiddeld wat donkerder dan wit: daarom de iets lichtere doekkleur van de viewer
      return new THREE.MeshStandardMaterial({ name: `screendoek-${kleur}`, color: SCREEN_FABRIC[kleur], map: tex, roughness: 0.8, metalness: 0, side: THREE.DoubleSide });
    });
  }

  led() {
    return this.get("led", () => new THREE.MeshStandardMaterial({ name: "led", color: "#fff3d6", emissive: "#ffd9a0", emissiveIntensity: 0.6, roughness: 0.4 }));
  }
}
