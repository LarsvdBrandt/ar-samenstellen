import * as THREE from "three";

/**
 * Als `renderer.compileAsync`: start het compileren van alle shaders in `scene` (parallel, via
 * KHR_parallel_shader_compile) en wacht zonder de pagina te blokkeren tot ze klaar zijn. Verschil:
 * wordt de renderer of een materiaal intussen opgeruimd (pagina verlaten, of React die in
 * ontwikkeling twee keer monteert), dan stopt het wachten netjes in plaats van een fout in een timer.
 * `targetScene`: de scène waar de objecten straks in staan (lichten en mist komen daarvandaan).
 */
export function compileerOpAchtergrond(renderer: THREE.WebGLRenderer, scene: THREE.Object3D, camera: THREE.Camera, targetScene: THREE.Scene | null = null) {
  const materialen = renderer.compile(scene, camera, targetScene);
  return new Promise<void>((klaar) => {
    const kijk = () => {
      for (const m of materialen) {
        const p = (renderer.properties.get(m) as { currentProgram?: { isReady(): boolean } }).currentProgram;
        if (!p || p.isReady()) materialen.delete(m);
      }
      if (materialen.size === 0) klaar();
      else setTimeout(kijk, 10);
    };
    kijk();
  });
}

/**
 * Wacht tot de pagina voor het eerst iets getekend heeft (FCP). Zware shaders compileren houdt de
 * videokaart bezig; begint dat eerder, dan verschijnen de tekst en het formulier later.
 */
export function naEerstePaint() {
  return new Promise<void>((klaar) => {
    if (performance.getEntriesByName("first-contentful-paint").length) return klaar();
    try {
      const po = new PerformanceObserver((lijst) => {
        if (!lijst.getEntriesByName("first-contentful-paint").length) return;
        po.disconnect();
        klaar();
      });
      po.observe({ type: "paint", buffered: true });
    } catch {
      klaar();
    }
    setTimeout(klaar, 2500); // vangnet
  });
}

/** Interne velden van PMREMGenerator (three r181) die we nodig hebben om vooraf te compileren. */
interface PmremIntern {
  _setSize(cubeSize: number): void;
  _allocateTargets(): THREE.WebGLRenderTarget;
  _pingPongRenderTarget: THREE.WebGLRenderTarget | null;
  _ggxMaterial: THREE.Material | null;
  _blurMaterial: THREE.Material | null;
  _equirectMaterial: THREE.Material | null;
  _cubemapMaterial: THREE.Material | null;
}

/**
 * Compileert de shaders van een PMREMGenerator vooraf en parallel (KHR_parallel_shader_compile),
 * voor de maat waarmee hij straks werkt. Zonder dit compileert de eerste `fromEquirectangular` /
 * `fromCubemap` ze zelf, en wacht de pagina daar 0,5–1 s op (de GGX-filter is een zware shader).
 *
 * `cubeSize`: wat de generator er zelf van maakt: breedte / 4 bij een equirect-beeld, de zijde bij
 * een kubus. Klopt de maat niet of verandert three van binnen, dan gebeurt er niets bijzonders: dan
 * compileert de eerste aanroep weer zelf, zoals voorheen.
 */
export async function pmremVoorbereiden(renderer: THREE.WebGLRenderer, pmrem: THREE.PMREMGenerator, cubeSize: number, kubus: boolean) {
  const p = pmrem as unknown as PmremIntern;
  if (typeof p._setSize !== "function" || typeof p._allocateTargets !== "function") return;
  p._setSize(cubeSize);
  // maakt de filtershaders (en de hulpbuffer) voor precies deze maat; de uitvoerbuffer zelf hoeft niet
  p._allocateTargets().dispose();
  const doel = p._pingPongRenderTarget;
  if (!doel) return;
  const vorige = renderer.getRenderTarget();
  // in een buffer (niet naar het scherm): dan geen tone mapping in de shader, net als straks
  renderer.setRenderTarget(doel);
  if (kubus) pmrem.compileCubemapShader();
  else pmrem.compileEquirectangularShader();
  const scene = new THREE.Scene();
  const geo = new THREE.BufferGeometry();
  for (const m of [p._ggxMaterial, p._blurMaterial, kubus ? p._cubemapMaterial : p._equirectMaterial]) if (m) scene.add(new THREE.Mesh(geo, m));
  const klaar = compileerOpAchtergrond(renderer, scene, new THREE.OrthographicCamera());
  renderer.setRenderTarget(vorige);
  try {
    await klaar;
  } finally {
    geo.dispose();
  }
}
