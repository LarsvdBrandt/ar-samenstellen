import * as THREE from "three";
import type { Environment } from "@/producten/veranda/environment";
import { clamp01, fbm, frac, hash, laadOfMaak, pbr, pbrMateriaal, pbrUitKleur, pnoise, smooth, worley, type PbrMaps } from "./pbr";

/**
 * Fotorealistische materialen voor het BTN-huis en de tuin, alleen in de dakkapel-viewer.
 *
 * De vorm verandert niet: we vervangen alleen materialen op de meshes die `buildEnvironment` al
 * gebouwd heeft (de veranda-viewer bouwt zijn eigen huis en houdt zijn eigen materialen).
 *
 * - dakpannen, gevelhout, terras en boomschors: echte hoogte (in meters) → normal-, occlusie- en ruwheidsmap;
 * - gras, grind en vlonder: reliëf afgeleid uit de bestaande kleurtextuur;
 * - aluminium (kozijnen, goten, boeiboorden): poedercoating, dus geen metaal maar een satijnen lak;
 * - zonnepanelen: glasplaat met een eigen glanslaag (clearcoat) over de zwarte cellen;
 * - glas: reflecterend dubbel glas met een kamer erachter (interior mapping), voor huis en dakkapel hetzelfde;
 * - bladeren: een nieuwe bladatlas, kleurverschil per blaadje, donker binnenin de kroon en tegenlicht;
 * - bomenrij en buxusbollen: klonterig blad uit ruis in de shader.
 *
 * De texturen komen als WebP mee (zie `laadOfMaak`); alleen als een bestand ontbreekt rekenen we ze uit.
 */
const wrapI = (i: number, n: number) => ((i % n) + n) % n;

/* ---------------------------------------------------------------------------------------------
 * Texturen
 * ------------------------------------------------------------------------------------------- */

/** Vlakke keramische dakpannen, antraciet verglaasd, 33 × 33 cm zichtbaar in halfsteens verband (tegel = 1 m). */
function dakpannen(size: number, a: number) {
  const N = 3;
  return pbr(size, 1, (u, v, p) => {
    const t = v * N, row = Math.floor(t), pr = t - row;
    const xx = u * N + (wrapI(row, 2) ? 0.5 : 0), col = Math.floor(xx), q = xx - col;
    const c = wrapI(col, N), r = wrapI(row, N);
    const id = hash(c + 11, r + 3), id2 = hash(c + 5, r + 17), id3 = hash(c + 23, r + 29);
    // de pan ligt schuin: de onderrand 14 mm hoog (op de pan eronder), bovenaan onder de volgende rij
    let h = 0.002 + 0.012 * (1 - pr);
    h -= 0.004 * (1 - smooth(0, 0.05, pr)); // afgeronde neus
    h += 0.0012 * Math.sin(Math.PI * q) + 0.0016 * (id2 - 0.5) * (q - 0.5) * 2; // bolling en kleine scheefstand
    const jq = Math.min(q, 1 - q); // stootvoeg van ~5 mm
    const voeg = 1 - smooth(0.004, 0.016, jq);
    h -= voeg * 0.006;
    const m = fbm(u, v, 8, 8, 4, 3);
    h += 0.00012 * (fbm(u, v, 48, 48, 3, 1) - 0.5);
    p.h = h;
    // verglaasd antraciet: per pan een eigen tint, wolkig, iets blauwer of bruiner
    // onder de neus van de volgende rij ligt de pan in de schaduw: ook in de kleur, zodat de rijen op afstand lezen
    const k = (0.93 + 0.1 * id) * (0.95 + 0.1 * m) * (1 - 0.45 * voeg) * (1 - 0.3 * smooth(0.75, 1, pr));
    const tint = (id3 - 0.5) * 3;
    p.r = (50 + tint) * k;
    p.g = 53 * k;
    p.b = (57 - tint) * k;
    p.rough = clamp01(0.5 + 0.12 * id2 + 0.08 * (m - 0.5) + 0.4 * voeg + 0.15 * smooth(0.8, 1, pr));
    p.ao = (1 - 0.6 * smooth(0.7, 1, pr)) * (1 - 0.5 * voeg) * (0.85 + 0.15 * smooth(0, 0.04, pr));
  }, a);
}

