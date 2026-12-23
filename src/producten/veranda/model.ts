import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { rondeDoos } from "@/producten/dakkapel/rondeDoos";
import { COLORS, type RoofId, type ScreenId, type SideId, type SpieId, type VerandaConfig } from "./options";
import { screenSpan, screenSplit } from "./screens";

/**
 * Procedural veranda model (meters, y up).
 *
 * Axes: x = width (left → right seen from the garden), z = depth (0 = house wall, +z = garden),
 * the model is centred on x = 0. Profile sizes are the ALUFILE catalogue values:
 *   2006 post 150 × 149 · 2001 gutter 183.7 × 131.2 · 2002/2003/2015 gutter covers (h 179)
 *   2007 rafter 60 × 125.6 · 2008 side rafter 60.3 × 155.1 · 2009 cover cap 56.5 · 2004 wall profile 46.5 × 174.7
 */

export const MM = 0.001;
export const P = {
  post: 150 * MM,
  postDepth: 149 * MM,
  gutterDepth: 183.7 * MM,
  gutterHeight: 131.2 * MM,
  coverHeight: 179 * MM,
  rafterW: 60 * MM,
  rafterH: 125.6 * MM,
  sideRafterW: 60.3 * MM,
  sideRafterH: 155.1 * MM,
  capW: 56.5 * MM,
  wallProfileD: 46.5 * MM,
  wallProfileH: 174.7 * MM,
};

/** Clear height under the gutter and the roof pitch. */
export const FRONT_CLEAR_HEIGHT = 2.3;
export const ROOF_PITCH_DEG = 8;
/** A free-standing veranda stands this far from the house façade, in the garden (as at OG Veranda). */
export const FREE_GAP = 2.5;
/** Back beam of a free-standing veranda (on its own back posts), in m. */
const BACK_BEAM_H = 0.2;
/** Max distance between posts and max roof panel width. */
const MAX_POST_SPAN = 4.0;
const MAX_PANEL_W = 1.0;
/** An aluminium schuifpui at the front is one unit up to 6.30 m wide: no middle post up to that width. */
const MAX_SCHUIFPUI_SPAN = 6.3;

export interface Geometry {
  W: number;
  D: number;
  /** y of the gutter underside (= clear height at the front). */
  hf: number;
  /** y of the gutter top. */
  gutterTop: number;
  /** y of the rafter underside at the gutter (= top of the side walls). */
  wallTop: number;
  /** z of the gutter front face. */
  gutterFront: number;
  /** z where the rafters end (resting on the gutter). */
  rafterEndZ: number;
  /** z of the front post centre line. */
  postZ: number;
  /** x of the outer post centre lines (±). */
  postX: number;
  postXs: number[];
  rafterXs: number[];
  /** Top of the rafters along z. */
  roofTop: (z: number) => number;
  /** y at the wall connection (top of the roof at z = 0). */
  backHeight: number;
  /** World z of the back of the veranda: 0 against the house, FREE_GAP when free-standing. All z above are local (add z0). */
  z0: number;
  /** Free-standing: own posts and a beam at the back instead of the house wall. */
  free: boolean;
}

export function computeGeometry(cfg: Pick<VerandaConfig, "width" | "depth"> & Partial<Pick<VerandaConfig, "front" | "placement">>): Geometry {
  const free = cfg.placement === "vrijstaand";
  const W = cfg.width / 100;
  const D = cfg.depth / 100;
  const hf = FRONT_CLEAR_HEIGHT;
  const gutterTop = hf + P.gutterHeight;
  const gutterFront = D;
  const rafterEndZ = D - P.gutterDepth * 0.55;
  const slope = Math.tan((ROOF_PITCH_DEG * Math.PI) / 180);
  // Rafters end inside the gutter, their top level with the cover top: the cover hides the rafter
  // ends, so the roof closes onto the gutter (no gap with rafter ends showing above it).
  const frontTop = hf + COVER_TOP * MM;
  const wallTop = frontTop - P.rafterH;
  const roofTop = (z: number) => frontTop + (rafterEndZ - z) * slope;
  // post front flush with the gutter front: the gutter rests on the post, no step at the corner
  const postZ = D - P.postDepth / 2;
  const postX = W / 2 - P.post / 2;
  const maxSpan = cfg.front === "aluminium-schuifpui" ? MAX_SCHUIFPUI_SPAN : MAX_POST_SPAN;
  // tolerance: exactly 630 cm is still one schuifpui
  const bays = Math.max(1, Math.ceil(W / maxSpan - 1e-6));
  const postXs = Array.from({ length: bays + 1 }, (_, i) => -postX + (2 * postX * i) / bays);
  const fields = Math.max(1, Math.ceil(W / MAX_PANEL_W));
  const rx = W / 2 - P.sideRafterW / 2;
  const rafterXs = Array.from({ length: fields + 1 }, (_, i) => -rx + (2 * rx * i) / fields);
  return { W, D, hf, gutterTop, wallTop, gutterFront, rafterEndZ, postZ, postX, postXs, rafterXs, roofTop, backHeight: roofTop(0), z0: free ? FREE_GAP : 0, free };
}

/** Aluminium colours: those of the veranda, and wit (RAL 9016) of the lamellendak. */
export type AluKleur = VerandaConfig["color"] | "wit";
const EXTRA_KLEUR: Record<string, string> = { wit: "#eeede7" };
export const kleurHex = (id: AluKleur) => COLORS.find((o) => o.id === id)?.hex ?? EXTRA_KLEUR[id];

/* ---------------------------------------------------------------------------------------------
 * Materials (cached per key, disposed together with the viewer)
 * ------------------------------------------------------------------------------------------- */

/**
 * Verfkleur onder de echte lucht (zie de dakkapel): lichte kleuren (crème) dempen we boven een knik
 * zacht, anders vallen ze in de felle zon in de afkapzone van de tone mapping en verdwijnen
 * schaduw en profielen. Donkere kleuren veranderen niet.
 */
function verf(hexKleur: string) {
  const c = new THREE.Color(hexKleur);
  const l = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  const KNIK = 0.42;
  if (l > KNIK) c.multiplyScalar((KNIK + (l - KNIK) * 0.45) / l);
  return c;
}

/**
 * Gepoedercoat aluminium onder de echte lucht: een satijnen lak (geen metaal) met een lichte glanslaag,
 * zodat de bovenkant van balken en goot de lucht zacht weerspiegelt zoals echte poedercoating.
 */
function poedercoat(color: THREE.Color) {
  return new THREE.MeshPhysicalMaterial({ color, metalness: 0, roughness: 0.5, clearcoat: 0.3, clearcoatRoughness: 0.28 });
}

