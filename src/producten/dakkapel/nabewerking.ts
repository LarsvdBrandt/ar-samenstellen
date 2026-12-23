import * as THREE from "three";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js";
import { compileerOpAchtergrond } from "./shaders";

/**
 * Nabewerking van de dakkapel-viewer:
 *
 * 1. de scène met 4× MSAA in een HDR-buffer;
 * 2. ambient occlusion (GTAO: donker in hoeken, voegen, onder de overstek en waar de dakkapel de
 *    pannen raakt). De AO leest alleen de diepte van de echte render, dus uitgeknipte bladeren
 *    tellen mee zoals ze getekend zijn;
 * 3. verfijnen in rust: staat de camera stil, dan tekenen we nog VERFIJN beelden, elk een fractie
 *    van een pixel verschoven (Halton-reeks), en middelen die. Randen, voegen en dunne profielen
 *    worden dan glad als op een foto (16 × 4 = 64 monsters per pixel) en de AO-ruis verdwijnt;
 * 4. een lichte vignettering zoals een echte lens, dan tone mapping en sRGB naar het scherm.
 *
 * Tijdens draaien en zoomen slaan we de AO over (dat is de zwaarste stap); zodra de camera stilstaat
 * komt het volle beeld, en de verfijnstappen hergebruiken die ene AO (de verschuiving is kleiner dan
 * een pixel). Op scherpe schermen (pixelratio ≥ 1,5) geen MSAA: daar is elke pixel al klein en
 * maakt het verfijnen de randen in rust glad.
 *
 * Zo min mogelijk stappen per beeld: tijdens bewegen de scène en dan één stap naar het scherm
 * (vignet + tone mapping + sRGB in één shader). In rust: AO (één keer), één mengstap (beeld × AO,
 * gemiddeld met de vorige) en die ene stap naar het scherm. Is de computer te traag om vloeiend
 * te draaien, dan tekenen we alléén tijdens het bewegen minder pixels (`schaal`); het stilstaande
 * beeld is altijd op volle resolutie.
 *
 * Er wordt alleen getekend als er iets verandert of nog verfijnd wordt, dus in rust kost dit niets.
 */
export const VERFIJN = 16;

const halton = (i: number, b: number) => {
  let f = 1, r = 0;
  while (i > 0) {
    f /= b;
    r += f * (i % b);
    i = Math.floor(i / b);
  }
  return r;
};

