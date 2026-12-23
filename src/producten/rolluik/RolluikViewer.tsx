"use client";

/**
 * De rolluik-viewer: het rolluik op een gevel, met de echte woonkamer erachter.
 *
 * Wat je kunt doen:
 *   - het rolluik bedienen met de afstandsbediening (▲ ■ ▼), net als echt (niet met de muis); bij de
 *     stap kleur gaat hij vanzelf (bij daglicht) helemaal omlaag;
 *     tot vlak boven de vensterbank hangen de lamellen los (lichtspleten), daarna drukt de motor
 *     ze dicht en wordt het binnen donker;
 *   - naar binnen: de camera vliegt door het raam de kamer in; de zon valt in strepen door de
 *     spleten over de vloer;
 *   - dag of avond: 's avonds gaan binnen de lampen aan en in de dakrand de spots; dicht is het
 *     huis dan donker en privé.
 *
 * Zelfde aanpak als de dakkapel-viewer: de echte lucht (laadLucht), alleen tekenen als er iets
 * verandert, en in rust de nabewerking (AO + 16 verschoven beelden gemiddeld) voor een fotobeeld.
 */

import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RectAreaLightUniformsLib } from "three/examples/jsm/lights/RectAreaLightUniformsLib.js";
import { useEffect, useRef, useState, type MutableRefObject, type ReactNode } from "react";
import { laadLucht, LUCHT_HORIZON, ZON_RICHTING, type Lucht } from "@/producten/dakkapel/lucht";
import { compileerOpAchtergrond, naEerstePaint } from "@/producten/dakkapel/shaders";
import { RolluikKit } from "./kit";
import { bouwDecor, KAMER, type Decor } from "./decor";
import { bouwTuin, type Tuin } from "./tuin";
import { bouwGevel, bouwRolluik, maatvoering, MUUR, ruimOp, ZAK, type Maatvoering, type RolluikDelen } from "./model";
import { KLEUREN, type Raam, type RolluikKleurId, type RolluikMotorId } from "./options";
import { LUCHT_JPG } from "./vooraf";

export type RolluikFocusId = "overzicht" | "kast" | "kleur";
export interface RolluikFocus {
  id: RolluikFocusId;
  n: number;
}

type Kijk = "buiten" | "binnen" | "kast";

/**
 * Stand van de viewer die van buitenaf gezet kan worden (AR Samenstellen: de klant ziet dezelfde stand
 * als de samensteller). In de bron hield de viewer dit zelf bij.
 */
export interface RolluikStand {
  /** Waar de motor heen loopt: 0 = open, 1 = dichtgedrukt. */
  dicht: number;
  avond: boolean;
  /** Vanuit de kamer kijken. */
  binnen: boolean;
}

/** Snelheid van de motor in het beeld (m/s): iets sneller dan echt, anders duurt het te lang. */
const MOTOR = 0.5;
/** Zoveel seconden duurt het dichtdrukken van de spleetjes als de onderlat op de waterslag staat. */
const DICHTDRUKKEN = 1.6;
/** Tijdens een beweging de schaduwkaart hooguit zo vaak (ms) opnieuw tekenen. */
const SCHADUW_MS = 40;
const AVOND_DUUR = 1.3;
const FOV_BUITEN = 34;
const FOV_BINNEN = 52;
/** Duur van de vlucht door het raam (s): kort en vlot, geen filmpje. */
const VLUCHT = 0.85;
const NACHT = new THREE.Color("#0a1221");
const MIST_DAG = new THREE.Color(LUCHT_HORIZON);
const ZON_DAG = new THREE.Color("#fff1dc");
const ZON_NACHT = new THREE.Color("#9fb6e0");

/** Richting naar de zon: van links voor, 33° hoog (dan vallen de strepen ver de kamer in). */
const ZON = (() => {
  const hoogte = THREE.MathUtils.degToRad(33), az = THREE.MathUtils.degToRad(20);
  return new THREE.Vector3(-Math.sin(az) * Math.cos(hoogte), Math.sin(hoogte), Math.cos(az) * Math.cos(hoogte)).normalize();
})();

interface Anim {
  pad: THREE.Curve<THREE.Vector3>;
  /** De opening bij het laden: die mag rustig aanzetten. */
  intro?: boolean;
  fovFrom: number;
  fovTo: number;
  tFrom: THREE.Vector3;
  tTo: THREE.Vector3;
  start: number;
  dur: number;
  daarna: Kijk;
}

interface Engine {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  kit: RolluikKit;
  decor: Decor | null;
  /** De tuin (bomen, struiken, haag, gras; tuin.ts), pas na het eerste beeld opgebouwd. */
  tuin: Tuin | null;
  tuinBezig: boolean;
  /** Tijdstip van de laatste maatwijziging: daarna één keer nagaan of het rolluik nog in beeld past. */
  controleerKader: number | null;
  lucht: Lucht | null;
  luchtKlaar: boolean;
  sun: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  raamLicht: THREE.RectAreaLight;
  gloedLicht: THREE.RectAreaLight;
  rolluik: RolluikDelen | null;
  gevel: THREE.Group | null;
  /** Wat er moet staan (raam, motor, kleur) en de maat die nu getoond wordt (die loopt erheen). */
  doel: { raam: Raam; motor: RolluikMotorId; kleur: string } | null;
  getoond: { b: number; h: number; motor: string; kleur: string } | null;
  dicht: number;
  dichtDoel: number;
  avond: number;
  avondDoel: number;
  kijk: Kijk;
  anim: Anim | null;
  /** Zonnepaneel inschuiven (0 … 1). */
  paneel: number;
  vast: boolean;
  visible: boolean;
  dirty: boolean;
  schaduw: boolean;
  /** Wanneer de schaduwkaart voor het laatst opnieuw getekend is (ms). */
  schaduwT: number;
  compiling: boolean;
  gestart: boolean;
  raf: number;
  lastT: number;
  /** `richting`: 1 = omhoog, -1 = omlaag (zolang hij loopt). */
  onStand: (dicht: number, bezig: boolean, richting: 1 | -1) => void;
  onKlaar: () => void;
  /** De stand van buiten, voor het eerste beeld (daarna zetten de effecten hem door). */
  wens: RolluikStand | null;
  /** De viewer begint met een focus op de kast of de kleur: het eerste beeld staat daar al. */
  beginKast: boolean;
  cleanup?: () => void;
  /** Een vierkante foto van wat de camera nu ziet (WebP data-URL), voor het mandje. */
  opname?: () => string | null;
}

