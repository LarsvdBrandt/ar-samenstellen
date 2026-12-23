"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { CSS2DObject, CSS2DRenderer } from "three/examples/jsm/renderers/CSS2DRenderer.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { disposeGroup, MaterialKit } from "@/producten/veranda/model";
import { buildEnvironment, roofAt, setSky, SKY, TERRACE, type Environment, type Roof } from "@/producten/veranda/environment";
import { CubeIcon, MinusIcon } from "@/producten/veranda/icons";
import { PlusIcon, RotateIcon } from "@/producten/gedeeld/Icons";
import { buildDakkapel, computeGeometry, DakkapelKit, type DakkapelGeometry } from "./model";
import { dakGraden, formatMm, RANGES, type DakkapelConfig } from "./options";
import { huisGraden } from "./huis";
import { laadLucht, LUCHT_HORIZON, LUCHT_INTENSITEIT, ZON_RICHTING, type Lucht } from "./lucht";
import { maakGlas, maakHuisFotoreal, type Fotoreal, type GlasKamer } from "./fotoreal";
import { maakReflectie, Nabewerking, VERFIJN } from "./nabewerking";
import { compileerOpAchtergrond, naEerstePaint, pmremVoorbereiden } from "./shaders";

/**
 * Live 3D van de dakkapel op het BTN-huis: dezelfde engine als de veranda-viewer (huis en tuin,
 * render-on-demand, vaste schaduw, zoomschuif, adaptieve resolutie, maatlabels), maar met de
 * camera op het dak en zonder led, avond en meubels.
 */

export type FocusId = "voor" | "zij" | "dak" | "trim" | "overzicht";
export interface Focus {
  id: FocusId;
  /** Telt op bij elke wijziging: nog eens kiezen brengt de camera terug. */
  n: number;
}

const DEFAULT_DIR: [number, number, number] = [0.5, 0.34, 1];
const FOCUS: Record<FocusId, [number, number, number]> = {
  voor: [0.15, 0.3, 1],
  zij: [1, 0.25, 0.45],
  dak: [0.45, 0.9, 0.8],
  // close-up van de rechter voorhoek van de daktrim: laag en vooral van voren, de dakrand loopt dwars door beeld
  trim: [0.62, 0.46, 1],
  overzicht: DEFAULT_DIR,
};
/** Afstand van de close-up op de daktrim (m); zo dichtbij mag de camera dan ook komen. */
const CLOSE_DISTANCE = 2.2;
const CLOSE_MIN = 1.4;
/** Minimale kaderstraal: dak, gevel en wat tuin rond de dakkapel (het huis blijft in beeld); krapper in een smalle viewer. */
const MIN_FRAME_RADIUS = 4.6;
const MIN_FRAME_RADIUS_SMALL = 2.6;
/** Beginafstand als deel van de kaderafstand: dichtbij, zodat het meteen om de dakkapel gaat. Smal scherm iets ruimer (maatlabels passen). */
const START_ZOOM = 0.62;
const START_ZOOM_SMALL = 0.74;
/** Verst uitzoomen, als deel van de kaderafstand: de dakkapel blijft het onderwerp. */
const MAX_ZOOM_UIT = 0.8;
/** Ruimte (m) naast de halve breedte die bij het beginbeeld in beeld moet blijven: de hoogtelijn (45 cm) met wat lucht. Het label springt zelf naar links als het rechts niet past. */
const HEEL_MARGE = 0.6;
/** Hoe ver je links of rechts om de dakkapel kunt draaien (radialen, ±52°). */
const DRAAI_MAX = 0.9;
/**
 * Demping van het draaien per beeld op 60 Hz. Lager voelt zweverig: de camera loopt dan achter de
 * muis aan (0,08 was ~0,2 s). Per beeld omgerekend naar de echte verversing, zodat het op 60 en
 * 120 Hz even strak voelt.
 */
const DEMPING = 0.2;
/** Scrollen: zoomfactor per scrolstap (100 px), zoals OrbitControls met zoomSpeed 1,5. */
const SCROL_ZOOM = Math.pow(0.95, -1.5);

/** Waar de zonnepanelen mogen beginnen: achter de grootst mogelijke dakkapel (op een flauw dak passen er dan minder). */
const zonVanaf = (roof: Roof) => Math.min(-2.85, computeGeometry({ width: RANGES.width.max, height: RANGES.height.max }, roof).zBack - 0.25);