/**
 * Helder (gelaagd) glas: vrijwel geen eigen kleur, wel echte spiegeling. Bij gewone transparantie
 * vermenigvuldigt three ook de spiegeling met de dekking, dan oogt glas als een grijze plaat; hier telt
 * de spiegeling volledig mee (Fresnel: schuin gezien spiegelt het de lucht, recht erop kijk je erdoor)
 * en alleen de lichte groene tint van het glas met de dekking (premultiplied alpha).
 */
function echtGlas(kleur = "#7f9c94", dekking = 0.1) {
  const mat = new THREE.MeshPhysicalMaterial({
    color: kleur,
    metalness: 0,
    roughness: 0.03,
    ior: 1.52,
    transparent: true,
    premultipliedAlpha: true,
    opacity: dekking,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <opaque_fragment>", "gl_FragColor = vec4( totalDiffuse * diffuseColor.a + totalSpecular, diffuseColor.a );")
      .replace("#include <premultiplied_alpha_fragment>", "");
  };
  mat.customProgramCacheKey = () => "og-veranda-glas";
  return mat;
}

/** Screen fabric per chosen colour (RAL 7016 / 9005 / 9016), a little lighter than the RAL: the weave texture darkens it. */
export const SCREEN_FABRIC: Record<VerandaConfig["screenColor"], string> = { antraciet: "#4c5054", zwart: "#262729", wit: "#f4f3ee" };

export class MaterialKit {
  protected cache = new Map<string, THREE.Material>();
  protected textures: THREE.Texture[] = [];
  /** Woven screen fabric (colour, relief, openness), made on the first screen: see weefsel(). */
  private weave: { map: THREE.DataTexture; normal: THREE.DataTexture } | null = null;

  /**
   * `direct` (overgenomen van OG Veranda): zonder nabewerking (telefoon, lichte stand). Dan mengt de browser
   * het glas in schermkleuren (na sRGB) in plaats van in lineair licht, en telt de lichte tint van het glas
   * zo'n drie keer zwaarder: het glas oogt groen en mat. Daarom dan minder dekking en een neutralere tint.
   */
  constructor(protected anisotropy = 4, protected direct = false) {}

  protected get<T extends THREE.Material>(key: string, make: () => T): T {
    let m = this.cache.get(key) as T | undefined;
    if (!m) {
      m = make();
      this.cache.set(key, m);
    }
    return m;
  }

  /** Powder-coated aluminium in the chosen RAL colour (the veranda colours, plus wit for the lamellendak). */
  alu(colorId: AluKleur) {
    return this.get(`alu-${colorId}`, () => poedercoat(verf(kleurHex(colorId))));
  }

  /** Slightly darker variant for rails and seams. */
  aluDark(colorId: AluKleur) {
    return this.get(`aludark-${colorId}`, () => poedercoat(verf(kleurHex(colorId)).multiplyScalar(colorId === "creme" || colorId === "wit" ? 0.82 : 0.7)));
  }

  glass() {
    return this.get("glass", () => (this.direct ? echtGlas("#8e9897", 0.035) : echtGlas()));
  }

  /** Getint (grijs) veiligheidsglas: hetzelfde echte glas, donkerder en met meer eigen kleur. */
  glassTinted() {
    return this.get("glass-tinted", () => echtGlas("#2b3134", this.direct ? 0.4 : 0.5));
  }

  glassOpal() {
    return this.get("glass-opal", () =>
      new THREE.MeshPhysicalMaterial({
        // opal glass and polycarbonate: dimmed, the bright sun would otherwise make them glare white
        color: new THREE.Color("#f6f8f8").multiplyScalar(0.8),
        metalness: 0,
        roughness: 0.55,
        transparent: true,
        opacity: 0.84,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
  }

  /** Multiwall polycarbonate: fine channels along the slope. */
  poly(opal: boolean) {
    return this.get(opal ? "poly-opal" : "poly-clear", () => {
      const tex = this.stripes(opal);
      return new THREE.MeshStandardMaterial({
        color: new THREE.Color(opal ? "#fbfbf9" : "#e9f3f6").multiplyScalar(opal ? 0.8 : 0.5),
        map: tex,
        metalness: 0,
        roughness: opal ? 0.6 : 0.25,
        transparent: true,
        opacity: opal ? 0.86 : 0.4,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
    });
  }

  roof(id: RoofId | SpieId | "glas-getint") {
    switch (id) {
      case "glas-getint":
        return this.glassTinted();
      case "glas-helder":
      case "glazen-spie":
        return this.glass();
      case "glas-opaal":
        return this.glassOpal();
      case "polycarbonaat-helder":
        return this.poly(false);
      case "polycarbonaat-opaal":
        return this.poly(true);
      default:
        return this.glass();
    }
  }

  sandwich(colorId: VerandaConfig["color"]) {
    const c = COLORS.find((o) => o.id === colorId)!;
    return this.get(`sandwich-${colorId}`, () => {
      const tex = this.ribs();
      return new THREE.MeshStandardMaterial({ color: verf(c.hex), map: tex, metalness: 0, roughness: 0.6 });
    });
  }

  fabric() {
    return this.get("fabric", () => {
      const tex = this.canvasTexture(256, 256, (ctx, w, h) => {
        ctx.fillStyle = "#6d7174";
        ctx.fillRect(0, 0, w, h);
        for (let i = 0; i < 2600; i++) {
          ctx.fillStyle = `rgba(${Math.random() > 0.5 ? "255,255,255" : "0,0,0"},0.035)`;
          ctx.fillRect(Math.random() * w, Math.random() * h, 2, 1);
        }
      });
      tex.repeat.set(4, 4);
      return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, metalness: 0, side: THREE.DoubleSide });
    });
  }

  /**
   * Screen fabric like Serge Ferrari Soltis: a fine PVC-coated weave (~1.6 mm pitch). Drawn opaque:
   * in daylight you hardly see through a real screen from outside, and blended in the linear HDR
   * buffer even a few percent openness lets the bright veranda inside shine through far too much.
   * The textures are generated here on first use (no download), at 1024 px.
   */
  screenFabric(colorId: VerandaConfig["screenColor"]) {
    return this.get(`screen-${colorId}`, () => {
      if (!this.weave) {
        this.weave = weefsel(this.direct ? 512 : 1024, this.anisotropy);
        this.textures.push(this.weave.map, this.weave.normal);
      }
      const mat = new THREE.MeshStandardMaterial({
        color: SCREEN_FABRIC[colorId],
        map: this.weave.map,
        normalMap: this.weave.normal,
        normalScale: new THREE.Vector2(0.7, 0.7),
        roughness: 0.74,
        metalness: 0,
        side: THREE.DoubleSide,
      });
      return mat;
    });
  }

  led() {
    return this.get("led", () => new THREE.MeshStandardMaterial({ color: "#fff3d6", emissive: "#ffd9a0", emissiveIntensity: 0.2 }));
  }

  /* ---- shared with the environment (warm at night) ---- */

  windowGlass() {
    return this.get("window-glass", () =>
      new THREE.MeshStandardMaterial({ color: "#5d7280", metalness: 0.6, roughness: 0.08, envMapIntensity: 1.3 }),
    );
  }

  /* ---- texture helpers ---- */

  protected canvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void) {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d")!;
    draw(ctx, w, h);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = this.anisotropy;
    this.textures.push(tex);
    return tex;
  }

  private stripes(opal: boolean) {
    return this.canvasTexture(64, 8, (ctx, w, h) => {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = opal ? "rgba(0,0,0,0.07)" : "rgba(0,0,0,0.16)";
      for (let x = 0; x < w; x += 8) ctx.fillRect(x, 0, 1, h);
    });
  }

  private ribs() {
    return this.canvasTexture(8, 128, (ctx, w, h) => {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "rgba(0,0,0,0.13)";
      for (let y = 0; y < h; y += 32) ctx.fillRect(0, y, w, 2);
      ctx.fillStyle = "rgba(255,255,255,0.5)";
      for (let y = 2; y < h; y += 32) ctx.fillRect(0, y, w, 1);
    });
  }

  dispose() {
    this.cache.forEach((m) => m.dispose());
    this.textures.forEach((t) => t.dispose());
    this.cache.clear();
    this.textures = [];
  }
}

/**
 * Plain weave of the screen fabric as data textures (no canvas: linear normals).
 * One tile is SCREEN_TILE of fabric with 128 threads each way. Per pixel: the warp (vertical) and
 * weft (horizontal) yarn, rounded across, the one on top at a crossing higher than the one under,
 * every yarn a little lighter or darker; the small square holes between the yarns are dark.
 */
export function weefsel(size: number, anisotropy: number) {
  const threads = 128;
  const pitch = size / threads;
  const gap = 0.16; // part of the pitch between two yarns
  const half = 0.5 - gap / 2;
  const hash = (n: number) => {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const tint = Array.from({ length: threads * 2 }, (_, i) => 0.94 + hash(i) * 0.12);
  const height = new Float32Array(size * size);
  const colour = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const cy = Math.floor(y / pitch);
    const fy = ((y % pitch) + 0.5) / pitch - 0.5;
    const weft = Math.abs(fy) < half ? Math.sqrt(1 - (fy / half) ** 2) : 0;
    for (let x = 0; x < size; x++) {
      const cx = Math.floor(x / pitch);
      const fx = ((x % pitch) + 0.5) / pitch - 0.5;
      const warp = Math.abs(fx) < half ? Math.sqrt(1 - (fx / half) ** 2) : 0;
      // plain weave: at every other crossing the warp lies on top
      const warpTop = (cx + cy) % 2 === 0;
      // a yarn dives under the other: lower in the middle of its "under" crossing
      const h = warpTop ? Math.max(warp, weft * 0.62) : Math.max(weft, warp * 0.62);
      const onWarp = warpTop ? warp >= weft * 0.62 : warp > weft;
      const i = y * size + x;
      height[i] = h;
      const hole = warp === 0 && weft === 0;
      const lum = hole ? 0.32 : (0.7 + 0.3 * h) * tint[onWarp ? cx : threads + cy];
      const v = Math.min(255, Math.round(lum * 255));
      colour[i * 4] = colour[i * 4 + 1] = colour[i * 4 + 2] = v;
      colour[i * 4 + 3] = 255;
    }
  }
  // normals from the height (wrapping, so the tile repeats without a seam)
  const normal = new Uint8Array(size * size * 4);
  const strength = 2.2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const at = (xx: number, yy: number) => height[((yy + size) % size) * size + ((xx + size) % size)];
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * size + x) * 4;
      normal[i] = Math.round((-dx / len) * 127.5 + 127.5);
      normal[i + 1] = Math.round((-dy / len) * 127.5 + 127.5);
      normal[i + 2] = Math.round((1 / len) * 127.5 + 127.5);
      normal[i + 3] = 255;
    }
  }
  const tex = (data: Uint8Array, srgb: boolean) => {
    const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = anisotropy;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.needsUpdate = true;
    return t;
  };
  return { map: tex(colour, true), normal: tex(normal, false) };
}

