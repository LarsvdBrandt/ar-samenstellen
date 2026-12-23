import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeByMaterial, P, type Geometry } from "./model";

/**
 * Luxury garden furniture under the veranda, laid out for its size (decoration only, built in
 * code: no downloads). The set grows with the veranda:
 *   - small or shallow: two lounge chairs with a side table (one chair when narrow), or a lounge
 *     sofa between two side tables when the veranda is wide but too shallow for a dining set;
 *   - medium: a teak dining table with 4 to 8 chairs, laid with plates, a runner and lanterns;
 *   - large: a lounge corner (sofa of 2–5 seats, coffee table with books, armchairs when deep
 *     enough, a throw on the sofa) on the left and the dining set on the right, each on its rug.
 * Planters and floor lanterns go in free spots only: every piece claims its footprint, so nothing
 * stands in or against another piece at any size. In the evening the candles in the lanterns glow
 * and throw a warm pool of light on the floor (see setFurnitureEvening).
 *
 * Everything is built facing +z (towards the garden) at the origin and moved into place, then
 * merged per material: a whole set is a handful of draw calls.
 */

export interface Furniture {
  group: THREE.Group;
  /** Planter positions (world, top of the soil) for the plant model. */
  plants: THREE.Vector3[];
}

/* ---------------------------------------------------------------------------------------------
 * Materials (shared by every set, made once)
 * ------------------------------------------------------------------------------------------- */

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvasTexture(size: number, draw: (ctx: CanvasRenderingContext2D, s: number, r: () => number) => void, seed: number, color = true) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  draw(c.getContext("2d")!, size, rng(seed));
  const tex = new THREE.CanvasTexture(c);
  if (color) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

/** Oiled teak: warm brown with long, slightly wavy grain lines. */
function teakTexture() {
  return canvasTexture(256, (ctx, s, r) => {
    ctx.fillStyle = "#9b6a43";
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 70; i++) {
      const y = r() * s;
      ctx.strokeStyle = r() > 0.5 ? "rgba(70,40,20,0.35)" : "rgba(190,140,95,0.3)";
      ctx.lineWidth = 0.6 + r() * 1.6;
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= s; x += 16) ctx.lineTo(x, y + Math.sin(x * 0.03 + i) * 2.5 * r());
      ctx.stroke();
    }
  }, 11);
}

/** Flat-woven outdoor rug: sand field, a darker border and a fine weave. */
function rugTexture() {
  return canvasTexture(256, (ctx, s, r) => {
    ctx.fillStyle = "#d9d0c1";
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 2600; i++) {
      ctx.fillStyle = r() > 0.5 ? "rgba(255,255,255,0.18)" : "rgba(90,75,55,0.12)";
      ctx.fillRect(r() * s, r() * s, 2, 1);
    }
    ctx.strokeStyle = "#8f8270";
    ctx.lineWidth = s * 0.035;
    ctx.strokeRect(s * 0.06, s * 0.06, s * 0.88, s * 0.88);
    ctx.strokeStyle = "#b3a792";
    ctx.lineWidth = s * 0.012;
    ctx.strokeRect(s * 0.12, s * 0.12, s * 0.76, s * 0.76);
  }, 23);
}

/**
 * Outdoor upholstery (bump only, so one texture serves every fabric colour): a fine basket weave.
 * The light catches the threads the way it does on real cushions instead of on plastic.
 */
function weaveBump() {
  const tex = canvasTexture(128, (ctx, s, r) => {
    ctx.fillStyle = "#808080";
    ctx.fillRect(0, 0, s, s);
    const n = 32;
    const c = s / n;
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const v = (x + y) % 2 ? 150 : 105;
        const j = Math.round((r() - 0.5) * 18);
        ctx.fillStyle = `rgb(${v + j},${v + j},${v + j})`;
        ctx.fillRect(x * c, y * c, c, c);
      }
  }, 37, false);
  tex.repeat.set(6, 6);
  return tex;
}