/** Zwart gebeitste verticale planken van 12 cm met schaduwvoeg, nerf en vezels (tegel = 0,6 m, 5 planken). */
function gevelhout(size: number, a: number) {
  const N = 5;
  return pbr(size, 0.6, (u, v, p) => {
    const x = u * N, bd = Math.floor(x), q = x - bd;
    const id = hash(bd + 41, 7), id2 = hash(bd + 3, 91);
    const groef = smooth(0.915, 0.935, q);
    const vv = frac(v + id * 0.37);
    const warp = fbm(u, vv, 5, 2, 3, 11);
    const ring = frac(q * 6 + warp * 2.4 + id * 5);
    const laat = smooth(0.68, 0.9, ring) * (1 - smooth(0.9, 1, ring));
    const vezel = pnoise(u * N * 60, vv * 3, N * 60, 3, 21);
    const kwast = fbm(u, vv, N * 4, 6, 3, 25);
    p.h = -0.009 * groef + 0.0006 * Math.sin(Math.PI * Math.min(1, q / 0.915)) + 0.0003 * laat + 0.00015 * (vezel - 0.5);
    const c = (27 + 11 * (1 - laat) + 7 * (vezel - 0.5) + 5 * (kwast - 0.5)) * (0.9 + 0.2 * id2) * (1 - 0.5 * groef);
    p.r = c * 1.04;
    p.g = c;
    p.b = c * 0.95;
    p.rough = clamp01(0.74 + 0.1 * laat + 0.06 * (vezel - 0.5) + 0.15 * groef);
    p.ao = 1 - 0.7 * groef;
  }, a);
}

/** Licht natuursteen 100 × 50 cm in halfsteens verband met 5 mm voegen (tegel = 2 m). */
function terras(size: number, a: number) {
  return pbr(size, 2, (u, v, p) => {
    const t = v * 4, row = Math.floor(t), pr = t - row;
    const xx = u * 2 + (wrapI(row, 2) ? 0.5 : 0), col = Math.floor(xx), q = xx - col;
    const c = wrapI(col, 2), r = wrapI(row, 4);
    const id = hash(c + 61, r + 5), id2 = hash(c + 13, r + 71), id3 = hash(c + 7, r + 43);
    const jd = Math.min(Math.min(q, 1 - q) * 1.0, Math.min(pr, 1 - pr) * 0.5); // afstand tot de voeg (m)
    const voeg = 1 - smooth(0.0016, 0.003, jd);
    const fijn = fbm(u, v, 40, 40, 3, 7);
    const korrel = pnoise(u * 700, v * 700, 700, 700, 9);
    let h = 0.0016 * (id - 0.5) * (q - 0.5) + 0.0012 * (id2 - 0.5) * (pr - 0.5) + 0.0004 * (fijn - 0.5) + 0.00012 * (korrel - 0.5);
    h -= 0.0012 * (1 - smooth(0.003, 0.007, jd)); // gefaseerde kant
    p.h = h * (1 - voeg) - 0.004 * voeg;
    const vlek = fbm(u, v, 6, 6, 4, 17);
    const k = (0.92 + 0.1 * id3) * (0.95 + 0.1 * vlek) * (0.97 + 0.06 * korrel);
    p.r = 178 * k * (1 - voeg) + 112 * voeg;
    p.g = 173 * k * (1 - voeg) + 108 * voeg;
    p.b = 163 * k * (1 - voeg) + 100 * voeg;
    p.rough = clamp01(0.74 + 0.12 * (fijn - 0.5) + 0.2 * voeg);
    p.ao = (1 - 0.55 * voeg) * (0.85 + 0.15 * smooth(0.003, 0.012, jd));
  }, a);
}

/** Boomschors: verticale ribbels met diepe scheuren (tegel = 1 m rond × 1 m hoog). */
function schors(size: number, a: number) {
  return pbr(size, 1, (u, v, p) => {
    const w = fbm(u, v, 4, 2, 3, 33);
    const r = frac(u * 9 + 0.8 * w);
    const rib = Math.pow(smooth(0, 0.5, r) * (1 - smooth(0.5, 1, r)), 0.6);
    const breuk = smooth(0.15, 0.0, worley(u, v * 0.25 + w * 0.1, 6, 3)) * 0.6;
    const ruw = fbm(u, v, 24, 10, 3, 35);
    p.h = 0.012 * rib * (1 - breuk) + 0.002 * (ruw - 0.5);
    const k = (0.5 + 0.55 * rib) * (0.9 + 0.2 * ruw);
    p.r = 98 * k;
    p.g = 88 * k;
    p.b = 76 * k;
    p.rough = 0.92;
    p.ao = 0.45 + 0.55 * rib;
  }, a);
}