/* ---------------------------------------------------------------------------------------------
 * Geometry helpers
 * ------------------------------------------------------------------------------------------- */

/**
 * Box geometries are shared per build: all rafters, panels and posts of one size use one geometry.
 * The model is rebuilt every frame while it is resized, so this keeps that cheap. Code that edits
 * a geometry afterwards must clone it first (see the insulated panels).
 */
let boxCache: Map<string, THREE.BufferGeometry> | null = null;
/** Afgeronde randen: echte profielen zijn nooit messcherp, en op de rand vangt het licht. */
const RAND_STRAAL = 0.004;

/**
 * Toegevoegd voor de AR-export: bouwen met rechte randen. De afronding van 4 mm zie je in AR niet,
 * maar maakt elk profiel tien keer zo zwaar (en het USDZ-bestand te groot). De buitenmaten zijn gelijk.
 */
let rechteRanden = false;
export function metRechteRanden<T>(bouw: () => T): T {
  rechteRanden = true;
  try {
    return bouw();
  } finally {
    rechteRanden = false;
  }
}

function nieuweDoos(w: number, h: number, d: number) {
  if (rechteRanden) return new THREE.BoxGeometry(w, h, d);
  const r = Math.min(RAND_STRAAL, Math.min(w, h, d) * 0.3);
  return r >= 0.0005 ? rondeDoos(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d);
}

function boxGeometry(w: number, h: number, d: number) {
  if (!boxCache) return nieuweDoos(w, h, d);
  const key = `${w.toFixed(4)}|${h.toFixed(4)}|${d.toFixed(4)}`;
  let geo = boxCache.get(key);
  if (!geo) {
    geo = nieuweDoos(w, h, d);
    boxCache.set(key, geo);
  }
  return geo;
}

/** Bouwt met gedeelde doosvormen (zie boxCache); voor elk model dat `box` gebruikt, ook de Cube. */
export function metGedeeldeDozen<T>(bouw: () => T): T {
  boxCache = new Map();
  try {
    return bouw();
  } finally {
    boxCache = null;
  }
}