interface Engine {
  renderer: THREE.WebGLRenderer;
  labels: CSS2DRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  envKit: MaterialKit;
  kit: DakkapelKit;
  sun: THREE.DirectionalLight;
  /** Studiolicht als omgeving, alleen als de echte lucht niet laadt. */
  envTexture: THREE.Texture | null;
  /** Echte buitenlucht; tot die er is (of mislukt) wordt er niet getekend. */
  lucht: Lucht | null;
  luchtKlaar: boolean;
  /** Richting naar de zon (genormaliseerd). */
  zon: THREE.Vector3;
  /** Fotorealistische materialen voor huis en tuin (en het glas dat de dakkapel deelt). */
  foto: Fotoreal | null;
  /** De texturen van de dakkapel zijn binnen (pas dan bouwen: anders worden ze uitgerekend). */
  kitKlaar: boolean;
  /** Hoeveel beelden er in rust al getekend zijn: 0 = nog niet het volle beeld (zie Nabewerking). */
  verfijn: number;
  /** Tijd (rAF) van het laatste snelle beeld. */
  bewogen: number;
  /** Deel van de pixels tijdens bewegen (1 = alles); alleen lager als het anders hapert. */
  schaal: number;
  /** Glas van de dakkapel met zijn eigen reflectie (vanuit een punt vóór de dakkapel). */
  glasDk: THREE.MeshPhysicalMaterial | null;
  reflecties: THREE.WebGLRenderTarget[];
  /** De reflecties worden gemaakt (de shaders compileren op de achtergrond). */
  reflectieBezig: boolean;
  /** Kopieën van het glas waarmee de shader met reflectie vooraf gecompileerd is (houden die vast). */
  glasKopie: THREE.Material[];
  /** AO, MSAA en tone mapping; null op telefoons (daar direct naar het scherm). */
  post: Nabewerking | null;
  model: THREE.Group | null;
  env: Environment;
  /** Helling van het huis in beeld (graden) en het dakvlak dat daarbij hoort. */
  graden: number;
  roof: Roof;
  dims: THREE.Group | null;
  perf: { times: number[]; ratio: number; rust: number[]; goed: number };
  /** Duur van één beeld van het scherm (s), gemeten in rust: 1/60, 1/120, … */
  verversing: number;
  /** De muis of vinger is ingedrukt: dan geen zware beelden, ook niet als hij even stilstaat. */
  vast: boolean;
  geometry: DakkapelGeometry | null;
  fit: { radius: number; distance: number; heel: number; min: number; max: number };
  anim: { from: THREE.Vector3; to: THREE.Vector3; tFrom: THREE.Vector3; tTo: THREE.Vector3; start: number; dur: number } | null;
  visible: boolean;
  raf: number;
  cfg: DakkapelConfig | null;
  shown: { w: number; h: number };
  pending: DakkapelConfig | null;
  follow: { target: THREE.Vector3; distance: number | null } | null;
  viewDir: [number, number, number];
  /** Close-up op de daktrim (zie FOCUS.trim). */
  close: boolean;
  lastT: number;
  dirty: boolean;
  compiling: boolean;
  onZoom: (z: number) => void;
  cleanup?: () => void;
}

