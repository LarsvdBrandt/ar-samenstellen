import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { MaterialKit } from "./model";

/**
 * Static scene around the veranda: "het BTN-huis", a modern Dutch barn house (schuurwoning) in
 * the polder. Built once; it never changes with the veranda.
 *
 * The house shows everything Bouw Team Nederland builds: a long barn with black-stained boards
 * and a steep anthracite roof with two BTN dormers and in-roof solar panels, anthracite aluminium
 * frames, and on the right a wing whose fully glazed gable faces the garden. The garden: light
 * stone terrace, a deck in front of the glass gable, a gravel drive, a ditch with pollard willows
 * and reeds, and poplars on the horizon.
 *
 * Everything is procedural (geometry + small canvas textures): nothing is downloaded, so the scene
 * adds no weight to the page and is ready as soon as the script runs.
 *
 * Sizes are chosen for the largest veranda (12 × 6 m, wall profile up to ≈ 3.45 m):
 *  - the barn façade is 14 m wide (x −7 … 7), so a 12 m veranda keeps 1 m on each side and never
 *    reaches the glass gable of the wing (x 7 … 13);
 *  - the eaves start at 3.66 m, above any wall profile or sun-shade cassette;
 *  - the terrace is 16 × 8 m, so the veranda and its dimension lines always stand on stone;
 *  - tall things stand behind the façade line, beside the garden or along the ditch; in
 *    front of the veranda nothing is higher than 0.8 m within the camera range (up to ≈ 51 m), so the
 *    ditch with its willows lies beyond it.
 *
 * Axes as in model.ts: x = width, z = depth (façade at z = 0, garden towards +z), y = up.
 * All meshes are merged per material, so the whole scene costs only a couple of dozen draw calls.
 */

export const HOUSE = { width: 14, depth: 10 };
export const TERRACE = { width: 16, depth: 8 };

/** Façade wall thickness (z −0.3 … 0). */
const T = 0.3;
/** Barn: top of the façade, roof pitch 45°, eave overhang, slab thickness. */
const BARN = { x0: -7, x1: 7, top: 3.7, slope: 1, over: 0.3, thick: 0.16 };
const RIDGE_Z = -(HOUSE.depth + T) / 2;
/** Underside of the barn roof at the eave (z = over); the ridge height follows from the pitch (see roofAt). */
const EAVE_Y = BARN.top + 0.1;
/** Wing with the glass gable: x range, depth, ridge in the middle, same pitch. */
const WING = { x0: 7, x1: 13, back: -12, over: 0.3 };
const WING_MID = (WING.x0 + WING.x1) / 2;
const WING_RIDGE = BARN.top + 0.4 + (WING_MID - WING.x0); // underside at the ridge (45°)

export interface Environment {
  group: THREE.Group;
  sky: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  /** De materialen per onderdeel (de dakkapel-viewer vervangt ze door fotorealistische). */
  materials: Record<string, THREE.Material>;
  /** Het huis (schuur) als eigen groep, alleen als er een `roof` is meegegeven. */
  barn?: THREE.Group;
  /** Het huis opnieuw bouwen met een andere dakhelling (met de oorspronkelijke materialen). */
  rebuildBarn: (roof: Roof, solarFrom?: number) => THREE.Group;
  dispose: () => void;
}

/* ---------------------------------------------------------------------------------------------
 * Deterministic randomness (the scene looks the same on every load)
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

/* ---------------------------------------------------------------------------------------------
 * Textures (canvas, so no extra downloads)
 * ------------------------------------------------------------------------------------------- */

function canvasTexture(size: number, draw: (ctx: CanvasRenderingContext2D, s: number, r: () => number) => void, seed: number, anisotropy: number) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d")!;
  draw(ctx, size, rng(seed));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = anisotropy;
  return tex;
}

function speckle(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, n: number, r: () => number, light: string, dark: string, alpha: number) {
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = r() > 0.5 ? light : dark;
    ctx.globalAlpha = alpha * (0.4 + r() * 0.6);
    const s = 1 + r() * 2;
    ctx.fillRect(x + r() * w, y + r() * h, s, s);
  }
  ctx.globalAlpha = 1;
}

type Rgb = [number, number, number];
const rgb = ([r, g, b]: Rgb, k = 1) => `rgb(${Math.round(r * k)},${Math.round(g * k)},${Math.round(b * k)})`;

/** Black-stained vertical boards of 12 cm with grain and shadow gaps (tile = 0.6 m). */
function boardTexture(r: () => number, a: number, size: number) {
  return canvasTexture(size, (ctx, s) => {
    const n = 5, pw = s / n, groove = Math.max(2, Math.round(s / 170));
    for (let i = 0; i < n; i++) {
      const base: Rgb = [36, 34, 32];
      ctx.fillStyle = rgb(base, 0.9 + r() * 0.2);
      ctx.fillRect(i * pw, 0, pw, s);
      for (let k = 0; k < 70; k++) {
        ctx.fillStyle = r() > 0.55 ? "rgba(255,240,220,0.04)" : "rgba(0,0,0,0.1)";
        ctx.fillRect(i * pw + r() * pw, 0, 1 + r(), s);
      }
      ctx.fillStyle = "rgba(0,0,0,0.75)";
      ctx.fillRect(i * pw, 0, groove, s);
      ctx.fillStyle = "rgba(255,255,255,0.05)";
      ctx.fillRect(i * pw + groove, 0, 1, s);
    }
  }, 61, a);
}

/**
 * Flat anthracite ceramic roof tiles, 33 × 33 cm in half bond: 6 × 6 per tile (tile = 2 m), so
 * the repeat is too large to notice. Each tile has its own shade and a faint sheen.
 */
function roofTexture(r: () => number, a: number, size: number) {
  return canvasTexture(size, (ctx, s) => {
    ctx.fillStyle = "#121314";
    ctx.fillRect(0, 0, s, s);
    const rows = 6, cols = 6, rh = s / rows, cw = s / cols, g = Math.max(2, Math.round(s / 340));
    for (let row = 0; row < rows; row++) {
      const off = row % 2 ? cw / 2 : 0;
      for (let i = 0; i < cols; i++) {
        const x = i * cw + off, tone: Rgb = [46, 49, 52], k = 0.84 + r() * 0.22;
        for (const dx of x + cw > s ? [0, -s] : [0]) {
          const tx = x + dx + g / 2, ty = row * rh, w = cw - g, h = rh - g;
          ctx.fillStyle = rgb(tone, k);
          ctx.fillRect(tx, ty, w, h);
          // the tile above overlaps the top; the thick lower edge catches light, then shades
          const v = ctx.createLinearGradient(0, ty, 0, ty + h);
          v.addColorStop(0, "rgba(0,0,0,0.35)");
          v.addColorStop(0.18, "rgba(0,0,0,0)");
          v.addColorStop(0.86, "rgba(255,255,255,0.06)");
          v.addColorStop(0.93, "rgba(255,255,255,0.1)");
          v.addColorStop(1, "rgba(0,0,0,0.35)");
          ctx.fillStyle = v;
          ctx.fillRect(tx, ty, w, h);
          // faint glazed sheen across the tile
          const sh = ctx.createLinearGradient(tx, ty, tx + w, ty + h);
          sh.addColorStop(0, `rgba(255,255,255,${(0.02 + r() * 0.05).toFixed(3)})`);
          sh.addColorStop(1, "rgba(255,255,255,0)");
          ctx.fillStyle = sh;
          ctx.fillRect(tx, ty, w, h);
          speckle(ctx, tx, ty, w, h, Math.round((w * h) / 60), r, "#7d848a", "#08090a", 0.1);
        }
      }
    }
  }, 23, a);
}