/** Chunky knit for the throw: rows of V-shaped stitches. */
function knitTexture() {
  return canvasTexture(128, (ctx, s) => {
    ctx.fillStyle = "#b8aa94";
    ctx.fillRect(0, 0, s, s);
    const w = s / 8;
    const h = s / 10;
    for (let y = 0; y < 10; y++)
      for (let x = 0; x < 8; x++) {
        const cx = x * w + w / 2;
        ctx.strokeStyle = "rgba(255,250,240,0.35)";
        ctx.lineWidth = w * 0.28;
        ctx.beginPath();
        ctx.moveTo(cx - w * 0.38, y * h);
        ctx.lineTo(cx, y * h + h * 0.95);
        ctx.lineTo(cx + w * 0.38, y * h);
        ctx.stroke();
        ctx.strokeStyle = "rgba(70,55,40,0.25)";
        ctx.lineWidth = 1;
        ctx.stroke();
      }
  }, 41);
}

/** Soft round falloff for the pool of candle light on the floor. */
function poolTexture() {
  const tex = canvasTexture(64, (ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.35, "rgba(255,255,255,0.45)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  }, 1);
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

let mats: ReturnType<typeof makeMats> | null = null;

function makeMats() {
  const bump = weaveBump();
  const fabric = (color: string) => new THREE.MeshStandardMaterial({ color, roughness: 0.96, bumpMap: bump, bumpScale: 0.6 });
  return {
    teak: new THREE.MeshStandardMaterial({ map: teakTexture(), roughness: 0.62, color: "#ffffff" }),
    frame: new THREE.MeshStandardMaterial({ color: "#2c2f31", metalness: 0.45, roughness: 0.45 }),
    fabric: fabric("#e6e0d4"),
    rope: new THREE.MeshStandardMaterial({ color: "#c7b79c", roughness: 0.9 }),
    sage: fabric("#7f8d6c"),
    clay: fabric("#b5785b"),
    linen: fabric("#cfc6b6"),
    throw: new THREE.MeshStandardMaterial({ map: knitTexture(), roughness: 1 }),
    stone: new THREE.MeshStandardMaterial({ color: "#77716a", roughness: 0.55 }),
    ceramic: new THREE.MeshStandardMaterial({ color: "#3a3b3a", roughness: 0.38 }),
    plate: new THREE.MeshStandardMaterial({ color: "#f1eee8", roughness: 0.3 }),
    books: new THREE.MeshStandardMaterial({ color: "#5d6a73", roughness: 0.8 }),
    soil: new THREE.MeshStandardMaterial({ color: "#3b2d22", roughness: 1 }),
    rug: new THREE.MeshStandardMaterial({ map: rugTexture(), roughness: 1 }),
    /** Candle wax and flame: warm white by day, glowing in the evening. */
    candle: new THREE.MeshStandardMaterial({ color: "#f4ead8", roughness: 0.7, emissive: new THREE.Color("#ffa040"), emissiveIntensity: 0 }),
    /** Light pool on the floor (additive; only drawn in the evening). */
    pool: new THREE.MeshBasicMaterial({ map: poolTexture(), color: "#ffad55", transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, visible: false }),
  };
}

type Mats = ReturnType<typeof makeMats>;

/**
 * Day ↔ evening for the furniture: `k` 0 = day, 1 = evening (already eased). Only material values
 * change, so nothing recompiles while the light fades.
 */
export function setFurnitureEvening(k: number) {
  if (!mats) return;
  mats.candle.emissiveIntensity = 3.2 * k;
  mats.pool.opacity = 0.32 * k;
  mats.pool.visible = k > 0.001;
}

/* ---------------------------------------------------------------------------------------------
 * Pieces (each at the origin, facing +z, standing on y = 0)
 * ------------------------------------------------------------------------------------------- */

/** Rounded box; thin parts (legs, slats, rope: radius ≤ 1 cm) are plain boxes, the rounding would not show. */
function rbox(w: number, h: number, d: number, r: number, mat: THREE.Material, x: number, y: number, z: number) {
  const geo = r <= 0.01 ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2, h / 2, d / 2) * 0.999);
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function cyl(rt: number, rb: number, h: number, mat: THREE.Material, x: number, y: number, z: number, seg = 24) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Deep lounge sofa: low teak plinth, thick seat and back cushions, two scatter cushions. */
function sofa(m: Mats, seats: number, seatW = 0.78, arm = 0.2) {
  const g = new THREE.Group();
  const L = seats * seatW + 2 * arm;
  const D = 0.95;
  g.add(rbox(L, 0.14, D, 0.02, m.teak, 0, 0.1, 0));
  for (const s of [-1, 1]) for (const z of [-1, 1]) g.add(rbox(0.06, 0.04, 0.06, 0.01, m.frame, s * (L / 2 - 0.08), 0.02, z * (D / 2 - 0.08)));
  // arms and back frame in fabric-covered blocks
  for (const s of [-1, 1]) g.add(rbox(arm, 0.42, D, 0.06, m.fabric, s * (L / 2 - arm / 2), 0.38, 0));
  g.add(rbox(L - 2 * arm, 0.5, 0.2, 0.06, m.fabric, 0, 0.42, -D / 2 + 0.1));
  for (let i = 0; i < seats; i++) {
    const x = -L / 2 + arm + seatW * (i + 0.5);
    g.add(rbox(seatW - 0.02, 0.18, D - 0.24, 0.07, m.fabric, x, 0.26, 0.1));
    const back = rbox(seatW - 0.04, 0.46, 0.17, 0.08, m.fabric, x, 0.56, -D / 2 + 0.28);
    back.rotation.x = -0.18;
    g.add(back);
  }
  // scatter cushions in the corners
  const c1 = rbox(0.42, 0.4, 0.13, 0.06, m.sage, -L / 2 + arm + 0.26, 0.55, -D / 2 + 0.42);
  c1.rotation.set(-0.25, 0.3, 0.12);
  const c2 = rbox(0.42, 0.4, 0.13, 0.06, m.clay, L / 2 - arm - 0.26, 0.55, -D / 2 + 0.42);
  c2.rotation.set(-0.25, -0.3, -0.12);
  g.add(c1, c2);
  return { group: g, width: L, depth: D, arm };
}

/** Knitted throw folded over the right arm of a sofa, hanging down on the outside. */
function addThrow(m: Mats, s: ReturnType<typeof sofa>) {
  const x = s.width / 2 - s.arm / 2;
  const top = rbox(s.arm + 0.06, 0.035, 0.5, 0.015, m.throw, x, 0.605, 0.12);
  const side = rbox(0.035, 0.36, 0.5, 0.015, m.throw, s.width / 2 + 0.018, 0.44, 0.12);
  side.rotation.z = 0.04;
  // a fold that falls onto the seat
  const fold = rbox(0.24, 0.03, 0.46, 0.015, m.throw, x - s.arm / 2 - 0.1, 0.37, 0.14);
  fold.rotation.z = -0.22;
  s.group.add(top, side, fold);
}

/** Lounge armchair in the same style as the sofa. */
function armchair(m: Mats, accent: THREE.Material) {
  const g = sofa(m, 1, 0.7, 0.14).group;
  // one scatter cushion only: replace the second with the accent colour
  const cushions = g.children.slice(-2) as THREE.Mesh[];
  cushions[0].material = accent;
  g.remove(cushions[1]);
  return g;
}
const ARMCHAIR = { w: 0.98, d: 0.95 };

/** Low coffee table: teak frame with a stone top, a stack of books and a bowl. */
function coffeeTable(m: Mats, w: number, d: number) {
  const g = new THREE.Group();
  g.add(rbox(w, 0.04, d, 0.015, m.stone, 0, 0.34, 0));
  for (const s of [-1, 1]) g.add(rbox(0.06, 0.32, d - 0.06, 0.01, m.teak, s * (w / 2 - 0.08), 0.16, 0));
  g.add(rbox(w - 0.2, 0.02, d - 0.12, 0.005, m.teak, 0, 0.08, 0));
  // styling: a ceramic bowl, two books and a candle on the top
  g.add(cyl(0.13, 0.07, 0.07, m.ceramic, w * 0.18, 0.395, 0));
  const b1 = rbox(0.3, 0.035, 0.22, 0.004, m.books, -w * 0.2, 0.378, -0.04);
  b1.rotation.y = 0.12;
  const b2 = rbox(0.26, 0.03, 0.19, 0.004, m.plate, -w * 0.2, 0.41, -0.03);
  b2.rotation.y = -0.08;
  g.add(b1, b2, cyl(0.035, 0.035, 0.09, m.candle, -w * 0.2 + 0.06, 0.47, -0.02, 16));
  return g;
}

/** Round side table with a small candle. */
function sideTable(m: Mats) {
  const g = new THREE.Group();
  g.add(cyl(0.24, 0.24, 0.03, m.teak, 0, 0.5, 0, 32));
  g.add(cyl(0.03, 0.03, 0.48, m.frame, 0, 0.25, 0, 12));
  g.add(cyl(0.18, 0.2, 0.02, m.frame, 0, 0.01, 0, 24));
  g.add(cyl(0.035, 0.035, 0.08, m.candle, 0.06, 0.555, 0.03, 16));
  return g;
}
const SIDE_TABLE = 0.5;

/** Dining chair: dark aluminium frame, woven rope back, seat cushion, teak arm rests. */
function diningChair(m: Mats) {
  const g = new THREE.Group();
  const w = 0.56;
  const d = 0.56;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) g.add(rbox(0.03, 0.44, 0.03, 0.008, m.frame, sx * (w / 2 - 0.03), 0.22, sz * (d / 2 - 0.03)));
    // back post and arm rest
    g.add(rbox(0.03, 0.42, 0.03, 0.008, m.frame, sx * (w / 2 - 0.03), 0.63, -d / 2 + 0.03));
    g.add(rbox(0.05, 0.025, d - 0.04, 0.01, m.teak, sx * (w / 2 - 0.03), 0.66, 0));
  }
  g.add(rbox(w - 0.04, 0.03, d - 0.04, 0.01, m.frame, 0, 0.43, 0));
  g.add(rbox(w - 0.08, 0.06, d - 0.08, 0.025, m.fabric, 0, 0.475, 0.01));
  // rope back: horizontal bands
  for (let i = 0; i < 6; i++) g.add(rbox(w - 0.06, 0.035, 0.018, 0.008, m.rope, 0, 0.5 + i * 0.065, -d / 2 + 0.035));
  return g;
}
const CHAIR = 0.56;