export function box(w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, shadow = true) {
  const m = new THREE.Mesh(boxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
}

/** Thick polyline → closed shape (used for the thin-walled gutter covers). Points in mm (s, t). */
function thickPolyline(points: [number, number][], thickness: number) {
  const outer: THREE.Vector2[] = [];
  const inner: THREE.Vector2[] = [];
  for (let i = 0; i < points.length; i++) {
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    const dx = next[0] - prev[0];
    const dy = next[1] - prev[1];
    const len = Math.hypot(dx, dy) || 1;
    // normal pointing to the inside (towards +s, i.e. towards the gutter)
    const nx = dy / len;
    const ny = -dx / len;
    outer.push(new THREE.Vector2(points[i][0], points[i][1]));
    inner.push(new THREE.Vector2(points[i][0] + nx * thickness, points[i][1] + ny * thickness));
  }
  return new THREE.Shape([...outer, ...inner.reverse()]);
}

function sampleBezier(p0: [number, number], p1: [number, number], p2: [number, number], p3: [number, number], n: number) {
  const pts: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = (1 - t) ** 3, b = 3 * (1 - t) ** 2 * t, c = 3 * (1 - t) * t ** 2, d = t ** 3;
    pts.push([a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]]);
  }
  return pts;
}

/**
 * Extrudes a profile drawn in mm as (s, t) — s = distance behind the gutter front (negative = in
 * front of it), t = height above the gutter underside — along the full width.
 */
/**
 * Profile extrusions are made once per profile with a length of 1 m and stretched to the width
 * with the mesh scale, so resizing never re-triangulates them. Shared geometries are marked so
 * disposeGroup leaves them alone.
 */
const extrusionCache = new Map<string, THREE.ExtrudeGeometry>();