/** Bladatlas (2 × 2 trossen op transparant), zelfde indeling als de oude, dus de UV's blijven kloppen. */
function bladatlas(size: number, a: number) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d")!;
  let seed = 12345;
  const r = () => ((seed = Math.imul(seed ^ (seed >>> 15), 2246822519) + 0x9e3779b9) >>> 0) / 4294967295;
  const groen: [number, number, number][] = [
    [46, 70, 30], [58, 86, 34], [72, 100, 40], [88, 116, 46], [104, 128, 52], [122, 140, 62], [70, 92, 50],
  ];
  const cell = size / 2;
  for (let cIdx = 0; cIdx < 4; cIdx++) {
    const ox = (cIdx % 2) * cell, oy = Math.floor(cIdx / 2) * cell, cx = ox + cell / 2, cy = oy + cell / 2;
    ctx.save();
    ctx.beginPath();
    ctx.rect(ox + cell * 0.03, oy + cell * 0.03, cell * 0.94, cell * 0.94);
    ctx.clip();
    // takjes
    ctx.strokeStyle = "#4a3b2d";
    ctx.lineCap = "round";
    for (let k = 0; k < 4; k++) {
      const ang = r() * Math.PI * 2, len = cell * (0.3 + r() * 0.12);
      ctx.lineWidth = Math.max(1, cell / 120);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.quadraticCurveTo(cx + Math.cos(ang + 0.3) * len * 0.5, cy + Math.sin(ang + 0.3) * len * 0.5, cx + Math.cos(ang) * len, cy + Math.sin(ang) * len);
      ctx.stroke();
    }
    const n = 150;
    for (let i = 0; i < n; i++) {
      // eerst de diepe (donkere) blaadjes in het midden, dan de lichtere aan de rand erover
      const d = Math.sqrt((i + r()) / n) * cell * 0.42, ang = r() * Math.PI * 2;
      const x = cx + Math.cos(ang) * d, y = cy + Math.sin(ang) * d;
      const len = cell * (0.04 + r() * 0.03), wid = len * (0.38 + r() * 0.14), rot = ang + (r() - 0.5) * 1.6;
      const g = groen[Math.floor(r() * groen.length)];
      const diep = 0.62 + 0.38 * (d / (cell * 0.42)) + (r() - 0.5) * 0.15;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      const grad = ctx.createLinearGradient(0, -wid, 0, wid);
      const kl = (s: number) => `rgb(${Math.round(g[0] * diep * s)},${Math.round(g[1] * diep * s)},${Math.round(g[2] * diep * s)})`;
      grad.addColorStop(0, kl(1.18));
      grad.addColorStop(0.5, kl(1));
      grad.addColorStop(1, kl(0.78));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-len, 0);
      ctx.quadraticCurveTo(-len * 0.1, -wid * 1.25, len, 0);
      ctx.quadraticCurveTo(-len * 0.1, wid * 1.25, -len, 0);
      ctx.fill();
      ctx.strokeStyle = `rgba(230,240,190,${(0.12 + r() * 0.1).toFixed(2)})`;
      ctx.lineWidth = Math.max(0.6, len / 14);
      ctx.beginPath();
      ctx.moveTo(-len * 0.9, 0);
      ctx.lineTo(len * 0.85, 0);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = a;
  return tex;
}

/* ---------------------------------------------------------------------------------------------
 * Shader-hulpjes
 * ------------------------------------------------------------------------------------------- */

const WERELDPOS_VERTEX = /* glsl */ `
  vec4 ogW = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    ogW = instanceMatrix * ogW;
  #endif
  vOgPos = (modelMatrix * ogW).xyz;`;

const RUIS_3D = /* glsl */ `
  float ogH(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float ogN(vec3 x) {
    vec3 i = floor(x), f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(ogH(i), ogH(i + vec3(1, 0, 0)), f.x), mix(ogH(i + vec3(0, 1, 0)), ogH(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(ogH(i + vec3(0, 0, 1)), ogH(i + vec3(1, 0, 1)), f.x), mix(ogH(i + vec3(0, 1, 1)), ogH(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
  float ogF(vec3 p) { return 0.5 * ogN(p) + 0.3 * ogN(p * 2.13 + 7.1) + 0.2 * ogN(p * 4.37 + 3.3); }`;

/** Klonterig blad op een gladde bol (bomenrij, buxus): normaal en kleur uit 3D-ruis in wereldcoördinaten. */
function klonten(mat: THREE.MeshStandardMaterial, schaal: number, kracht: number) {
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vOgPos;")
      .replace("#include <project_vertex>", "#include <project_vertex>\n" + WERELDPOS_VERTEX);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vOgPos;\n" + RUIS_3D)
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
        {
          vec3 q = vOgPos * ${schaal.toFixed(3)};
          float e = 0.12, n0 = ogF(q);
          vec3 g = vec3(ogF(q + vec3(e, 0.0, 0.0)) - n0, ogF(q + vec3(0.0, e, 0.0)) - n0, ogF(q + vec3(0.0, 0.0, e)) - n0) / e;
          normal = normalize(normal - (viewMatrix * vec4(g, 0.0)).xyz * ${kracht.toFixed(3)});
          diffuseColor.rgb *= mix(0.5, 1.15, smoothstep(0.3, 0.72, n0));
        }`,
      );
  };
  mat.customProgramCacheKey = () => `og-klonten-${schaal}-${kracht}`;
}

/** Grote, zachte vlekken droger en donkerder gras (zelfde idee als in de veranda, nu op een PBR-materiaal). */
function grasVlekken(mat: THREE.MeshStandardMaterial, scale: number) {
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vOgPos;")
      .replace("#include <project_vertex>", "#include <project_vertex>\n" + WERELDPOS_VERTEX);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vOgPos;\n" + RUIS_3D)
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        {
          vec3 q = vec3(vOgPos.x, 0.0, vOgPos.z);
          float gA = ogN(q * ${scale.toFixed(3)}) * 0.65 + ogN(q * ${(scale * 3.1).toFixed(3)}) * 0.35;
          float gB = ogN(q * ${(scale * 0.7).toFixed(3)} + 31.7);
          // echt gras is donkerder en minder verzadigd dan de getekende textuur
          diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))), diffuseColor.rgb, 0.72) * 0.62;
          diffuseColor.rgb *= mix(0.78, 1.1, gA);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.12, 1.05, 0.74), smoothstep(0.6, 0.85, gB) * 0.55);
        }`,
      );
  };
  mat.customProgramCacheKey = () => `og-gras-${scale}`;
}