/** Small table lantern: black frame, open sides, a candle inside. */
function tableLantern(m: Mats, h: number, y = 0) {
  const g = new THREE.Group();
  const w = h * 0.55;
  g.add(rbox(w, 0.015, w, 0.004, m.frame, 0, y + 0.008, 0));
  g.add(rbox(w, 0.02, w, 0.004, m.frame, 0, y + h - 0.01, 0));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(rbox(0.012, h, 0.012, 0.003, m.frame, (sx * (w - 0.012)) / 2, y + h / 2, (sz * (w - 0.012)) / 2));
  // roof and ring
  g.add(cyl(0.004, w * 0.62, h * 0.14, m.frame, 0, y + h + h * 0.07, 0, 4));
  g.add(cyl(w * 0.22, w * 0.22, 0.008, m.frame, 0, y + h * 1.17, 0, 12));
  g.add(cyl(w * 0.2, w * 0.2, h * 0.38, m.candle, 0, y + 0.015 + h * 0.19, 0, 16));
  return g;
}

/** Floor lantern with a candle, and the pool of its light on the floor (evening only). */
function floorLantern(m: Mats) {
  const g = tableLantern(m, 0.62);
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), m.pool);
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = 0.012;
  pool.renderOrder = 2;
  g.add(pool);
  return g;
}
const LANTERN = 0.36;