export default function DakkapelViewer({ config, focus, alleenKijken = false }: {
  config: DakkapelConfig;
  focus?: Focus | null;
  /** Alleen kijken (de klant): draaien en zoomen kan, de knoppen onderin zijn weg. */
  alleenKijken?: boolean;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const [webgl] = useState(hasWebGL);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [zoom, setZoom] = useState(35);

  const configRef = useRef(config);
  const focusRef = useRef(focus);
  // first of the effects, so the engine (created after the first paint) reads the latest
  useEffect(() => {
    configRef.current = config;
    focusRef.current = focus;
  });

  useEffect(() => {
    const host = hostRef.current;
    if (!host || !webgl) return;
    let engine: Engine | null = null;
    let weg = false;
    // pas na de eerste paint: WebGL houdt de videokaart bezig, en dan verschijnen tekst en formulier later
    void naEerstePaint().then(() => {
      if (weg) return;
      try {
        engine = createEngine(
          host,
          (z) => setZoom(z),
          () => setReady(true),
          huisGraden(configRef.current),
        );
      } catch {
        setFailed(true);
        return;
      }
      engine.pending = configRef.current;
      // begint de viewer met een focus (de klant die later instapt), dan kijkt het eerste beeld daar al naar
      if (focusRef.current && FOCUS[focusRef.current.id]) {
        engine.viewDir = FOCUS[focusRef.current.id];
        engine.close = focusRef.current.id === "trim";
      }
      engineRef.current = engine;
    });
    return () => {
      weg = true;
      if (engine) destroyEngine(engine);
      engineRef.current = null;
    };
  }, [webgl]);

  useEffect(() => {
    const e = engineRef.current;
    if (e) e.pending = config;
  }, [config, webgl]);

  useEffect(() => {
    const e = engineRef.current;
    if (!e || !focus) return;
    e.viewDir = FOCUS[focus.id];
    e.close = focus.id === "trim";
    if (e.cfg) frame(e, e.viewDir, true);
  }, [focus]);

  const resetView = () => {
    const e = engineRef.current;
    if (!e) return;
    // terugzetten verlaat de close-up: weer de hele dakkapel in beeld
    if (e.close) {
      e.close = false;
      e.viewDir = DEFAULT_DIR;
    }
    frame(e, e.viewDir, true);
  };

  const setZoomLevel = (z: number) => {
    const v = Math.min(100, Math.max(0, z));
    setZoom(v);
    const e = engineRef.current;
    if (e) zoomTo(e, v);
  };

  return (
    <div className="og-vc-viewer">
      <div ref={hostRef} className="og-vc-viewer__canvas" role="img" aria-label="Interactief 3D-model van uw dakkapel. Sleep om te draaien, scroll om te zoomen." />

      {webgl && !ready && !failed && <div className="og-vc-viewer__msg">3D-weergave laden…</div>}
      {(!webgl || failed) && (
        <div className="og-vc-viewer__msg og-vc-viewer__msg--error">
          <CubeIcon size={32} />
          <span>De 3D-weergave wordt niet ondersteund door deze browser.</span>
        </div>
      )}

      {!alleenKijken && (
      <div className="og-vc-viewer__bottom">
        <div className="og-vc-zoom">
          <button type="button" className="og-vc-iconbtn og-vc-iconbtn--plain" onClick={resetView} title="Weergave terugzetten">
            <RotateIcon size={17} />
            <span className="og-vc-sr">Weergave terugzetten</span>
          </button>
          <button type="button" className="og-vc-zoom__step" onClick={() => setZoomLevel(zoom - 10)} aria-label="Uitzoomen">
            <MinusIcon size={14} />
          </button>
          <input type="range" min={0} max={100} value={zoom} onChange={(ev) => setZoomLevel(Number(ev.target.value))} aria-label="Zoom" />
          <button type="button" className="og-vc-zoom__step" onClick={() => setZoomLevel(zoom + 10)} aria-label="Inzoomen">
            <PlusIcon size={14} />
          </button>
        </div>
      </div>
      )}
    </div>
  );
}

/**
 * Kan deze browser WebGL? Alleen de API nagaan: een proef-context aanmaken kost bij het laden
 * ~0,4 s. Lukt het maken van de renderer daarna toch niet (geblokkeerde videokaart), dan vangt
 * createEngine dat op en tonen we dezelfde melding.
 */
function hasWebGL() {
  return typeof window !== "undefined" && ("WebGL2RenderingContext" in window || "WebGLRenderingContext" in window);
}

function createEngine(host: HTMLDivElement, onZoom: (z: number) => void, onReady: () => void, graden: number): Engine {
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  // met nabewerking (niet op telefoons) komt de anti-aliasing uit de nabewerking: MSAA op het canvas kost dan alleen bandbreedte
  const renderer = new THREE.WebGLRenderer({ antialias: coarse, powerPreference: "high-performance" });
  const pixelRatio = Math.min(window.devicePixelRatio, coarse ? 1.5 : 2);
  renderer.setPixelRatio(pixelRatio);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // shaderfouten alleen in ontwikkeling uitlezen: dat uitlezen wacht per shader op de compiler
  renderer.debug.checkShaderErrors = process.env.NODE_ENV !== "production";
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  host.appendChild(renderer.domElement);

  const labels = new CSS2DRenderer();
  labels.domElement.className = "og-vc-viewer__labels";
  host.appendChild(labels.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(SKY.day.horizon, 40, 140);

  // het omgevingslicht komt uit de echte lucht (laadLucht); er wordt niet getekend voordat die er is
  scene.environmentIntensity = 0.55;

  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 400);
  camera.position.set(6, 7, 9);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = DEMPING; // per beeld bijgesteld naar de verversing (zie tick)
  controls.enablePan = false;
  controls.zoomSpeed = 1.5;
  controls.minPolarAngle = 0.05;
  controls.maxPolarAngle = Math.PI / 2 - 0.04;
  // nooit achter het huis langs
  controls.minAzimuthAngle = -DRAAI_MAX;
  controls.maxAzimuthAngle = DRAAI_MAX;

  // alleen als terugval: met de echte lucht doet die het omgevingslicht
  const hemi = new THREE.HemisphereLight("#f3f8ff", "#9b927f", 1.15);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight("#fff6e8", 2.4);
  sun.castShadow = true;
  // de schaduw wordt alleen bij een wijziging opnieuw getekend, dus een grote map kost alleen geheugen
  const schaduw = coarse ? 2048 : 4096;
  sun.shadow.mapSize.set(schaduw, schaduw);
  // zachte rand zoals bij echte zon (halfschaduw), ongeveer 1 cm
  sun.shadow.radius = 2.5;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);

  const anisotropy = renderer.capabilities.getMaxAnisotropy();
  // lucht en dakkapeltexturen al ophalen: die komen binnen terwijl hieronder het huis wordt opgebouwd
  const kit = new DakkapelKit(anisotropy);
  const kitLaad = kit.laad();
  let opgebouwd = false; // blijft false als het opbouwen hieronder mislukt: dan de lucht ook niet afmaken
  const luchtLaad = laadLucht(renderer, () => !opgebouwd || engine.raf === -1);
  luchtLaad.catch(() => {});
  const envKit = new MaterialKit(anisotropy);
  // het huis zonder zijn eigen dakkapellen: de samengestelde komt in het midden
  const roof = roofAt(graden);
  const env = buildEnvironment(envKit, anisotropy, coarse, { dormers: [], roof, solarFrom: zonVanaf(roof) });
  setSky(env.sky, false);
  scene.add(env.group);

  const engine: Engine = {
    renderer,
    labels,
    scene,
    camera,
    controls,
    envKit,
    kit,
    sun,
    envTexture: null,
    lucht: null,
    luchtKlaar: false,
    zon: new THREE.Vector3(0.9, 2.2, 1.4).normalize(),
    foto: null,
    kitKlaar: false,
    verfijn: VERFIJN,
    bewogen: 0,
    schaal: 1,
    glasDk: null,
    reflecties: [],
    reflectieBezig: false,
    glasKopie: [],
    post: coarse ? null : new Nabewerking(renderer, scene, camera),
    model: null,
    env,
    graden,
    roof,
    dims: null,
    perf: { times: [], ratio: pixelRatio, rust: [], goed: 0 },
    verversing: 1 / 60,
    vast: false,
    geometry: null,
    fit: { radius: 4, distance: 12, heel: 0, min: 4, max: 30 },
    anim: null,
    visible: true,
    raf: 0,
    cfg: null,
    shown: { w: 0, h: 0 },
    pending: null,
    follow: null,
    viewDir: DEFAULT_DIR,
    close: false,
    lastT: 0,
    dirty: true,
    compiling: false,
    onZoom,
  };
  opgebouwd = true;

  fitShadow(engine);

  const zonKleur = new THREE.Color();
  const foto = maakHuisFotoreal(env, { oudGlas: envKit.windowGlass(), laag: coarse, anisotropy, zon: engine.zon, zonKleur }).then((f) => {
    if (engine.luchtKlaar) return f.dispose(); // viewer al weg
    engine.foto = f;
    // de dakkapel: hetzelfde glas als het huis, maar met één zolder achter alle ruiten
    engine.glasDk = maakGlas({ lo: new THREE.Vector2(), maat: new THREE.Vector3() });
    if (engine.cfg) rebuild(engine);
  });
  const kitKlaar = kitLaad.then(() => {
    engine.kitKlaar = true;
    engine.dirty = true;
  });
  let weg = false;
  // pas als alles voor het eerste beeld binnen is: hout en zink ophalen en alvast naar de videokaart, dan hapert kiezen niet
  const extra = () =>
    void engine.kit.laadExtra().then((sets) =>
      setTimeout(() => {
        if (weg) return;
        for (const t of sets.flatMap((s) => s.textures)) renderer.initTexture(t);
      }, 1500),
    );
  Promise.all([luchtLaad, foto, kitKlaar])
    .then(([lucht]) => {
      if (engine.luchtKlaar) return lucht.dispose(); // viewer al weg
      engine.lucht = lucht;
      lucht.dome.material.uniforms.terug.value = engine.post ? 1 : 0;
      scene.remove(hemi);
      scene.environment = lucht.environment;
      scene.environmentIntensity = LUCHT_INTENSITEIT;
      env.sky.visible = false;
      scene.add(lucht.dome);
      // heldere lucht: de nevel pas in de verte (16 % op 80 m, ~85 % bij de rand van de wei op 260 m)
      scene.fog = new THREE.FogExp2(LUCHT_HORIZON, 0.0053);
      sun.color.set("#fff3e2");
      sun.intensity = 5.5;
      engine.zon.copy(ZON_RICHTING);
      // tegenlicht in de bladeren: zon zoals hij op een wit vlak valt
      zonKleur.copy(sun.color).multiplyScalar(sun.intensity / Math.PI);
      fitShadow(engine);
    })
    .catch(() => {
      // geen echte lucht: dan het eenvoudige studiolicht als omgeving (alleen dan: het kost bij het laden ruim een halve seconde)
      if (engine.luchtKlaar || engine.lucht) return;
      engine.envTexture = studioLicht(renderer);
      scene.environment = engine.envTexture;
    })
    .finally(() => {
      if (!engine.luchtKlaar) extra();
      engine.luchtKlaar = true;
      engine.dirty = true;
    });

  let lastZoom = -1;
  controls.addEventListener("start", () => {
    engine.vast = true;
    engine.anim = null;
    if (engine.follow) engine.follow.distance = null;
  });
  controls.addEventListener("end", () => {
    engine.vast = false;
  });
  // 2. scrollen zoomt vloeiend (zoals de zoomschuif) in plaats van met sprongen per scrolstap
  const scrol = (ev: WheelEvent) => {
    if (!controls.enabled) return;
    ev.preventDefault();
    ev.stopImmediatePropagation();
    const stappen = (ev.deltaY * (ev.deltaMode === 1 ? 33 : ev.deltaMode === 2 ? 400 : 1)) / 100;
    const nu = engine.follow?.distance ?? camera.position.distanceTo(controls.target);
    const d = Math.min(controls.maxDistance, Math.max(controls.minDistance, nu * Math.pow(SCROL_ZOOM, stappen)));
    const target = engine.follow ? engine.follow.target : engine.anim ? engine.anim.tTo : controls.target.clone();
    engine.anim = null;
    engine.follow = { target, distance: d };
    const z = Math.min(100, Math.max(0, Math.round(((engine.fit.max - d) / (engine.fit.max - engine.fit.min)) * 100)));
    if (z !== lastZoom) {
      lastZoom = z;
      engine.onZoom(z);
    }
  };
  host.addEventListener("wheel", scrol, { passive: false, capture: true });
  controls.addEventListener("change", () => {
    engine.dirty = true;
    if (engine.anim || engine.follow) return;
    const d = camera.position.distanceTo(controls.target);
    const z = Math.min(100, Math.max(0, Math.round(((engine.fit.max - d) / (engine.fit.max - engine.fit.min)) * 100)));
    if (z !== lastZoom) {
      lastZoom = z;
      engine.onZoom(z);
    }
  });

  const resize = () => {
    const w = host.clientWidth || 1;
    const h = host.clientHeight || 1;
    renderer.setSize(w, h, false);
    resizePost(engine);
    labels.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (engine.geometry) reframeRigid(engine);
    engine.dirty = true;
  };
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  const io = new IntersectionObserver(([entry]) => {
    engine.visible = entry.isIntersecting;
    if (engine.visible) engine.dirty = true;
  });
  io.observe(host);

  let rendered = false;
  let moving = false;
  const tick = (t: number) => {
    engine.raf = requestAnimationFrame(tick);
    const dt = Math.min(0.1, Math.max(0, (t - engine.lastT) / 1000));
    engine.lastT = t;
    if (!engine.visible || document.hidden) return;
    let dirty = engine.dirty;
    // pas bouwen als lucht, materialen en texturen er zijn: dan compileert alles in één keer, op de achtergrond
    if (engine.pending && engine.kitKlaar && engine.luchtKlaar && engine.kit.klaarVoor(engine.pending)) {
      applyConfig(engine, engine.pending);
      engine.pending = null;
      dirty = true;
    }
    if (engine.cfg && (engine.shown.w !== engine.cfg.width || engine.shown.h !== engine.cfg.height)) {
      stepSize(engine, dt);
      dirty = true;
    }
    if (engine.follow) {
      stepFollow(engine, dt);
      dirty = true;
    }
    if (engine.anim) {
      dirty = true;
      const a = engine.anim;
      const k = Math.min(1, (t - a.start) / a.dur);
      const ease = 1 - Math.pow(1 - k, 3);
      camera.position.lerpVectors(a.from, a.to, ease);
      controls.target.lerpVectors(a.tFrom, a.tTo, ease);
      if (k >= 1) {
        engine.anim = null;
        controls.dispatchEvent({ type: "change" });
      }
    }
    controls.dampingFactor = 1 - Math.pow(1 - DEMPING, Math.max(dt, 1 / 240) * 60);
    if (controls.update()) dirty = true;
    if (engine.compiling || !engine.luchtKlaar) {
      engine.dirty = engine.dirty || dirty;
      return;
    }
    if (!dirty && rendered) {
      moving = false;
      // 3. in volledige rust de verversing van het scherm meten (zonder werk is dt precies één beeld)
      if (engine.verfijn >= VERFIJN && dt > 0) meetVerversing(engine, dt);
      // na het eerste beeld (niet ervoor: dat moet zo snel mogelijk staan) de reflecties in het glas
      if (engine.post && engine.foto && !engine.reflecties.length && !engine.reflectieBezig && engine.geometry) void reflecties(engine);
      // stil (en even gewacht, zodat een korte pauze tijdens het slepen niets zwaars start):
      // eerst het volle beeld met AO, dan verschoven beelden erbij middelen (gladde randen)
      if (engine.post && engine.verfijn < VERFIJN && !engine.vast && t - engine.bewogen > 120) {
        engine.post.render(engine.verfijn);
        engine.verfijn++;
      }
      return;
    }
    engine.dirty = false;
    if (engine.post) {
      // snel beeld (zonder AO); het volle beeld volgt zodra het stil is
      engine.post.renderSnel(engine.schaal);
      engine.verfijn = 0;
      engine.bewogen = t;
    } else renderer.render(scene, camera);
    if (engine.dims) hoogteLabelKant(engine.dims, camera, renderer.domElement.clientWidth);
    labels.render(scene, camera);
    if (moving) {
      if (engine.post) bewegingsSchaal(engine, dt);
      else adaptResolution(engine, dt);
    }
    moving = true;
    if (!rendered) {
      rendered = true;
      onReady();
    }
  };
  engine.raf = requestAnimationFrame(tick);
  engine.cleanup = () => {
    weg = true;
    ro.disconnect();
    io.disconnect();
    host.removeEventListener("wheel", scrol, { capture: true });
  };
  return engine;
}