/** Bladeren: tegenlicht als je richting de zon kijkt, en wat licht dat door de kroon schijnt. */
function blad(mat: THREE.MeshLambertMaterial, zon: THREE.Vector3, zonKleur: THREE.Color) {
  const uniforms = { ogZon: { value: zon }, ogZonKleur: { value: zonKleur } };
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vOgPos;")
      .replace("#include <project_vertex>", "#include <project_vertex>\n" + WERELDPOS_VERTEX);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vOgPos;\nuniform vec3 ogZon;\nuniform vec3 ogZonKleur;")
      .replace(
        "#include <opaque_fragment>",
        `{
          vec3 V = normalize(vOgPos - cameraPosition);
          vec3 nW = normalize(inverseTransformDirection(normal, viewMatrix));
          float tegen = pow(clamp(dot(V, ogZon), 0.0, 1.0), 3.0);
          float door = clamp(-dot(nW, ogZon), 0.0, 1.0);
          outgoingLight += diffuseColor.rgb * vec3(1.0, 1.08, 0.7) * ogZonKleur * (0.55 * tegen + 0.18 * door);
        }
        #include <opaque_fragment>`,
      );
  };
  mat.customProgramCacheKey = () => "og-blad";
}

/** Per kaartje (12 hoekpunten: twee quads van twee driehoeken) een eigen tint; onderin en binnenin de kroon donkerder. */
function bladKleuren(geo: THREE.BufferGeometry) {
  const nor = geo.getAttribute("normal") as THREE.BufferAttribute;
  const n = nor.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const card = Math.floor(i / 12);
    const h1 = hash(card, 1), h2 = hash(card, 2), h3 = hash(card, 3);
    const ao = 0.45 + 0.55 * smooth(-0.75, 0.95, nor.getY(i));
    const geel = h3 > 0.85 ? 1.12 : 1;
    col[i * 3] = ao * (0.86 + 0.24 * h1) * geel;
    col[i * 3 + 1] = ao * (0.9 + 0.18 * h2);
    col[i * 3 + 2] = ao * (0.84 + 0.2 * h1) / geel;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
}

/**
 * Kronen van bladkaartjes voor de bomenrij: per boom (een instantie van de oude bol, met zijn
 * plek, maat en tint) kaartjes in een ellipsoïde, meest aan de buitenkant, met een naar buiten
 * wijzende normaal zodat de kroon als een zacht volume belicht wordt. Eén mesh voor de hele rij.
 */