/** Teak dining table on two sledge frames, laid for the chairs around it (`settings`: chairs relative to the table). */
function diningTable(m: Mats, L: number, d: number, settings: { x: number; z: number; rot: number }[]) {
  const g = new THREE.Group();
  const slats = Math.max(4, Math.round(d / 0.12));
  const sw = d / slats;
  for (let i = 0; i < slats; i++) g.add(rbox(L, 0.035, sw - 0.006, 0.006, m.teak, 0, 0.74, -d / 2 + sw * (i + 0.5)));
  g.add(rbox(L - 0.1, 0.05, d - 0.1, 0.01, m.frame, 0, 0.7, 0));
  for (const s of [-1, 1]) {
    const x = s * (L / 2 - 0.22);
    g.add(rbox(0.05, 0.68, 0.05, 0.01, m.frame, x, 0.34, d / 2 - 0.12));
    g.add(rbox(0.05, 0.68, 0.05, 0.01, m.frame, x, 0.34, -d / 2 + 0.12));
    g.add(rbox(0.05, 0.03, d - 0.2, 0.01, m.frame, x, 0.015, 0));
  }
  const top = 0.7575;
  // linen runner down the middle, a vase and lanterns on it
  g.add(rbox(L - 0.3, 0.004, 0.34, 0.002, m.linen, 0, top + 0.002, 0));
  g.add(cyl(0.07, 0.09, 0.22, m.ceramic, 0, top + 0.11, 0));
  if (L >= 1.8) for (const s of [-1, 1]) g.add(place(tableLantern(m, 0.24, top), s * Math.min(0.55, L * 0.22), 0));
  // a plate at every seat, just inside the table edge in front of the chair
  for (const p of settings) {
    const head = Math.abs(Math.sin(p.rot)) > 0.5;
    const px = head ? Math.sign(p.x) * (L / 2 - 0.18) : p.x;
    const pz = head ? 0 : Math.sign(p.z) * (d / 2 - 0.18);
    g.add(cyl(0.135, 0.11, 0.015, m.plate, px, top + 0.0075, pz, 28));
    g.add(cyl(0.1, 0.085, 0.012, m.plate, px, top + 0.02, pz, 24));
  }
  return g;
}