/** Hardwood deck boards of 14 cm along x (tile = 1.4 m). */
function deckTexture(r: () => number, a: number, size: number) {
  return canvasTexture(size, (ctx, s) => {
    ctx.fillStyle = "#2a1d14";
    ctx.fillRect(0, 0, s, s);
    const n = 10, bh = s / n, gap = Math.max(2, Math.round(s / 170));
    for (let i = 0; i < n; i++) {
      const base: Rgb = [146, 106, 74];
      const cut = r() * s;
      for (const [x0, x1] of [[0, cut], [cut, s]]) {
        ctx.fillStyle = rgb(base, 0.82 + r() * 0.3);
        ctx.fillRect(x0 + 1, i * bh + gap, x1 - x0 - 2, bh - gap);
      }
      for (let k = 0; k < 30; k++) {
        ctx.fillStyle = r() > 0.5 ? "rgba(255,230,200,0.06)" : "rgba(40,20,10,0.12)";
        ctx.fillRect(0, i * bh + gap + r() * (bh - gap), s, 1);
      }
    }
  }, 71, a);
}

/** Warm beige gravel (tile = 1 m). */
function gravelTexture(r: () => number, a: number) {
  return canvasTexture(256, (ctx, s) => {
    ctx.fillStyle = "#b9ad97";
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 5000; i++) {
      const v = 150 + r() * 80;
      ctx.fillStyle = `rgb(${Math.round(v)},${Math.round(v * 0.93)},${Math.round(v * 0.82)})`;
      ctx.beginPath();
      ctx.ellipse(r() * s, r() * s, 1 + r() * 2, 1 + r() * 1.5, r() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  }, 73, a);
}

/** One full-black solar panel (landscape): 10 × 6 cells with fine lines (mapped once per panel). */
function solarTexture(a: number) {
  return canvasTexture(256, (ctx, s) => {
    ctx.fillStyle = "#0b0d10";
    ctx.fillRect(0, 0, s, s);
    const m = 4, cols = 10, rows = 6, cw = (s - m * 2) / cols, ch = (s - m * 2) / rows;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const g = ctx.createLinearGradient(0, m + y * ch, 0, m + (y + 1) * ch);
        g.addColorStop(0, "#1a2130");
        g.addColorStop(1, "#0f141d");
        ctx.fillStyle = g;
        ctx.fillRect(m + x * cw + 1, m + y * ch + 1, cw - 2, ch - 2);
      }
    }
  }, 79, a);
}

/** Light natural-stone terrace tiles 100 × 50 cm in half bond, 2 × 4 per tile (tile = 2 m). */
function terraceTexture(r: () => number, a: number, size: number) {
  return canvasTexture(size, (ctx, s) => {
    ctx.fillStyle = "#a39a8c";
    ctx.fillRect(0, 0, s, s);
    const tw = s / 2, th = s / 4, g = Math.max(1, Math.round(s / 512));
    for (let row = 0; row < 4; row++) {
      const off = row % 2 ? tw / 2 : 0;
      for (let i = 0; i < 2; i++) {
        const x = i * tw + off, k = 0.95 + r() * 0.08;
        const spots = Array.from({ length: 5 }, () => [r(), r(), r(), r() > 0.5] as const);
        for (const dx of x + tw > s ? [0, -s] : [0]) {
          const bx = x + dx + g, by = row * th + g, w = tw - g * 2, h = th - g * 2;
          ctx.fillStyle = rgb([218, 210, 196], k);
          ctx.fillRect(bx, by, w, h);
          speckle(ctx, bx, by, w, h, Math.round((w * h) / 90), r, "#ffffff", "#857a6a", 0.08);
          for (const [px, py, pr, light] of spots) {
            const cx = bx + px * w, cy = by + py * h, rad = h * (0.4 + pr * 0.6);
            const grd = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
            grd.addColorStop(0, light ? "rgba(255,255,255,0.07)" : "rgba(110,96,76,0.07)");
            grd.addColorStop(1, "rgba(0,0,0,0)");
            ctx.fillStyle = grd;
            ctx.fillRect(bx, by, w, h);
          }
        }
      }
    }
  }, 37, a);
}