function extrudeProfile(key: string, shape: () => THREE.Shape | THREE.Shape[], W: number, mat: THREE.Material, gutterFrontZ: number, baseY: number) {
  let geo = extrusionCache.get(key);
  if (!geo) {
    geo = new THREE.ExtrudeGeometry(shape(), { depth: 1, bevelEnabled: false, steps: 1 });
    // shape space is in mm: (s, t) → world (z = front - s, y = base + t), extrusion → x
    geo.scale(MM, MM, 1);
    geo.userData.shared = true;
    extrusionCache.set(key, geo);
  }
  const m = new THREE.Mesh(geo, mat);
  m.rotation.y = Math.PI / 2; // shape x → world -z, extrusion (z) → world +x
  m.scale.z = W;
  m.position.set(-W / 2, baseY, gutterFrontZ);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

const v2 = (pts: [number, number][]) => pts.map(([s, t]) => new THREE.Vector2(s, t));

/**
 * 2001 gutter (183.7 × 131.2, 3 mm walls) as the real extrusion: the open ends show its section,
 * like the ALUFILE drawing. From front to back: a clip seat for the cover at the top and a foot at
 * the bottom of the front wall, an inward lip with a drip hook on top of the front wall, a hollow
 * double floor (three chambers between two ribs) whose top (t 29) carries the rafters, and the
 * taller back wall with a T-shelf on top.
 */
function gutterShape() {
  const shape = new THREE.Shape(
    v2([
      [0, 0], [183.7, 0],
      // back wall with the T-shelf on top
      [183.7, 121], [191, 121], [191, 124], [170, 124], [170, 121], [180.7, 121],
      // inside: down the back wall, over the double floor, up the front wall
      [180.7, 29], [3, 29], [3, 128.2],
      // lip on the front wall with its drip hook
      [13, 128.2], [13, 121], [16, 121], [16, 131.2],
      // clip seat for the cover, down the front face, foot at the bottom
      [-3, 131.2], [-3, 137], [-6, 137], [-6, 128.2], [0, 128.2], [0, 6], [-6, 6], [-6, 0],
    ]),
  );
  // the three chambers of the double floor: two clear 6 mm ribs at s 35 and 90, both in the part
  // that shows at the open end in front of the rafters (they end at s ≈ 101)
  for (const [s0, s1] of [[3, 32], [38, 87], [93, 180.7]]) {
    shape.holes.push(new THREE.Path(v2([[s0, 3], [s0, 26], [s1, 26], [s1, 3]])));
  }
  // no screw channel in the middle: the double floor shows just its two ribs
  return shape;
}

const COVER_TOP = 155; // the 179 mm cover overlaps the 131 mm gutter: 24 mm above and below
const COVER_BOTTOM = -24;

/** Centre line of the gutter cover (2002 recht / 2003 facet / 2015 klassiek), top to bottom. */
function coverPath(kind: VerandaConfig["gutter"]): [number, number][] {
  const top = COVER_TOP;
  const bottom = COVER_BOTTOM;
  // return hooks at both ends: the top one hangs over the gutter's clip seat, the bottom one grips under it
  const hookTop: [number, number][] = [[4, top - 10], [4, top], [0, top]];
  const hookBottom: [number, number][] = [[0, bottom], [5, bottom], [5, bottom + 9]];
  switch (kind) {
    case "facet": // 2003, 3-folding, 40.2 deep
      return [...hookTop, [-14, top], [-40.2, top - 40], [-40.2, bottom + 40], [-14, bottom], ...hookBottom];
    case "klassiek": // 2015, semi-oval, 50.5 deep
      return [...hookTop, [-8, top], ...sampleBezier([-8, top - 4], [-10, 70], [-54, 40], [-50.5, bottom + 6], 18), [-30, bottom], ...hookBottom];
    case "recht":
    default: // 2002, straight, 25.5 deep
      return [...hookTop, [-25.5, top], [-25.5, bottom], ...hookBottom];
  }
}

const COVER_THICKNESS: Record<VerandaConfig["gutter"], number> = { recht: 2, facet: 2.2, klassiek: 2.5 };

function coverShape(kind: VerandaConfig["gutter"]) {
  return thickPolyline(coverPath(kind), COVER_THICKNESS[kind]);
}

/* ---------------------------------------------------------------------------------------------
 * Veranda
 * ------------------------------------------------------------------------------------------- */

export interface BuiltVeranda {
  group: THREE.Group;
  geometry: Geometry;
  /** LED spot positions (world), for the evening lights. */
  ledPoints: THREE.Vector3[];
  /** The screens, to roll up and down without rebuilding (see ScreenPart). */
  screens?: ScreenPart[];
  /** May be seen from all sides: loose in the garden the camera can go behind it (the lamellendak). */
  rondom?: boolean;
}

export function buildVeranda(cfg: VerandaConfig, kit: MaterialKit): BuiltVeranda {
  return metGedeeldeDozen(() => buildVerandaParts(cfg, kit));
}

function buildVerandaParts(cfg: VerandaConfig, kit: MaterialKit): BuiltVeranda {
  const g = computeGeometry(cfg);
  const { W, hf, wallTop, gutterFront, rafterEndZ, postZ, postXs, rafterXs, roofTop } = g;
  const alu = kit.alu(cfg.color);
  const aluDark = kit.aluDark(cfg.color);
  const group = new THREE.Group();
  group.name = "veranda";

  // Posts with foot plate
  for (const x of postXs) {
    group.add(box(P.post, hf, P.postDepth, alu, x, hf / 2, postZ));
    group.add(box(P.post + 0.04, 0.012, P.postDepth + 0.04, aluDark, x, 0.006, postZ));
  }

  // Gutter + cover, open at the ends so the profile section shows (as in the ALUFILE drawing)
  group.add(extrudeProfile("gutter-2001", gutterShape, W, alu, gutterFront, hf));
  group.add(extrudeProfile(`cover-${cfg.gutter}-v2`, () => coverShape(cfg.gutter), W, alu, gutterFront, hf));

  // Free-standing: posts at the back too, with a beam under the rafter ends
  if (g.free) {
    const beamTop = roofTop(P.postDepth) - P.rafterH;
    const beamBottom = beamTop - BACK_BEAM_H;
    group.add(box(W, BACK_BEAM_H, P.postDepth, alu, 0, beamBottom + BACK_BEAM_H / 2, P.postDepth / 2));
    for (const x of postXs) {
      group.add(box(P.post, beamBottom, P.postDepth, alu, x, beamBottom / 2, P.postDepth / 2));
      group.add(box(P.post + 0.04, 0.012, P.postDepth + 0.04, aluDark, x, 0.006, P.postDepth / 2));
    }
  }

  // Wall profile (2004) along the house; on a free-standing veranda the closing profile at the back
  const backTop = roofTop(0);
  group.add(box(W, P.wallProfileH, P.wallProfileD, alu, 0, backTop - P.wallProfileH / 2 + 0.03, P.wallProfileD / 2));

  // Rafters (2007 middle, 2008 sides) along the slope
  const zStart = P.wallProfileD;
  const len = rafterEndZ - zStart;
  const slopeLen = Math.hypot(len, roofTop(zStart) - roofTop(rafterEndZ));
  const angle = Math.atan2(roofTop(zStart) - roofTop(rafterEndZ), len);
  const midZ = (zStart + rafterEndZ) / 2;
  // roofing panels run 6 cm longer than the rafters (into the wall profile and over the gutter)
  const panelT = cfg.roof.startsWith("glas") ? 0.01 : 0.016;
  const panelLen = slopeLen + 0.06;
  const panelZ = midZ + 0.02;
  // cover cap (2009 / 2014): clamps the panel onto the rafter. Modelled solid from the rafter top
  // up to 12 mm above the panel, so it never floats and closes the joint between the panels.
  const capH = 0.002 + panelT + 0.012;
  rafterXs.forEach((x, i) => {
    const side = i === 0 || i === rafterXs.length - 1;
    const w = side ? P.sideRafterW : P.rafterW;
    const h = side ? P.sideRafterH : P.rafterH;
    // tops flush with the roof line; the taller side rafters hang 30 mm lower
    const r = box(w, h, slopeLen, alu, x, roofTop(midZ) - h / 2, midZ);
    r.rotation.x = angle;
    group.add(r);
    // cover cap, 3 mm past the panel ends so the glass edge does not show through the cap end
    const cap = box(side ? P.capW + 0.004 : P.capW, capH, panelLen + 0.006, alu, x, roofTop(panelZ) + capH / 2, panelZ);
    cap.rotation.x = angle;
    group.add(cap);
  });

  // Roofing panels between the rafters
  const roofMat = kit.roof(cfg.roof);
  // rafters are evenly spaced, so every panel has the same size: one shared geometry
  const pw = rafterXs[1] - rafterXs[0] - 0.004;
  const panelGeo = new THREE.BoxGeometry(pw, panelT, panelLen);
  if (cfg.roof.startsWith("polycarbonaat")) {
    // stripes run along the slope: map u across the width with ~1 channel per 8mm*8 px
    const uv = panelGeo.attributes.uv as THREE.BufferAttribute;
    for (let k = 0; k < uv.count; k++) uv.setX(k, uv.getX(k) * pw * 16);
  }
  for (let i = 0; i < rafterXs.length - 1; i++) {
    const x0 = rafterXs[i];
    const x1 = rafterXs[i + 1];
    const p = new THREE.Mesh(panelGeo, roofMat);
    p.position.set((x0 + x1) / 2, roofTop(panelZ) + panelT / 2 + 0.002, panelZ);
    p.rotation.x = angle;
    p.renderOrder = 2;
    p.castShadow = cfg.roof !== "glas-helder";
    p.receiveShadow = false;
    group.add(p);
  }

  // Sides: wall + wedge ("spie"); every glazen schuifwand has the chosen glass
  const slideGlass = cfg.slidingGlass === "getint" ? kit.glassTinted() : kit.glass();
  const sideX = W / 2 - P.post / 2;
  const wallBackZ = g.free ? P.postDepth : 0.02;
  const wallFrontZ = postZ - P.postDepth / 2;
  for (const s of ["left", "right"] as const) {
    const sx = s === "left" ? -1 : 1;
    const side: SideId = s === "left" ? cfg.leftSide : cfg.rightSide;
    const spie: SpieId = s === "left" ? cfg.leftSpie : cfg.rightSpie;
    const x = sx * sideX;
    if (side !== "geen-zijwand") {
      group.add(buildWall(side, kit, cfg.color, { axis: "z", fixed: x, from: wallBackZ, to: wallFrontZ, height: wallTop, outward: sx }, slideGlass));
    }
    if (spie !== "geen-spie") {
      group.add(buildSpie(spie, kit, cfg.color, x, wallBackZ, wallTop, roofTop, P.sideRafterH, rafterEndZ));
    }
  }

  // Back (free-standing only, like OG Veranda): one piece between every two back posts, up to the back beam
  if (g.free && cfg.backSide !== "geen-zijwand") {
    const backHeight = roofTop(P.postDepth) - P.rafterH - BACK_BEAM_H;
    for (let i = 0; i < postXs.length - 1; i++) {
      const from = postXs[i] + P.post / 2;
      const to = postXs[i + 1] - P.post / 2;
      group.add(buildWall(cfg.backSide, kit, cfg.color, { axis: "x", fixed: P.postDepth / 2, from, to, height: backHeight, outward: -1 }, slideGlass));
    }
  }

  // Front
  if (cfg.front !== "open-voorkant") {
    for (let i = 0; i < postXs.length - 1; i++) {
      const from = postXs[i] + P.post / 2;
      const to = postXs[i + 1] - P.post / 2;
      group.add(buildWall(cfg.front, kit, cfg.color, { axis: "x", fixed: postZ, from, to, height: hf, outward: 1 }, slideGlass));
    }
  }

  // Sun shading above the roof
  if (cfg.sunshade === "ja") group.add(buildSunshade(kit, cfg.color, g, angle, slopeLen, midZ));

  // Vertical screens: cassettes and guides go into the merge, fabric and bottom bar move (rolled)
  const screens = buildScreens(cfg, kit, g, group);

  // LED spots under the rafters (inner rafters; for a single field, under the side rafters)
  const ledPoints: THREE.Vector3[] = [];
  if (cfg.lighting !== "geen") {
    const ledMat = kit.led();
    const inner = rafterXs.length > 2 ? rafterXs.slice(1, -1) : rafterXs;
    const per = Math.max(1, Math.round(len / 1.1));
    const spotGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.012, 20);
    for (const x of inner) {
      for (let k = 0; k < per; k++) {
        const z = zStart + (len * (k + 0.5)) / per;
        const y = roofTop(z) - P.rafterH - 0.006;
        const spot = new THREE.Mesh(spotGeo, ledMat);
        spot.position.set(x, y, z);
        spot.name = "led";
        group.add(spot);
        ledPoints.push(new THREE.Vector3(x, y - 0.02, z));
      }
    }
  }

  // free-standing: the whole veranda stands FREE_GAP into the garden (baked in by the merge)
  group.position.z = g.z0;
  for (const p of ledPoints) p.z += g.z0;
  const merged = mergeByMaterial(group);
  if (screens.parts.length) {
    screens.moving.position.z = g.z0;
    merged.add(screens.moving);
  }
  return { group: merged, geometry: g, ledPoints, screens: screens.parts };
}