const kleurHex = (id: RolluikKleurId) => KLEUREN.find((k) => k.id === id)!.hex;
const easeInOut = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
/**
 * Camerabewegingen: meteen op gang en zacht uitlopen (ease-out). Met ease-in-out voelt het eerste halve
 * seconde traag, alsof de klik niet aankwam.
 */
const uitlopen = (k: number) => 1 - (1 - k) * (1 - k);

/** Toont één rolluik: het rolluik dat je nu samenstelt. */
export default function RolluikViewer({
  raam,
  focus,
  opnameRef,
  stand: wens,
  onStand,
  alleenKijken = false,
}: {
  raam: Raam;
  focus?: RolluikFocus | null;
  /** Hier zet de viewer een functie die een foto maakt (voor het plaatje in het mandje). */
  opnameRef?: MutableRefObject<(() => string | null) | null>;
  /** Gegeven: de stand komt van buiten. Niet gegeven: de viewer regelt het zelf. */
  stand?: RolluikStand;
  /** De knoppen in de viewer melden hier een wijziging van de stand. */
  onStand?: (patch: Partial<RolluikStand>) => void;
  /** Alleen kijken (de klant): rondkijken kan, de werkbalk en de bediening zijn weg. */
  alleenKijken?: boolean;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const [webgl] = useState(() => typeof window !== "undefined" && ("WebGL2RenderingContext" in window || "WebGLRenderingContext" in window));
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [eigenBinnen, setBinnen] = useState(false);
  const [beweegt, setBeweegt] = useState<0 | 1 | -1>(0);
  /** Hoe ver het rolluik dicht is als het stilstaat (0 open, 1 dichtgedrukt), voor de tekst op de bediening. */
  const [stand, setStand] = useState(wens?.dicht ?? 0.55);
  const metertjeRef = useRef<HTMLSpanElement>(null);
  const [eigenAvond, setAvond] = useState(false);
  // met een stand van buiten telt die; anders wat de viewer zelf bijhoudt
  const binnen = wens ? wens.binnen : eigenBinnen;
  const avond = wens ? wens.avond : eigenAvond;
  const wensRef = useRef(wens);
  const focusRef = useRef(focus);

  const doel = { raam, motor: raam.motor, kleur: kleurHex(raam.kleur) };
  const doelRef = useRef(doel);
  // first of the effects: the engine (created after the first paint) and the key effect read the latest
  useEffect(() => {
    doelRef.current = doel;
    wensRef.current = wens;
    focusRef.current = focus;
    if (engineRef.current) {
      engineRef.current.wens = wens ?? null;
      engineRef.current.beginKast = !!focus && focus.id !== "overzicht";
    }
  });

  // a focus from the steps always looks from outside; the colour step at daylight with the rolluik
  // going all the way down (state derived during render, as in the veranda viewer)
  const [seenFocus, setSeenFocus] = useState(focus);
  if (focus !== seenFocus) {
    setSeenFocus(focus);
    if (focus) setBinnen(false);
    if (focus?.id === "kleur") {
      setAvond(false);
      if (stand < 1) setBeweegt(-1);
    }
  }

  useEffect(() => {
    const host = hostRef.current;
    if (!host || !webgl) return;
    let engine: Engine | null = null;
    let weg = false;
    void naEerstePaint().then(() => {
      if (weg) return;
      try {
        engine = createEngine(host, {
          onStand: (d, bezig, richting) => {
            metertjeRef.current?.style.setProperty("--dicht", String(Math.min(1, d / ZAK)));
            if (!bezig) {
              setBeweegt(0);
              setStand(d);
            } else setBeweegt(richting); // ook als de stand van buiten kwam (de klant ziet "Gaat omlaag…")
          },
          onKlaar: () => setReady(true),
        });
      } catch {
        setFailed(true);
        return;
      }
      engine.doel = doelRef.current;
      engine.wens = wensRef.current ?? null;
      engine.beginKast = !!focusRef.current && focusRef.current.id !== "overzicht";
      engineRef.current = engine;
      if (opnameRef) opnameRef.current = () => engineRef.current?.opname?.() ?? null;
      if (process.env.NODE_ENV !== "production") (window as unknown as { __ogrl?: Engine }).__ogrl = engine;
    });
    return () => {
      weg = true;
      if (engine) destroyEngine(engine);
      engineRef.current = null;
    };
  }, [webgl, opnameRef]);

  // nieuwe maat, motor of kleur: de viewer loopt er vloeiend heen
  const sleutel = `${raam.breedte}x${raam.hoogte}:${raam.motor}:${raam.kleur}`;
  const vorigeMaat = useRef(`${raam.breedte}x${raam.hoogte}`);
  useEffect(() => {
    const e = engineRef.current;
    if (!e) return;
    const maatAnders = vorigeMaat.current !== `${doelRef.current.raam.breedte}x${doelRef.current.raam.hoogte}`;
    vorigeMaat.current = `${doelRef.current.raam.breedte}x${doelRef.current.raam.hoogte}`;
    e.doel = doelRef.current;
    e.dirty = true;
    // de camera blijft staan; pas als de maat klaar is en het rolluik niet meer in beeld past,
    // schuift hij één keer rustig terug (zie past() in de tick)
    if (maatAnders) e.controleerKader = performance.now();
  }, [sleutel]);

  // focus vanuit de stappen: bij de motor en de kleur dichter bij het rolluik (van buiten). Bij de
  // kleur bij daglicht en met het rolluik helemaal omlaag, zodat je de kleur over het hele pantser ziet
  // (en de gaatjes van onder naar boven dicht ziet gaan).
  useEffect(() => {
    const e = engineRef.current;
    if (!e || !focus || !e.gestart) return;
    const naar: Kijk = focus.id === "overzicht" ? "buiten" : "kast";
    if (focus.id === "kleur") {
      e.avondDoel = 0;
      e.dichtDoel = 1;
    }
    kader(e, naar, true);
  }, [focus]);

  // de stand van buiten doorzetten: de motor loopt naar `dicht`, het licht en de kijk volgen
  const wensDicht = wens?.dicht;
  useEffect(() => {
    const e = engineRef.current;
    if (wensDicht === undefined || !e || !e.gestart) return;
    if (Math.abs(e.dichtDoel - wensDicht) < 0.001) return;
    e.dichtDoel = wensDicht;
    e.dirty = true;
  }, [wensDicht]);
  const wensAvond = wens?.avond;
  useEffect(() => {
    const e = engineRef.current;
    if (wensAvond === undefined || !e) return;
    e.avondDoel = wensAvond ? 1 : 0;
    e.dirty = true;
  }, [wensAvond]);
  const wensBinnen = wens?.binnen;
  useEffect(() => {
    const e = engineRef.current;
    if (wensBinnen === undefined || !e || !e.gestart) return;
    if ((e.kijk === "binnen") !== wensBinnen) kader(e, wensBinnen ? "binnen" : "buiten", true);
  }, [wensBinnen]);

  const naarBinnen = (b: boolean) => {
    setBinnen(b);
    onStand?.({ binnen: b });
    const e = engineRef.current;
    if (e && e.gestart) kader(e, b ? "binnen" : "buiten", true);
  };

  const zetAvond = (a: boolean) => {
    setAvond(a);
    onStand?.({ avond: a });
    const e = engineRef.current;
    if (e) {
      e.avondDoel = a ? 1 : 0;
      e.dirty = true;
    }
  };

  const bedien = (r: 1 | 0 | -1) => {
    const e = engineRef.current;
    if (!e) return;
    if (r === 0) {
      e.dichtDoel = e.dicht;
      setBeweegt(0);
      setStand(e.dicht);
      onStand?.({ dicht: Math.round(e.dicht * 1000) / 1000 });
      return;
    }
    // zonder stopknop: nog eens op de knop die al loopt drukken zet hem stil
    if (r === beweegt) return bedien(0);
    e.dichtDoel = r === 1 ? 0 : 1;
    if (Math.abs(e.dichtDoel - e.dicht) < 0.001) return;
    setBeweegt(r);
    onStand?.({ dicht: e.dichtDoel });
  };

  return (
    <div className={`og-vc-viewer og-rl-viewer${avond ? " is-evening" : ""}`}>
      <div ref={hostRef} className="og-vc-viewer__canvas" role="img" aria-label="Interactief 3D-beeld van uw rolluik. Sleep om rond te kijken; bedien het rolluik met de knoppen." />

      {webgl && !ready && !failed && <div className="og-vc-viewer__msg">3D-weergave laden…</div>}
      {(!webgl || failed) && (
        <div className="og-vc-viewer__msg og-vc-viewer__msg--error">
          <span>De 3D-weergave wordt niet ondersteund door deze browser.</span>
        </div>
      )}

      {ready && !alleenKijken && (
        <>
          {/* één werkbalk linksboven: buiten/binnen, een streepje, dan dag/avond als icoon */}
          <div className="og-rl-bar">
            <div className="og-rl-groep" role="group" aria-label="Kijk van buiten of van binnen">
              <Schakel aan={!binnen} onClick={() => naarBinnen(false)}>
                <HuisIcoon /> Buiten
              </Schakel>
              <Schakel aan={binnen} onClick={() => naarBinnen(true)}>
                <BankIcoon /> Binnen
              </Schakel>
            </div>
            <span className="og-rl-streep" aria-hidden="true" />
            <div className="og-rl-groep" role="group" aria-label="Dag of avond">
              <Schakel aan={!avond} onClick={() => zetAvond(false)} icoon label="Dag">
                <ZonIcoon />
              </Schakel>
              <Schakel aan={avond} onClick={() => zetAvond(true)} icoon label="Avond">
                <MaanIcoon />
              </Schakel>
            </div>
          </div>

          {/* de bediening: een metertje dat meebeweegt, de stand in woorden, en omhoog / omlaag (nog eens klikken = stoppen) */}
          <div className="og-rl-remote" role="group" aria-label="Bediening van het rolluik">
            <span ref={metertjeRef} className="og-rl-remote__meter" aria-hidden="true">
              <span />
            </span>
            <span className="og-rl-remote__tekst" aria-live="polite">
              <strong>Rolluik</strong>
              <small>{beweegt === 1 ? "Gaat omhoog…" : beweegt === -1 ? "Gaat omlaag…" : standTekst(stand)}</small>
            </span>
            <span className="og-rl-remote__knoppen">
              <button type="button" className={beweegt === 1 ? "is-on" : ""} onClick={() => bedien(1)} disabled={beweegt === 0 && stand < 0.02} aria-label="Omhoog" title="Omhoog">
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 15l6-6 6 6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </button>
              <button type="button" className={beweegt === -1 ? "is-on" : ""} onClick={() => bedien(-1)} disabled={beweegt === 0 && stand > 0.995} aria-label="Omlaag" title="Omlaag">
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </button>
            </span>
          </div>
        </>
      )}
    </div>
  );
}

/** Een knop van de werkbalk die aan of uit staat (data-state voor de opmaak, aria-pressed voor schermlezers). */
function Schakel({ aan, onClick, icoon, label, children }: { aan: boolean; onClick: () => void; icoon?: boolean; label?: string; children: ReactNode }) {
  return (
    <button type="button" className={`og-rl-schakel${icoon ? " og-rl-schakel--icoon" : ""}`} data-state={aan ? "on" : "off"} aria-pressed={aan} aria-label={label} title={label} onClick={onClick}>
      {children}
    </button>
  );
}

/** De stand in woorden: open, dicht of hoe ver dicht. */
function standTekst(d: number) {
  if (d < 0.02) return "Open";
  if (d > 0.995) return "Dicht";
  if (d >= ZAK) return "Kierstand";
  return `${Math.round((d / ZAK) * 10) * 10}% dicht`;
}

/* ---------------------------------------------------------------------------------------------
 * Engine
 * ------------------------------------------------------------------------------------------- */

function createEngine(host: HTMLDivElement, cb: Pick<Engine, "onStand" | "onKlaar">): Engine {
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  // direct naar het scherm met MSAA: geen nabewerking (AO, verfijnen). Oogt rustiger en is veel lichter.
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, coarse ? 1.5 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.debug.checkShaderErrors = process.env.NODE_ENV !== "production";
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  host.appendChild(renderer.domElement);
  RectAreaLightUniformsLib.init();

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(MIST_DAG.clone(), 0.012);
  scene.background = NACHT.clone();

  const camera = new THREE.PerspectiveCamera(34, 1, 0.04, 400);
  camera.position.set(3, 1.6, 6);

  const anisotropy = renderer.capabilities.getMaxAnisotropy();
  const kit = new RolluikKit(anisotropy);

  const canvas = renderer.domElement;
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.rotateSpeed = 0.6;
  controls.zoomSpeed = 0.9;

  const hemi = new THREE.HemisphereLight("#f3f8ff", "#9b927f", 1.1);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(ZON_DAG.clone(), 5.2);
  sun.castShadow = true;
  // scherp genoeg zonder kartels; de schaduw wordt alleen bij een wijziging opnieuw getekend
  const s = coarse ? 2048 : 4096;
  sun.shadow.mapSize.set(s, s);
  sun.shadow.radius = 3;
  // zachter dan zwart: schaduwen van planten en kozijnen op de gevel blijven rustig
  sun.shadow.intensity = 0.62;
  sun.shadow.bias = -0.0002;
  sun.shadow.normalBias = 0.012;
  scene.add(sun, sun.target);

  const raamLicht = new THREE.RectAreaLight("#e6eefc", 0, 1, 1);
  // de gloed van de kamer naar buiten: warm-wit, niet oranje (anders kleurt het hele uitzicht geel)
  const gloedLicht = new THREE.RectAreaLight("#fff0e0", 0, 1, 1);
  scene.add(raamLicht, gloedLicht);

  const e: Engine = {
    renderer,
    scene,
    camera,
    controls,
    kit,
    decor: null,
    tuin: null,
    tuinBezig: false,
    controleerKader: null,
    lucht: null,
    luchtKlaar: false,
    sun,
    hemi,
    raamLicht,
    gloedLicht,
    rolluik: null,
    gevel: null,
    doel: null,
    getoond: null,
    dicht: 0,
    dichtDoel: 0,
    wens: null,
    beginKast: false,
    avond: 0,
    avondDoel: 0,
    kijk: "buiten",
    anim: null,
    paneel: 1,
    vast: false,
    visible: true,
    dirty: true,
    schaduw: true,
    schaduwT: -1e9,
    compiling: false,
    gestart: false,
    raf: 0,
    lastT: 0,
    ...cb,
  };

  let opgebouwd = false;
  const luchtLaad = laadLucht(renderer, () => !opgebouwd || e.raf === -1, LUCHT_JPG);
  luchtLaad.catch(() => {});
  const kitLaad = kit.laad().then(() => {
    if (e.raf === -1) return;
    e.decor = bouwDecor(kit);
    scene.add(e.decor.groep);
  });
  opgebouwd = true;

  Promise.all([luchtLaad, kitLaad])
    .then(([lucht]) => {
      if (e.raf === -1) return lucht.dispose();
      e.lucht = lucht;
      lucht.dome.material.uniforms.terug.value = 0;
      lucht.dome.material.transparent = true;
      // de zon in de lucht op dezelfde plek als ons zonlicht
      const draai = Math.atan2(ZON_RICHTING.z, ZON_RICHTING.x) - Math.atan2(ZON.z, ZON.x);
      lucht.dome.rotation.y = draai;
      scene.environmentRotation.set(0, draai, 0);
      scene.remove(hemi);
      scene.environment = lucht.environment;
      scene.add(lucht.dome);
      // binnen een eigen envMap: alleen dan telt envMapIntensity (bij scene.environment niet), zo
      // volgt het licht in de kamer hoeveel daglicht er door het raam komt
      for (const m of kit.binnen) {
        m.envMap = lucht.environment;
        m.envMapRotation.copy(scene.environmentRotation);
        m.needsUpdate = true;
      }
    })
    .catch(() => {})
    .finally(() => {
      e.luchtKlaar = true;
      e.dirty = true;
    });

  controls.addEventListener("start", () => {
    e.vast = true;
    e.anim = null;
  });
  controls.addEventListener("end", () => {
    e.vast = false;
  });
  controls.addEventListener("change", () => {
    e.dirty = true;
  });

  const resize = () => {
    const w = host.clientWidth || 1, h = host.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    e.dirty = true;
  };
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  const io = new IntersectionObserver(([entry]) => {
    e.visible = entry.isIntersecting;
    if (e.visible) e.dirty = true;
  });
  io.observe(host);

  const verminderd = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let rendered = false;
  // gemiddelde tijd tussen twee getekende beelden (ms), voor de scherpte hieronder
  let vorigBeeld = -1e9, beeldTijd = 16.7, traag = 0;
  /** Het aantal lamellen bij de laatste schaduw: komt er een bij, dan meteen een nieuwe schaduw (zie de tick). */
  let lamellen = -1;
  const tick = (t: number) => {
    e.raf = requestAnimationFrame(tick);
    const dt = Math.min(0.1, Math.max(0, (t - e.lastT) / 1000));
    e.lastT = t;
    if (!e.visible || document.hidden) return;
    if (!e.luchtKlaar || !kit.klaar || !e.decor || !e.doel) return;

    let dirty = e.dirty;
    e.dirty = false;

    // maat, motor of kleur anders: vloeiend naar de nieuwe maat, motor en kleur meteen
    const d = e.doel;
    const g = e.getoond;
    if (!g || g.motor !== d.motor || g.kleur !== d.kleur || g.b !== d.raam.breedte || g.h !== d.raam.hoogte) {
      const k = g ? 1 - Math.exp(-dt * 10) : 1;
      let b = g ? g.b + (d.raam.breedte - g.b) * k : d.raam.breedte;
      let h = g ? g.h + (d.raam.hoogte - g.h) * k : d.raam.hoogte;
      if (Math.abs(b - d.raam.breedte) < 0.15) b = d.raam.breedte;
      if (Math.abs(h - d.raam.hoogte) < 0.15) h = d.raam.hoogte;
      if (g && g.motor !== d.motor && d.motor === "solar") e.paneel = 0;
      e.getoond = { b, h, motor: d.motor, kleur: d.kleur };
      bouw(e);
      dirty = true;
    }

    if (!e.gestart) {
      e.gestart = true;
      kader(e, "buiten", false);
      if (!verminderd) {
        // intro: van verder weg en hoger aan komen glijden, het rolluik zakt half
        const eind = camera.position.clone();
        const start = eind.clone().sub(e.controls.target).multiplyScalar(1.55).add(e.controls.target).add(new THREE.Vector3(1.2, 1.4, 0));
        camera.position.copy(start);
        e.anim = { intro: true, pad: new THREE.LineCurve3(start, eind), fovFrom: camera.fov, fovTo: camera.fov, tFrom: e.controls.target.clone(), tTo: e.controls.target.clone(), start: t, dur: 2200, daarna: "buiten" };
        e.dicht = 0;
        e.dichtDoel = 0.55;
      } else e.dicht = e.dichtDoel = 0.55;
      // een stand van buiten: daar begint hij mee (het licht meteen, de motor loopt erheen)
      if (e.wens) {
        e.dichtDoel = e.wens.dicht;
        if (verminderd) e.dicht = e.wens.dicht;
        e.avond = e.avondDoel = e.wens.avond ? 1 : 0;
        if (e.wens.binnen) {
          e.anim = null;
          kader(e, "binnen", false);
        } else if (e.beginKast) {
          e.anim = null;
          kader(e, "kast", false);
        }
      }
      e.compiling = true;
      void compileerOpAchtergrond(renderer, scene, camera).finally(() => {
        stuurTexturen(renderer, scene);
        e.compiling = false;
        e.dirty = true;
      });
    }

    // motor
    if (e.dicht !== e.dichtDoel && e.rolluik) {
      const bereik = Math.max(0.3, e.rolluik.maat.yTop - e.rolluik.maat.yBot);
      // het dichtdrukken (vanaf ZAK) krijgt zijn eigen tempo, zodat je de gaatjes één voor één ziet verdwijnen
      const knijpt = e.dicht > ZAK || (e.dicht === ZAK && e.dichtDoel > ZAK);
      const stap = (knijpt ? (1 - ZAK) / DICHTDRUKKEN : (MOTOR / bereik) * ZAK) * dt;
      const rest = e.dichtDoel - e.dicht;
      e.dicht = Math.abs(rest) <= stap ? e.dichtDoel : e.dicht + Math.sign(rest) * stap;
      e.schaduw = true;
      dirty = true;
      e.onStand(e.dicht, e.dicht !== e.dichtDoel, e.dichtDoel < e.dicht ? 1 : -1);
    }

    // maat klaar en even stil: past het rolluik niet meer in beeld, dan één keer rustig terug
    if (e.controleerKader !== null && !e.anim && !e.vast && t - e.controleerKader > 450 && e.getoond?.b === d.raam.breedte && e.getoond.h === d.raam.hoogte) {
      e.controleerKader = null;
      if (e.kijk !== "binnen" && !past(e)) kader(e, e.kijk === "kast" ? "kast" : "buiten", true);
      else if (e.kijk !== "binnen") zetGrenzen(e, e.kijk); // andere maat: andere zoomgrens
    }

    // zonnepaneel inschuiven
    if (e.paneel < 1) {
      e.paneel = Math.min(1, e.paneel + dt / 0.9);
      const p = e.rolluik?.paneel;
      if (p) p.scale.set(Math.max(0.001, easeInOut(e.paneel)), 1, 1);
      e.schaduw = true;
      dirty = true;
    }

    // dag ↔ avond
    if (e.avond !== e.avondDoel) {
      const stap = dt / AVOND_DUUR;
      e.avond = Math.abs(e.avondDoel - e.avond) <= stap ? e.avondDoel : e.avond + Math.sign(e.avondDoel - e.avond) * stap;
      dirty = true;
    }

    if (e.anim) {
      const a = e.anim;
      // de klok start bij het eerste beeld van de beweging (niet bij de klik): geen sprong als React
      // eerst nog even bezig is
      if (a.start < 0) a.start = t;
      const k = Math.min(1, Math.max(0, (t - a.start) / a.dur));
      const ease = a.intro ? easeInOut(k) : uitlopen(k);
      // langs de lengte van het pad (getPointAt): even snel over elk stuk, ook door het raam
      camera.position.copy(a.pad.getPointAt(ease));
      controls.target.lerpVectors(a.tFrom, a.tTo, ease);
      if (a.fovFrom !== a.fovTo) {
        camera.fov = THREE.MathUtils.lerp(a.fovFrom, a.fovTo, ease);
        camera.updateProjectionMatrix();
      }
      camera.lookAt(controls.target);
      dirty = true;
      if (k >= 1) {
        e.anim = null;
        zetGrenzen(e, a.daarna);
        controls.enabled = true;
        controls.update();
      }
    } else if (controls.update()) dirty = true;

    if (dirty) {
      e.rolluik?.zet(e.dicht);
      licht(e);
    }
    if (e.compiling) {
      e.dirty = e.dirty || dirty;
      return;
    }
    // niets veranderd: niets tekenen (in rust kost de viewer dan niets)
    if (!dirty && rendered) return;
    if (e.schaduw) {
      // de schaduwkaart (4096²) opnieuw tekenen kost evenveel als het hele beeld: tijdens een beweging
      // (rolluik, maat, paneel) hooguit ~25 keer per seconde; het beeld zelf blijft elk frame lopen.
      // Wat nog openstaat, komt een frame later: de laatste stand krijgt altijd zijn eigen schaduw.
      // Komt er een lamel bij of gaat er een af, dan altijd meteen: anders tekent het beeld zonder nieuwe
      // schaduw één frame lang strepen onder het raam (flikkeren bij omlaag, te zien met een opname).
      const aantal = e.rolluik?.pantser.count ?? -1;
      if (t - e.schaduwT >= SCHADUW_MS || !rendered || aantal !== lamellen) {
        lamellen = aantal;
        renderer.shadowMap.needsUpdate = true;
        e.schaduw = false;
        e.schaduwT = t;
      } else e.dirty = true;
    }
    renderer.render(scene, camera);
    // houdt de computer het niet bij (een hele tijd achter elkaar lange beelden), dan iets minder scherp
    // tekenen: dat scheelt het meest. Alleen omlaag, nooit terug, anders gaat het heen en weer.
    if (e.tuin && t - vorigBeeld < 100) {
      beeldTijd += (t - vorigBeeld - beeldTijd) * 0.08;
      traag = beeldTijd > 21 ? traag + 1 : 0;
      if (traag > 40 && renderer.getPixelRatio() > 1) {
        renderer.setPixelRatio(Math.max(1, renderer.getPixelRatio() - 0.25));
        resize();
        traag = 0;
        beeldTijd = 16.7;
      }
    }
    vorigBeeld = t;
    if (!rendered) {
      rendered = true;
      e.onKlaar();
      // het rolluik staat: nu pas de tuin (texturen ~430 KB en het opbouwen van de bomen)
      if (!e.tuinBezig && e.decor) {
        e.tuinBezig = true;
        void bouwTuin(() => e.raf === -1).then((tuin) => {
          if (!tuin) return;
          if (e.raf === -1 || !e.decor) return tuin.dispose();
          // eerst de shaders van de bomen op de achtergrond compileren: anders hapert de eerste keer
          // dat je naar binnen gaat (en de tuin in beeld komt) ruim een seconde
          for (const m of tuin.loof) m.emissiveIntensity = 0.55 * (1 - e.avond);
          void compileerOpAchtergrond(renderer, tuin.groep, camera, scene).finally(() => {
            if (e.raf === -1 || !e.decor) return tuin.dispose();
            stuurTexturen(renderer, tuin.groep);
            e.decor.boomPlek.add(tuin.olijf);
            e.tuin = tuin;
            e.decor.loof.push(...tuin.loof);
            e.decor.groep.add(tuin.groep);
            licht(e);
            e.schaduw = e.dirty = true;
            // één keer onzichtbaar vanuit de kamer tekenen: dan is alles wat je binnen ziet al op de
            // videokaart en hapert de eerste vlucht naar binnen niet
            setTimeout(() => e.raf !== -1 && opwarmen(e), 50);
          });
        });
      }
    }
  };
  e.raf = requestAnimationFrame(tick);
  // meteen na het tekenen uitlezen (zonder preserveDrawingBuffer is het beeld daarna weg)
  e.opname = () => {
    try {
      renderer.render(scene, camera);
      const bron = renderer.domElement;
      // het midden van het beeld, waar het rolluik staat
      const zijde = Math.round(Math.min(bron.width, bron.height) * 0.72);
      const doek = document.createElement("canvas");
      doek.width = doek.height = 360;
      doek.getContext("2d")!.drawImage(bron, (bron.width - zijde) / 2, (bron.height - zijde) / 2, zijde, zijde, 0, 0, 360, 360);
      return doek.toDataURL("image/webp", 0.82);
    } catch {
      return null;
    }
  };
  e.cleanup = () => {
    ro.disconnect();
    io.disconnect();
  };
  return e;
}

function destroyEngine(e: Engine) {
  cancelAnimationFrame(e.raf);
  e.raf = -1;
  e.cleanup?.();
  e.controls.dispose();
  const gedeeld = new Set<THREE.BufferGeometry>([e.kit.lamel, e.kit.naadVlak]);
  if (e.rolluik) ruimOp(e.rolluik.groep, gedeeld);
  if (e.gevel) ruimOp(e.gevel, gedeeld);
  if (e.decor) {
    e.decor.groep.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
    e.decor.dispose();
  }
  if (e.tuin) {
    e.tuin.groep.removeFromParent();
    e.tuin.dispose();
  }
  e.kit.dispose();
  e.lucht?.dispose();
  e.renderer.dispose();
  e.renderer.forceContextLoss();
  e.renderer.domElement.remove();
}

/** Rolluik en gevel opnieuw voor de getoonde maat, motor en kleur. */
function bouw(e: Engine) {
  const g = e.getoond!;
  const gedeeld = new Set<THREE.BufferGeometry>([e.kit.lamel, e.kit.naadVlak]);
  if (e.rolluik) ruimOp(e.rolluik.groep, gedeeld);
  if (e.gevel) ruimOp(e.gevel, gedeeld);
  const raam = { naam: "", breedte: g.b, hoogte: g.h };
  e.rolluik = bouwRolluik(e.kit, raam, g.motor as RolluikMotorId, g.kleur);
  e.gevel = bouwGevel(e.kit, e.rolluik.maat);
  e.scene.add(e.rolluik.groep, e.gevel);
  e.decor?.plaats(e.rolluik.maat);
  if (e.rolluik.paneel && e.paneel < 1) e.rolluik.paneel.scale.set(Math.max(0.001, easeInOut(e.paneel)), 1, 1);
  e.rolluik.zet(e.dicht);
  const m = e.rolluik.maat;
  // raamlicht: een zacht vlak licht in de opening, naar binnen (daglicht) en naar buiten (de avondgloed)
  e.raamLicht.width = e.gloedLicht.width = m.ow;
  e.raamLicht.height = e.gloedLicht.height = m.oh;
  e.raamLicht.position.set(0, m.yBot + m.oh / 2, -MUUR + 0.02);
  e.raamLicht.lookAt(0, m.yBot + m.oh / 2, -10);
  e.gloedLicht.position.set(0, m.yBot + m.oh / 2, -0.24);
  e.gloedLicht.lookAt(0, m.yBot + m.oh / 2, 10);
  zonSchaduw(e, m);
  e.schaduw = true;
}

/**
 * Alle texturen onder `root` vast naar de videokaart sturen. Anders gebeurt dat pas als iets voor het
 * eerst in beeld komt (de kamer bij de vlucht naar binnen), en dan hapert dat ene beeld.
 */
function stuurTexturen(renderer: THREE.WebGLRenderer, root: THREE.Object3D) {
  const gezien = new Set<THREE.Texture>();
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material])
      for (const v of Object.values(m)) if (v instanceof THREE.Texture && !gezien.has(v)) gezien.add(v);
  });
  for (const t of gezien) if (t.image) renderer.initTexture(t);
}