/** Meadow grass: fine blades over soft patches, no mowing stripes (tile = 3 m). */
function lawnTexture(r: () => number, a: number, size: number) {
  return canvasTexture(size, (ctx, s) => {
    ctx.fillStyle = "#76a24d";
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 14; i++) {
      const cx = r() * s, cy = r() * s, rad = s * (0.2 + r() * 0.25), tone = r() > 0.5 ? "rgba(150,180,90,0.1)" : "rgba(70,110,40,0.08)";
      for (const ox of [-s, 0, s]) {
        for (const oy of [-s, 0, s]) {
          const grd = ctx.createRadialGradient(cx + ox, cy + oy, 0, cx + ox, cy + oy, rad);
          grd.addColorStop(0, tone);
          grd.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = grd;
          ctx.fillRect(cx + ox - rad, cy + oy - rad, rad * 2, rad * 2);
        }
      }
    }
    // blades: thin slanted strokes in five tones, darker ones first so the light tips sit on top
    const tones = ["#3f6a2a", "#557f36", "#6c9a44", "#8fbb5e", "#b3d07c"];
    const n = Math.round((s * s) / 12);
    ctx.lineCap = "round";
    for (let t = 0; t < tones.length; t++) {
      ctx.strokeStyle = tones[t];
      ctx.globalAlpha = t < 2 ? 0.5 : 0.4;
      ctx.lineWidth = Math.max(1, s / 700);
      ctx.beginPath();
      for (let i = 0; i < n / tones.length; i++) {
        const x = r() * s, y = r() * s, len = (s / 512) * (3 + r() * 5), lean = (r() - 0.5) * len * 0.8;
        ctx.moveTo(x, y);
        ctx.lineTo(x + lean, y - len);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }, 41, a);
}

/**
 * Leaf atlas for the tree crowns: 2 × 2 clusters of leaves on a transparent background, each
 * with a few twigs. Mapped onto small cards that are scattered through a crown.
 */
function leafAtlas(r: () => number, a: number, size: number) {
  const tex = canvasTexture(size, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    const cell = s / 2;
    const greens: Rgb[] = [[58, 92, 38], [74, 112, 46], [92, 132, 56], [112, 150, 66], [134, 168, 80]];
    for (let c = 0; c < 4; c++) {
      const ox = (c % 2) * cell, oy = Math.floor(c / 2) * cell, cx = ox + cell / 2, cy = oy + cell / 2;
      ctx.strokeStyle = "#4a3a2c";
      ctx.lineWidth = Math.max(1, cell / 90);
      ctx.beginPath();
      for (let k = 0; k < 3; k++) {
        const ang = r() * Math.PI * 2;
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(ang) * cell * 0.38, cy + Math.sin(ang) * cell * 0.38);
      }
      ctx.stroke();
      const leaves = 110;
      for (let i = 0; i < leaves; i++) {
        // denser in the middle, ragged at the edge; never closer than 4 % to the cell border
        const d = Math.sqrt(r()) * cell * 0.42, ang = r() * Math.PI * 2;
        const x = cx + Math.cos(ang) * d, y = cy + Math.sin(ang) * d;
        const len = cell * (0.045 + r() * 0.035), wid = len * (0.42 + r() * 0.15);
        const tone = greens[Math.floor(r() * greens.length)];
        ctx.fillStyle = rgb(tone, 0.9 + r() * 0.2);
        ctx.beginPath();
        ctx.ellipse(x, y, len, wid, r() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
        // light midrib on some leaves
        if (r() > 0.6) {
          ctx.fillStyle = "rgba(255,255,230,0.12)";
          ctx.beginPath();
          ctx.ellipse(x, y, len * 0.8, wid * 0.18, r() * Math.PI, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }, 67, a);
  // cards are cut out with alphaTest: keep the cut sharp, no wrapping into the next cell
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * Tree crown made of leaf cards: `count` small quads spread through an ellipsoid (most near its
 * surface), each with an outward normal so the crown is lit like a soft round volume. Every card
 * is two quads back to back, so it can stay single-sided (correct normals from both sides).
 */
function foliage(center: [number, number, number], radii: [number, number, number], count: number, size: number, seed: number) {
  const r = rng(seed);
  const quads = count * 2;
  const pos = new Float32Array(quads * 4 * 3), nor = new Float32Array(quads * 4 * 3), uv = new Float32Array(quads * 4 * 2);
  const index: number[] = [];
  const q = new THREE.Quaternion(), e = new THREE.Euler();
  const ax = new THREE.Vector3(), ay = new THREE.Vector3(), n = new THREE.Vector3(), c = new THREE.Vector3();
  let quad = 0;
  for (let i = 0; i < count; i++) {
    let x = 0, y = 0, z = 0, l = 2;
    while (l > 1 || l < 1e-4) { x = r() * 2 - 1; y = r() * 2 - 1; z = r() * 2 - 1; l = x * x + y * y + z * z; }
    const len = Math.sqrt(l), t = 0.55 + 0.45 * Math.pow(r(), 0.5); // biased towards the shell
    n.set(x / len, y / len, z / len);
    c.set(center[0] + n.x * t * radii[0], center[1] + n.y * t * radii[1], center[2] + n.z * t * radii[2]);
    n.y += 0.35; // a little more light from above
    n.normalize();
    const s = size * (0.75 + r() * 0.5);
    e.set(r() * Math.PI, r() * Math.PI * 2, r() * Math.PI);
    q.setFromEuler(e);
    ax.set(s / 2, 0, 0).applyQuaternion(q);
    ay.set(0, s / 2, 0).applyQuaternion(q);
    const cellIndex = Math.floor(r() * 4), u0 = (cellIndex % 2) * 0.5, v0 = Math.floor(cellIndex / 2) * 0.5;
    for (const flip of [1, -1]) {
      const corners = [
        [-1, -1], [1, -1], [1, 1], [-1, 1],
      ];
      corners.forEach(([sx, sy], k) => {
        const o = (quad * 4 + k) * 3;
        pos[o] = c.x + ax.x * sx * flip + ay.x * sy;
        pos[o + 1] = c.y + ax.y * sx * flip + ay.y * sy;
        pos[o + 2] = c.z + ax.z * sx * flip + ay.z * sy;
        nor[o] = n.x; nor[o + 1] = n.y; nor[o + 2] = n.z;
        const ou = (quad * 4 + k) * 2;
        uv[ou] = u0 + (sx * flip > 0 ? 0.5 : 0);
        uv[ou + 1] = v0 + (sy > 0 ? 0.5 : 0);
      });
      const base = quad * 4;
      index.push(base, base + 1, base + 2, base, base + 2, base + 3);
      quad++;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

/**
 * Breaks up the repeat of a ground texture: large, soft patches of darker and drier grass from
 * world-space noise, added in the shader (no extra texture).
 */
function antiTile(mat: THREE.MeshLambertMaterial, scale: number) {
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vGroundXZ;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvGroundXZ = (modelMatrix * vec4(transformed, 1.0)).xz;");
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec2 vGroundXZ;
        float gHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float gNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(gHash(i), gHash(i + vec2(1.0, 0.0)), u.x), mix(gHash(i + vec2(0.0, 1.0)), gHash(i + vec2(1.0, 1.0)), u.x), u.y);
        }`,
      )
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        float gA = gNoise(vGroundXZ * ${scale.toFixed(3)}) * 0.65 + gNoise(vGroundXZ * ${(scale * 3.1).toFixed(3)}) * 0.35;
        float gB = gNoise(vGroundXZ * ${(scale * 0.7).toFixed(3)} + 31.7);
        diffuseColor.rgb *= mix(0.82, 1.08, gA);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.12, 1.06, 0.78), smoothstep(0.62, 0.85, gB) * 0.6);`,
      );
  };
  mat.customProgramCacheKey = () => `antitile-${scale}`;
}

/** Dense leaves for the clipped box balls: small ellipses in three tones over a base colour. */
function leafTexture(r: () => number, a: number, base: string, tones: [string, string, string], seed: number) {
  return canvasTexture(256, (ctx, s) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 2600; i++) {
      const v = r();
      ctx.fillStyle = v > 0.7 ? tones[0] : v > 0.35 ? tones[1] : tones[2];
      ctx.beginPath();
      ctx.ellipse(r() * s, r() * s, 2 + r() * 3, 1 + r() * 2, r() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  }, seed, a);
}

/* ---------------------------------------------------------------------------------------------
 * Building blocks
 * ------------------------------------------------------------------------------------------- */

interface Part {
  geometry: THREE.BufferGeometry;
  matrix: THREE.Matrix4;
  material: THREE.Material;
  /** Planar world-space UVs with this tile size (m); undefined = keep the geometry's UVs. */
  tile?: number;
  cast: boolean;
}

interface PartOptions {
  rot?: [number, number, number];
  scale?: [number, number, number];
  tile?: number;
  cast?: boolean;
}

export class Builder {
  parts: Part[] = [];

  add(geometry: THREE.BufferGeometry, material: THREE.Material, pos: [number, number, number], opts: PartOptions = {}) {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...pos),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...(opts.rot ?? [0, 0, 0]))),
      new THREE.Vector3(...(opts.scale ?? [1, 1, 1])),
    );
    this.parts.push({ geometry, matrix: m, material, tile: opts.tile, cast: opts.cast ?? true });
  }

  box(w: number, h: number, d: number, material: THREE.Material, pos: [number, number, number], opts: Omit<PartOptions, "scale"> = {}) {
    this.add(new THREE.BoxGeometry(w, h, d), material, pos, opts);
  }

  /** Runs `draw`, then moves everything it added by `matrix` (build something at the origin, then place it). */
  transformed(matrix: THREE.Matrix4, draw: () => void) {
    const from = this.parts.length;
    draw();
    for (let i = from; i < this.parts.length; i++) this.parts[i].matrix.premultiply(matrix);
  }

  /** Merge everything per material (+ shadow flag) into a few meshes. */
  build() {
    const groups = new Map<string, { material: THREE.Material; cast: boolean; geos: THREE.BufferGeometry[] }>();
    for (const p of this.parts) {
      const g = p.geometry.index ? p.geometry.toNonIndexed() : p.geometry.clone();
      p.geometry.dispose();
      g.applyMatrix4(p.matrix);
      for (const name of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(name)) g.deleteAttribute(name);
      if (!g.attributes.normal) g.computeVertexNormals();
      if (p.tile) worldUVs(g, p.tile);
      if (!g.attributes.uv) g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      g.clearGroups();
      const key = `${p.material.uuid}|${p.cast}`;
      if (!groups.has(key)) groups.set(key, { material: p.material, cast: p.cast, geos: [] });
      groups.get(key)!.geos.push(g);
    }
    const out = new THREE.Group();
    for (const { material, cast, geos } of groups.values()) {
      const merged = mergeGeometries(geos, false);
      geos.forEach((x) => x.dispose());
      if (!merged) continue;
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, material);
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      out.add(mesh);
    }
    return out;
  }
}