function bomenrij(rij: THREE.InstancedMesh, laag: boolean) {
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
  const kleur = new THREE.Color(), e = new THREE.Euler(), rq = new THREE.Quaternion();
  const ax = new THREE.Vector3(), ay = new THREE.Vector3(), n = new THREE.Vector3(), c = new THREE.Vector3();
  // eerst tellen, dan in vaste arrays schrijven (geen groeiende JS-arrays van 100 000+ getallen)
  const aantal = (sx: number, sy: number) => Math.round(Math.min(320, Math.max(70, sx * sy * (laag ? 10 : 16))));
  let kaartjes = 0;
  for (let i = 0; i < rij.count; i++) {
    rij.getMatrixAt(i, m);
    m.decompose(p, q, sc);
    kaartjes += aantal(sc.x, sc.y);
  }
  const V = kaartjes * 12;
  const pos = new Float32Array(V * 3), nor = new Float32Array(V * 3), uv = new Float32Array(V * 2), col = new Float32Array(V * 3);
  let w = 0;
  let seed = 777;
  const r = () => ((seed = Math.imul(seed ^ (seed >>> 15), 2246822519) + 0x9e3779b9) >>> 0) / 4294967295;
  for (let i = 0; i < rij.count; i++) {
    rij.getMatrixAt(i, m);
    m.decompose(p, q, sc);
    if (rij.instanceColor) rij.getColorAt(i, kleur);
    else kleur.set(0.05, 0.08, 0.03);
    // alleen de tint van de boom, de helderheid komt uit de bladatlas
    const lum = 0.2126 * kleur.r + 0.7152 * kleur.g + 0.0722 * kleur.b || 1;
    const tr = kleur.r / lum, tg = kleur.g / lum, tb = kleur.b / lum;
    const rx = sc.x * 0.95, ry = sc.y * 0.88 * 0.95, rz = sc.z * 0.95;
    const count = aantal(sc.x, sc.y);
    const size = Math.min(sc.x, sc.y) * 0.6 + 0.7;
    for (let k = 0; k < count; k++) {
      let x = 0, y = 0, z = 0, l = 2;
      while (l > 1 || l < 1e-4) { x = r() * 2 - 1; y = r() * 2 - 1; z = r() * 2 - 1; l = x * x + y * y + z * z; }
      const len = Math.sqrt(l), t = 0.6 + 0.4 * Math.pow(r(), 0.5);
      n.set(x / len, y / len, z / len);
      c.set(p.x + n.x * t * rx, p.y + n.y * t * ry, p.z + n.z * t * rz);
      const ao = 0.5 + 0.5 * smooth(-0.8, 0.9, n.y);
      n.y += 0.35;
      n.normalize();
      const s = size * (0.75 + r() * 0.5);
      e.set(r() * Math.PI, r() * Math.PI * 2, r() * Math.PI);
      rq.setFromEuler(e);
      ax.set(s / 2, 0, 0).applyQuaternion(rq);
      ay.set(0, s / 2, 0).applyQuaternion(rq);
      const cell = Math.floor(r() * 4), u0 = (cell % 2) * 0.5, v0 = Math.floor(cell / 2) * 0.5;
      const v = 0.85 + 0.3 * r();
      for (const flip of [1, -1]) {
        const hoek = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]];
        for (const [hx, hy] of hoek) {
          const o = w * 3, ou = w * 2;
          pos[o] = c.x + ax.x * hx * flip + ay.x * hy; pos[o + 1] = c.y + ax.y * hx * flip + ay.y * hy; pos[o + 2] = c.z + ax.z * hx * flip + ay.z * hy;
          nor[o] = n.x; nor[o + 1] = n.y; nor[o + 2] = n.z;
          uv[ou] = u0 + (hx * flip > 0 ? 0.5 : 0); uv[ou + 1] = v0 + (hy > 0 ? 0.5 : 0);
          col[o] = ao * v * (0.55 + 0.45 * tr); col[o + 1] = ao * v * (0.55 + 0.45 * tg); col[o + 2] = ao * v * (0.55 + 0.45 * tb);
          w++;
        }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.computeBoundingSphere();
  return g;
}

/**
 * De texturen van huis en tuin, per naam: hoe ze uitgerekend worden als het bestand ontbreekt. `laag`: halve resolutie voor telefoons (de bestanden heten dan "<naam>-laag").
 */
function huisTexturen(env: Environment, laag: boolean, anisotropy: number): Record<string, () => PbrMaps> {
  const big = laag ? 512 : 1024;
  const oud = env.materials;
  const bron = (m: THREE.Material | undefined) => ((m as THREE.MeshStandardMaterial | undefined)?.map?.image as HTMLCanvasElement | undefined) ?? null;
  const uit: Record<string, () => PbrMaps> = {
    dakpannen: () => dakpannen(big, anisotropy),
    gevelhout: () => gevelhout(big, anisotropy),
    terras: () => terras(big, anisotropy),
    schors: () => schors(laag ? 256 : 512, anisotropy),
  };
  const gras = bron(oud.lawn), vlonder = bron(oud.deck), grind = bron(oud.gravel);
  if (gras) uit.gras = () => pbrUitKleur(gras, 3, { diepte: 0.012, rough: 0.92, roughVar: 0.1, aoKracht: 0.7 }, anisotropy);
  if (vlonder) uit.vlonder = () => pbrUitKleur(vlonder, 1.4, { diepte: 0.004, rough: 0.68, roughVar: 0.2, aoKracht: 0.8 }, anisotropy);
  if (grind) uit.grind = () => pbrUitKleur(grind, 1, { diepte: 0.01, rough: 0.9, roughVar: 0.1, aoKracht: 0.9 }, anisotropy);
  return uit;
}

/* ---------------------------------------------------------------------------------------------
 * Glas: reflectie van de lucht + een kamer erachter
 * ------------------------------------------------------------------------------------------- */

/**
 * Dubbel glas van buiten: vooral spiegeling (Fresnel), met daarachter een schemerige kamer die
 * met de kijkhoek meeschuift (interior mapping: een straal door een denkbeeldige kamer van
 * 3,6 × 3,7 × 4,2 m, per kamer een andere wandkleur). Echte transmissie zou een lege doos tonen.
 */
export interface GlasKamer {
  /** Linksonder van de ruimte achter het glas, in wereld-x en -y. */
  lo: THREE.Vector2;
  /** Breedte, hoogte en diepte van die ruimte (m). */
  maat: THREE.Vector3;
}

/**
 * Zonder `kamer`: een raster van kamers in de wereld (de gevel van het huis, elk raam een eigen kamer).
 * Met `kamer`: één vaste ruimte achter al het glas, met overal dezelfde plissé (de dakkapel: daar
 * kijk je door alle ruiten in dezelfde zolder). Pas `kamer` aan als de dakkapel van maat verandert.
 */
export function maakGlas(kamer?: GlasKamer) {
  const mat = new THREE.MeshPhysicalMaterial({
    color: "#000000",
    metalness: 0,
    roughness: 0.015,
    ior: 1.95, // F0 ≈ 0,10: twee glasbladen met coating spiegelen meer dan één ruit
    specularIntensity: 1,
    envMapIntensity: 1,
  });
  const ogLo = { value: kamer?.lo ?? new THREE.Vector2() };
  const ogCel = { value: kamer?.maat ?? new THREE.Vector3(3.6, 3.7, 4.2) };
  mat.onBeforeCompile = (s) => {
    s.uniforms.ogLo = ogLo;
    s.uniforms.ogCel = ogCel;
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vOgPos;\nvarying vec2 vOgUv;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvOgUv = uv;\n" + WERELDPOS_VERTEX);
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vOgPos;
        varying vec2 vOgUv;
        uniform vec2 ogLo;
        uniform vec3 ogCel;
        // ${kamer ? "één vaste ruimte" : "raster van kamers"}
        vec2 ogCelVan(vec2 p) { return ${kamer ? "vec2(0.0)" : "floor(p / ogCel.xy)"}; }
        // gordijnen opzij van elke ruit (per kamer een eigen stijl, of geen), vlak achter het glas:
        // ze vangen daglicht van buiten, dus ze zijn veel lichter dan de kamer erachter
        float ogKH(vec3 p);
        vec4 ogGordijn(vec3 P, vec3 N, vec2 uv) {
          if (abs(N.y) > 0.5 || uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return vec4(0.0);
          vec3 T = normalize(cross(vec3(0.0, 1.0, 0.0), N));
          vec2 cel = ogCelVan(vec2(dot(P, T), P.y));
          float s = ${kamer ? "0.5" : "ogKH(vec3(cel, 7.0))"}, b = ${kamer ? "0.35" : "ogKH(vec3(cel, 11.0))"}, k = ${kamer ? "0.2" : "ogKH(vec3(cel, 13.0))"};
          if (s < 0.3) return vec4(0.0);
          vec3 stof = k < 0.5 ? vec3(0.84, 0.82, 0.77) : k < 0.8 ? vec3(0.7, 0.66, 0.58) : vec3(0.5, 0.51, 0.53);
          if (s < 0.8) {
            // plissé per vleugel, van boven een stuk omlaag getrokken (zoals bij de meeste dakkapellen)
            float h = 0.18 + 0.3 * b;
            float y = 1.0 - uv.y;
            if (y > h + 0.01) return vec4(0.0);
            float plooi = 0.78 + 0.22 * abs(sin(uv.y * 260.0));
            float onder = smoothstep(h - 0.012, h - 0.004, y);
            vec3 c = stof * plooi * (1.0 - 0.35 * onder); // onderlat iets donkerder
            return vec4(c * 0.16, smoothstep(h + 0.004, h - 0.002, y));
          }
          // gordijnen opzij
          float w = 0.12 + 0.1 * b;
          float x = min(uv.x, 1.0 - uv.x);
          if (x > w) return vec4(0.0);
          float plooi = 0.7 + 0.3 * sin(uv.x * 90.0 + sin(uv.y * 9.0) * 0.6);
          return vec4(stof * plooi * 0.14, smoothstep(w, w - 0.015, x));
        }
        float ogKH(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
        vec3 ogKamer(vec3 P, vec3 N) {
          if (abs(N.y) > 0.5) return vec3(0.0);
          vec3 T = normalize(cross(vec3(0.0, 1.0, 0.0), N));
          vec3 D = normalize(P - cameraPosition);
          vec3 p = vec3(dot(P, T), P.y, 0.0);
          vec3 d = vec3(dot(D, T), D.y, -dot(D, N));
          if (d.z <= 1e-4) return vec3(0.0);
          vec3 CEL = ogCel;
          vec2 cel = ogCelVan(p.xy);
          vec2 lo = ${kamer ? "ogLo" : "cel * CEL.xy"}, hi = lo + CEL.xy;
          float tx = (d.x > 0.0 ? hi.x - p.x : lo.x - p.x) / (abs(d.x) < 1e-4 ? 1e-4 : d.x);
          float ty = (d.y > 0.0 ? hi.y - p.y : lo.y - p.y) / (abs(d.y) < 1e-4 ? 1e-4 : d.y);
          float tz = CEL.z / d.z;
          float t = min(abs(tx), min(abs(ty), tz));
          vec3 h = p + d * t;
          float r = ${kamer ? "0.35" : "ogKH(vec3(cel, floor(dot(P, N) * 2.0)))"};
          vec3 wand = mix(vec3(0.80, 0.79, 0.76), vec3(0.72, 0.74, 0.76), r);
          vec3 kleur;
          float licht = 1.0;
          if (t == tz) kleur = wand * 0.85;
          else if (t == abs(tx)) kleur = wand;
          else if (d.y < 0.0) { kleur = vec3(0.36, 0.27, 0.19) * (0.9 + 0.1 * sin(h.x * 22.0)); licht = 1.0; }
          else { kleur = vec3(0.9); licht = 0.55; }
          // daglicht door het raam: valt af naar achteren
          // (de zolder achter een dakkapel krijgt licht van drie kanten en is lichter dan een kamer in de gevel)
          licht *= ${kamer ? "0.16" : "0.075"} * (0.2 + 0.8 * exp(-h.z / ${kamer ? "1.6" : "1.2"})) * mix(0.6, 1.2, r);
          return kleur * licht * vec3(0.9, 0.95, 0.92);
        }`,
      )
      .replace(
        "#include <opaque_fragment>",
        `{
          vec3 nW = normalize(inverseTransformDirection(normal, viewMatrix));
          vec3 V = normalize(cameraPosition - vOgPos);
          float F = 0.1 + 0.9 * pow(1.0 - clamp(dot(nW, V), 0.0, 1.0), 5.0);
          vec3 binnen = ogKamer(vOgPos, nW);
          vec4 gordijn = ogGordijn(vOgPos, nW, vOgUv);
          binnen = mix(binnen, gordijn.rgb, gordijn.a);
          outgoingLight += binnen * (1.0 - F);
          // de coating van HR++-glas maakt reflecties neutraler en iets koeler
          float ogL = dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722));
          // (bij de dakkapel spiegelt vooral het gazon ver beneden: nog neutraler, anders oogt het als een groen paneel)
          outgoingLight = mix(vec3(ogL), outgoingLight, ${kamer ? "0.22" : "0.5"}) * vec3(0.97, 0.99, 1.03);
        }
        #include <opaque_fragment>`,
      );
  };
  mat.customProgramCacheKey = () => (kamer ? "og-glas-kamer" : "og-glas");
  mat.userData.kamer = kamer;
  return mat;
}

