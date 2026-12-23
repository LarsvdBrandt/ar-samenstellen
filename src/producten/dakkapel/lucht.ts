import * as THREE from "three";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";
import { pmremVoorbereiden } from "./shaders";
import { laadBeeld } from "./pbr";

/**
 * Echte buitenlucht voor de dakkapel-viewer (Poly Haven "Kloofendal 48d Partly Cloudy, Pure Sky", CC0).
 *
 * - `dakkapel-lucht.hdr` (512×256: PMREM vervaagt het toch, 214 kB i.p.v. 808 kB) is het omgevingslicht en wat glas en kunststof weerspiegelen. De zon is
 *   eruit geknipt: die is een eigen DirectionalLight met scherpe schaduw, anders telt hij dubbel.
 * - `dakkapel-lucht.jpg` (4k, alleen boven de horizon) is de zichtbare lucht, al tone-mapped met
 *   dezelfde helderheid als het omgevingslicht, en wordt daarom zonder tone mapping getekend.
 *
 * Beide komen uit hetzelfde beeld met dezelfde oriëntatie, dus de zon in de lucht, de zon op het huis
 * en de reflecties vallen samen.
 */

/** Zelfde waarde waarmee de jpg is gemaakt (scratchpad/hdri/make.cjs). */
export const LUCHT_INTENSITEIT = 1.0;
/** De mist krijgt de kleur van de lucht net boven de horizon, zodat de tuin erin overloopt. */
export const LUCHT_HORIZON = "#a0a6b7";
/** Laagste hoogte in de jpg (graden onder de horizon). */
const ONDER = 10;

/** Richting naar de zon in dit beeld (three.js-equirect: u = atan(z, x) / 2π + 0.5). */
export const ZON_RICHTING = (() => {
  const u = (609.5 + 31) / 1024; // 11° gedraaid: de zon meer op de voorkant
  const hoogte = THREE.MathUtils.degToRad(48);
  const phi = (u - 0.5) * Math.PI * 2;
  return new THREE.Vector3(Math.cos(phi) * Math.cos(hoogte), Math.sin(hoogte), Math.sin(phi) * Math.cos(hoogte)).normalize();
})();

export interface Lucht {
  environment: THREE.Texture;
  dome: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  dispose: () => void;
}

/** Breedte van dakkapel-lucht.hdr (px): de PMREM werkt dan met een kubus van breedte / 4. */
const HDR_BREEDTE = 512;

/**
 * `gestopt`: de viewer is intussen weg; dan niets meer uitrekenen (dat zou alsnog de pagina blokkeren).
 * `jpgUrl`: een andere versie van de zichtbare lucht (zelfde beeld, bijv. kleiner: de veranda laadt een 2k-versie).
 */
export async function laadLucht(renderer: THREE.WebGLRenderer, gestopt: () => boolean = () => false, jpgUrl = "/hdri/dakkapel-lucht.jpg"): Promise<Lucht> {
  const pmrem = new THREE.PMREMGenerator(renderer);
  // de shaders van het omgevingslicht compileren terwijl de bestanden nog binnenkomen (anders blokkeert dat de pagina)
  const [hdr, jpg] = await Promise.all([
    new HDRLoader().setDataType(THREE.HalfFloatType).loadAsync("/hdri/dakkapel-lucht.hdr"),
    // 4k-jpg: buiten de hoofdthread uitpakken (anders ±70 ms blokkade bij de eerste upload, op een telefoon het viervoudige)
    laadBeeld(jpgUrl),
    pmremVoorbereiden(renderer, pmrem, HDR_BREEDTE / 4, false).catch(() => {}),
  ]);
  if (gestopt()) {
    pmrem.dispose();
    hdr.dispose();
    jpg.dispose();
    throw new Error("viewer weg");
  }
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  const environment = pmrem.fromEquirectangular(hdr).texture;
  pmrem.dispose();
  hdr.dispose();

  jpg.colorSpace = THREE.SRGBColorSpace;
  // altijd groter getekend dan hij is: geen mipmaps nodig, en dan ook geen naad waar atan omslaat
  jpg.generateMipmaps = false;
  jpg.minFilter = THREE.LinearFilter;
  jpg.wrapS = THREE.RepeatWrapping;
  jpg.wrapT = THREE.ClampToEdgeWrapping;

  const material = new THREE.ShaderMaterial({
    // zicht: dekking (1 = gewoon); de veranda laat de lucht ermee overvloeien naar de avondlucht (met transparent aan)
    uniforms: { map: { value: jpg }, onder: { value: ONDER }, terug: { value: 0 }, zicht: { value: 1 } },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D map;
      uniform float onder;
      uniform float terug;
      uniform float zicht;
      varying vec3 vDir;
      // de jpg is al tone-mapped; met nabewerking doet die het nog eens, dus eerst terugrekenen
      vec3 neutraalTerug(vec3 c) {
        const float start = 0.76, d = 0.24;
        float piek = max(c.r, max(c.g, c.b));
        if (piek > start) c *= (d * d / (1.0 - min(piek, 0.995)) - d + start) / piek;
        float m = min(c.r, min(c.g, c.b));
        return c + (m >= 0.04 ? 0.04 : sqrt(max(m, 0.0) / 6.25) - m);
      }
      void main() {
        vec3 d = normalize(vDir);
        float u = atan(d.z, d.x) * 0.15915494 + 0.5;
        float hoogte = degrees(asin(clamp(d.y, -1.0, 1.0)));
        float v = clamp((hoogte + onder) / (90.0 + onder), 0.0, 1.0);
        gl_FragColor = texture2D(map, vec2(u, v));
        if (terug > 0.5) gl_FragColor.rgb = neutraalTerug(gl_FragColor.rgb);
        gl_FragColor.a = zicht;
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(300, 48, 24), material);
  dome.name = "lucht";
  dome.renderOrder = -1;
  dome.frustumCulled = false;

  return {
    environment,
    dome,
    dispose: () => {
      environment.dispose();
      jpg.dispose();
      material.dispose();
      dome.geometry.dispose();
    },
  };
}