/** Box-projected UVs from world position and face normal: textures keep their real size everywhere. */
function worldUVs(g: THREE.BufferGeometry, tile: number) {
  const pos = g.attributes.position as THREE.BufferAttribute;
  const nor = g.attributes.normal as THREE.BufferAttribute;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const ax = Math.abs(nor.getX(i)), ay = Math.abs(nor.getY(i)), az = Math.abs(nor.getZ(i));
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    let u: number, v: number;
    if (ay >= ax && ay >= az) [u, v] = [x, -z];
    else if (ax >= az) [u, v] = [z, y];
    else [u, v] = [x, y];
    uv[i * 2] = u / tile;
    uv[i * 2 + 1] = v / tile;
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
}

/**
 * Organic blob (crowns, box balls): an icosphere with smooth, low-frequency lumps plus a little
 * jitter, and smooth normals, so plants read as foliage instead of faceted stones.
 */
function blob(radius: number, detail: number, seed: number) {
  const ico = new THREE.IcosahedronGeometry(1, detail);
  ico.deleteAttribute("normal");
  ico.deleteAttribute("uv");
  const g = mergeVertices(ico);
  ico.dispose();
  const pos = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const lumps = 0.5 + 0.22 * Math.sin(v.x * 4.1 + seed) * Math.cos(v.z * 3.3 + seed * 1.7) + 0.18 * Math.sin(v.y * 5.3 + v.x * 2.1 + seed * 0.6);
    const h = Math.sin(v.x * 12.9898 + v.y * 78.233 + v.z * 37.719 + seed) * 43758.5453;
    const jitter = h - Math.floor(h);
    v.multiplyScalar(radius * (0.8 + lumps * 0.3 + jitter * 0.06));
    v.y *= 0.88;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

/* ---------------------------------------------------------------------------------------------
 * Scene
 * ------------------------------------------------------------------------------------------- */

/** `lowRes`: half-size textures (phones/tablets: less to draw at load and less GPU memory). */
/**
 * `dormers`: centres of the dormers on the garden slope (none in the dakkapel configurator, which
 * puts the configured one there).
 */
export function buildEnvironment(
  kit: MaterialKit,
  anisotropy: number,
  lowRes = false,
  {
    dormers = [-3.2, 3.2],
    roof,
    solarFrom,
    dormerGlass,
  }: {
    dormers?: number[];
    /**
     * A different roof pitch (the dakkapel configurator). The barn then becomes its own group
     * (`Environment.barn`) that `rebuildBarn` can swap for another pitch; without it everything
     * is merged together as before.
     */
    roof?: Roof;
    /** Where the solar field starts; on a flat roof fewer rows fit. */
    solarFrom?: number;
    /**
     * Glass for the windows of the house dormers, per dormer: the space behind it is given (x and y of
     * its lower left corner, width, height, depth), so the glass can show one attic behind all its
     * panes. Default: the same glass as the façade windows.
     */
    dormerGlass?: DormerGlass;
  } = {},
): Environment {
  const r = rng(7);
  const big = lowRes ? 512 : 1024;
  const mid = lowRes ? 256 : 512;
  const textures = {
    boards: boardTexture(r, anisotropy, mid),
    roof: roofTexture(r, anisotropy, big),
    deck: deckTexture(r, anisotropy, mid),
    gravel: gravelTexture(r, anisotropy),
    solar: solarTexture(anisotropy),
    terrace: terraceTexture(r, anisotropy, big),
    lawn: lawnTexture(r, anisotropy, big),
    leaves: leafAtlas(r, anisotropy, mid),
    box: leafTexture(r, anisotropy, "#2f5124", ["#4f7a35", "#3a6229", "#22401a"], 89),
  };
  const mats = {
    // the colour maps double as bump maps: joints, gaps and grooves are dark, so they sink in
    boards: new THREE.MeshStandardMaterial({ map: textures.boards, bumpMap: textures.boards, bumpScale: 1.5, roughness: 0.8 }),
    // anthracite aluminium: frames, gutters, dormer roofs and fascias
    frame: new THREE.MeshStandardMaterial({ color: "#33383c", metalness: 0.3, roughness: 0.45 }),
    roof: new THREE.MeshStandardMaterial({ map: textures.roof, bumpMap: textures.roof, bumpScale: 2, roughness: 0.6, metalness: 0.05 }),
    lead: new THREE.MeshStandardMaterial({ color: "#3c4044", roughness: 0.8 }),
    steel: new THREE.MeshStandardMaterial({ color: "#16181a", metalness: 0.6, roughness: 0.4 }),
    solar: new THREE.MeshStandardMaterial({ map: textures.solar, metalness: 0.4, roughness: 0.22 }),
    terrace: new THREE.MeshStandardMaterial({ map: textures.terrace, bumpMap: textures.terrace, bumpScale: 1, roughness: 0.75 }),
    deck: new THREE.MeshStandardMaterial({ map: textures.deck, bumpMap: textures.deck, bumpScale: 1.5, roughness: 0.7 }),
    gravel: new THREE.MeshStandardMaterial({ map: textures.gravel, roughness: 1 }),
    // matte surfaces with no sheen: Lambert is enough and much cheaper per pixel than PBR
    lawn: new THREE.MeshLambertMaterial({ map: textures.lawn }),
    water: new THREE.MeshStandardMaterial({ color: "#6f98ad", metalness: 0.35, roughness: 0.1 }),
    mulch: new THREE.MeshStandardMaterial({ color: "#3a2b21", roughness: 1 }),
    grass: new THREE.MeshStandardMaterial({ color: "#a6a862", roughness: 1 }),
    reed: new THREE.MeshStandardMaterial({ color: "#7d8a4a", roughness: 1 }),
    box: new THREE.MeshStandardMaterial({ map: textures.box, roughness: 0.9 }),
    trunk: new THREE.MeshStandardMaterial({ color: "#4f3f33", roughness: 1 }),
    willowBark: new THREE.MeshStandardMaterial({ color: "#5d5246", roughness: 1 }),
    // leaf cards: one atlas, three tints (summer green, a deeper green, the silvery willow)
    leaves: new THREE.MeshLambertMaterial({ map: textures.leaves, alphaTest: 0.45, color: "#d3dcc4" }),
    leavesB: new THREE.MeshLambertMaterial({ map: textures.leaves, alphaTest: 0.45, color: "#a7b896" }),
    willow: new THREE.MeshLambertMaterial({ map: textures.leaves, alphaTest: 0.45, color: "#d2dcc4" }),
    treeline: new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 1 }),
  };
  antiTile(mats.lawn, 0.06);
  const glass = kit.windowGlass(); // shared with the evening lighting (warm windows at night)
  const dakGlas: DormerGlass = dormerGlass ?? (() => glass);
  const b = new Builder();

  const barnGroup = (r: Roof, from?: number) => {
    const bb = new Builder();
    buildBarn(bb, mats, glass, dakGlas, dormers, r, from);
    const g = bb.build();
    g.name = "barn";
    return g;
  };
  if (!roof) buildBarn(b, mats, glass, dakGlas, dormers);
  buildWing(b, mats, glass);
  buildGarden(b, mats);

  const group = b.build();
  group.name = "environment";
  const barn = roof ? barnGroup(roof, solarFrom) : undefined;
  if (barn) group.add(barn);
  group.add(horizon(mats.treeline));

  const sky = skyDome();
  group.add(sky);

  return {
    group,
    sky,
    barn,
    rebuildBarn(r: Roof, from?: number) {
      const old = this.barn;
      if (old) {
        group.remove(old);
        old.traverse((o) => (o as THREE.Mesh).isMesh && (o as THREE.Mesh).geometry.dispose());
      }
      this.barn = barnGroup(r, from);
      group.add(this.barn);
      return this.barn;
    },
    materials: mats,
    dispose: () => {
      group.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) m.geometry.dispose();
      });
      Object.values(mats).forEach((m) => m.dispose());
      Object.values(textures).forEach((t) => t.dispose());
      sky.material.dispose();
    },
  };
}