/* ---------------------------------------------------------------------------------------------
 * Het huis en de tuin
 * ------------------------------------------------------------------------------------------- */

export interface Fotoreal {
  glas: THREE.Material;
  /** Dezelfde materialen op een opnieuw gebouwd deel (het huis met een andere dakhelling). */
  pasToe: (root: THREE.Object3D) => void;
  dispose: () => void;
}

export async function maakHuisFotoreal(
  env: Environment,
  {
    oudGlas,
    laag,
    laagVoor = [],
    anisotropy,
    zon,
    zonKleur,
  }: {
    oudGlas: THREE.Material;
    laag: boolean;
    /** Alleen deze texturen op halve resolutie (achtergrond), ook als `laag` uit staat; "blad" is de bladatlas. */
    laagVoor?: readonly string[];
    anisotropy: number;
    zon: THREE.Vector3;
    zonKleur: THREE.Color;
  },
): Promise<Fotoreal> {
  const isLaag = (naam: string) => laag || laagVoor.includes(naam);
  const oud = env.materials;
  const nieuw = new Map<THREE.Material, THREE.Material>();
  const textures: THREE.Texture[] = [];
  const mats: THREE.Material[] = [];
  const keep = (m: PbrMaps) => (textures.push(...m.textures), m);
  const zet = (van: THREE.Material | undefined, naar: THREE.Material) => {
    if (!van) return;
    nieuw.set(van, naar);
    mats.push(naar);
  };

  // alle texturen tegelijk (bestanden, of uitgerekend als die ontbreken)
  const makers = huisTexturen(env, laag, anisotropy);
  const namen = Object.keys(makers);
  // gras, vlonder en grind: de kleur tekent de omgeving al, alleen het reliëf komt uit een bestand
  const eigen: Record<string, THREE.Texture | null | undefined> = {
    gras: (oud.lawn as THREE.MeshStandardMaterial).map,
    vlonder: (oud.deck as THREE.MeshStandardMaterial).map,
    grind: (oud.gravel as THREE.MeshStandardMaterial).map,
  };
  const sets = Object.fromEntries(
    await Promise.all(
      namen.map(async (n) => [n, keep(await laadOfMaak(isLaag(n) ? `${n}-laag` : n, makers[n], anisotropy, eigen[n] ?? undefined))] as const),
    ),
  ) as Record<string, PbrMaps>;

  zet(oud.roof, pbrMateriaal(sets.dakpannen, { normaal: 1 }));
  zet(oud.boards, pbrMateriaal(sets.gevelhout, { normaal: 1 }));
  zet(oud.terrace, pbrMateriaal(sets.terras, { normaal: 1 }));
  if (sets.gras) {
    const mat = pbrMateriaal(sets.gras, { normaal: 1 });
    grasVlekken(mat, 0.06);
    zet(oud.lawn, mat);
  }
  if (sets.vlonder) zet(oud.deck, pbrMateriaal(sets.vlonder, { normaal: 1 }));
  if (sets.grind) zet(oud.gravel, pbrMateriaal(sets.grind, { normaal: 1 }));

  // schors voor stammen en knotwilgen (cilinder-UV's: rond × hoogte)
  const bast = sets.schors;
  bast.textures.forEach((t) => t.repeat.set(2, 3));
  for (const [key, kleur] of [["trunk", "#d9cfc4"], ["willowBark", "#e6ddd2"]] as const) zet(oud[key], pbrMateriaal(bast, { normaal: 1, color: kleur }));

  // bladeren: nieuwe atlas, kleur per kaartje, tegenlicht
  const atlas = bladatlas(isLaag("blad") ? 512 : 1024, anisotropy);
  textures.push(atlas);
  for (const key of ["leaves", "leavesB", "willow"]) {
    const o = oud[key] as THREE.MeshLambertMaterial | undefined;
    if (!o) continue;
    const m = new THREE.MeshLambertMaterial({ map: atlas, alphaTest: 0.5, vertexColors: true, color: o.color.clone().multiplyScalar(key === "leavesB" ? 0.95 : 1.05) });
    blad(m, zon, zonKleur);
    zet(o, m);
  }

  // buxusbollen en de bomenrij aan de horizon: klonterig blad
  if (oud.box) {
    const m = new THREE.MeshStandardMaterial({ map: (oud.box as THREE.MeshStandardMaterial).map, roughness: 0.85 });
    klonten(m, 9, 0.35);
    zet(oud.box, m);
  }
  const rij = env.group.children.find((c) => (c as THREE.InstancedMesh).isInstancedMesh) as THREE.InstancedMesh | undefined;
  let rijMesh: THREE.Mesh | null = null;
  if (rij) {
    // bomenrij aan de horizon: dezelfde plekken en maten, maar kronen van bladkaartjes in plaats van gladde bollen
    const m = new THREE.MeshLambertMaterial({ map: atlas, alphaTest: 0.5, vertexColors: true, color: "#d7dccb" });
    blad(m, zon, zonKleur);
    mats.push(m);
    rijMesh = new THREE.Mesh(bomenrij(rij, laag), m);
    rijMesh.name = "bomenrij";
    rijMesh.matrixAutoUpdate = false;
    rij.visible = false;
    env.group.add(rijMesh);
  }

  // aluminium met poedercoating: satijnen lak, geen kaal metaal (anders spiegelt alles blauw van de lucht)
  if (oud.frame) zet(oud.frame, new THREE.MeshStandardMaterial({ color: (oud.frame as THREE.MeshStandardMaterial).color, metalness: 0, roughness: 0.5 }));
  if (oud.steel) zet(oud.steel, new THREE.MeshStandardMaterial({ color: "#1d2023", metalness: 0.7, roughness: 0.38 }));
  // zonnepanelen: zwarte cellen onder een glasplaat
  if (oud.solar) {
    zet(
      oud.solar,
      new THREE.MeshPhysicalMaterial({ map: (oud.solar as THREE.MeshStandardMaterial).map, metalness: 0, roughness: 0.5, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1 }),
    );
  }
  if (oud.water) zet(oud.water, new THREE.MeshPhysicalMaterial({ color: "#2f4a52", metalness: 0, roughness: 0.04, ior: 1.33 }));

  const glas = maakGlas();
  zet(oudGlas, glas);

  const pasToe = (root: THREE.Object3D) =>
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const naar = nieuw.get(mesh.material as THREE.Material);
      if (!naar) return;
      if ((naar as THREE.MeshLambertMaterial).vertexColors && !mesh.geometry.getAttribute("color")) bladKleuren(mesh.geometry);
      mesh.material = naar;
    });
  pasToe(env.group);

  return {
    glas,
    pasToe,
    dispose: () => {
      rijMesh?.geometry.dispose();
      mats.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