export interface WallSpan {
  /** "z": wall runs along z at x = fixed (side walls); "x": runs along x at z = fixed (front). */
  axis: "x" | "z";
  fixed: number;
  from: number;
  to: number;
  height: number;
  /** Which way is "outside" (for the track offsets), ±1. */
  outward: number;
}

function placeBox(span: WallSpan, along: number, length: number, y: number, h: number, thick: number, offset: number, mat: THREE.Material) {
  if (span.axis === "z") return box(thick, h, length, mat, span.fixed + offset * span.outward, y, along);
  return box(length, h, thick, mat, along, y, span.fixed + offset * span.outward);
}

/**
 * Side wall or front: sliding glass, framed sliding doors, hinged doors, aluminium or insulated panels.
 * `glas`: the glass of the sliding walls (default clear; the Cube also has tinted).
 */
export function buildWall(type: SideId | VerandaConfig["front"], kit: MaterialKit, color: AluKleur, span: WallSpan, glas: THREE.Material = kit.glass()) {
  const g = new THREE.Group();
  const alu = kit.alu(color);
  const dark = kit.aluDark(color);
  const L = span.to - span.from;
  const mid = (span.from + span.to) / 2;
  const H = span.height;
  if (L <= 0.05) return g;

  switch (type) {
    case "glazen-schuifwanden": {
      // top + bottom rails, frameless 10 mm panels side by side in one line (closed position), with a thin joint
      const rail = 0.05;
      g.add(placeBox(span, mid, L, H - rail / 2, rail, 0.1, 0, alu));
      g.add(placeBox(span, mid, L, 0.012, 0.024, 0.1, 0, dark));
      const n = Math.max(2, Math.ceil(L / 0.98));
      const pw = L / n - 0.004;
      for (let i = 0; i < n; i++) {
        const c = span.from + (L / n) * (i + 0.5);
        const off = 0;
        const panel = placeBox(span, c, pw, (H - rail) / 2 + 0.012, H - rail - 0.024, 0.01, off, glas);
        panel.renderOrder = 3;
        panel.castShadow = false;
        g.add(panel);
        // slim vertical edge profile (handle strip)
        g.add(placeBox(span, c + pw / 2 - 0.006, 0.012, (H - rail) / 2 + 0.012, H - rail - 0.024, 0.016, off, dark));
        // grip: a short bar through the glass at hand height
        const gx = c + (pw / 2 - 0.07) * (i % 2 === 0 ? 1 : -1);
        g.add(placeBox(span, gx, 0.022, 1.05, 0.24, 0.05, off, dark));
      }
      break;
    }
    case "aluminium-schuifpui": {
      const frame = 0.07;
      // outer frame
      g.add(placeBox(span, mid, L, H - frame / 2, frame, 0.12, 0, alu));
      g.add(placeBox(span, mid, L, frame / 2, frame, 0.12, 0, alu));
      g.add(placeBox(span, span.from + frame / 2, frame, H / 2, H, 0.12, 0, alu));
      g.add(placeBox(span, span.to - frame / 2, frame, H / 2, H, 0.12, 0, alu));
      const n = Math.max(2, Math.ceil(L / 2.2));
      const inner = L - frame * 2;
      const sw = inner / n + frame * 0.6;
      for (let i = 0; i < n; i++) {
        const c = span.from + frame + (inner / n) * (i + 0.5);
        const off = (i % 2 === 0 ? -1 : 1) * 0.028;
        const sh = H - frame * 2;
        const y = H / 2;
        // sash frame
        g.add(placeBox(span, c, sw, y + sh / 2 - 0.035, 0.07, 0.05, off, alu));
        g.add(placeBox(span, c, sw, y - sh / 2 + 0.035, 0.07, 0.05, off, alu));
        g.add(placeBox(span, c - sw / 2 + 0.035, 0.07, y, sh, 0.05, off, alu));
        g.add(placeBox(span, c + sw / 2 - 0.035, 0.07, y, sh, 0.05, off, alu));
        const glass = placeBox(span, c, sw - 0.12, y, sh - 0.12, 0.012, off, kit.glass());
        glass.renderOrder = 3;
        glass.castShadow = false;
        g.add(glass);
        // handle
        g.add(placeBox(span, c + (sw / 2 - 0.09) * (i % 2 === 0 ? 1 : -1), 0.025, y, 0.32, 0.03, off + 0.03, dark));
      }
      break;
    }
    // overgenomen uit de configurator van OG Veranda (components/veranda/model.ts)
    case "aluminium-openslaand": {
      // outer frame like the schuifpui, then pairs of hinged leaves in one plane (max ~1 m per leaf),
      // each pair meeting in the middle with a vertical handle on both meeting stiles
      const frame = 0.07;
      g.add(placeBox(span, mid, L, H - frame / 2, frame, 0.12, 0, alu));
      g.add(placeBox(span, mid, L, frame / 2, frame, 0.12, 0, alu));
      g.add(placeBox(span, span.from + frame / 2, frame, H / 2, H, 0.12, 0, alu));
      g.add(placeBox(span, span.to - frame / 2, frame, H / 2, H, 0.12, 0, alu));
      const inner = L - frame * 2;
      const pairs = Math.max(1, Math.ceil(inner / 2.0));
      const n = pairs * 2;
      const lw = inner / n;
      const sh = H - frame * 2;
      const y = H / 2;
      const st = 0.075; // leaf stile / rail
      for (let i = 0; i < n; i++) {
        const c = span.from + frame + lw * (i + 0.5);
        const w = lw - 0.006; // a 6 mm joint between the leaves
        g.add(placeBox(span, c, w, y + sh / 2 - st / 2, st, 0.065, 0, alu));
        g.add(placeBox(span, c, w, y - sh / 2 + 0.06, 0.12, 0.065, 0, alu)); // taller bottom rail
        g.add(placeBox(span, c - w / 2 + st / 2, st, y, sh, 0.065, 0, alu));
        g.add(placeBox(span, c + w / 2 - st / 2, st, y, sh, 0.065, 0, alu));
        const glass = placeBox(span, c, w - st * 2 + 0.01, y + 0.03, sh - st - 0.12 + 0.01, 0.012, 0, kit.glass());
        glass.renderOrder = 3;
        glass.castShadow = false;
        g.add(glass);
        // hinges on the outer stile of each leaf, a vertical handle on the meeting stile (both sides)
        const meeting = i % 2 === 0 ? 1 : -1;
        const hx = c - meeting * (w / 2 - 0.01);
        for (const hy of [y - sh / 2 + 0.25, y + sh / 2 - 0.25]) g.add(placeBox(span, hx, 0.02, hy, 0.1, 0.085, 0, dark));
        const gx = c + meeting * (w / 2 - st / 2);
        for (const side of [1, -1]) g.add(placeBox(span, gx, 0.022, 1.05, 0.3, 0.02, side * 0.05, dark));
      }
      break;
    }
    case "geisoleerde-panelen": {
      // insulated panels exist only on the veranda, so only in its colours
      const mat = kit.sandwich(color as VerandaConfig["color"]);
      const panel = placeBox(span, mid, L, H / 2, H, 0.06, 0, mat);
      panel.geometry = panel.geometry.clone(); // own copy: the UVs are edited below
      // stretch ribs over the height: one rib every 25 cm
      const uv = (panel.geometry as THREE.BufferGeometry).attributes.uv as THREE.BufferAttribute;
      for (let k = 0; k < uv.count; k++) uv.setY(k, uv.getY(k) * (H / 1.0));
      g.add(panel);
      g.add(placeBox(span, mid, L, 0.03, 0.06, 0.08, 0, dark));
      break;
    }
    case "aluminium-zijwand":
    default: {
      // framed aluminium panel
      const frame = 0.06;
      g.add(placeBox(span, mid, L, H / 2, H, 0.03, 0, alu));
      g.add(placeBox(span, mid, L, H - frame / 2, frame, 0.07, 0, dark));
      g.add(placeBox(span, mid, L, frame / 2, frame, 0.07, 0, dark));
      g.add(placeBox(span, span.from + frame / 2, frame, H / 2, H, 0.07, 0, dark));
      g.add(placeBox(span, span.to - frame / 2, frame, H / 2, H, 0.07, 0, dark));
      break;
    }
  }
  return g;
}