/** Tekent de scène één keer vanuit de kamer, in één pixel (zie hierboven); de camera blijft staan. */
function opwarmen(e: Engine) {
  if (!e.doel) return;
  const cam = e.camera.clone();
  const m = maatvoering(e.doel.raam);
  cam.fov = FOV_BINNEN;
  cam.position.set(-0.45, 1.42, KAMER.z0 + 0.4);
  cam.lookAt(0.05, Math.max(1.0, m.yBot + m.oh * 0.45), -0.6);
  cam.updateProjectionMatrix();
  // naar het scherm, niet naar een aparte buffer: een buffer gebruikt andere shaders (zonder tone
  // mapping) en die zou alles opnieuw compileren. Eén pixel in de hoek, het volgende beeld overschrijft hem.
  const r = e.renderer;
  const vp = r.getViewport(new THREE.Vector4());
  const sc = r.getScissor(new THREE.Vector4());
  const test = r.getScissorTest();
  r.setViewport(0, 0, 1, 1);
  r.setScissor(0, 0, 1, 1);
  r.setScissorTest(true);
  r.render(e.scene, cam);
  r.setViewport(vp);
  r.setScissor(sc);
  r.setScissorTest(test);
  e.dirty = true;
}

/** Staat het hele rolluik (kast tot waterslag) ruim in beeld? */
function past(e: Engine) {
  const r = e.rolluik;
  if (!r) return true;
  const m = r.maat;
  const p = new THREE.Vector3();
  for (const x of [-m.B / 2, m.B / 2])
    for (const y of [m.yBot, m.yTop + m.kast]) {
      p.set(x, y, 0.1).project(e.camera);
      if (Math.abs(p.x) > 0.9 || Math.abs(p.y) > 0.9 || p.z > 1) return false;
    }
  return true;
}