type Mats = Record<
  | "boards" | "frame" | "roof" | "lead" | "steel" | "solar" | "terrace" | "deck" | "gravel" | "lawn" | "water" | "mulch"
  | "grass" | "reed" | "box" | "trunk" | "willowBark" | "willow" | "leaves" | "leavesB",
  THREE.Material
>;

interface Opening {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  /** Door or floor-to-ceiling glass: no sill, a threshold instead. */
  door?: boolean;
  /** Number of glass panels (vertical divisions). */
  panes: number;
}

/**
 * A wall (z −T … 0, built flat in x/y) with real reveals around its openings: it is assembled
 * from pieces between the openings, so the glass sits behind a wall of full thickness.
 */
function facade(b: Builder, mat: THREE.Material, tile: number, x0: number, x1: number, y0: number, y1: number, openings: Opening[]) {
  const xs = [...new Set([x0, x1, ...openings.flatMap((o) => [o.x0, o.x1])])].sort((p, q) => p - q);
  for (let i = 0; i < xs.length - 1; i++) {
    const a = xs[i], c = xs[i + 1];
    const holes = openings.filter((o) => o.x0 <= a + 1e-6 && o.x1 >= c - 1e-6).sort((p, q) => p.y0 - q.y0);
    let y = y0;
    for (const top of [...holes.map((h) => [h.y0, h.y1]), [y1, y1]]) {
      if (top[0] - y > 1e-6) b.box(c - a, top[0] - y, T, mat, [(a + c) / 2, (y + top[0]) / 2, -T / 2], { tile });
      y = Math.max(y, top[1]);
    }
  }
}

/**
 * An anthracite aluminium window or sliding door: frame with mullions (and a transom on tall
 * windows), a sash around every opening field and the glass behind it. `zFront` is the front of
 * the frame.
 */
function kozijn(b: Builder, m: Mats, glass: THREE.Material, o: Opening, zFront: number) {
  const w = o.x1 - o.x0, h = o.y1 - o.y0, cx = (o.x0 + o.x1) / 2, cy = (o.y0 + o.y1) / 2;
  const f = 0.06, fd = 0.08, fz = zFront - fd / 2;
  b.box(w, f, fd, m.frame, [cx, o.y1 - f / 2, fz]);
  b.box(w, f, fd, m.frame, [cx, o.y0 + f / 2, fz]);
  b.box(f, h - f * 2, fd, m.frame, [o.x0 + f / 2, cy, fz]);
  b.box(f, h - f * 2, fd, m.frame, [o.x1 - f / 2, cy, fz]);

  const inX0 = o.x0 + f, inX1 = o.x1 - f, inY0 = o.y0 + f, inY1 = o.y1 - f;
  const bar = 0.06;
  const colW = (inX1 - inX0 - bar * (o.panes - 1)) / o.panes;
  for (let k = 1; k < o.panes; k++) b.box(bar, inY1 - inY0, fd, m.frame, [inX0 + k * colW + (k - 0.5) * bar, cy, fz]);

  // tall windows get a fixed top light above a transom; only the field below it opens
  const rows: { y0: number; y1: number; sash: boolean }[] = [];
  if (!o.door && h > 1.6) {
    const ty = o.y1 - 0.5;
    b.box(inX1 - inX0, bar, fd, m.frame, [cx, ty, fz]);
    rows.push({ y0: inY0, y1: ty - bar / 2, sash: true }, { y0: ty + bar / 2, y1: inY1, sash: false });
  } else {
    rows.push({ y0: inY0, y1: inY1, sash: true });
  }

  const s = o.door ? 0.055 : 0.045, sd = 0.06, sz = zFront - sd / 2 + 0.01; // sash 1 cm proud of the frame
  for (let i = 0; i < o.panes; i++) {
    const x0 = inX0 + i * (colW + bar), x1 = x0 + colW, fx = (x0 + x1) / 2;
    for (const row of rows) {
      const fh = row.y1 - row.y0, fy = (row.y0 + row.y1) / 2;
      if (row.sash) {
        b.box(colW, s, sd, m.frame, [fx, row.y1 - s / 2, sz]);
        b.box(colW, s, sd, m.frame, [fx, row.y0 + s / 2, sz]);
        b.box(s, fh - s * 2, sd, m.frame, [x0 + s / 2, fy, sz]);
        b.box(s, fh - s * 2, sd, m.frame, [x1 - s / 2, fy, sz]);
      }
      b.box(colW - 0.02, fh - 0.02, 0.016, glass, [fx, fy, zFront - 0.05], { cast: false });
    }
  }

  // sliding door: pull handles on the two middle (sliding) panels
  if (o.door && o.panes >= 4) {
    for (const i of [1, 2]) {
      const x = inX0 + i * (colW + bar) + (i === 1 ? colW - 0.12 : 0.12);
      b.box(0.025, 0.35, 0.03, m.frame, [x, o.y0 + 1.05, zFront + 0.025]);
    }
  }
}

/** Frames, glass, sills and thresholds for the openings of one wall (frames 8 cm back in the reveal). */
function openingsIn(b: Builder, m: Mats, glass: THREE.Material, openings: Opening[]) {
  for (const o of openings) {
    const w = o.x1 - o.x0, cx = (o.x0 + o.x1) / 2;
    kozijn(b, m, glass, o, -0.08);
    if (o.door) b.box(w, 0.03, T, m.frame, [cx, o.y0 + 0.015, -T / 2], { cast: false }); // closes the reveal floor
    else b.box(w + 0.1, 0.03, 0.12, m.frame, [cx, o.y0 - 0.005, -0.02]);
  }
}

/* ---- the barn ---- */

/**
 * The barn roof at a given pitch (degrees). Eave, ridge line and gables stay where they are; a
 * flatter roof just has a lower ridge. 45° is the house of the veranda configurator.
 */
export function roofAt(degrees = 45) {
  const slope = degrees === 45 ? BARN.slope : Math.tan((degrees * Math.PI) / 180);
  const ridgeY = EAVE_Y + (BARN.over - RIDGE_Z) * slope;
  const under = (z: number) => ridgeY - Math.abs(z - RIDGE_Z) * slope; // underside of the tiles
  const thick = BARN.thick / Math.cos(Math.atan(slope));
  return {
    /** Top of the tiles at depth z (z < 0 is behind the façade). */
    top: (z: number) => under(z) + thick,
    under,
    ridgeY,
    angle: Math.atan(slope),
    slope,
    ridgeZ: RIDGE_Z,
    /** Front face of the dormers on this slope. */
    dormerFrontZ: -0.9,
    /** Attic floor: the top of the façade. */
    floor: BARN.top,
    /** Free width between the gables (the right gable is flush with the wing). */
    x0: BARN.x0,
    x1: BARN.x1,
  };
}

export type Roof = ReturnType<typeof roofAt>;

/** The garden slope of the barn roof, for products placed on it (the dakkapel configurator). */
export const ROOF = roofAt(45);

/** Where the solar field starts (its edge nearest the eave), unless told otherwise. */
const SOLAR_FROM = -2.85;