function destroyEngine(e: Engine) {
  cancelAnimationFrame(e.raf);
  e.raf = -1; // voor wat nog op de achtergrond loopt (reflecties)
  e.cleanup?.();
  e.controls.dispose();
  if (e.model) disposeGroup(e.model);
  if (e.dims) {
    disposeGroup(e.dims);
    (e.dims.userData.dispose as () => void)();
    e.dims.traverse((o) => o instanceof CSS2DObject && o.element.remove());
  }
  e.env.dispose();
  e.kit.dispose();
  e.envKit.dispose();
  e.envTexture?.dispose();
  e.glasKopie.forEach((m) => m.dispose());
  e.luchtKlaar = true;
  e.lucht?.dispose();
  e.foto?.dispose();
  e.post?.dispose();
  e.glasDk?.dispose();
  e.reflecties.forEach((r) => r.dispose());
  e.renderer.dispose();
  e.renderer.domElement.remove();
  e.labels.domElement.remove();
}

function applyConfig(e: Engine, cfg: DakkapelConfig) {
  const first = !e.cfg;
  e.cfg = cfg;
  if (first) e.shown = { w: cfg.width, h: cfg.height };
  const graden = huisGraden(cfg);
  const helling = graden !== e.graden;
  if (helling) zetHelling(e, graden);
  rebuild(e);
  if (helling && !first) reframeRigid(e);
  if (first) {
    frame(e, e.viewDir, false);
    // alle shaders (huis, tuin, dakkapel) compileren zonder de pagina te blokkeren
    e.compiling = true;
    (e.post ? e.post.compileer() : compileerOpAchtergrond(e.renderer, e.scene, e.camera))
      .catch(() => {})
      .finally(() => {
        e.compiling = false;
        e.dirty = true;
      });
  }
}