/** Het zonlicht en zijn schaduwkader om het raam, de kamervloer ervoor en het terras. */
function zonSchaduw(e: Engine, m: Maatvoering) {
  const doel = new THREE.Vector3(0, 1.3, -0.5);
  e.sun.position.copy(doel).addScaledVector(ZON, 20);
  e.sun.target.position.copy(doel);
  e.sun.updateMatrixWorld();
  e.sun.target.updateMatrixWorld();
  const cam = e.sun.shadow.camera;
  const naar = new THREE.Matrix4().lookAt(e.sun.position, doel, new THREE.Vector3(0, 1, 0));
  const inv = naar.clone().invert();
  const box = new THREE.Box3();
  // de hele kamer erin (anders schijnt de zon buiten het kader door dak en muren naar binnen), het raam en het terras ervoor
  const xb = Math.max(m.B / 2 + 1.4, -KAMER.x0 + 0.3);
  for (const x of [-xb, xb]) for (const y of [0, 4.4]) for (const z of [KAMER.z0 - 0.3, 1.8]) box.expandByPoint(new THREE.Vector3(x, y, z).sub(e.sun.position).applyMatrix4(inv));
  cam.left = box.min.x;
  cam.right = box.max.x;
  cam.bottom = box.min.y;
  cam.top = box.max.y;
  cam.near = 0.5;
  cam.far = 45;
  cam.updateProjectionMatrix();
}

