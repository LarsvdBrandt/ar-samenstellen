/**
 * Materialen en texturen van de rolluik-viewer.
 *
 * De echte texturen (poedercoat, zwart gevelhout, natuursteen, eikenhout) zijn dezelfde vooraf
 * gemaakte WebP's als bij de dakkapel (public/textures/dakkapel). Wat daar niet bij zit (stuc,
 * pleister, bouclé, travertin, de haag, de zonnecellen, het schilderij) rekenen we zelf uit; de zware
 * (stuc t/m haag en het gras) in Web Workers, zie texturen.ts.
 */

import * as THREE from "three";
import { laadOfMaak, pbr, type PbrMaps } from "@/producten/dakkapel/pbr";
import type { Pixels } from "./texturen";
import { neemTexturen } from "./texturenVooraf";
import { lamelGeometrie } from "./model";
import { KIT_SETS } from "./vooraf";

/**
 * Verfkleur onder de echte lucht (zoals bij de veranda): lichte kleuren boven een knik zacht
 * gedempt, anders vallen ze in de zon in de afkapzone van de tone mapping. Donkere kleuren blijven.
 */
export function verf(hexKleur: string, knik = 0.42) {
  const c = new THREE.Color(hexKleur);
  const l = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  if (l > knik) c.multiplyScalar((knik + (l - knik) * 0.45) / l);
  return c;
}

/** Vlakke reserve als een WebP niet laadt (dan klopt alleen het reliëf niet). */
const vlak = () => pbr(8, 1, () => {});

/** Eén textuur uit pixels, met dezelfde instellingen als `pbr()` (dakkapel/pbr.ts) ze geeft. */
function naarTextuur(data: Uint8ClampedArray<ArrayBuffer>, size: number, kleur: boolean, anisotropy: number) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  c.getContext("2d")!.putImageData(new ImageData(data, size, size), 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = kleur ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = anisotropy;
  return t;
}

/** Kleur-, normaal- en ORM-textuur uit `pixels()` (texturen.ts): hetzelfde als `pbr()` zou geven. */
function naarMaps(px: Pixels, anisotropy: number): PbrMaps {
  const map = naarTextuur(px.map, px.size, true, anisotropy);
  const normalMap = naarTextuur(px.nor, px.size, false, anisotropy);
  const orm = naarTextuur(px.orm, px.size, false, anisotropy);
  return { map, normalMap, orm, textures: [map, normalMap, orm] };
}