/**
 * Echte reflecties in het glas (alleen met nabewerking): één keer de scène vanuit een punt vóór de
 * gevel en één vóór de dakkapel. Het huis en de tuin veranderen niet, dus dit hoeft maar één keer.
 *
 * Alle nieuwe shaders (de filter van de reflectie en het glas mét reflectie) compileren eerst op de
 * achtergrond; zo valt er net na het eerste beeld geen blokkade van een halve seconde, juist als
 * iemand begint te draaien of te kiezen. Tot die tijd blijft het glas de lucht spiegelen.
 */
async function reflecties(e: Engine) {
  if (!e.post || !e.foto || e.reflecties.length || e.reflectieBezig || !e.geometry) return;
  e.reflectieBezig = true;
  const post = e.post;
  const pmrem = new THREE.PMREMGenerator(e.renderer);
  try {
    await pmremVoorbereiden(e.renderer, pmrem, REFLECTIE_MAAT, true).catch(() => {});
    if (e.raf === -1) return; // viewer al weg
    const g = e.geometry!;
    const verberg = e.dims ? [e.dims] : [];
    const huis = maakReflectie(e.renderer, e.scene, pmrem, new THREE.Vector3(0, 1.4, 1.4), verberg);
    const dk = maakReflectie(e.renderer, e.scene, pmrem, new THREE.Vector3(g.cx, g.yBottom + g.H * 0.45, g.zFront + 0.7), verberg);
    e.reflecties = [huis, dk];
    const paren: [THREE.MeshPhysicalMaterial, THREE.Texture][] = [[e.foto.glas as THREE.MeshPhysicalMaterial, huis.texture]];
    if (e.glasDk) paren.push([e.glasDk, dk.texture]);
    // eerst een kopie met de reflectie compileren (zelfde shader: zelfde sleutel en onBeforeCompile), dan pas omzetten
    const leeg = new THREE.BufferGeometry();
    e.glasKopie = paren.map(([m, tex]) => {
      const k = m.clone();
      k.onBeforeCompile = m.onBeforeCompile;
      k.customProgramCacheKey = m.customProgramCacheKey;
      k.envMap = tex;
      return k;
    });
    await post.compileerVoor(e.glasKopie.map((k) => new THREE.Mesh(leeg, k))).catch(() => {});
    leeg.dispose();
    if (e.raf === -1) {
      // intussen weg: wat hier gemaakt is, zat nog niet in wat destroyEngine opruimde
      e.reflecties.forEach((r) => r.dispose());
      e.glasKopie.forEach((m) => m.dispose());
      return;
    }
    for (const [m, tex] of paren) {
      m.envMap = tex;
      m.needsUpdate = true;
    }
    e.dirty = true;
  } finally {
    pmrem.dispose();
  }
}

/**
 * Het huis opnieuw bouwen met een andere dakhelling (de dakkapel volgt in rebuild). De
 * reflecties in het glas worden daarna opnieuw gemaakt, want de dakkapel staat nu ergens anders.
 */