/** Licht bij de huidige dag/avond en stand van het rolluik. */
function licht(e: Engine) {
  const k = e.avond;
  const c = e.dicht;
  // hoeveel daglicht er door het raam komt: open alles, hangend met spleten een beetje, dicht niets
  const zak = Math.min(1, c / ZAK);
  const door = (1 - 0.9 * zak) * (c > ZAK ? 1 - (c - ZAK) / (1 - ZAK) : 1);
  const s = e.scene;
  s.environmentIntensity = THREE.MathUtils.lerp(1, 0.14, k);
  e.sun.intensity = THREE.MathUtils.lerp(5.2, 0.32, k);
  e.sun.color.copy(ZON_DAG).lerp(ZON_NACHT, k);
  if (e.lucht) e.lucht.dome.material.uniforms.zicht.value = 1 - k;
  (s.fog as THREE.FogExp2).color.copy(MIST_DAG).lerp(NACHT, k);
  // binnen: alleen het licht dat door het raam komt (plus een beetje van de lampen in de avond)
  // binnen belichten zoals een fotograaf een kamer belicht: lichter dan de schaduw buiten
  // en zoals een oog of camera zich instelt: van buiten gezien is de kamer donkerder dan de tuin,
  // van binnen gezien licht (overgang rond de gevel)
  const oog = THREE.MathUtils.lerp(0.28, 1, THREE.MathUtils.smoothstep(-e.camera.position.z, -0.6, 0.8));
  const binnen = (0.4 + 4.5 * door * (1 - k)) * oog * s.environmentIntensity + 0.4 * k;
  for (const m of e.kit.binnen) m.envMapIntensity = binnen;
  e.raamLicht.intensity = 6 * door * (1 - k) * oog;
  e.gloedLicht.intensity = 0.18 * k * (1 - Math.min(1, c / ZAK) * 0.85) * (c > ZAK ? 1 - (c - ZAK) / (1 - ZAK) : 1);
  if (e.decor) {
    for (const l of e.decor.lampen) l.zet(k);
    for (const m of e.decor.loof) m.emissiveIntensity = 0.55 * (1 - k);
    for (const l of e.decor.spots) l.licht.intensity = l.sterkte * k;
    for (const g of e.decor.gloed) {
      g.mat.emissive.copy(g.kleur);
      g.mat.emissiveIntensity = g.sterkte * k;
    }
  }
  e.renderer.toneMappingExposure = THREE.MathUtils.lerp(1, 1.2, k);
}