/** Lower left corner (x, y), width, height and depth of the space behind a dormer window. */
export type DormerGlass = (space: { x: number; y: number; width: number; height: number; depth: number }) => THREE.Material;

function buildBarn(b: Builder, m: Mats, glass: THREE.Material, dormerGlass: DormerGlass, dormers: number[], roof: Roof = ROOF, solarFrom = SOLAR_FROM) {
  const { under: barnUnder, top: barnTop, ridgeY } = roof;
  const { x0, x1 } = BARN;
  const width = x1 - x0;

  // façade with glass behind the veranda, floor-to-ceiling glass left, a window right
  const openings: Opening[] = [
    // 3.5 m: inside the default 4 m veranda (posts at ±1.93), so no house glass shows beside it
    { x0: -1.75, x1: 1.75, y0: 0, y1: 2.7, door: true, panes: 4 },
    { x0: -6.2, x1: -4.4, y0: 0, y1: 2.7, door: true, panes: 2 },
    { x0: 4.4, x1: 6.2, y0: 0.9, y1: 2.7, panes: 2 },
  ];
  facade(b, m.boards, 0.6, x0, x1, 0, BARN.top, openings);
  openingsIn(b, m, glass, openings);

  // body behind the façade: both gables and the back wall in one extrusion
  const zBack = HOUSE.depth;
  const shape = new THREE.Shape([
    new THREE.Vector2(T, 0),
    new THREE.Vector2(zBack, 0),
    new THREE.Vector2(zBack, barnUnder(-zBack)),
    new THREE.Vector2(-RIDGE_Z, ridgeY),
    new THREE.Vector2(T, barnUnder(-T)),
  ]);
  // shape x = −z (into the house), extrusion along +x
  b.add(new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false }), m.boards, [x0, 0, 0], { rot: [0, Math.PI / 2, 0], tile: 0.6 });

  // steep roof: two slabs, 30 cm over the left gable and flush on the right (the wing joins there)
  const angle = roof.angle, cos = Math.cos(angle);
  const side = 0.3, slabW = width + side, slabX = (x0 - side + x1) / 2;
  for (const dir of [1, -1]) {
    const zEdge = dir > 0 ? BARN.over : -HOUSE.depth - BARN.over;
    const len = Math.abs(zEdge - RIDGE_Z) / cos + 0.05;
    const zMid = (zEdge + RIDGE_Z) / 2;
    const yMid = barnUnder(zMid) + BARN.thick / 2 / cos;
    b.box(slabW, BARN.thick, len, m.roof, [slabX, yMid, zMid], { rot: [dir * angle, 0, 0], tile: 1 });
    // slim anthracite verge boards on both gables
    for (const x of [x0 - side - 0.015, x1 + 0.015]) b.box(0.03, 0.22, len, m.frame, [x, yMid, zMid], { rot: [dir * angle, 0, 0] });
  }
  b.box(slabW + 0.06, 0.1, 0.3, m.frame, [slabX, barnTop(RIDGE_Z) + 0.02, RIDGE_Z]); // ridge
  // concealed gutter and soffit along the façade
  b.box(slabW + 0.06, 0.26, 0.12, m.frame, [slabX, EAVE_Y - 0.01, BARN.over + 0.06]);
  b.box(width, 0.02, BARN.over, m.frame, [0, BARN.top - 0.01, BARN.over / 2], { cast: false });

  // stove flue on the back slope
  const fz = RIDGE_Z - 1.4;
  b.add(new THREE.CylinderGeometry(0.11, 0.11, 1.5, 16), m.steel, [-4.8, barnTop(fz) + 0.4, fz]);
  b.add(new THREE.ConeGeometry(0.2, 0.18, 16), m.steel, [-4.8, barnTop(fz) + 1.24, fz]);

  // two BTN dormers on the garden slope
  for (const cx of dormers) buildDormer(b, m, dormerGlass, cx, 3.2, roof.dormerFrontZ, roof);

  // in-roof solar field above the dormers: 2 rows of 7 full-black panels (1.72 × 1.13 m,
  // landscape) in one flush field with an anthracite flashing all round, like an integrated
  // solar roof instead of loose panels. On a flat roof fewer rows fit below the ridge.
  const pw = 1.72, ph = 1.13, gap = 0.02, cols = 7, along = ph * Math.cos(angle);
  const fieldW = cols * pw + (cols - 1) * gap;
  const zLow = solarFrom; // just behind the dormer roofs
  const rows = [0, 1].filter((row) => zLow - along * (row + 1) - gap * row > RIDGE_Z + 0.15).length;
  if (!rows) return;
  for (let row = 0; row < rows; row++) {
    const zc = zLow - along * (row + 0.5) - gap * row;
    for (let i = 0; i < cols; i++) {
      const xc = -fieldW / 2 + pw / 2 + i * (pw + gap);
      b.box(pw, 0.03, ph, m.solar, [xc, barnTop(zc) + 0.012, zc], { rot: [angle, 0, 0] });
    }
  }
  const zHigh = zLow - rows * along - (rows - 1) * gap, flash = 0.1;
  for (const z of [zLow + 0.04, zHigh - 0.04]) b.box(fieldW + flash * 2, 0.035, 0.11, m.frame, [0, barnTop(z) + 0.014, z], { rot: [angle, 0, 0] });
  const zMidF = (zLow + zHigh) / 2, sideLen = (zLow - zHigh) / Math.cos(angle) + 0.16;
  for (const s of [-1, 1]) b.box(flash, 0.035, sideLen, m.frame, [s * (fieldW / 2 + flash / 2), barnTop(zMidF) + 0.014, zMidF], { rot: [angle, 0, 0] });
}

/**
 * A BTN dormer: board cladding, a two-part window with sill, flat roof with an anthracite fascia
 * and a lead flashing where it meets the tiles. `zF` is the front face.
 */
function buildDormer(b: Builder, m: Mats, dormerGlass: DormerGlass, cx: number, DW: number, zF: number, roof: Roof) {
  const { top: barnTop, angle } = roof;
  const yB = barnTop(zF);
  const yT = yB + 1.7; // underside of the flat roof
  const zEnd = RIDGE_Z + (barnTop(RIDGE_Z) - yT) / roof.slope; // where the flat roof meets the slope
  const sink = 0.05; // walls run 5 cm into the roof, so no gap shows along the tiles

  b.box(DW, yT - yB + sink, 0.08, m.boards, [cx, (yT + yB - sink) / 2, zF - 0.04], { tile: 0.6 });
  const cheek = new THREE.Shape([
    new THREE.Vector2(zF, yB - sink),
    new THREE.Vector2(zF, yT),
    new THREE.Vector2(zEnd - sink / roof.slope, yT),
  ]);
  for (const s of [-1, 1]) {
    const geo = new THREE.ExtrudeGeometry(cheek, { depth: 0.08, bevelEnabled: false });
    geo.rotateY(-Math.PI / 2); // shape x → world z, extrusion → world −x
    geo.translate(0.04, 0, 0);
    b.add(geo, m.boards, [cx + s * (DW / 2 - 0.04), 0, 0], { tile: 0.6 });
  }

  const depth = zF - zEnd + 0.16, zc = (zF + zEnd) / 2;
  b.box(DW + 0.16, 0.1, depth, m.frame, [cx, yT + 0.05, zc]);
  b.box(DW + 0.22, 0.26, 0.03, m.frame, [cx, yT + 0.02, zF + 0.095]);
  for (const s of [-1, 1]) b.box(0.03, 0.26, depth, m.frame, [cx + s * (DW / 2 + 0.095), yT + 0.02, zc]);

  const win: Opening = { x0: cx - DW / 2 + 0.35, x1: cx + DW / 2 - 0.35, y0: yB + 0.3, y1: yB + 1.45, panes: 2 };
  // the attic behind the window: as wide as the dormer, from 85 cm below its sill line up to its flat roof
  const glass = dormerGlass({ x: cx - DW / 2, y: yB - 0.85, width: DW, height: yT - yB + 0.85, depth: Math.max(2.5, zF - zEnd + 1.5) });
  kozijn(b, m, glass, win, zF + 0.05);
  b.box(win.x1 - win.x0 + 0.1, 0.03, 0.12, m.frame, [cx, win.y0 - 0.005, zF + 0.06]);

  const fz = zF + 0.16;
  b.box(DW + 0.12, 0.012, 0.4, m.lead, [cx, barnTop(fz) + 0.004, fz], { rot: [angle, 0, 0] });
}