function zetHelling(e: Engine, graden: number) {
  e.graden = graden;
  e.roof = roofAt(graden);
  const huis = e.env.rebuildBarn(e.roof, zonVanaf(e.roof));
  e.foto?.pasToe(huis);
  e.renderer.shadowMap.needsUpdate = true;
  if (e.reflecties.length && !e.reflectieBezig) {
    for (const m of [e.foto?.glas, e.glasDk] as (THREE.MeshPhysicalMaterial | null | undefined)[]) {
      if (!m) continue;
      m.envMap = null;
      m.needsUpdate = true;
    }
    e.reflecties.forEach((r) => r.dispose());
    e.glasKopie.forEach((m) => m.dispose());
    e.reflecties = [];
    e.glasKopie = [];
  }
}

/** Zijde van de reflectiekubus (px); zie maakReflectie. */
const REFLECTIE_MAAT = 256;

/** Eenvoudig studiolicht als omgeving: alleen als de echte lucht niet laadt. */
function studioLicht(renderer: THREE.WebGLRenderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const tex = pmrem.fromScene(room, 0, 0.1, 100, { size: 64 }).texture;
  room.dispose();
  pmrem.dispose();
  return tex;
}

/** Een nieuwe maat groeit vloeiend mee; de camera beweegt star mee (zie de veranda-viewer). */
function stepSize(e: Engine, dt: number) {
  const cfg = e.cfg!;
  const k = 1 - Math.exp(-dt * 12);
  const next = (from: number, to: number) => (Math.abs(to - from) < 2 ? to : from + (to - from) * k);
  e.shown = { w: next(e.shown.w, cfg.width), h: next(e.shown.h, cfg.height) };
  rebuild(e);
  reframeRigid(e);
}

function rebuild(e: Engine) {
  const cfg = e.cfg!;
  if (e.model) {
    e.scene.remove(e.model);
    disposeGroup(e.model);
  }
  const built = buildDakkapel({ ...cfg, width: e.shown.w, height: e.shown.h }, e.kit, e.glasDk ?? e.foto?.glas ?? e.envKit.windowGlass(), e.roof);
  e.model = built.group;
  e.geometry = built.geometry;
  zolder(e.glasDk, built.geometry);
  e.scene.add(built.group);
  if (!e.dims) {
    e.dims = createDimensions();
    e.scene.add(e.dims);
  }
  updateDimensions(e.dims, built.geometry, cfg);
  e.dirty = true;
  e.renderer.shadowMap.needsUpdate = true;
}

/** De ruimte achter het glas van de dakkapel: zo breed als de dakkapel, van de zoldervloer (85 cm onder de onderkant) tot het plafond. */
function zolder(glas: THREE.Material | null, g: DakkapelGeometry) {
  const k = glas?.userData.kamer as GlasKamer | undefined;
  if (!k) return;
  k.lo.set(g.cx - g.W / 2, g.yBottom - 0.85);
  k.maat.set(g.W, g.H + 0.85, Math.max(2.5, g.zFront - g.zBack + 1.5));
}

/**
 * Kader en richtpunt van de camera. Rekent met een vaste hoogte (1,5 m) en alleen de echte breedte:
 * anders schuift het hele beeld bij elke hoogtestap mee, en op een flauw dak (waar de dakkapel bij
 * een paar cm hoogte flink dieper wordt) voelt dat als schokken. Bij 1,5 m hoog is het beeld gelijk aan vroeger.
 */
function computeFit(e: Engine) {
  const g = computeGeometry({ width: e.cfg ? e.shown.w : 3500, height: 1500 }, e.roof);
  const small = e.renderer.domElement.clientWidth < 600;
  const depth = g.zFront - g.zBack;
  const radius = Math.max(small ? MIN_FRAME_RADIUS_SMALL : MIN_FRAME_RADIUS, 0.5 * Math.sqrt(g.W * g.W + g.H * g.H + depth * depth) + 0.8);
  const vfov = (e.camera.fov * Math.PI) / 180;
  const hfov = 2 * Math.atan(Math.tan(vfov / 2) * e.camera.aspect);
  const distance = (radius / Math.sin(Math.min(vfov, hfov) / 2)) * 1.08;
  // afstand waarop de hele breedte in beeld is, met de hoogtelijn ernaast:
  // daar begint de camera minstens, en zo ver kun je altijd uitzoomen (anders valt een brede dakkapel buiten beeld)
  const heel = (g.W / 2 + HEEL_MARGE) / Math.tan(hfov / 2);
  const fit = { radius, distance, heel, min: Math.max(radius * 0.8, 2), max: Math.max(distance * MAX_ZOOM_UIT, heel) };
  // het midden van de voorkant, iets omlaag: de gevel eronder hoort bij het beeld
  const target = new THREE.Vector3(g.cx, g.yBottom + g.H * 0.3, g.zFront - depth * 0.25);
  return { fit, target };
}

function applyFit(e: Engine, fit: Engine["fit"]) {
  e.fit = fit;
  e.controls.minDistance = e.close ? CLOSE_MIN : fit.min;
  e.controls.maxDistance = fit.max;
  // maatlijnen horen niet in de close-up
  if (e.dims) e.dims.visible = !e.close;
}

/** Midden van de close-up: links van de rechter voorhoek, zodat de voorkant en de zijkant van de trim in beeld zijn. */
function closeTarget(e: Engine) {
  const [x, y, z] = (e.geometry ?? computeGeometry({ width: 3500, height: 1500 }, e.roof)).trimCorner;
  return new THREE.Vector3(x - 0.05, y - 0.15, z - 0.35);
}

function reframeRigid(e: Engine) {
  const old = e.fit;
  const { fit, target: center } = computeFit(e);
  const target = e.close ? closeTarget(e) : center;
  const offset = e.camera.position.clone().sub(e.controls.target);
  const scale = fit.distance / old.distance;
  applyFit(e, fit);
  e.anim = null;
  offset.setLength(Math.min(fit.max, Math.max(e.controls.minDistance, offset.length() * scale)));
  e.controls.target.copy(target);
  e.camera.position.copy(target).add(offset);
  if (e.follow) {
    e.follow.target.copy(target);
    if (e.follow.distance !== null) e.follow.distance *= scale;
  }
}