/** Camera naar buiten, binnen of de kast; van buiten naar binnen (en terug) door het raam heen. */
function kader(e: Engine, naar: Kijk, animate: boolean) {
  const d = e.doel!;
  const m = maatvoering(d.raam);
  const cam = e.camera;
  const fov = naar === "binnen" ? FOV_BINNEN : FOV_BUITEN;
  const tanH = Math.tan(THREE.MathUtils.degToRad(fov / 2));
  let target: THREE.Vector3, pos: THREE.Vector3;
  if (naar === "binnen") {
    // achter in de kamer, iets naar beneden kijkend: het raam én de vloer ervoor (waar de strepen vallen)
    target = new THREE.Vector3(0.05, Math.max(1.0, m.yBot + m.oh * 0.45), -0.6);
    pos = new THREE.Vector3(-0.45, 1.42, KAMER.z0 + 0.4);
  } else if (naar === "kast") {
    // de kast en het grootste deel van het pantser, schuin van rechts: het gaat om het hele rolluik,
    // niet alleen om de kast
    target = new THREE.Vector3(m.B * 0.1, m.yTop - m.oh * 0.3, 0.08);
    const afstand = Math.max(2.1, (m.B * 1.75) / (2 * tanH * cam.aspect), (m.oh * 0.95 + m.kast) / (2 * tanH));
    pos = target.clone().add(new THREE.Vector3(0.62, 0.1, 1).normalize().multiplyScalar(afstand));
  } else {
    target = new THREE.Vector3(0.2, m.midden + 0.05, 0);
    const afstand = overzichtAfstand(e);
    pos = target.clone().add(new THREE.Vector3(0.42, 0.02, 1).normalize().multiplyScalar(afstand));
    pos.y = Math.max(1.25, pos.y);
  }
  if (!animate) {
    cam.fov = fov;
    cam.updateProjectionMatrix();
    cam.position.copy(pos);
    e.controls.target.copy(target);
    zetGrenzen(e, naar);
    e.controls.update();
    e.kijk = naar;
    e.dirty = true;
    return;
  }
  const van = cam.position.clone();
  const binnenNu = van.z < -MUUR;
  const door = (naar === "binnen") !== binnenNu;
  let pad: THREE.Curve<THREE.Vector3>;
  if (door) {
    // door het midden van het raam
    const y = m.yBot + m.oh * 0.55;
    const buitenPunt = new THREE.Vector3(0, y, 1.2), binnenPunt = new THREE.Vector3(0, y, -1.1);
    pad = new THREE.CatmullRomCurve3(binnenNu ? [van, binnenPunt, buitenPunt, pos] : [van, buitenPunt, binnenPunt, pos], false, "centripetal");
  } else pad = new THREE.LineCurve3(van, pos);
  e.controls.enabled = false;
  e.anim = { pad, fovFrom: cam.fov, fovTo: fov, tFrom: e.controls.target.clone(), tTo: target, start: -1, dur: door ? VLUCHT * 1000 : 650, daarna: naar };
  e.kijk = naar;
  e.dirty = true;
}