/** Zonnecellen: monokristallijn zwart met fijne vingers en een busbar per cel. */
export function cellenTextuur(w: number, h: number) {
  const px = 512;
  const c = document.createElement("canvas");
  c.width = px;
  c.height = Math.max(64, Math.round((px * h) / w));
  const x = c.getContext("2d")!;
  x.fillStyle = "#0b0f18";
  x.fillRect(0, 0, c.width, c.height);
  const kol = Math.max(3, Math.round(w / 0.05)), rij = Math.max(1, Math.round(h / 0.05));
  const cw = c.width / kol, ch = c.height / rij;
  for (let i = 0; i < kol; i++)
    for (let j = 0; j < rij; j++) {
      const g = x.createLinearGradient(i * cw, j * ch, (i + 1) * cw, (j + 1) * ch);
      g.addColorStop(0, "#1b2333");
      g.addColorStop(1, "#121826");
      x.fillStyle = g;
      x.fillRect(i * cw + 1.5, j * ch + 1.5, cw - 3, ch - 3);
      x.strokeStyle = "rgba(160,170,190,0.18)";
      x.lineWidth = 0.6;
      for (let k = 1; k < 8; k++) {
        x.beginPath();
        x.moveTo(i * cw + 2, j * ch + (k * ch) / 8);
        x.lineTo((i + 1) * cw - 2, j * ch + (k * ch) / 8);
        x.stroke();
      }
      x.strokeStyle = "rgba(200,205,215,0.45)";
      x.lineWidth = 1.2;
      x.beginPath();
      x.moveTo(i * cw + cw / 2, j * ch + 2);
      x.lineTo(i * cw + cw / 2, (j + 1) * ch - 2);
      x.stroke();
    }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Een rustig abstract schilderij (warme aardetinten), voor boven de bank. */
function schilderijTextuur() {
  const c = document.createElement("canvas");
  c.width = 768;
  c.height = 576;
  const x = c.getContext("2d")!;
  x.fillStyle = "#e7dccb";
  x.fillRect(0, 0, c.width, c.height);
  const r = (() => {
    let s = 7;
    return () => ((s = (s * 16807) % 2147483647) / 2147483647);
  })();
  const vorm = (kleur: string, cx: number, cy: number, rx: number, ry: number, rot: number) => {
    x.save();
    x.translate(cx, cy);
    x.rotate(rot);
    x.fillStyle = kleur;
    x.beginPath();
    x.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    x.fill();
    x.restore();
  };
  vorm("#b5653e", 300, 330, 210, 170, 0.2);
  vorm("#2f2a26", 520, 250, 120, 150, -0.4);
  vorm("#c9a77c", 430, 420, 170, 90, 0.1);
  x.globalAlpha = 0.85;
  vorm("#8a8f7a", 220, 180, 90, 90, 0);
  x.globalAlpha = 1;
  // doekstructuur
  const img = x.getImageData(0, 0, c.width, c.height);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (r() - 0.5) * 14;
    img.data[i] += n;
    img.data[i + 1] += n;
    img.data[i + 2] += n;
  }
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * Helder dubbel glas: de spiegeling telt volledig mee (Fresnel), alleen de lichte tint met de dekking
 * (premultiplied alpha), zoals bij de veranda. Zonder diepte: de AO ziet de kamer erachter.
 */
function echtGlas() {
  const mat = new THREE.MeshPhysicalMaterial({
    color: "#c4cacb",
    metalness: 0,
    roughness: 0.02,
    ior: 1.52,
    transparent: true,
    premultipliedAlpha: true,
    // weinig eigen kleur: 's avonds lichten de lampen de ruit anders op tot een gele waas
    opacity: 0.025,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <opaque_fragment>", "gl_FragColor = vec4( totalDiffuse * diffuseColor.a + totalSpecular * 0.3, diffuseColor.a );")
      .replace("#include <premultiplied_alpha_fragment>", "");
  };
  mat.customProgramCacheKey = () => "og-rolluik-glas";
  return mat;
}

export class RolluikKit {
  private cache = new Map<string, THREE.Material>();
  private sets = new Map<string, PbrMaps>();
  private eigen: THREE.Texture[] = [];
  /** Materialen binnen: hun omgevingslicht volgt hoeveel daglicht er door het raam komt. */
  readonly binnen: THREE.MeshStandardMaterial[] = [];
  readonly lamel = lamelGeometrie();
  readonly glas = echtGlas();
  /** Eén haaknaad (1 × 1, geschaald per naad). */
  readonly naadVlak = new THREE.PlaneGeometry(1, 1);
  /** Schaduw van de haaknaad zonder de gaatjes (zie `SPLEET` in model.ts). */
  readonly naadSchaduw = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  /** Geponste spleetjes: wit = metaal, zwart = gat (één periode per tegel). */
  private spleetjes = (() => {
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 4;
    const x = c.getContext("2d")!;
    x.fillStyle = "#fff";
    x.fillRect(0, 0, 64, 4);
    x.fillStyle = "#000";
    x.fillRect(8, 0, 30, 4);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping;
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.LinearFilter;
    t.generateMipmaps = false;
    return t;
  })();
  readonly rubber = new THREE.MeshStandardMaterial({ color: "#151617", roughness: 0.85 });
  readonly kozijn = new THREE.MeshPhysicalMaterial({ color: "#2e3235", roughness: 0.48, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.25 });
  readonly paneelRand = new THREE.MeshStandardMaterial({ color: "#9aa0a6", roughness: 0.35, metalness: 0.85 });
  stuc!: THREE.MeshStandardMaterial;
  pleister!: THREE.MeshStandardMaterial;
  gevelhout!: THREE.MeshStandardMaterial;
  vensterbank!: THREE.MeshStandardMaterial;
  /** Het gazon (zie decor.ts, dat het ook opruimt). */
  gras!: PbrMaps;
  klaar = false;

  constructor(private anisotropy: number) {}

  async laad() {
    const a = this.anisotropy;
    // de eigen texturen: in workers uitgerekend, begonnen zodra de pagina er stond (texturenVooraf.ts)
    const eigen = neemTexturen();
    const [lak, gevelhout, terras, hout, schors] = await Promise.all(KIT_SETS.map((n) => laadOfMaak(n, vlak, a)));
    this.sets.set("schors", schors);
    this.sets.set("lak", lak);
    this.sets.set("gevelhout", gevelhout);
    this.sets.set("terras", terras);
    this.sets.set("hout", hout);
    const px = await eigen;
    for (const naam of ["stuc", "kalk", "boucle", "travertin", "haag"] as const) this.sets.set(naam, naarMaps(px.get(naam)!, a));
    // het gras hoort bij de omgeving: decor.ts ruimt het zelf op
    this.gras = naarMaps(px.get("gras")!, a);
    const stuc = this.sets.get("stuc")!;
    this.stuc = this.pbrMat(stuc, { color: verf("#e8e4dc", 0.5) });
    // binnen: warme kalkverf (greige), zoals in een villa
    this.pleister = this.binnenMat(this.pbrMat(this.sets.get("kalk")!, { color: new THREE.Color("#dcc3a6"), normaal: 0.5 }));
    this.gevelhout = this.pbrMat(gevelhout, {});
    this.vensterbank = this.binnenMat(this.pbrMat(this.sets.get("travertin")!, { color: new THREE.Color("#d8d2c8"), normaal: 0.5 }));
    this.klaar = true;
  }

  set(naam: string) {
    return this.sets.get(naam)!;
  }

  pbrMat(set: PbrMaps, { normaal = 1, ...rest }: THREE.MeshStandardMaterialParameters & { normaal?: number }) {
    return new THREE.MeshStandardMaterial({
      map: set.map,
      normalMap: set.normalMap,
      normalScale: new THREE.Vector2(normaal, normaal),
      aoMap: set.orm,
      roughnessMap: set.orm,
      roughness: 1,
      metalness: 0,
      ...rest,
    });
  }

  /** Markeert een materiaal als binnen (zie `binnen`). */
  binnenMat<T extends THREE.MeshStandardMaterial>(m: T): T {
    this.binnen.push(m);
    return m;
  }

  /**
   * Gepoedercoat aluminium in de kleur van het rolluik: de lak-textuur (sinaasappelhuid) met een
   * satijnen glanslaag. `lamel`: de lamellen glanzen iets meer (gewalst, dun gelakt).
   */
  lak(hexKleur: string, lamel = false) {
    const key = `lak:${hexKleur}:${lamel}`;
    let m = this.cache.get(key) as THREE.MeshPhysicalMaterial | undefined;
    if (!m) {
      const s = this.set("lak");
      m = new THREE.MeshPhysicalMaterial({
        color: verf(hexKleur),
        map: s.map,
        normalMap: s.normalMap,
        normalScale: new THREE.Vector2(1, 1),
        roughnessMap: s.orm,
        roughness: lamel ? 0.85 : 1,
        metalness: 0,
        clearcoat: lamel ? 0.45 : 0.3,
        clearcoatRoughness: lamel ? 0.22 : 0.28,
      });
      this.cache.set(key, m);
    }
    return m;
  }

  /** De haaknaad in de kleur van het rolluik, met de geponste spleetjes. */
  naad(hexKleur: string) {
    const key = `naad:${hexKleur}`;
    let m = this.cache.get(key) as THREE.MeshStandardMaterial | undefined;
    if (!m) {
      const t = this.spleetjes.clone();
      this.eigen.push(t);
      m = new THREE.MeshStandardMaterial({ color: verf(hexKleur).multiplyScalar(0.55), roughness: 0.7, alphaMap: t, alphaTest: 0.5, side: THREE.DoubleSide });
      this.cache.set(key, m);
    }
    return m;
  }

  cellen(w: number, h: number) {
    const key = `cellen:${w.toFixed(3)}:${h.toFixed(3)}`;
    let m = this.cache.get(key);
    if (!m) {
      const t = cellenTextuur(w, h);
      this.eigen.push(t);
      m = new THREE.MeshPhysicalMaterial({ map: t, roughness: 0.18, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05 });
      this.cache.set(key, m);
    }
    return m;
  }

  schilderij() {
    const t = schilderijTextuur();
    this.eigen.push(t);
    return this.binnenMat(new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }));
  }

  /**
   * Wereld-UV's (1 UV = `tegel` meter), zodat de textuur over aangrenzende blokken doorloopt:
   * per vlak geprojecteerd op het vlak waar zijn normaal het meest langs staat.
   */
  wereldUV(g: THREE.BufferGeometry, tegel: number, verschuif = 0) {
    const p = g.attributes.position, n = g.attributes.normal;
    const uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
      let u: number, v: number;
      if (ax >= ay && ax >= az) [u, v] = [p.getZ(i), p.getY(i)];
      else if (ay >= az) [u, v] = [p.getX(i), p.getZ(i)];
      else [u, v] = [p.getX(i), p.getY(i)];
      uv[i * 2] = u / tegel + verschuif;
      uv[i * 2 + 1] = v / tegel;
    }
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    return g;
  }

  dispose() {
    for (const m of this.cache.values()) m.dispose();
    for (const s of this.sets.values()) s.textures.forEach((t) => t.dispose());
    this.eigen.forEach((t) => t.dispose());
    for (const m of [this.glas, this.rubber, this.kozijn, this.paneelRand, this.stuc, this.pleister, this.gevelhout, this.vensterbank]) m?.dispose();
    this.binnen.forEach((m) => m.dispose());
    this.lamel.dispose();
    this.naadVlak.dispose();
    this.spleetjes.dispose();
    this.naadSchaduw.dispose();
  }
}