function stepFollow(e: Engine, dt: number) {
  const f = e.follow!;
  const k = 1 - Math.exp(-dt * 10);
  const offset = e.camera.position.clone().sub(e.controls.target);
  const dist = offset.length();
  e.controls.target.lerp(f.target, k);
  const goal = f.distance ?? dist;
  const nextDist = dist + (goal - dist) * k;
  offset.setLength(nextDist);
  e.camera.position.copy(e.controls.target).add(offset);
  if (e.controls.target.distanceTo(f.target) < 0.002 && Math.abs(nextDist - goal) < 0.002) {
    e.controls.target.copy(f.target);
    e.follow = null;
    e.controls.dispatchEvent({ type: "change" });
  }
}

function frame(e: Engine, dir: [number, number, number], animate: boolean) {
  const { fit, target: center } = computeFit(e);
  applyFit(e, fit);
  e.follow = null;
  const target = e.close ? closeTarget(e) : center;
  const distance = e.close ? CLOSE_DISTANCE : Math.max(fit.min, fit.heel, fit.distance * (e.renderer.domElement.clientWidth < 600 ? START_ZOOM_SMALL : START_ZOOM));
  const pos = target.clone().addScaledVector(new THREE.Vector3(...dir).normalize(), distance);
  if (animate) {
    e.anim = { from: e.camera.position.clone(), to: pos, tFrom: e.controls.target.clone(), tTo: target, start: performance.now(), dur: 650 };
  } else {
    e.anim = null;
    e.camera.position.copy(pos);
    e.controls.target.copy(target);
    e.controls.update();
  }
  e.onZoom(Math.min(100, Math.max(0, Math.round(((fit.max - distance) / (fit.max - fit.min)) * 100))));
}

function zoomTo(e: Engine, z: number) {
  const d = e.fit.max - (z / 100) * (e.fit.max - e.fit.min);
  const target = e.follow ? e.follow.target : e.anim ? e.anim.tTo : e.controls.target.clone();
  e.anim = null;
  e.follow = { target, distance: d };
}

/** Verversing van het scherm: mediaan van 30 rustige beelden (60, 120, 144 Hz …). */
function meetVerversing(e: Engine, dt: number) {
  const r = e.perf.rust;
  r.push(dt);
  if (r.length < 30) return;
  e.verversing = Math.min(1 / 30, Math.max(1 / 240, [...r].sort((a, b) => a - b)[r.length >> 1]));
  r.length = 0;
}

/**
 * Met nabewerking: haalt het draaien de verversing van het scherm niet (beelden vallen weg, dat voelt
 * als haperen), dan tekenen we tijdens het bewegen minder pixels; gaat het een tijd ruim, dan weer
 * meer. Het stilstaande beeld blijft altijd op volle scherpte.
 */
function bewegingsSchaal(e: Engine, dt: number) {
  const p = e.perf;
  p.times.push(dt);
  if (p.times.length < 10) return;
  const median = [...p.times].sort((a, b) => a - b)[p.times.length >> 1];
  p.times.length = 0;
  if (median > e.verversing * 1.3) {
    e.schaal = Math.max(0.6, e.schaal * 0.88);
    p.goed = 0;
  } else if (median < e.verversing * 1.1 && e.schaal < 1 && ++p.goed >= 4) {
    // pas na een tijdje ruim weer omhoog, anders schommelt het
    e.schaal = Math.min(1, e.schaal + 0.04);
    p.goed = 0;
  }
}

/** Zie de veranda-viewer: trage frames tijdens bewegen verlagen de pixelratio, tot 1. */
function adaptResolution(e: Engine, dt: number) {
  const p = e.perf;
  p.times.push(dt);
  if (p.times.length < 40) return;
  const median = [...p.times].sort((a, b) => a - b)[p.times.length >> 1];
  p.times.length = 0;
  if (median > 1 / 40 && p.ratio > 1) {
    p.ratio = Math.max(1, p.ratio - 0.25);
    e.renderer.setPixelRatio(p.ratio);
    resizePost(e);
    e.dirty = true;
  }
}

function resizePost(e: Engine) {
  if (!e.post) return;
  const s = e.renderer.getDrawingBufferSize(new THREE.Vector2());
  e.post.setSize(s.x, s.y);
}

/** Vaste schaduw over terras en gevel, zoals bij de veranda; het dak valt er ruim binnen. */
function fitShadow(e: Engine) {
  const r = TERRACE.width / 2 + 5;
  const zc = TERRACE.depth / 2 - 2;
  const cam = e.sun.shadow.camera;
  cam.left = -r;
  cam.right = r;
  cam.top = r;
  cam.bottom = -r;
  cam.near = 0.5;
  cam.far = r * 6;
  cam.updateProjectionMatrix();
  e.sun.target.position.set(0, 0, zc);
  e.sun.position.set(0, 0, zc).addScaledVector(e.zon, r * 2.8);
  e.sun.target.updateMatrixWorld();
  e.renderer.shadowMap.needsUpdate = true;
}

interface DimParts {
  lines: THREE.Line[];
  labels: { obj: CSS2DObject; value: HTMLSpanElement }[];
}

function createDimensions() {
  const grp = new THREE.Group();
  grp.name = "dimensions";
  // wit, net als de tekst: leesbaar op de donkere pannen
  const mat = new THREE.LineBasicMaterial({ color: "#ffffff" });
  const lines = Array.from({ length: 6 }, () => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(6), 3));
    const l = new THREE.Line(geo, mat);
    l.renderOrder = 5;
    l.frustumCulled = false;
    grp.add(l);
    return l;
  });
  // boogje voor de dakhelling, op de rechterwang waar het platte dak het schuine dak raakt
  const boog = new THREE.BufferGeometry();
  boog.setAttribute("position", new THREE.BufferAttribute(new Float32Array(BOOG_PUNTEN * 3), 3));
  const arc = new THREE.Line(boog, mat);
  arc.renderOrder = 5;
  arc.frustumCulled = false;
  grp.add(arc);
  lines.push(arc);
  const labels = ["Breedte", "Hoogte", "Dakhelling"].map((title) => {
    const el = document.createElement("div");
    // naast de lijn in plaats van eroverheen: breedte eronder, hoogte rechts ervan
    el.className = `og-dk-maat${title === "Breedte" ? " og-dk-maat--onder" : title === "Hoogte" ? " og-dk-maat--rechts" : ""}`;
    const small = document.createElement("small");
    small.textContent = title;
    const value = document.createElement("span");
    el.append(small, value);
    const obj = new CSS2DObject(el);
    grp.add(obj);
    return { obj, value };
  });
  grp.userData.parts = { lines, labels } satisfies DimParts;
  grp.userData.dispose = () => mat.dispose();
  return grp;
}