/** Triangle between the side wall top and the underside of the sloping side rafter. */
function buildSpie(
  type: SpieId,
  kit: MaterialKit,
  color: VerandaConfig["color"],
  x: number,
  zBack: number,
  yBottom: number,
  roofTop: (z: number) => number,
  rafterH: number,
  rafterEndZ: number,
) {
  const g = new THREE.Group();
  const under = (z: number) => roofTop(z) - rafterH;
  // z where the rafter underside meets the bottom line
  const slope = (roofTop(0) - roofTop(1));
  const zTip = Math.min(rafterEndZ, (under(0) - yBottom) / slope);
  if (zTip <= zBack + 0.05) return g;
  const yTop = under(zBack);
  const shape = new THREE.Shape([new THREE.Vector2(zBack, yBottom), new THREE.Vector2(zTip, yBottom), new THREE.Vector2(zBack, yTop)]);
  const thick = type === "aluminium-spie" ? 0.02 : 0.012;
  const geo = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false });
  // shape is in (z, y), extruded along z; rotate into the x = const plane and centre the thickness
  geo.rotateY(-Math.PI / 2);
  geo.translate(thick / 2, 0, 0);
  const mat = type === "aluminium-spie" ? kit.alu(color) : kit.roof(type);
  const panel = new THREE.Mesh(geo, mat);
  if (type.startsWith("polycarbonaat")) {
    // world-sized UVs so the multiwall channels run vertically at the roof's density
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const uv = geo.attributes.uv as THREE.BufferAttribute;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, pos.getZ(k) * 16, pos.getY(k));
  }
  panel.position.x = x;
  panel.renderOrder = 3;
  panel.castShadow = type === "aluminium-spie";
  panel.receiveShadow = true;
  g.add(panel);
  // frame: bottom bar + back post
  const alu = kit.alu(color);
  g.add(box(0.05, 0.05, zTip - zBack, alu, x, yBottom + 0.025, (zBack + zTip) / 2));
  g.add(box(0.05, yTop - yBottom, 0.05, alu, x, (yTop + yBottom) / 2, zBack + 0.025));
  return g;
}

/* ---------------------------------------------------------------------------------------------
 * Vertical screens (RS screen)
 * ------------------------------------------------------------------------------------------- */

/** Fabric per texture repeat (m); the weave has 128 threads in it. */
const SCREEN_TILE = 0.2;
const CASSETTE = 0.11;
const BAR_H = 0.045;
const GUIDE_W = 0.035;
const GUIDE_D = 0.05;

/** One screened side: `set(f)` rolls its fabric, 0 = up in the cassette, 1 = down on the floor. */
export interface ScreenPart {
  id: ScreenId;
  set(f: number): void;
}

/**
 * Screens hang outside the veranda, in front of the posts: the front screen as wide as the veranda,
 * a side screen from the house (or the back posts) to the front of the post. Longer than 550 cm,
 * the run gets 2 or 3 equal screens on shared guides (as priced in pricing.ts). The cassette hangs
 * under the gutter, its top just below the gutter cover; the fabric runs in the guides.
 */