export class Nabewerking {
  private beeld: THREE.WebGLRenderTarget;
  private acc: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  /** null: zonder AO (de veranda: door zijn glazen wanden zou de AO van wat erachter staat óp het glas komen). */
  private ao: GTAOPass | null = null;
  /** Beeld × AO, gemiddeld met het vorige (stap 0: gewicht 1 = alleen het nieuwe). */
  private mengMat = new THREE.ShaderMaterial({
    uniforms: { tBeeld: { value: null }, tAO: { value: null }, tOud: { value: null }, gewicht: { value: 1 }, aoKracht: { value: 1 } },
    vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D tBeeld, tAO, tOud; uniform float gewicht, aoKracht; varying vec2 vUv;
      void main() {
        vec4 b = texture2D(tBeeld, vUv);
        b.rgb *= mix(vec3(1.0), texture2D(tAO, vUv).rgb, aoKracht);
        gl_FragColor = mix(texture2D(tOud, vUv), b, gewicht);
      }`,
    depthTest: false,
    depthWrite: false,
  });
  /** Naar het scherm: lensvignet, tone mapping en sRGB in één stap. `uvSchaal`: deel van de buffer dat gevuld is. */
  private eindMat = new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: null }, aspect: { value: 1 }, uvSchaal: { value: new THREE.Vector2(1, 1) } },
    vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse; uniform float aspect; uniform vec2 uvSchaal; varying vec2 vUv;
      void main() {
        vec4 c = texture2D(tDiffuse, vUv * uvSchaal);
        vec2 d = (vUv - 0.5) * vec2(aspect, 1.0);
        float r = length(d) / length(vec2(aspect, 1.0) * 0.5);
        c.rgb *= mix(1.0, 0.84, smoothstep(0.35, 1.1, r)); // natuurlijke lensvignettering
        gl_FragColor = vec4(c.rgb, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    depthTest: false,
    depthWrite: false,
  });
  private quad = new FullScreenQuad();
  private lees = 0;
  /** De AO van het huidige stilstaande beeld staat klaar (voor de verfijnstappen). */
  private aoKlaar = false;
  /**
   * Resolutie van de AO ten opzichte van het beeld. Op scherpe schermen de helft: dan nog steeds één
   * AO-punt per gewone schermpixel, en de AO is zacht en ontruist, dus je ziet geen verschil; het
   * eerste volle beeld na loslaten kost zo een stuk minder.
   */
  private aoSchaal: number;

  constructor(private renderer: THREE.WebGLRenderer, private scene: THREE.Scene, private camera: THREE.PerspectiveCamera, { metAO = true } = {}) {
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const depthTexture = new THREE.DepthTexture(size.x, size.y);
    depthTexture.type = THREE.UnsignedIntType;
    const hdr = { type: THREE.HalfFloatType, depthBuffer: false } as const;
    const samples = renderer.getPixelRatio() >= 1.5 ? 0 : 4;
    this.beeld = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples, depthTexture });
    this.acc = [new THREE.WebGLRenderTarget(size.x, size.y, hdr), new THREE.WebGLRenderTarget(size.x, size.y, hdr)];
    this.aoSchaal = renderer.getPixelRatio() >= 1.5 ? 0.5 : 1;
    if (!metAO) return;
    this.ao = new GTAOPass(scene, camera, Math.round(size.x * this.aoSchaal), Math.round(size.y * this.aoSchaal));
    this.ao.setGBuffer(depthTexture);
    // alleen AO uitrekenen (+ ontruisen); het mengen met het beeld doet onze eigen mengstap
    this.ao.output = GTAOPass.OUTPUT.Off;
    this.ao.blendIntensity = 1;
    // straal in meters: voegen en hoeken (niet het halve huis donker)
    this.ao.updateGtaoMaterial({ radius: 0.45, distanceExponent: 1.4, thickness: 1.2, scale: 1.1, samples: 16, distanceFallOff: 1, screenSpaceRadius: false });
    this.ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6 * this.aoSchaal, rings: 2, samples: 16 });
    this.mengMat.uniforms.tAO.value = (this.ao as unknown as { pdRenderTarget: THREE.WebGLRenderTarget }).pdRenderTarget.texture;
  }

  setSize(w: number, h: number) {
    for (const t of [this.beeld, ...this.acc]) t.setSize(w, h);
    if (this.ao) {
      this.ao.setSize(Math.max(1, Math.round(w * this.aoSchaal)), Math.max(1, Math.round(h * this.aoSchaal)));
      this.mengMat.uniforms.tAO.value = (this.ao as unknown as { pdRenderTarget: THREE.WebGLRenderTarget }).pdRenderTarget.texture;
    }
    this.eindMat.uniforms.aspect.value = w / Math.max(1, h);
  }

  /**
   * Alle shaders vooraf en parallel compileren, precies zoals ze straks gebruikt worden: de scène
   * tekent in een HDR-buffer (dus zonder tone mapping in het materiaal, een ándere shader dan naar
   * het scherm), de AO- en mengstappen in hun buffers en alleen de laatste stap naar het scherm.
   * Anders compileert de eerste frame alles alsnog, en blokkeert de pagina daarop.
   */
  compileer() {
    const r = this.renderer;
    const quads = (mats: THREE.Material[]) => {
      const s = new THREE.Scene();
      for (const m of mats) s.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m));
      return s;
    };
    const ao = this.ao as unknown as Record<"gtaoMaterial" | "pdMaterial", THREE.Material> | null;
    const vorige = r.getRenderTarget();
    r.setRenderTarget(this.beeld);
    const a = compileerOpAchtergrond(r, this.scene, this.camera);
    r.setRenderTarget(this.acc[0]);
    const b = compileerOpAchtergrond(r, quads(ao ? [ao.gtaoMaterial, ao.pdMaterial, this.mengMat] : [this.mengMat]), this.camera);
    r.setRenderTarget(null);
    const c = compileerOpAchtergrond(r, quads([this.eindMat]), this.camera);
    r.setRenderTarget(vorige);
    return Promise.all([a, b, c]);
  }

  /**
   * Compileert de shaders van losse objecten vooraf en parallel, zoals ze straks in de scène in het
   * beeld getekend worden (zelfde lichten, mist en buffer). Voor materialen die van shader wisselen.
   */
  compileerVoor(objecten: THREE.Object3D[]) {
    const r = this.renderer;
    const s = new THREE.Scene();
    s.add(...objecten);
    const vorige = r.getRenderTarget();
    r.setRenderTarget(this.beeld);
    const klaar = compileerOpAchtergrond(r, s, this.camera, this.scene);
    r.setRenderTarget(vorige);
    return klaar;
  }

  /**
   * Snel beeld tijdens bewegen: de scène (eventueel op minder pixels: `schaal` 0,5 … 1) en
   * meteen naar het scherm. Geen AO, geen mengen.
   */
  renderSnel(schaal = 1) {
    const r = this.renderer, t = this.beeld;
    const w = Math.max(1, Math.round(t.width * schaal)), h = Math.max(1, Math.round(t.height * schaal));
    t.viewport.set(0, 0, w, h);
    t.scissor.set(0, 0, w, h);
    t.scissorTest = schaal < 1;
    r.setRenderTarget(t);
    r.render(this.scene, this.camera);
    t.viewport.set(0, 0, t.width, t.height);
    t.scissor.set(0, 0, t.width, t.height);
    t.scissorTest = false;
    this.aoKlaar = false;
    this.naarScherm(t.texture, w / t.width, h / t.height);
  }

  /** Beeld in rust: `stap` 0 met AO; 1 … VERFIJN − 1 een fractie van een pixel verschoven en gemiddeld. */
  render(stap = 0) {
    const r = this.renderer;
    const w = this.beeld.width, h = this.beeld.height;
    // subpixel-verschuiving (−0,5 … 0,5 pixel), elke stap een andere
    if (stap > 0) this.camera.setViewOffset(w, h, halton(stap, 2) - 0.5, halton(stap, 3) - 0.5, w, h);
    r.setRenderTarget(this.beeld);
    r.render(this.scene, this.camera);
    if (stap > 0) this.camera.clearViewOffset();
    if (this.ao && (stap === 0 || !this.aoKlaar)) {
      this.ao.render(r, this.beeld, this.beeld, 0, false);
      this.aoKlaar = true;
    }
    const oud = this.acc[this.lees], nieuw = this.acc[1 - this.lees];
    this.mengMat.uniforms.tBeeld.value = this.beeld.texture;
    this.mengMat.uniforms.tOud.value = oud.texture;
    this.mengMat.uniforms.gewicht.value = 1 / (stap + 1);
    this.mengMat.uniforms.aoKracht.value = this.ao ? this.ao.blendIntensity : 0;
    this.pass(this.mengMat, nieuw);
    this.lees = 1 - this.lees;
    this.naarScherm(nieuw.texture, 1, 1);
  }

  private naarScherm(tex: THREE.Texture, sx: number, sy: number) {
    this.eindMat.uniforms.tDiffuse.value = tex;
    this.eindMat.uniforms.uvSchaal.value.set(sx, sy);
    const r = this.renderer;
    r.setRenderTarget(null);
    this.quad.material = this.eindMat;
    this.quad.render(r);
  }

  private pass(mat: THREE.Material, doel: THREE.WebGLRenderTarget) {
    // niet eerst wissen: de AO-stap vermenigvuldigt met wat er al staat (de andere stappen overschrijven alles)
    const r = this.renderer, auto = r.autoClear;
    r.autoClear = false;
    this.quad.material = mat;
    r.setRenderTarget(doel);
    this.quad.render(r);
    r.autoClear = auto;
  }

  dispose() {
    this.beeld.depthTexture?.dispose();
    for (const t of [this.beeld, ...this.acc]) t.dispose();
    this.ao?.dispose();
    this.mengMat.dispose();
    this.eindMat.dispose();
    this.quad.dispose();
  }
}

/**
 * Echte reflecties: de scène één keer vanuit een punt vóór het glas gefotografeerd (6 kanten), als
 * omgevingskaart voor dat glas. Dan spiegelen de ramen de bomen, het dak, de tuin en de lucht in
 * plaats van alleen de lucht. 256 px per kant: dezelfde kaartindeling als de lucht, dus geen
 * nieuwe shader nodig.
 */
export function maakReflectie(renderer: THREE.WebGLRenderer, scene: THREE.Scene, pmrem: THREE.PMREMGenerator, waar: THREE.Vector3, verberg: THREE.Object3D[] = []) {
  const rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType });
  const cam = new THREE.CubeCamera(0.05, 400, rt);
  cam.position.copy(waar);
  cam.updateMatrixWorld();
  const zicht = verberg.map((o) => o.visible);
  verberg.forEach((o) => (o.visible = false));
  const vorige = renderer.getRenderTarget();
  cam.update(renderer, scene);
  renderer.setRenderTarget(vorige);
  verberg.forEach((o, i) => (o.visible = zicht[i]));
  // één gedeelde generator (zie pmremVoorbereiden): dan compileert de filter maar één keer, en vooraf
  const env = pmrem.fromCubemap(rt.texture);
  rt.dispose();
  return env;
}