/* ---- the wing with the glass gable ---- */

function buildWing(b: Builder, m: Mats, glass: THREE.Material) {
  const { x0, x1, back, over } = WING;
  const under = (x: number) => WING_RIDGE - Math.abs(x - WING_MID); // underside of the roof, 45°
  const wallTop = under(x0); // = under(x1)
  const cos45 = Math.SQRT1_2, thick = 0.16;

  // body behind the glazed front: a pentagon extruded towards the back
  const pent = (inset: number, y0: number) =>
    new THREE.Shape([
      new THREE.Vector2(x0 + inset, y0),
      new THREE.Vector2(x1 - inset, y0),
      new THREE.Vector2(x1 - inset, under(x1 - inset) - inset / cos45),
      new THREE.Vector2(WING_MID, WING_RIDGE - inset / cos45),
      new THREE.Vector2(x0 + inset, under(x0 + inset) - inset / cos45),
    ]);
  b.add(new THREE.ExtrudeGeometry(pent(0, 0), { depth: -back - T, bevelEnabled: false }), m.boards, [0, 0, back], { tile: 0.6 });

  // the frame around the glass: two posts and two bands under the roof, 30 cm deep
  const ring = 0.3;
  b.box(ring, wallTop, T, m.boards, [x0 + ring / 2, wallTop / 2, -T / 2], { tile: 0.6 });
  b.box(ring, wallTop, T, m.boards, [x1 - ring / 2, wallTop / 2, -T / 2], { tile: 0.6 });
  const run = WING_MID - x0, bandLen = run / cos45 + 0.2, bandH = ring / cos45;
  for (const dir of [-1, 1]) {
    const mx = WING_MID + (dir * run) / 2;
    b.box(bandLen, ring, T, m.boards, [mx, under(mx) - bandH / 2, -T / 2], { rot: [0, 0, (-dir * Math.PI) / 4], tile: 0.6 });
  }
  // the glass itself, with mullions and a transom
  b.add(new THREE.ExtrudeGeometry(pent(ring, 0.03), { depth: 0.02, bevelEnabled: false }), glass, [0, 0, -0.17], { cast: false });
  const inner = (x: number) => under(x) - bandH;
  for (const x of [x0 + ring + (x1 - x0 - 2 * ring) / 4, WING_MID, x1 - ring - (x1 - x0 - 2 * ring) / 4]) {
    const top = inner(x);
    b.box(0.07, top, 0.1, m.frame, [x, top / 2, -0.12]);
  }
  b.box(x1 - x0 - 2 * ring, 0.07, 0.1, m.frame, [WING_MID, 2.9, -0.12]);
  b.box(x1 - x0 - 2 * ring, 0.03, T, m.frame, [WING_MID, 0.015, -T / 2], { cast: false });

  // roof: two slabs at 45°, flush against the barn on the left, 30 cm over on the right
  const zFront = over, zBack = back - over, depth = zFront - zBack, zc = (zFront + zBack) / 2;
  for (const dir of [-1, 1]) {
    const r = dir < 0 ? run : run + over;
    const len = r / cos45 + 0.04;
    const mx = WING_MID + (dir * r) / 2;
    const yc = WING_RIDGE - r / 2 + thick / 2 / cos45;
    b.box(len, thick, depth, m.roof, [mx, yc, zc], { rot: [0, 0, (-dir * Math.PI) / 4], tile: 1 });
    b.box(len, 0.22, 0.03, m.frame, [mx, yc - 0.02, zFront + 0.015], { rot: [0, 0, (-dir * Math.PI) / 4] });
  }
  b.box(0.3, 0.1, depth + 0.04, m.frame, [WING_MID, WING_RIDGE + thick / cos45 + 0.02, zc]);
  // concealed gutter on the outer eave
  b.box(0.12, 0.26, depth, m.frame, [x1 + over + 0.06, wallTop - over - 0.01, zc]);
}

/* ---- garden and polder ---- */

function buildGarden(b: Builder, m: Mats) {
  const { width: tw, depth: td } = TERRACE;
  const half = tw / 2;
  // light stone terrace (top at y = 0) with slim steel edging
  b.box(tw, 0.12, td, m.terrace, [0, -0.06, td / 2], { tile: 2, cast: false });
  b.box(tw + 0.08, 0.05, 0.04, m.steel, [0, -0.015, td + 0.02], { cast: false });
  b.box(0.04, 0.05, td, m.steel, [-(half + 0.02), -0.015, td / 2], { cast: false });
  // hardwood deck in front of the glass gable, gravel drive beside the wing
  b.box(WING.x1 + 0.6 - (half + 0.05), 0.08, 4.5, m.deck, [(half + 0.05 + WING.x1 + 0.6) / 2, -0.04, 2.25], { tile: 1.4, cast: false });
  b.box(6, 0.03, 18, m.gravel, [WING.x1 + 0.6 + 3.05, -0.01, -3], { tile: 1, cast: false });

  // meadow (fades into the fog at the horizon)
  b.add(new THREE.CircleGeometry(260, 72), m.lawn, [0, -0.025, 0], { rot: [-Math.PI / 2, 0, 0], tile: 3, cast: false });

  // border left of the terrace: grasses and box balls, all under 0.8 m
  const x0 = half + 0.3, x1 = half + 2.8;
  b.box(x1 - x0, 0.04, td - 0.6, m.mulch, [-(x0 + x1) / 2, -0.005, td / 2], { cast: false });
  for (let k = 0; k < 5; k++) {
    const z = 1.0 + k * 1.45;
    grassClump(b, m.grass, -(x0 + 0.65), z, 20 + k, 18);
    if (k < 4) {
      const rad = 0.32 + ((k * 7) % 3) * 0.05;
      b.add(blob(rad, 2, 40 + k), m.box, [-(x1 - 0.65), rad * 0.85, z + 0.72], { tile: 0.5 });
    }
  }

  // the ditch across the meadow, reeds along its banks (not in front of the veranda)
  const dz = 58, dw = 2.4; // beyond the furthest camera position (≈ 51 m for a 12 × 6 m veranda)
  b.box(400, 0.02, dw, m.water, [0, -0.015, dz], { cast: false });
  for (let i = 0; i < 46; i++) {
    const x = -46 + i * 2.05;
    if (Math.abs(x) < 9) continue;
    grassClump(b, m.reed, x, dz + (i % 2 ? dw / 2 + 0.2 : -dw / 2 - 0.2), 200 + i, 14);
  }
  // pollard willows along the ditch
  for (const [x, s] of [[-14, 1], [14.5, 1.05], [-24, 0.95], [25, 1], [-34, 1.05], [35, 0.9]] as const) willow(b, m, x, dz + 1.7, s, Math.round(x * 3 + 100));

  // large trees beside and behind the house: their crowns show above the roofs
  const trees: [number, number, number, number][] = [
    [-11.8, -4.5, 1.2, 2],
    [-6.5, -16.5, 1.5, 3],
    [2.5, -18.5, 1.8, 4],
    [17.5, -14, 1.4, 5],
    [-14.5, -11, 1.3, 6],
  ];
  for (const [x, z, s, seed] of trees) tree(b, m, x, z, s, seed, seed % 2 ? m.leavesB : m.leaves);
}