/** Afstand van het overzicht: het hele raam met de kast en wat gevel eromheen in beeld. */
function overzichtAfstand(e: Engine) {
  const m = maatvoering(e.doel!.raam);
  const tanH = Math.tan(THREE.MathUtils.degToRad(FOV_BUITEN / 2));
  const hoog = m.oh + m.kast + 1.1;
  const breed = (m.B + 2.2) / e.camera.aspect;
  return Math.min(8.5, Math.max(hoog, breed) / (2 * tanH));
}

/** Hoe ver je mag draaien en zoomen: buiten voor het huis, binnen in de kamer. */
function zetGrenzen(e: Engine, kijk: Kijk) {
  const c = e.controls;
  if (kijk === "binnen") {
    c.minDistance = 1.2;
    c.maxDistance = 4.4;
    c.minPolarAngle = 1.2;
    c.maxPolarAngle = 1.85;
    c.minAzimuthAngle = Math.PI - 0.7;
    c.maxAzimuthAngle = -Math.PI + 0.55;
  } else {
    c.minDistance = 0.7;
    // net iets verder dan het overzicht: niet zo ver uitzoomen dat het huis klein en leeg wordt
    // (en nooit dichter dan waar de camera nu staat, anders springt hij)
    const nu = e.camera.position.distanceTo(c.target);
    c.maxDistance = Math.max(2.6, nu, e.doel ? overzichtAfstand(e) * 1.12 : 6);
    c.minPolarAngle = 1.0;
    c.maxPolarAngle = 1.72;
    c.minAzimuthAngle = -1.0;
    c.maxAzimuthAngle = 1.0;
  }
}

/* ---------------------------------------------------------------------------------------------
 * Iconen
 * ------------------------------------------------------------------------------------------- */

const ic = { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };

function ZonIcoon() {
  return (
    <svg {...ic}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  );
}
function MaanIcoon() {
  return (
    <svg {...ic}>
      <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />
    </svg>
  );
}
function HuisIcoon() {
  return (
    <svg {...ic}>
      <path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />
    </svg>
  );
}
function BankIcoon() {
  return (
    <svg {...ic}>
      <path d="M4 11V8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3M3 11a2 2 0 0 1 2 2v2h14v-2a2 2 0 0 1 4 0v5H1v-5a2 2 0 0 1 2-2zM5 18v2M19 18v2" />
    </svg>
  );
}