function buildScreens(cfg: VerandaConfig, kit: MaterialKit, g: Geometry, group: THREE.Group) {
  const moving = new THREE.Group();
  moving.name = "screens";
  const parts: ScreenPart[] = [];
  const screens = cfg.screens ?? [];
  if (!screens.length) return { moving, parts };
  const alu = kit.alu(cfg.color);
  const dark = kit.aluDark(cfg.color);
  const fabric = kit.screenFabric(cfg.screenColor);
  const cassetteTop = g.hf - 0.03;
  const yTop = cassetteTop - CASSETTE; // underside of the cassette: the fabric comes out here
  const travel = yTop - BAR_H - 0.004;

  for (const id of screens) {
    const isFront = id === "voor";
    const out = id === "links" ? -1 : 1;
    // fabric plane: 4 cm in front of the post faces (front: z, sides: x)
    const plane = isFront ? g.D + 0.04 : out * (g.W / 2 + 0.04);
    const from = isFront ? -g.W / 2 : 0;
    const to = isFront ? g.W / 2 : g.D;
    const count = screenSplit(screenSpan(id, { width: Math.round(g.W * 100), depth: Math.round(g.D * 100) })).count;
    const L = to - from;
    // a box along the run: `along` centre, `off` outward from the fabric plane
    const place = (along: number, len: number, y: number, h: number, depth: number, off: number, mat: THREE.Material) =>
      isFront ? box(len, h, depth, mat, along, y, plane + off) : box(depth, h, len, mat, plane + off * out, y, along);

    // cassette: the front one runs over the corners where a side has a screen too (closed corner)
    const ext0 = isFront && screens.includes("links") ? CASSETTE : 0;
    const ext1 = isFront && screens.includes("rechts") ? CASSETTE : 0;
    group.add(place((from - ext0 + to + ext1) / 2, L + ext0 + ext1, yTop + CASSETTE / 2, CASSETTE, CASSETTE, 0.015, alu));
    // guides at both ends and between coupled screens; seams in the cassette there
    for (let k = 0; k <= count; k++) {
      const end = k === 0 || k === count;
      const w = end ? GUIDE_W : GUIDE_W * 1.4;
      const a = k === 0 ? from + w / 2 : k === count ? to - w / 2 : from + (L * k) / count;
      group.add(place(a, w, yTop / 2, yTop, GUIDE_D, -0.015, alu));
      if (!end) group.add(place(a, 0.006, yTop + CASSETTE / 2, CASSETTE * 0.96, CASSETTE + 0.004, 0.015, dark));
    }

    // per screen: fabric (rolled by scaling its height) and the weighted bottom bar
    const items: { mesh: THREE.Mesh; uv: THREE.BufferAttribute; u0: number; u1: number; bar: THREE.Mesh }[] = [];
    for (let k = 0; k < count; k++) {
      const a0 = from + (L * k) / count + (k === 0 ? GUIDE_W * 0.6 : GUIDE_W * 0.5);
      const a1 = from + (L * (k + 1)) / count - (k === count - 1 ? GUIDE_W * 0.6 : GUIDE_W * 0.5);
      const len = a1 - a0;
      const geo = new THREE.PlaneGeometry(len, 1);
      geo.translate(0, -0.5, 0); // top edge at y = 0: it hangs from the cassette
      if (!isFront) geo.rotateY(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, fabric);
      const mid = (a0 + a1) / 2;
      if (isFront) mesh.position.set(mid, yTop, plane);
      else mesh.position.set(plane, yTop, mid);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const bar = place(mid, len + GUIDE_W * 0.6, 0, BAR_H, 0.032, 0, alu);
      moving.add(mesh, bar);
      // texture in metres, continuous over coupled screens
      items.push({ mesh, uv: geo.attributes.uv as THREE.BufferAttribute, u0: (a0 - from) / SCREEN_TILE, u1: (a1 - from) / SCREEN_TILE, bar });
    }
    parts.push({
      id,
      set(f: number) {
        const drop = Math.max(0, Math.min(1, f)) * travel;
        for (const it of items) {
          it.mesh.visible = drop > 0.002;
          it.mesh.scale.y = Math.max(0.001, drop);
          // the weave moves with the bottom bar, as fabric that unrolls (v = 0 at the bar)
          const v = drop / SCREEN_TILE;
          for (let n = 0; n < 4; n++) it.uv.setXY(n, n % 2 === 0 ? it.u0 : it.u1, n < 2 ? v : 0);
          it.uv.needsUpdate = true;
          it.bar.position.y = yTop - drop - BAR_H / 2;
        }
      },
    });
  }
  return { moving, parts };
}

function buildSunshade(kit: MaterialKit, color: VerandaConfig["color"], g: Geometry, angle: number, slopeLen: number, midZ: number) {
  const grp = new THREE.Group();
  const alu = kit.alu(color);
  const lift = 0.13;
  const inset = 0.05;
  const w = g.W - 0.12;
  // cassette at the wall
  const cas = box(g.W - 0.04, 0.14, 0.16, alu, 0, g.roofTop(0.12) + lift + 0.02, 0.12);
  grp.add(cas);
  // fabric on top of the roof
  const fabric = new THREE.Mesh(new THREE.PlaneGeometry(w, slopeLen - 0.3), kit.fabric());
  fabric.rotation.x = -Math.PI / 2 + angle;
  fabric.position.set(0, g.roofTop(midZ + 0.08) + lift, midZ + 0.08);
  fabric.castShadow = true;
  fabric.receiveShadow = true;
  grp.add(fabric);
  // front bar + guide rails on the outer rafters
  const zEnd = g.rafterEndZ - inset;
  grp.add(box(w + 0.04, 0.05, 0.08, alu, 0, g.roofTop(zEnd) + lift, zEnd));
  for (const sx of [-1, 1]) {
    const rail = box(0.04, 0.03, slopeLen - 0.2, alu, sx * (w / 2 + 0.01), g.roofTop(midZ) + lift - 0.03, midZ);
    rail.rotation.x = angle;
    grp.add(rail);
    // short legs on the rafters
    for (const z of [0.4, midZ, zEnd - 0.1]) {
      grp.add(box(0.03, lift, 0.03, alu, sx * (w / 2 + 0.01), g.roofTop(z) + lift / 2, z));
    }
  }
  return grp;
}

/**
 * Merges all meshes of a built veranda per material (and shadow / render-order settings): a
 * veranda with walls all round goes from ~130 draw calls to about ten.
 */
export function mergeByMaterial(src: THREE.Group) {
  src.updateMatrixWorld(true);
  const buckets = new Map<string, { mesh: THREE.Mesh; geos: THREE.BufferGeometry[] }>();
  src.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const material = mesh.material as THREE.Material;
    const key = `${material.uuid}|${mesh.castShadow}|${mesh.receiveShadow}|${mesh.renderOrder}`;
    const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    g.applyMatrix4(mesh.matrixWorld);
    for (const name of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(name)) g.deleteAttribute(name);
    if (!g.attributes.uv) g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g.clearGroups();
    if (!buckets.has(key)) buckets.set(key, { mesh, geos: [] });
    buckets.get(key)!.geos.push(g);
  });
  const out = new THREE.Group();
  out.name = src.name;
  for (const { mesh, geos } of buckets.values()) {
    const merged = mergeGeometries(geos, false);
    geos.forEach((x) => x.dispose());
    if (!merged) continue;
    merged.computeBoundingSphere();
    const m = new THREE.Mesh(merged, mesh.material);
    m.castShadow = mesh.castShadow;
    m.receiveShadow = mesh.receiveShadow;
    m.renderOrder = mesh.renderOrder;
    m.matrixAutoUpdate = false;
    out.add(m);
  }
  return out;
}

/** Frees all geometries in a group (materials are owned by the MaterialKit). */
export function disposeGroup(obj: THREE.Object3D) {
  obj.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh && !mesh.geometry.userData.shared) mesh.geometry.dispose();
  });
}