const BOOG_PUNTEN = 17;

/** Ruimte (px) die het hoogtelabel rechts van zijn lijn nodig heeft: tekst plus marge. */
const HOOGTE_LABEL_BREED = 110;
/** Halve breedte (px) van het dakhellinglabel, dat op zijn punt gecentreerd staat, plus marge. */
const HELLING_LABEL_HALF = 65;
const schermPunt = new THREE.Vector3();

/** Hoeveel px er rechts van het label nog over is, op het scherm. */
function ruimteRechts(obj: CSS2DObject, camera: THREE.Camera, breedte: number) {
  schermPunt.setFromMatrixPosition(obj.matrixWorld).project(camera);
  return breedte - ((schermPunt.x + 1) / 2) * breedte;
}

/** Zoveel px blijft de tekst minstens van de rechterrand van het beeld. */
const RAND = 8;

/**
 * Tekst links van het punt (`og-dk-maat--links`). Ligt het punt zelf al tegen of over de rand, dan
 * schuift de tekst verder naar links: met breedte 0 en `padding-right` P eindigt hij P/2 links van het punt.
 */
function zetLinks(obj: CSS2DObject, links: boolean, rechts: number) {
  obj.element.classList.toggle("og-dk-maat--links", links);
  obj.element.style.paddingRight = links ? `${Math.max(10, 2 * (RAND - rechts))}px` : "";
}

/**
 * Het hoogtelabel staat rechts van de maatlijn en het dakhellinglabel is gecentreerd. Bij een brede
 * dakkapel ligt dat vlak bij de rand van de 3D-weergave; dan zou de tekst eruit vallen, dus dan
 * staat hij links van zijn punt.
 */
function hoogteLabelKant(grp: THREE.Group, camera: THREE.Camera, breedte: number) {
  const { labels } = grp.userData.parts as DimParts;
  const hoogte = labels[1].obj;
  const rh = ruimteRechts(hoogte, camera, breedte);
  const links = rh < HOOGTE_LABEL_BREED;
  hoogte.element.classList.toggle("og-dk-maat--rechts", !links);
  zetLinks(hoogte, links, rh);
  const helling = labels[2].obj;
  const rd = ruimteRechts(helling, camera, breedte);
  zetLinks(helling, rd < HELLING_LABEL_HALF, rd);
}

/** Breedte op de pannen voor de dakkapel, hoogte rechts ernaast, de dakhelling op de rechterwang. */
function updateDimensions(grp: THREE.Group, g: DakkapelGeometry, cfg: DakkapelConfig) {
  const { lines, labels } = grp.userData.parts as DimParts;
  const zw = g.zFront + 0.42; // op de pannen, net boven de goot
  const yw = g.roof.top(zw) + 0.06;
  const x0 = g.cx - g.W / 2,
    x1 = g.cx + g.W / 2;
  const xh = x1 + 0.45;
  const zh = g.zFront + 0.1;
  const t = 0.1;
  const segs: [number, number, number, number, number, number][] = [
    [x0, yw, zw, x1, yw, zw],
    [x0, yw - t, zw, x0, yw + t, zw],
    [x1, yw - t, zw, x1, yw + t, zw],
    [xh, g.yBottom, zh, xh, g.yTop, zh],
    [xh - t, g.yBottom, zh, xh + t, g.yBottom, zh],
    [xh - t, g.yTop, zh, xh + t, g.yTop, zh],
  ];
  segs.forEach(([x0, y0, z0, x1, y1, z1], i) => {
    const attr = lines[i].geometry.getAttribute("position") as THREE.BufferAttribute;
    attr.setXYZ(0, x0, y0, z0);
    attr.setXYZ(1, x1, y1, z1);
    attr.needsUpdate = true;
  });
  labels[0].obj.position.set(g.cx, yw, zw);
  labels[0].value.textContent = formatMm(cfg.width);
  labels[1].obj.position.set(xh, (g.yBottom + g.yTop) / 2, zh);
  labels[1].value.textContent = formatMm(cfg.height);

  // dakhelling: de gemeten helling, anders de gekozen daksoort; onbekend = niets tonen
  const graden = dakGraden(cfg);
  const arc = lines[6];
  const label = labels[2];
  arc.visible = label.obj.visible = graden != null;
  if (graden == null) return;
  const r = 0.9,
    a = g.roof.angle;
  // hoek op de wang, net onder de dakrand: tussen de liggende bovenkant en het schuine dak
  const ya = g.yTop - (cfg.type === "traditioneel" ? 0.36 : 0.28);
  const xa = x1 + 0.01,
    za = g.zFront - (ya - g.yBottom) / g.roof.slope;
  const attr = arc.geometry.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < BOOG_PUNTEN; i++) {
    const t = (a * i) / (BOOG_PUNTEN - 1);
    attr.setXYZ(i, xa, ya - r * Math.sin(t), za + r * Math.cos(t));
  }
  attr.needsUpdate = true;
  // boven de achterhoek: los van het hoogtelabel voor
  label.obj.position.set(xa + 0.25, g.yTop + 0.3, za + 0.2);
  label.value.textContent = `ca. ${Math.round(graden)}°`;
}