/** Tall tapered planter (the viewer puts the plant model on top). */
function planter(m: Mats, r: number, h: number) {
  const g = new THREE.Group();
  g.add(cyl(r, r * 0.78, h, m.ceramic, 0, h / 2, 0, 28));
  g.add(cyl(r * 0.9, r * 0.9, 0.02, m.soil, 0, h - 0.03, 0, 24));
  return g;
}

function rug(m: Mats, w: number, d: number) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.008, d), m.rug);
  mesh.position.y = 0.004;
  mesh.receiveShadow = true;
  return mesh;
}

/* ---------------------------------------------------------------------------------------------
 * Layout
 * ------------------------------------------------------------------------------------------- */

function place(o: THREE.Object3D, x: number, z: number, rotY = 0) {
  o.position.set(x, o.position.y, z);
  o.rotation.y = rotY;
  return o;
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/**
 * Every piece is built once per shape (a chair, a 3-seat sofa, a 2.4 m table …) and kept merged per
 * material: a new layout only copies those vertices into place. That keeps a rebuild in the order of
 * milliseconds, so the set can follow the size while a slider is dragged.
 */
const pieces = new Map<string, THREE.Mesh[]>();

function piece(key: string | null, build: () => THREE.Object3D) {
  const hit = key ? pieces.get(key) : undefined;
  if (hit) return hit;
  const src = new THREE.Group();
  src.add(build());
  const meshes = mergeByMaterial(src).children as THREE.Mesh[];
  src.traverse((o) => (o as THREE.Mesh).isMesh && (o as THREE.Mesh).geometry.dispose());
  if (key) pieces.set(key, meshes);
  return meshes;
}

interface Item {
  meshes: THREE.Mesh[];
  matrix: THREE.Matrix4;
  /** Built for this layout only (a rug): its geometry is freed after assembling. */
  once: boolean;
}

/** Copies all items into one mesh per material (and shadow / render-order settings). */
function assemble(items: Item[]) {
  const buckets = new Map<string, { proto: THREE.Mesh; parts: { geo: THREE.BufferGeometry; e: number[] }[]; n: number }>();
  for (const it of items)
    for (const mesh of it.meshes) {
      const key = `${(mesh.material as THREE.Material).uuid}|${mesh.castShadow}|${mesh.receiveShadow}|${mesh.renderOrder}`;
      let b = buckets.get(key);
      if (!b) buckets.set(key, (b = { proto: mesh, parts: [], n: 0 }));
      b.parts.push({ geo: mesh.geometry, e: it.matrix.elements });
      b.n += mesh.geometry.attributes.position.count;
    }
  const out = new THREE.Group();
  for (const { proto, parts, n } of buckets.values()) {
    const pos = new Float32Array(n * 3);
    const nor = new Float32Array(n * 3);
    const uv = new Float32Array(n * 2);
    let o = 0;
    for (const { geo, e } of parts) {
      const p = geo.attributes.position.array as Float32Array;
      const q = geo.attributes.normal.array as Float32Array;
      // placement = rotation about y + translation: normals take the same rotation
      for (let i = 0; i < p.length; i += 3) {
        const x = p[i], y = p[i + 1], z = p[i + 2];
        pos[o + i] = e[0] * x + e[4] * y + e[8] * z + e[12];
        pos[o + i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
        pos[o + i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
        const a = q[i], b = q[i + 1], c = q[i + 2];
        nor[o + i] = e[0] * a + e[4] * b + e[8] * c;
        nor[o + i + 1] = e[1] * a + e[5] * b + e[9] * c;
        nor[o + i + 2] = e[2] * a + e[6] * b + e[10] * c;
      }
      uv.set(geo.attributes.uv.array as Float32Array, (o / 3) * 2);
      o += p.length;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, proto.material);
    mesh.castShadow = proto.castShadow;
    mesh.receiveShadow = proto.receiveShadow;
    mesh.renderOrder = proto.renderOrder;
    mesh.matrixAutoUpdate = false;
    out.add(mesh);
  }
  for (const it of items) if (it.once) it.meshes.forEach((m) => m.geometry.dispose());
  return out;
}

/** Floor plan: the free area under the roof, the footprints already taken and the pieces placed. */
class Plan {
  private taken: { x0: number; x1: number; z0: number; z1: number }[] = [];
  readonly items: Item[] = [];
  constructor(
    readonly left: number,
    readonly right: number,
    readonly back: number,
    readonly front: number,
    /** World z of the back of the veranda. */
    readonly z0: number,
  ) {}
  /** Places a piece without claiming floor (rugs). `key` null: built for this layout only. */
  put(key: string | null, build: () => THREE.Object3D, x: number, z: number, rot = 0) {
    const matrix = new THREE.Matrix4().makeRotationY(rot).setPosition(x, 0, this.z0 + z);
    this.items.push({ meshes: piece(key, build), matrix, once: !key });
  }
  /** Adds a piece, claiming its footprint (`w` × `d` before rotation; quarter turns swap them). */
  add(key: string, build: () => THREE.Object3D, x: number, z: number, rot: number, w: number, d: number) {
    const turned = Math.abs(Math.sin(rot)) > 0.5;
    const hw = (turned ? d : w) / 2;
    const hd = (turned ? w : d) / 2;
    this.taken.push({ x0: x - hw, x1: x + hw, z0: z - hd, z1: z + hd });
    this.put(key, build, x, z, rot);
  }
  /** True when a square of size `s` around (x, z) is inside the floor and clear of every piece. */
  free(x: number, z: number, s: number, gap = 0.08) {
    const h = s / 2;
    if (x - h < this.left || x + h > this.right || z - h < this.back || z + h > this.front) return false;
    return this.taken.every((t) => x + h + gap <= t.x0 || x - h - gap >= t.x1 || z + h + gap <= t.z0 || z - h - gap >= t.z1);
  }
  /** Puts something square of size `s` on the first free spot; the spot, or null when none is free. */
  accent(spots: [number, number][], s: number, key: string, build: () => THREE.Object3D) {
    const spot = spots.find(([x, z]) => this.free(x, z, s));
    if (!spot) return null;
    this.add(key, build, spot[0], spot[1], 0, s, s);
    return spot;
  }
}

const SOFA = { seatW: 0.78, arm: 0.2, depth: 0.95 };
const sofaWidth = (seats: number) => seats * SOFA.seatW + 2 * SOFA.arm;
const loungeSofa = (m: Mats, seats: number) => () => {
  const s = sofa(m, seats);
  addThrow(m, s);
  return s.group;
};

/** Dining set centred on (cx, cz) within a zone `zw` wide and `zd` deep; false when it does not fit. */
function diningSet(m: Mats, plan: Plan, cx: number, cz: number, zw: number, zd: number) {
  const td = 0.95;
  if (zd < td + 2 * 0.62 + 0.2 || zw < 1.9) return false;
  // table length grows with the room: room for head chairs when wide enough
  const heads = zw >= 3.6;
  const L = Math.round(clamp(zw - (heads ? 1.5 : 0.5), 1.4, 3.2) * 5) / 5;
  const perSide = Math.max(2, Math.floor((L - 0.25) / 0.68));
  const rw = Math.min(zw, L + 1.7);
  const rd = Math.min(zd, td + 2.0);
  plan.put(null, () => rug(m, rw, rd), cx, cz);
  const step = L / perSide;
  // chair positions relative to the table centre, each facing the table
  const seats: { x: number; z: number; rot: number }[] = [];
  for (let i = 0; i < perSide; i++) {
    const x = -L / 2 + step * (i + 0.5);
    seats.push({ x, z: -td / 2 - 0.2, rot: 0 }, { x, z: td / 2 + 0.2, rot: Math.PI });
  }
  if (heads) seats.push({ x: -L / 2 - 0.3, z: 0, rot: Math.PI / 2 }, { x: L / 2 + 0.3, z: 0, rot: -Math.PI / 2 });
  plan.add(`table|${L}|${perSide}|${heads}`, () => diningTable(m, L, td, seats), cx, cz, 0, L, td);
  for (const s of seats) plan.add("chair", () => diningChair(m), cx + s.x, cz + s.z, s.rot, CHAIR, CHAIR);
  return true;
}

/** Lounge corner against the back, in a zone from x0 to x0 + zw and z from back to back + zd. */
function loungeSet(m: Mats, plan: Plan, x0: number, zw: number, back: number, zd: number) {
  const seats = clamp(Math.floor((zw - 0.5) / 0.78), 2, 5);
  const width = sofaWidth(seats);
  const cx = x0 + zw / 2;
  plan.add(`sofa|${seats}`, loungeSofa(m, seats), cx, back + SOFA.depth / 2, 0, width + 0.04, SOFA.depth);
  const ctW = clamp(width * 0.5, 0.9, 1.6);
  const ctZ = back + SOFA.depth + 0.55;
  plan.add(`coffee|${ctW.toFixed(3)}`, () => coffeeTable(m, ctW, 0.7), cx, ctZ, 0, ctW, 0.7);
  // armchairs opposite the sofa when deep enough
  if (zd >= SOFA.depth + 0.55 + 0.35 + 1.25) {
    const az = ctZ + 0.35 + 0.65;
    plan.add("arm|sage", () => armchair(m, m.sage), cx - 0.6, az, Math.PI, ARMCHAIR.w, ARMCHAIR.d);
    plan.add("arm|clay", () => armchair(m, m.clay), cx + 0.6, az, Math.PI, ARMCHAIR.w, ARMCHAIR.d);
  }
  const rw = Math.min(zw, width + 0.6);
  const rd = Math.min(zd, 2.9);
  plan.put(null, () => rug(m, rw, rd), cx, back + rd / 2 + 0.05);
  return { cx, width };
}

/** Builds the set for this veranda (world coordinates, z0 included). */
export function buildFurniture(g: Geometry): Furniture {
  const m = (mats ??= makeMats());
  const plants: THREE.Vector3[] = [];

  // free floor under the roof: inside the posts / side walls, behind the front posts
  const back = (g.free ? P.postDepth : 0) + 0.15;
  const front = g.D - P.postDepth - 0.2;
  const left = -g.W / 2 + P.post + 0.12;
  const right = g.W / 2 - P.post - 0.12;
  const iw = right - left;
  const id = front - back;
  const plan = new Plan(left, right, back, front, g.z0);

  const corners = (inset: number): [number, number][] => [
    [left + inset, back + inset],
    [right - inset, back + inset],
    [left + inset, front - inset],
    [right - inset, front - inset],
  ];
  const addPlanter = (spots: [number, number][], big: boolean) => {
    const r = big ? 0.24 : 0.19;
    const h = big ? 0.62 : 0.48;
    const spot = plan.accent(spots, 2 * r, big ? "planter|big" : "planter|small", () => planter(m, r, h));
    if (spot) plants.push(new THREE.Vector3(spot[0], h - 0.03, g.z0 + spot[1]));
  };
  // the lanterns go beside the seating first, otherwise in a corner
  const lanterns = (near: [number, number][], n: number) => {
    const spots = [...near, ...corners(LANTERN / 2 + 0.05)];
    for (let i = 0; i < n; i++) plan.accent(spots, LANTERN, "lantern", () => floorLantern(m));
  };

  if (iw >= 5.6 && id >= 2.5) {
    // large: lounge left, dining right
    const lw = clamp(iw * 0.48, 2.6, 5.2);
    const lounge = loungeSet(m, plan, left, lw, back, id);
    const dw = iw - lw - 0.3;
    diningSet(m, plan, right - dw / 2, back + id / 2, dw, id);
    addPlanter(corners(0.3), true);
    addPlanter([[left + lw + 0.15, back + 0.3], ...corners(0.3)], iw < 8);
    if (iw >= 8) addPlanter(corners(0.3), true);
    const z = back + 0.3;
    lanterns(
      [
        [lounge.cx - lounge.width / 2 - 0.3, z],
        [lounge.cx + lounge.width / 2 + 0.3, z],
      ],
      2,
    );
  } else if (iw >= 3.2 && diningSet(m, plan, (left + right) / 2, back + id / 2, iw, id)) {
    // medium: dining set
    if (iw >= 4.2) {
      addPlanter(corners(0.3), true);
      addPlanter(corners(0.3), true);
    }
    lanterns([], iw >= 4.2 ? 2 : 1);
  } else if (iw >= 3.4 && id >= 1.3) {
    // wide but shallow: a lounge sofa facing the garden between two side tables
    const seats = clamp(Math.floor((iw - 1.4) / 0.78), 2, 4);
    const width = sofaWidth(seats);
    const cx = (left + right) / 2;
    plan.add(`sofa|${seats}`, loungeSofa(m, seats), cx, back + SOFA.depth / 2, 0, width + 0.04, SOFA.depth);
    for (const side of [-1, 1]) {
      const x = cx + side * (width / 2 + 0.32);
      if (plan.free(x, back + 0.4, SIDE_TABLE)) plan.add("side", () => sideTable(m), x, back + 0.4, 0, SIDE_TABLE, SIDE_TABLE);
    }
    const rw = Math.min(iw, width + 1.4);
    const rd = Math.min(id, 2.2);
    plan.put(null, () => rug(m, rw, rd), cx, back + rd / 2);
    addPlanter(corners(0.3), false);
    lanterns([], 1);
  } else {
    // small: lounge chairs facing the garden with a side table
    const cx = (left + right) / 2;
    const z = back + 0.5;
    // armchairs are ~1 m wide: two with the side table between them from 2.6 m inner width
    if (iw >= 2.6) {
      plan.add("arm|sage", () => armchair(m, m.sage), cx - 0.8, z, 0, ARMCHAIR.w, ARMCHAIR.d);
      plan.add("arm|clay", () => armchair(m, m.clay), cx + 0.8, z, 0, ARMCHAIR.w, ARMCHAIR.d);
      plan.add("side", () => sideTable(m), cx, z, 0, SIDE_TABLE, SIDE_TABLE);
    } else {
      plan.add("arm|sage", () => armchair(m, m.sage), cx - 0.3, z, 0, ARMCHAIR.w, ARMCHAIR.d);
      plan.add("side", () => sideTable(m), cx + 0.5, z, 0, SIDE_TABLE, SIDE_TABLE);
    }
    const rw = Math.min(iw, 2.8);
    const rd = Math.min(id, 2.0);
    plan.put(null, () => rug(m, rw, rd), cx, back + rd / 2);
    addPlanter(corners(0.25), false);
    lanterns([], 1);
  }

  const group = assemble(plan.items);
  // the light pools neither cast nor take shadows (they are light themselves)
  group.children.forEach((c) => {
    const mesh = c as THREE.Mesh;
    if (mesh.material === m.pool) mesh.castShadow = mesh.receiveShadow = false;
  });
  group.name = "furniture";
  return { group, plants };
}