/**
 * A broadleaf tree: tapering trunk, four limbs into the crown, and a crown of leaf cards in one
 * main and three smaller lobes, so the outline is irregular. ~1 500 triangles.
 */
function tree(b: Builder, m: Mats, x: number, z: number, s: number, seed: number, leaves: THREE.Material) {
  const r = rng(seed * 101);
  const trunkH = 3.2 * s;
  b.add(new THREE.CylinderGeometry(0.14 * s, 0.24 * s, trunkH, 10), m.trunk, [x, trunkH / 2, z]);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + r() * 0.8, lean = 0.5 + r() * 0.35, len = (1.6 + r() * 0.8) * s;
    const limb = new THREE.CylinderGeometry(0.05 * s, 0.11 * s, len, 7);
    limb.translate(0, len / 2, 0); // pivot at the base
    const dx = Math.cos(a), dz = Math.sin(a);
    b.add(limb, m.trunk, [x, trunkH * (0.82 + r() * 0.12), z], { rot: [lean * dz, 0, -lean * dx] });
  }
  const cy = trunkH + 1.7 * s;
  b.add(foliage([x, cy, z], [2.2 * s, 1.8 * s, 2.2 * s], 190, 1.2 * s, seed * 7), leaves, [0, 0, 0]);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + r();
    b.add(foliage([x + Math.cos(a) * 1.5 * s, cy + (r() - 0.3) * 1.2 * s, z + Math.sin(a) * 1.5 * s], [1.2 * s, 1.0 * s, 1.2 * s], 45, 1.1 * s, seed * 7 + i + 1), leaves, [0, 0, 0]);
  }
}

/** A fountain of thin blades (3-sided cones) leaning outwards from one point, at most 0.8 m high. */
function grassClump(b: Builder, mat: THREE.Material, x: number, z: number, seed: number, blades: number) {
  const r = rng(seed * 17);
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI * 2 + r() * 0.4;
    const lean = 0.15 + r() * 0.45;
    const h = 0.5 + r() * 0.28;
    const blade = new THREE.ConeGeometry(0.016, h, 3, 1);
    blade.translate(0, h / 2, 0); // pivot at the base
    const dx = Math.cos(a), dz = Math.sin(a);
    b.add(blade, mat, [x + dx * 0.05, 0, z + dz * 0.05], { rot: [lean * dz, 0, -lean * dx] });
  }
}

/** Pollard willow (knotwilg): a thick short trunk with a knobbly head, upright twigs and a light crown. */
function willow(b: Builder, m: Mats, x: number, z: number, s: number, seed: number) {
  const r = rng(seed);
  const h = 2.3 * s;
  b.add(new THREE.CylinderGeometry(0.26 * s, 0.34 * s, h, 9), m.willowBark, [x, h / 2, z], { rot: [0, 0, (r() - 0.5) * 0.12] });
  b.add(blob(0.42 * s, 1, seed), m.willowBark, [x, h + 0.05, z]);
  for (let i = 0; i < 16; i++) {
    const a = r() * Math.PI * 2, lean = 0.1 + r() * 0.45, len = (1.3 + r() * 1.0) * s;
    const twig = new THREE.CylinderGeometry(0.018 * s, 0.035 * s, len, 5);
    twig.translate(0, len / 2, 0);
    const dx = Math.cos(a), dz = Math.sin(a);
    b.add(twig, m.willowBark, [x + dx * 0.15 * s, h + 0.15, z + dz * 0.15 * s], { rot: [lean * dz, 0, -lean * dx] });
  }
  b.add(foliage([x, h + 1.6 * s, z], [1.35 * s, 1.0 * s, 1.35 * s], 100, 0.72 * s, seed * 3 + 1), m.willow, [0, 0, 0]);
}

/**
 * Polder horizon (one draw call): rows of tall, narrow poplars with lower, broad trees between
 * them, fading into the haze.
 */
function horizon(material: THREE.Material) {
  const r = rng(99);
  const count = 96;
  const mesh = new THREE.InstancedMesh(blob(1, 1, 9), material, count);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const c = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + r() * 0.03;
    const d = 70 + r() * 30;
    const poplar = i % 3 !== 0;
    const w = poplar ? 1.3 + r() * 0.6 : 3 + r() * 3;
    const h = poplar ? 6 + r() * 3.5 : 2.6 + r() * 2;
    q.setFromEuler(new THREE.Euler(0, r() * Math.PI, 0));
    m.compose(new THREE.Vector3(Math.cos(a) * d, h * 0.8, Math.sin(a) * d - 10), q, new THREE.Vector3(w, h, w));
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, poplar ? c.setHSL(0.27 + r() * 0.04, 0.34 + r() * 0.12, 0.2 + r() * 0.07) : c.setHSL(0.24 + r() * 0.06, 0.3 + r() * 0.12, 0.26 + r() * 0.08));
  }
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

/* ---------------------------------------------------------------------------------------------
 * Sky
 * ------------------------------------------------------------------------------------------- */

export const SKY = {
  day: { top: "#6fa6d8", horizon: "#eee8dc", cloud: "#ffffff", cover: 0.9 },
  night: { top: "#050a14", horizon: "#1b2738", cloud: "#2a3548", cover: 0.35 },
};

/** Gradient sky with soft fair-weather clouds (procedural, so no texture to download). */
function skyDome() {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      top: { value: new THREE.Color(SKY.day.top) },
      horizon: { value: new THREE.Color(SKY.day.horizon) },
      cloud: { value: new THREE.Color(SKY.day.cloud) },
      cover: { value: SKY.day.cover },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 top;
      uniform vec3 horizon;
      uniform vec3 cloud;
      uniform float cover;
      varying vec3 vDir;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
      }
      float fbm(vec2 p) {
        float v = 0.0, a = 0.5;
        for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + vec2(17.0, 9.0); a *= 0.5; }
        return v;
      }
      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, 0.0, 1.0);
        vec3 col = mix(horizon, top, pow(h, 0.55));
        if (d.y > 0.0) {
          // clouds on a flat layer: big near the zenith, small and thinning towards the horizon
          vec2 p = d.xz / (d.y + 0.2) * 1.4;
          float n = fbm(p + vec2(3.1, 7.4));
          float c = smoothstep(0.46, 0.72, n) * smoothstep(0.0, 0.12, d.y);
          vec3 shade = mix(cloud * 0.82, cloud, smoothstep(0.5, 0.9, n)); // greyer undersides
          col = mix(col, shade, c * cover);
        }
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(320, 32, 16), material);
  sky.name = "sky";
  sky.renderOrder = -1;
  sky.frustumCulled = false;
  return sky;
}

export function setSky(sky: Environment["sky"], evening: boolean) {
  const c = evening ? SKY.night : SKY.day;
  sky.material.uniforms.top.value.set(c.top);
  sky.material.uniforms.horizon.value.set(c.horizon);
  sky.material.uniforms.cloud.value.set(c.cloud);
  sky.material.uniforms.cover.value = c.cover;
}
