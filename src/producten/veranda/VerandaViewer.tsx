"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { CSS2DObject, CSS2DRenderer } from "three/examples/jsm/renderers/CSS2DRenderer.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { formatSize } from "./options";
import { buildVeranda, computeGeometry, disposeGroup, MaterialKit, type BuiltVeranda, type Geometry, type ScreenPart } from "./model";
import { buildEnvironment, SKY, TERRACE, type Environment } from "./environment";
import { buildFurniture, setFurnitureEvening } from "./furniture";
import { CubeIcon, MinusIcon, MoonIcon, RollDownIcon, RollUpIcon, SunIcon } from "./icons";
import { PlusIcon, RotateIcon } from "@/producten/gedeeld/Icons";
// dezelfde fotorealistische weergave als de dakkapel: echte lucht, materialen, nabewerking en reflecties
import { laadLucht, LUCHT_HORIZON, LUCHT_INTENSITEIT, ZON_RICHTING, type Lucht } from "@/producten/dakkapel/lucht";
import { maakGlas, maakHuisFotoreal, type Fotoreal } from "@/producten/dakkapel/fotoreal";
import { maakReflectie, Nabewerking, VERFIJN } from "@/producten/dakkapel/nabewerking";
import { compileerOpAchtergrond, naEerstePaint, pmremVoorbereiden } from "@/producten/dakkapel/shaders";

/**
 * Lighter background, so the first frame is there sooner: the sky as a 2k image instead of 4k (same
 * image as the dakkapel), and the lawn, gravel, deck, tree bark and leaves at half resolution, also
 * on a computer. In the veranda views they are background and look the same.
 */
const VERANDA_LUCHT_JPG = "/hdri/veranda-lucht.jpg";
const ACHTERGROND_LAAG = ["gras", "grind", "vlonder", "schors", "blad"];

/** Camera jumps when an option is changed, so the changed part is in view without dragging. */
export type FocusId = "dak" | "goot" | "links" | "rechts" | "voor" | "licht" | "overzicht" | "achterkant" | "achter" | "onder" | "hier";

/**
 * Special views (only the lamellendak uses them): `achter` from behind, between the house and a model
 * that stands loose in the garden; `onder` under the roof, looking up (the lamellen); `hier` keeps the
 * camera and only switches day/evening.
 */
export type FocusSoort = "achter" | "onder" | "hier";
export interface Focus {
  id: FocusId;
  /** Increments on every change, so choosing again on the same side moves the camera back. */
  n: number;
  /** Switch the evening view on/off with this jump (LED chosen → dark, so the spots are seen). */
  evening?: boolean;
}

/** Start view: 3D, at an angle from the front. There are no view buttons: the camera follows the choices. */
const DEFAULT_DIR: [number, number, number] = [0.72, 0.24, 1];

/** `detail`: a close-up of one part instead of the whole veranda (see frame). */
const FOCUS: Record<FocusId, { dir: [number, number, number]; detail?: boolean; soort?: FocusSoort }> = {
  dak: { dir: [0.45, 1, 0.8] },
  // close-up of the gutter end, mostly from the side: the profile shape (recht, facet, klassiek) reads there
  goot: { dir: [1, 0.16, 0.45], detail: true },
  links: { dir: [-1, 0.22, 0.32] },
  rechts: { dir: [1, 0.22, 0.32] },
  voor: { dir: [0, 0.14, 1] },
  // free-standing back wall: from the front and a little higher, through the veranda (the house is behind it)
  achterkant: { dir: [0.35, 0.32, 1] },
  // low and in front, looking in under the roof at the spots
  licht: { dir: [0.35, 0.1, 1] },
  overzicht: { dir: DEFAULT_DIR },
  achter: { dir: [0.8, 0.28, -1], soort: "achter" },
  onder: { dir: [0.25, -0.85, 1], soort: "onder" },
  hier: { dir: DEFAULT_DIR, soort: "hier" },
};

/**
 * Orbit limits: never behind the house wall. A model that may be seen from all sides (`rondom`, the
 * lamellendak) can go behind when it stands loose in the garden; the veranda and the Cube never do.
 */
const AZIMUT_TEGEN_HUIS = 1.62;
const AZIMUT_LOS = 2.8;
const MAX_POLAR = Math.PI / 2 - 0.04;
/** A camera behind a loose model stays this far (m) in front of the house wall. */
const MIN_CAMERA_Z = 0.9;
/** Lens (vertical fov, degrees): normal, and wider for the views behind and under a model. */
const FOV = 35;
const FOV_WIJD = 58;

function zetLens(e: Engine, soort?: FocusSoort) {
  const fov = soort === "achter" || soort === "onder" ? FOV_WIJD : FOV;
  if (e.camera.fov === fov) return;
  e.camera.fov = fov;
  e.camera.updateProjectionMatrix();
}

/** Azimuth limit so that the camera, at its current distance and height, stays in front of the house wall. */
function beperkAzimut(e: Engine) {
  const off = e.camera.position.clone().sub(e.controls.target);
  const vlak = Math.hypot(off.x, off.z);
  const c = (MIN_CAMERA_Z - e.controls.target.z) / Math.max(1e-3, vlak);
  const max = c <= -1 ? AZIMUT_LOS : Math.min(AZIMUT_LOS, Math.acos(Math.min(1, c)));
  e.controls.minAzimuthAngle = -max;
  e.controls.maxAzimuthAngle = max;
}

/** Gutter close-up: about this much (m) fills the view; tighter in a small viewer (phones). */
const GUTTER_VIEW_SPAN = 0.75;
const GUTTER_VIEW_SPAN_SMALL = 0.6;

const MAX_LED_LIGHTS = 8;
/** Light pools on the terrace: one per LED spot (a 12 × 6 m veranda has 55 spots). */
const MAX_LED_POOLS = 96;
/** Minimum framing radius: some house and garden around small verandas; tighter in a small viewer. */
const MIN_FRAME_RADIUS = 5;
const MIN_FRAME_RADIUS_SMALL = 3.8;
/**
 * The camera starts (and returns on an option jump) at this part of the fitting distance: close
 * on the veranda, with the house around it.
 */
const START_ZOOM = 0.7;
/**
 * Furthest zoom out, as part of the fitting distance: a little wider than the start view, the
 * veranda stays the subject (like the dakkapel). Never closer than the whole width with its dimension line.
 */
const MAX_ZOOM_UIT = 0.76;
/** Room (m) beside the half width that must stay in view at the furthest zoom: the depth line (0.6 m) with some air. */
const HEEL_MARGE = 1;

/** Wat de viewer van een samenstelling moet weten: de maat (die vloeiend meegroeit); de rest leest het model. */
export interface ModelConfig {
  width: number;
  depth: number;
  /** Screens (the veranda): the viewer rolls them down and up itself, see stepScreens. */
  screens?: readonly string[];
  /** Fabric colour of the screens: another colour rolls them down again to show it. */
  screenColor?: string;
}

/** A screen motor takes this long (s) from fully up to fully down. */
const ROL_DUUR = 2.6;

/** Bouwt het model uit een samenstelling: de veranda, of een ander product op dezelfde plek (de Cube). */
export type Bouwer<C extends ModelConfig> = (cfg: C, kit: MaterialKit) => BuiltVeranda;

interface Engine {
  bouw: Bouwer<ModelConfig>;
  renderer: THREE.WebGLRenderer;
  labels: CSS2DRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  kit: MaterialKit;
  hemi: THREE.HemisphereLight;
  sun: THREE.DirectionalLight;
  /** Studiolicht als omgeving, alleen als de echte lucht niet laadt. */
  envTexture: THREE.Texture | null;
  /** Echte buitenlucht (overdag); tot die er is (of mislukt) wordt er niet getekend. */
  lucht: Lucht | null;
  luchtKlaar: boolean;
  /** Richting naar de zon (genormaliseerd) en zijn kleur × sterkte (tegenlicht in de bladeren). */
  zon: THREE.Vector3;
  zonKleur: THREE.Color;
  /** Fotorealistische materialen voor huis en tuin. */
  foto: Fotoreal | null;
  /** Glass of the house dormers: like the dakkapel, one attic behind all panes of a dormer. */
  dakGlas: THREE.MeshPhysicalMaterial[];
  /** Hoeveel beelden er in rust al getekend zijn: 0 = nog niet het volle beeld (zie Nabewerking). */
  verfijn: number;
  /** Tijd (rAF) van het laatste snelle beeld. */
  bewogen: number;
  /** Reflectie in het glas van de gevel (vanuit een punt vóór het huis). */
  reflecties: THREE.WebGLRenderTarget[];
  reflectieBezig: boolean;
  /** Kopieën van het glas waarmee de shader met reflectie vooraf gecompileerd is. */
  glasKopie: THREE.Material[];
  /** AO, MSAA en tone mapping; null op telefoons (daar direct naar het scherm). */
  post: Nabewerking | null;
  /** De muis of vinger is ingedrukt: dan geen zware beelden. */
  vast: boolean;
  veranda: THREE.Group | null;
  /** Static house, garden and sky (built once, never resized). */
  env: Environment;
  dims: THREE.Group | null;
  ledLights: THREE.PointLight[];
  ledPoints: THREE.Vector3[];
  /** Warm light pools on the terrace under every LED spot (one instanced draw call). */
  ledPools: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  /** Adaptive resolution: recent frame times while moving, and the current pixel ratio. */
  perf: { times: number[]; ratio: number };
  /**
   * Decoration: the luxury furniture set under the roof (rebuilt for each size, see furniture.ts),
   * the plant beside the house, and copies of it in the planters of the set. `ready`: only after the
   * first frame, so building it never delays the first view.
   */
  decor: { ready: boolean; furniture: THREE.Group | null; key: string; size: { w: number; d: number }; built: number; plant: THREE.Object3D | null; potted: THREE.Object3D[] };
  geometry: Geometry | null;
  fit: { radius: number; distance: number; min: number; max: number };
  anim: { from: THREE.Vector3; to: THREE.Vector3; tFrom: THREE.Vector3; tTo: THREE.Vector3; start: number; dur: number } | null;
  visible: boolean;
  raf: number;
  /** Chosen config and the size currently shown (animates towards the chosen size). */
  cfg: ModelConfig | null;
  shown: { w: number; d: number };
  /** Config waiting to be applied; applied at most once per frame, right before rendering. */
  pending: ModelConfig | null;
  /** Zoom glide of the slider/buttons; distance null = the user took over. */
  follow: { target: THREE.Vector3; distance: number | null } | null;
  viewDir: [number, number, number];
  /** The camera shows a close-up (gutter) instead of the whole veranda. */
  detail: boolean;
  /** A special view (see FocusSoort), or none. */
  soort?: FocusSoort;
  /** The model may be seen from behind when it stands loose in the garden (BuiltVeranda.rondom). */
  rondom: boolean;
  eveningOn: boolean;
  /** How far the light is towards evening (0 = day, 1 = evening); follows eveningOn in AVOND_DUUR. */
  avond: number;
  lastT: number;
  /** Something changed that needs a new frame (render on demand: no work while idle). */
  dirty: boolean;
  /** Shaders are compiling in the background (no frames until done, so nothing blocks). */
  compiling: boolean;
  /** More materials arrived while compiling: compile once more afterwards. */
  recompile: boolean;
  onZoom: (z: number) => void;
  /** Screens of the shown model, and how far each one is down (0 = up, 1 = down), by screen id. */
  screens: ScreenPart[];
  rol: Record<string, number>;
  /** The visitor rolled the screens up with the button in the viewer. */
  rolOp: boolean;
  /** Screen fabrics (per colour) whose shader and textures are already on the GPU. */
  screenStoffen: Set<string>;
}

/**
 * Stand van de viewer die van buitenaf gezet kan worden (AR Samenstellen: de klant ziet dezelfde stand
 * als de samensteller). In de bron hield de viewer dit zelf bij.
 */
export interface ViewerStand {
  /** Dag (false) of avond (true). */
  avond: boolean;
  /** De screens zijn opgerold. */
  schermenOp: boolean;
}

/** Live 3D preview of the configured veranda (three.js), with zoom and evening controls. */
export default function VerandaViewer<C extends ModelConfig>({ config, focus, bouw, naam = "veranda", stand, onStand, alleenKijken = false }: {
  config: C;
  focus?: Focus | null;
  /** Het model; standaard de veranda. Vast per viewer: een andere bouwer vraagt een nieuwe viewer. */
  bouw?: Bouwer<C>;
  /** Hoe het product heet in de teksten van de viewer. */
  naam?: string;
  /** Gegeven: de stand komt van buiten (en `focus.evening` telt niet). Niet gegeven: de viewer regelt het zelf. */
  stand?: ViewerStand;
  /** De knoppen in de viewer (screens, dag/avond) melden hier een wijziging van de stand. */
  onStand?: (patch: Partial<ViewerStand>) => void;
  /** Alleen kijken (de klant): draaien en zoomen kan, de knoppen onderin zijn weg. */
  alleenKijken?: boolean;
}) {
  const bouwRef = useRef((bouw ?? buildVeranda) as unknown as Bouwer<ModelConfig>);
  const hostRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<Engine | null>(null);
  // this component is loaded client-only (next/dynamic, ssr: false), so window is available here
  const [webgl] = useState(hasWebGL);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [zoom, setZoom] = useState(35);
  const [eigenAvond, setEvening] = useState(false);
  // a focus jump can switch day/evening (state derived during render, see React docs)
  const [seenFocus, setSeenFocus] = useState(focus);
  if (focus !== seenFocus) {
    setSeenFocus(focus);
    if (focus?.evening !== undefined) setEvening(focus.evening);
  }

  // screens: rolled up with the button; choosing another screen rolls them all down again to show it
  const screenCount = config.screens?.length ?? 0;
  const [eigenRolOp, setRolOp] = useState(false);
  const [seenScreens, setSeenScreens] = useState(screenCount);
  if (screenCount !== seenScreens) {
    setSeenScreens(screenCount);
    if (screenCount > seenScreens) setRolOp(false);
  }
  const [seenColor, setSeenColor] = useState(config.screenColor);
  if (config.screenColor !== seenColor) {
    setSeenColor(config.screenColor);
    setRolOp(false);
  }

  // met een stand van buiten telt die; anders wat de viewer zelf bijhoudt
  const evening = stand ? stand.avond : eigenAvond;
  const rolOp = stand ? stand.schermenOp : eigenRolOp;
  const wisselRol = () => (stand ? onStand?.({ schermenOp: !rolOp }) : setRolOp((o) => !o));

  // the engine starts after the first paint; it then picks up the latest config and day/evening
  const configRef = useRef(config);
  const eveningRef = useRef(evening);
  const rolOpRef = useRef(rolOp);
  const focusRef = useRef(focus);
  // first of the effects, so the engine (created after the first paint) reads the latest
  useEffect(() => {
    configRef.current = config;
    eveningRef.current = evening;
    rolOpRef.current = rolOp;
    focusRef.current = focus;
  });

  // ---- create the engine once ----
  useEffect(() => {
    const host = hostRef.current;
    if (!host || !webgl) return;
    let engine: Engine | null = null;
    let weg = false;
    // pas na de eerste paint: WebGL houdt de videokaart bezig, en dan verschijnen tekst en formulier later
    void naEerstePaint().then(() => {
      if (weg) return;
      try {
        engine = createEngine(host, (z) => setZoom(z), () => {
          setReady(true);
          // furniture (decoration only) after the first frame: its download and parsing would otherwise compete with the sky and textures
          if (engine) loadDecor(engine).catch(() => {});
        });
      } catch {
        setFailed(true);
        return;
      }
      engine.bouw = bouwRef.current;
      engine.pending = configRef.current;
      engine.eveningOn = eveningRef.current;
      engine.avond = engine.eveningOn ? 1 : 0; // at load: at once, no fade
      engine.rolOp = rolOpRef.current;
      // begint de viewer met een focus (de klant die later instapt), dan kijkt het eerste beeld daar al naar
      const begin = focusRef.current ? FOCUS[focusRef.current.id] : null;
      if (begin && begin.soort !== "hier") {
        engine.viewDir = begin.dir;
        engine.detail = !!begin.detail;
        engine.soort = begin.soort;
      }
      engineRef.current = engine;
      // development only: lets us measure draw calls / triangles from the console
      if (process.env.NODE_ENV !== "production") (window as unknown as { __ogvc?: Engine }).__ogvc = engine;
    });
    return () => {
      weg = true;
      if (engine) destroyEngine(engine);
      engineRef.current = null;
    };
  }, [webgl]);

  // ---- queue the config; the render loop applies it (max. once per frame, no half states) ----
  useEffect(() => {
    const e = engineRef.current;
    if (e) e.pending = config;
  }, [config, webgl]);

  useEffect(() => {
    const e = engineRef.current;
    if (!e) return;
    // the render loop fades the light towards it (see AVOND_DUUR)
    e.eveningOn = evening;
    e.dirty = true;
  }, [evening]);

  useEffect(() => {
    const e = engineRef.current;
    if (!e) return;
    e.rolOp = rolOp;
    e.dirty = true;
  }, [rolOp]);

  // ---- camera jump to the part that was changed ----
  useEffect(() => {
    const e = engineRef.current;
    if (!e || !focus) return;
    const f = FOCUS[focus.id];
    // only day/evening: the camera stays where it is
    if (f.soort === "hier") return;
    e.viewDir = f.dir;
    e.detail = !!f.detail;
    e.soort = f.soort;
    // the first frame (config just queued) frames itself; afterwards animate
    if (e.cfg) frame(e, e.viewDir, true, e.detail, e.soort);
  }, [focus]);

  const resetView = () => {
    const e = engineRef.current;
    if (e) frame(e, e.viewDir, true, e.detail, e.soort);
  };

  const setZoomLevel = (z: number) => {
    const v = Math.min(100, Math.max(0, z));
    setZoom(v);
    const e = engineRef.current;
    if (e) zoomTo(e, v);
  };

  return (
    <div className={`og-vc-viewer${evening ? " is-evening" : ""}`}>
      <div ref={hostRef} className="og-vc-viewer__canvas" role="img" aria-label={`Interactief 3D-model van uw ${naam}. Sleep om te draaien, scroll om te zoomen.`} />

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
          <button type="button" className="og-vc-zoom__step" onClick={() => setZoomLevel(zoom - 10)} aria-label="Uitzoomen"><MinusIcon size={14} /></button>
          <input type="range" min={0} max={100} value={zoom} onChange={(ev) => setZoomLevel(Number(ev.target.value))} aria-label="Zoom" />
          <button type="button" className="og-vc-zoom__step" onClick={() => setZoomLevel(zoom + 10)} aria-label="Inzoomen"><PlusIcon size={14} /></button>
        </div>
        {screenCount > 0 && ready && (
          <button type="button" className="og-vc-rolknop" onClick={wisselRol} aria-pressed={rolOp}>
            {rolOp ? <RollDownIcon size={16} /> : <RollUpIcon size={16} />}
            <span>{rolOp ? "Screens omlaag" : "Screens omhoog"}</span>
          </button>
        )}
        {/* toegevoegd voor AR Samenstellen: dag/avond los van de keuzes, zodat de klant het licht kan zien */}
        {stand && onStand && ready && (
          <button type="button" className="og-vc-rolknop og-vc-rolknop--avond" onClick={() => onStand({ avond: !evening })} aria-pressed={evening}>
            {evening ? <SunIcon size={16} /> : <MoonIcon size={16} />}
            <span>{evening ? "Dag" : "Avond"}</span>
          </button>
        )}
      </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------------------------------------
 * Engine
 * ------------------------------------------------------------------------------------------- */

/**
 * Only check that the API exists: creating a test context costs ~0.4 s at load. If creating the
 * renderer still fails (blocked GPU), createEngine catches it and the same message is shown.
 */

function hasWebGL() {
  return typeof window !== "undefined" && ("WebGL2RenderingContext" in window || "WebGLRenderingContext" in window);
}

function createEngine(host: HTMLDivElement, onZoom: (z: number) => void, onReady: () => void): Engine {
  // phones/tablets: fewer pixels and no post-processing keep dragging smooth
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  // with post-processing (not on phones) anti-aliasing comes from the post-processing: MSAA on the canvas would only cost bandwidth
  const renderer = new THREE.WebGLRenderer({ antialias: coarse, powerPreference: "high-performance" });
  const pixelRatio = Math.min(window.devicePixelRatio, coarse ? 1.5 : 2);
  renderer.setPixelRatio(pixelRatio);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // reading shader errors waits for the compiler per shader: development only
  renderer.debug.checkShaderErrors = process.env.NODE_ENV !== "production";
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // the sun and its shadow frustum are fixed, so the shadow map only changes with the model
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  host.appendChild(renderer.domElement);

  const labels = new CSS2DRenderer();
  labels.domElement.className = "og-vc-viewer__labels";
  host.appendChild(labels.domElement);

  const scene = new THREE.Scene();
  // the sky dome is the background; the fog has the horizon colour so the lawn fades into it
  scene.fog = new THREE.Fog(SKY.day.horizon, 40, 140);

  // the environment light comes from the real sky (laadLucht); nothing is drawn before it is there
  scene.environmentIntensity = 0.55;

  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 400);
  camera.position.set(6, 4, 9);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.zoomSpeed = 1.5; // ~7.5% per wheel notch (default 5% felt sluggish)
  controls.minPolarAngle = 0.05;
  controls.maxPolarAngle = Math.PI / 2 - 0.04;
  // never orbit behind the house wall
  controls.minAzimuthAngle = -AZIMUT_TEGEN_HUIS;
  controls.maxAzimuthAngle = AZIMUT_TEGEN_HUIS;

  const hemi = new THREE.HemisphereLight("#f3f8ff", "#9b927f", 1.15);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight("#fff6e8", 2.4);
  sun.castShadow = true;
  // the shadow is only redrawn on a change, so a large map costs only memory
  const schaduw = coarse ? 2048 : 4096;
  sun.shadow.mapSize.set(schaduw, schaduw);
  // soft edge like real sun (penumbra)
  sun.shadow.radius = 2.5;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);

  const anisotropy = renderer.capabilities.getMaxAnisotropy();
  // fetch the sky already: it arrives while the house is built below
  let opgebouwd = false; // stays false if building below fails: then don't finish the sky either
  const luchtLaad = laadLucht(renderer, () => !opgebouwd || engine.raf === -1, VERANDA_LUCHT_JPG);
  luchtLaad.catch(() => {});
  const kit = new MaterialKit(anisotropy, coarse);
  // the dormer windows get the glass of the dakkapel (one attic behind each dormer); the façade glass
  // (a grid of rooms, reflection taken in front of the façade) does not fit windows high up on the roof
  const dakGlas: THREE.MeshPhysicalMaterial[] = [];
  const env = buildEnvironment(kit, anisotropy, coarse, {
    dormerGlass: ({ x, y, width, height, depth }) => {
      const m = maakGlas({ lo: new THREE.Vector2(x, y), maat: new THREE.Vector3(width, height, depth) });
      dakGlas.push(m);
      return m;
    },
  });
  scene.add(env.group);
  const ledPools = createLedPools();
  scene.add(ledPools);

  const engine: Engine = {
    renderer,
    labels,
    scene,
    camera,
    controls,
    kit,
    hemi,
    sun,
    envTexture: null,
    lucht: null,
    luchtKlaar: false,
    zon: new THREE.Vector3(0.9, 2.2, 1.4).normalize(),
    zonKleur: new THREE.Color(),
    foto: null,
    dakGlas,
    verfijn: VERFIJN,
    bewogen: 0,
    reflecties: [],
    reflectieBezig: false,
    glasKopie: [],
    // without ambient occlusion: it reads only the depth behind the glass walls and would put the shadows of the house doors on the glass
    post: coarse ? null : new Nabewerking(renderer, scene, camera, { metAO: false }),
    vast: false,
    bouw: buildVeranda as unknown as Bouwer<ModelConfig>,
    veranda: null,
    env,
    dims: null,
    ledLights: [],
    ledPoints: [],
    ledPools,
    perf: { times: [], ratio: pixelRatio },
    decor: { ready: false, furniture: null, key: "", size: { w: 0, d: 0 }, built: 0, plant: null, potted: [] },
    rondom: false,
    geometry: null,
    fit: { radius: 4, distance: 12, min: 4, max: 30 },
    anim: null,
    visible: true,
    raf: 0,
    cfg: null,
    shown: { w: 0, d: 0 },
    pending: null,
    follow: null,
    viewDir: DEFAULT_DIR,
    detail: false,
    eveningOn: false,
    avond: 0,
    lastT: 0,
    dirty: true,
    compiling: false,
    recompile: false,
    onZoom,
    screens: [],
    rol: {},
    rolOp: false,
    screenStoffen: new Set(),
  };
  opgebouwd = true;

  fitShadow(engine);

  // photoreal house and garden, and the real sky; the first frame waits for both (or their failure)
  const foto = maakHuisFotoreal(env, { oudGlas: kit.windowGlass(), laag: coarse, laagVoor: ACHTERGROND_LAAG, anisotropy, zon: engine.zon, zonKleur: engine.zonKleur }).then((f) => {
    if (engine.raf === -1) return f.dispose(); // viewer already gone
    engine.foto = f;
  });
  void Promise.allSettled([luchtLaad, foto]).then(([lucht]) => {
    if (engine.raf === -1) {
      if (lucht.status === "fulfilled") lucht.value.dispose();
      return;
    }
    if (lucht.status === "fulfilled") zetLucht(engine, lucht.value);
    else {
      // no real sky: the simple studio light as environment (only then: it costs half a second at load)
      engine.envTexture = studioLicht(renderer);
      scene.environment = engine.envTexture;
    }
    engine.luchtKlaar = true;
    fitShadow(engine);
    applyLighting(engine, engine.avond);
  });

  let lastZoom = -1;
  // the user takes over: stop view tweens and zoom glides
  controls.addEventListener("start", () => {
    engine.vast = true;
    engine.anim = null;
    if (engine.follow) engine.follow.distance = null;
  });
  controls.addEventListener("end", () => {
    engine.vast = false;
  });
  controls.addEventListener("change", () => {
    // the mouse wheel updates the camera inside OrbitControls itself, so the render loop would not
    // notice it (render on demand): every change asks for a new frame
    engine.dirty = true;
    if (engine.anim || engine.follow) return;
    const d = camera.position.distanceTo(controls.target);
    const z = Math.round(((engine.fit.max - d) / (engine.fit.max - engine.fit.min)) * 100);
    const clamped = Math.min(100, Math.max(0, z));
    if (clamped !== lastZoom) {
      lastZoom = clamped;
      engine.onZoom(clamped);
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
    // new viewer shape (e.g. smaller 3D on the last step on mobile): keep the model in frame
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
    // only build once sky and materials are there: then everything compiles at once, in the background
    if (engine.pending && engine.luchtKlaar) {
      const cfg = engine.pending;
      engine.pending = null;
      applyConfig(engine, cfg);
      dirty = true;
    }
    if (engine.cfg && (engine.shown.w !== engine.cfg.width || engine.shown.d !== engine.cfg.depth)) {
      stepSize(engine, dt);
      dirty = true;
    }
    if (engine.follow) {
      stepFollow(engine, dt);
      dirty = true;
    }
    // not while shaders compile (no frames then): the roll would jump
    if (engine.cfg && !engine.compiling && stepScreens(engine, dt)) dirty = true;
    if (engine.anim) {
      dirty = true;
      const a = engine.anim;
      const k = Math.min(1, (t - a.start) / a.dur);
      const e = 1 - Math.pow(1 - k, 3);
      camera.position.lerpVectors(a.from, a.to, e);
      controls.target.lerpVectors(a.tFrom, a.tTo, e);
      if (k >= 1) {
        engine.anim = null;
        controls.dispatchEvent({ type: "change" });
      }
    }
    // day ↔ evening: fade the light (not while shaders compile, e.g. for the new LED lights: then it would jump)
    const avondDoel = engine.eveningOn ? 1 : 0;
    if (engine.avond !== avondDoel && engine.luchtKlaar && !engine.compiling) {
      const stap = dt / AVOND_DUUR;
      engine.avond = avondDoel > engine.avond ? Math.min(1, engine.avond + stap) : Math.max(0, engine.avond - stap);
      applyLighting(engine, engine.avond);
      dirty = true;
    }
    // update() is true while the camera moves (including damping after a drag)
    if (controls.update()) dirty = true;
    // a rondom model loose in the garden can be seen from behind, but the camera never goes into the
    // house: turn only as far as the current distance allows (the distance itself stays as it is)
    if (engine.rondom && engine.geometry?.free && !engine.anim) beperkAzimut(engine);
    if (engine.compiling || !engine.luchtKlaar) {
      engine.dirty = engine.dirty || dirty;
      return;
    }
    if (!dirty && rendered) {
      moving = false;
      // after the first frame (not before: that must be up as fast as possible) the reflections in the glass
      if (engine.post && engine.foto && !engine.reflecties.length && !engine.reflectieBezig && !engine.eveningOn && engine.avond === 0) void reflecties(engine);
      // still (and waited a little, so a short pause while dragging starts nothing heavy):
      // first the full frame with AO, then add sub-pixel shifted frames (smooth edges)
      if (engine.post && engine.verfijn < VERFIJN && !engine.vast && t - engine.bewogen > 120) {
        engine.post.render(engine.verfijn);
        engine.verfijn++;
      }
      return;
    }
    engine.dirty = false;
    if (engine.post) {
      // fast frame (without AO), always at full resolution so the view stays sharp while it turns;
      // the full frame (AO, smooth edges) follows as soon as it is still
      engine.post.renderSnel();
      engine.verfijn = 0;
      engine.bewogen = t;
    } else renderer.render(scene, camera);
    if (engine.dims) diepteLabelKant(engine.dims, camera, renderer.domElement.clientWidth);
    labels.render(scene, camera);
    // only frames right after another rendered frame say something about the render speed
    if (moving && !engine.post) adaptResolution(engine, dt);
    moving = true;
    if (!rendered) {
      rendered = true;
      onReady();
    }
  };
  engine.raf = requestAnimationFrame(tick);

  (engine as Engine & { cleanup?: () => void }).cleanup = () => {
    ro.disconnect();
    io.disconnect();
  };
  return engine;
}

function destroyEngine(e: Engine) {
  cancelAnimationFrame(e.raf);
  e.raf = -1; // for what still runs in the background (sky, materials, reflections)
  (e as Engine & { cleanup?: () => void }).cleanup?.();
  e.controls.dispose();
  if (e.veranda) disposeGroup(e.veranda);
  if (e.dims) disposeDims(e, e.dims);
  e.env.dispose();
  if (e.decor.furniture) disposeGroup(e.decor.furniture);
  // the potted copies share the plant's geometry and materials: disposed with the plant below
  for (const o of [e.decor.plant]) {
    if (!o) continue;
    o.traverse((c) => {
      const m = c as THREE.Mesh;
      if (!m.isMesh) return;
      m.geometry.dispose();
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      mats.forEach((mat) => {
        Object.values(mat).forEach((v) => v instanceof THREE.Texture && v.dispose());
        mat.dispose();
      });
    });
  }
  e.ledPools.geometry.dispose();
  e.ledPools.material.map?.dispose();
  e.ledPools.material.dispose();
  e.kit.dispose();
  e.envTexture?.dispose();
  e.lucht?.dispose();
  e.foto?.dispose();
  e.dakGlas.forEach((m) => m.dispose());
  e.post?.dispose();
  e.reflecties.forEach((r) => r.dispose());
  e.glasKopie.forEach((m) => m.dispose());
  e.renderer.dispose();
  e.renderer.domElement.remove();
  e.labels.domElement.remove();
}

/** New config from React: options apply at once, a new width/depth is animated by stepSize. */
function applyConfig(e: Engine, cfg: ModelConfig) {
  const first = !e.cfg;
  e.cfg = cfg;
  if (first) {
    e.shown = { w: cfg.width, d: cfg.depth };
    // screens in the link (or chosen before the 3D was there) are simply down at load, no roll
    for (const id of cfg.screens ?? []) e.rol[id] = e.rolOp ? 0 : 1;
  }
  const losWas = e.geometry?.z0 ?? 0;
  rebuildShown(e);
  // a rondom model moved (against the house ↔ loose in the garden): the camera goes along
  if (!first && e.rondom && (e.geometry?.z0 ?? 0) !== losWas) frame(e, e.viewDir, true, e.detail, e.soort);
  if (first) {
    frame(e, e.viewDir, false, e.detail, e.soort);
    // compile all shaders (house, garden, veranda) without blocking the page on the first frame
    compileInBackground(e);
  }
}

/**
 * The model grows smoothly to the new size and the camera is rigidly tied to it (same angle,
 * same relative zoom). Model and camera always move together, so nothing lags or jitters, also
 * not while a slider is dragged.
 */
function stepSize(e: Engine, dt: number) {
  const cfg = e.cfg!;
  const k = 1 - Math.exp(-dt * 12);
  const next = (from: number, to: number) => (Math.abs(to - from) < 0.5 ? to : from + (to - from) * k);
  e.shown = { w: next(e.shown.w, cfg.width), d: next(e.shown.d, cfg.depth) };
  rebuildShown(e);
  reframeRigid(e);
}

function rebuildShown(e: Engine) {
  const cfg = e.cfg!;
  // a screen that was deselected stays in the model until it has rolled up (stepScreens)
  const screens = cfg.screens ? [...new Set([...cfg.screens, ...Object.keys(e.rol)])] : undefined;
  rebuild(e, { ...cfg, width: e.shown.w, depth: e.shown.d, ...(screens ? { screens } : {}) }, cfg);
  placeDecor(e);
  applyLighting(e, e.avond);
}

/** Distance to fit the model, and the orbit target, for the current geometry. */
function computeFit(e: Engine) {
  const g = e.geometry ?? computeGeometry({ width: 400, depth: 300 });
  const H = g.backHeight;
  const small = e.renderer.domElement.clientWidth < 600;
  const radius = Math.max(small ? MIN_FRAME_RADIUS_SMALL : MIN_FRAME_RADIUS, 0.5 * Math.sqrt(g.W * g.W + g.D * g.D + H * H) + 0.6);
  const vfov = (e.camera.fov * Math.PI) / 180;
  const hfov = 2 * Math.atan(Math.tan(vfov / 2) * e.camera.aspect);
  const distance = (radius / Math.sin(Math.min(vfov, hfov) / 2)) * 1.08;
  // distance at which the whole width is in view, with the depth line beside it (narrow viewers)
  const heel = (g.W / 2 + HEEL_MARGE) / Math.tan(hfov / 2);
  const fit = { radius, distance, min: Math.max(radius * 0.9, 2.5), max: Math.max(distance * MAX_ZOOM_UIT, heel) };
  // z0: a free-standing veranda stands away from the house
  const target = new THREE.Vector3(0, H * 0.5, g.z0 + g.D * 0.5);
  return { fit, target };
}

function applyFit(e: Engine, fit: Engine["fit"]) {
  e.fit = fit;
  e.controls.minDistance = fit.min;
  e.controls.maxDistance = fit.max;
  if (e.rondom) {
    // back to the normal orbit after a view from below or behind
    e.controls.maxPolarAngle = MAX_POLAR;
    const azimut = e.geometry?.free ? AZIMUT_LOS : AZIMUT_TEGEN_HUIS;
    e.controls.minAzimuthAngle = -azimut;
    e.controls.maxAzimuthAngle = azimut;
  }
  // fog and far plane follow the model size (up to 12 × 6 m); the haze of the real sky is far away already
  const fog = e.scene.fog;
  if (fog instanceof THREE.Fog) {
    fog.near = Math.max(40, fit.distance * 1.6);
    fog.far = Math.max(140, fit.distance * 4.5);
  }
  e.camera.far = Math.max(400, fit.distance * 6);
  e.camera.updateProjectionMatrix();
}

/** Keep viewing angle and relative zoom; move target and distance with the (resized) model. */
function reframeRigid(e: Engine) {
  const old = e.fit;
  const { fit, target } = computeFit(e);
  let offset = e.camera.position.clone().sub(e.controls.target);
  const scale = fit.distance / old.distance;
  applyFit(e, fit);
  e.anim = null;
  if (e.detail || e.soort) {
    // a size change during a close-up: show the whole veranda again
    e.detail = false;
    e.soort = undefined;
    zetLens(e);
    e.viewDir = DEFAULT_DIR;
    offset = new THREE.Vector3(...DEFAULT_DIR).normalize().multiplyScalar(old.distance); // × scale below = fit.distance
  }
  offset.setLength(Math.min(fit.max, Math.max(fit.min, offset.length() * scale)));
  e.controls.target.copy(target);
  e.camera.position.copy(target).add(offset);
  if (e.follow) {
    e.follow.target.copy(target);
    if (e.follow.distance !== null) e.follow.distance *= scale;
  }
}

/** Zoom glide (slider and −/+ buttons). */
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

/** `cfg` holds the (animated) shown size; `labelCfg` the chosen values shown in the labels. */
function rebuild(e: Engine, cfg: ModelConfig, labelCfg: ModelConfig) {
  if (e.veranda) {
    e.scene.remove(e.veranda);
    disposeGroup(e.veranda);
  }
  const built = e.bouw(cfg, e.kit);
  e.veranda = built.group;
  e.geometry = built.geometry;
  e.ledPoints = built.ledPoints;
  e.rondom = !!built.rondom;
  e.screens = built.screens ?? [];
  for (const p of e.screens) p.set(e.rol[p.id] ?? 0);
  // the first screen in a colour: its fabric (shader + woven textures) compiles in the background
  const stof = String(cfg.screenColor ?? "");
  if (e.screens.length && e.cfg && !e.screenStoffen.has(stof)) {
    e.screenStoffen.add(stof);
    compileInBackground(e);
  }
  e.scene.add(built.group);

  // dimension lines: created once, then updated in place (no flicker of the labels)
  if (!e.dims) {
    e.dims = createDimensions();
    e.scene.add(e.dims);
  }
  updateDimensions(e.dims, built.geometry, labelCfg);

  updateLedLights(e);
  e.dirty = true;
  e.renderer.shadowMap.needsUpdate = true;
}

/**
 * Rolls the screens towards where they should be: down when chosen, up when deselected or when the
 * visitor pressed "Screens omhoog". Only the fabric and the bottom bar move (no rebuild); a
 * deselected screen leaves the model once it is up. True while something moves.
 */
function stepScreens(e: Engine, dt: number) {
  const chosen = e.cfg?.screens ?? [];
  let moved = false;
  let gone = false;
  for (const id of new Set([...chosen, ...Object.keys(e.rol)])) {
    const doel = chosen.includes(id) && !e.rolOp ? 1 : 0;
    const nu = e.rol[id] ?? 0;
    if (nu === doel) {
      if (doel === 0 && !chosen.includes(id)) {
        delete e.rol[id];
        gone = true;
      }
      continue;
    }
    const stap = dt / ROL_DUUR;
    e.rol[id] = doel > nu ? Math.min(doel, nu + stap) : Math.max(doel, nu - stap);
    moved = true;
  }
  if (gone) rebuildShown(e);
  if (!moved) return gone;
  for (const p of e.screens) p.set(e.rol[p.id] ?? 0);
  // the fabric throws shade: the shadow map follows the moving screens
  e.renderer.shadowMap.needsUpdate = true;
  return true;
}

/** The light setup changed (LED on/off): compile the new shaders without blocking the page. */
function compileInBackground(e: Engine) {
  if (e.compiling) {
    e.recompile = true;
    return;
  }
  e.compiling = true;
  e.recompile = false;
  // with post-processing exactly as drawn there (into the HDR buffer, plus its own passes)
  (e.post ? e.post.compileer() : compileerOpAchtergrond(e.renderer, e.scene, e.camera))
    .catch(() => {})
    .finally(() => {
      e.compiling = false;
      e.dirty = true;
      if (e.recompile && !engineGone(e)) compileInBackground(e);
    });
}

/**
 * A fixed pool of real lights for the LED spots (the other spots only glow). The number of lights
 * must stay the same while the model is resized: every change of the light count makes three.js
 * recompile all shaders, which froze the page for seconds while dragging a slider.
 */
function updateLedLights(e: Engine) {
  // light pools: one per spot; applyLighting shows them (count) only in the evening
  const pools = e.ledPools, m = new THREE.Matrix4();
  pools.userData.n = Math.min(MAX_LED_POOLS, e.ledPoints.length);
  for (let i = 0; i < pools.userData.n; i++) {
    const p = e.ledPoints[i];
    pools.setMatrixAt(i, m.makeTranslation(p.x, 0.006, p.z));
  }
  pools.instanceMatrix.needsUpdate = true;

  if (!e.ledPoints.length) {
    if (e.ledLights.length) {
      e.ledLights.forEach((l) => e.scene.remove(l));
      e.ledLights = [];
      compileInBackground(e);
    }
    return;
  }
  if (!e.ledLights.length) {
    for (let i = 0; i < MAX_LED_LIGHTS; i++) {
      const l = new THREE.PointLight("#ffc77a", 0, 7, 2);
      e.ledLights.push(l);
      e.scene.add(l);
    }
    compileInBackground(e);
  }
  const used = Math.min(MAX_LED_LIGHTS, e.ledPoints.length);
  e.ledLights.forEach((l, i) => {
    const active = i < used;
    const p = e.ledPoints[active ? Math.floor((i * e.ledPoints.length) / used) : 0];
    l.position.copy(p);
    l.userData.active = active;
  });
}

/**
 * Warm light pools on the terrace under the LED spots: soft additive discs, so the spots read as
 * light from any angle (also from above, where the spots themselves are hidden under the roof).
 * No real lights: one instanced draw call, and it costs nothing in daylight (count 0).
 */
function createLedPools() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.3, "rgba(255,255,255,0.5)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.PlaneGeometry(1.3, 1.3);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({ map: tex, color: "#ffc98a", transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false });
  const pools = new THREE.InstancedMesh(geo, mat, MAX_LED_POOLS);
  pools.count = 0;
  pools.userData.n = 0;
  pools.frustumCulled = false;
  pools.renderOrder = 1;
  pools.name = "led-pools";
  return pools;
}

/**
 * Adaptive resolution: while the view moves, frames that take too long (slow GPU, large screen
 * at 2× pixels) lower the pixel ratio a quarter step, down to 1. Smooth matters more than sharp
 * while dragging; fast devices never get here and stay at full sharpness.
 */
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

/** The real sky arrived: it lights the scene (environment) and is the visible sky by day. */
function zetLucht(e: Engine, lucht: Lucht) {
  e.lucht = lucht;
  // the jpg is already tone-mapped; with post-processing that happens once more, so undo it first
  lucht.dome.material.uniforms.terug.value = e.post ? 1 : 0;
  // the sky lights the scene now (the hemisphere light was only the fallback)
  e.scene.remove(e.hemi);
  e.scene.environment = lucht.environment;
  // see-through (zicht < 1) while it fades to the evening sky; set before the first compile
  lucht.dome.material.transparent = true;
  e.scene.add(lucht.dome);
  // clear sky: the haze only in the distance (16 % at 80 m)
  e.scene.fog = new THREE.FogExp2(LUCHT_HORIZON, 0.0053);
  e.zon.copy(ZON_RICHTING);
}

/** Simple studio light as environment: only when the real sky does not load. */
function studioLicht(renderer: THREE.WebGLRenderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const tex = pmrem.fromScene(room, 0, 0.1, 100, { size: 64 }).texture;
  room.dispose();
  pmrem.dispose();
  return tex;
}

/** Side of the reflection cube (px); see maakReflectie. */
const REFLECTIE_MAAT = 256;

/**
 * Real reflections in the windows of the house (post-processing only): the scene once from a point
 * in front of the façade. The veranda, furniture and dimension lines are left out: they change with every
 * choice, the house and garden never do, so this is done only once. The new shaders compile in the
 * background first; until then the glass reflects the sky.
 */
async function reflecties(e: Engine) {
  if (!e.post || !e.foto || e.reflecties.length || e.reflectieBezig) return;
  e.reflectieBezig = true;
  const post = e.post;
  const glas = e.foto.glas as THREE.MeshPhysicalMaterial;
  const pmrem = new THREE.PMREMGenerator(e.renderer);
  try {
    await pmremVoorbereiden(e.renderer, pmrem, REFLECTIE_MAAT, true).catch(() => {});
    if (e.raf === -1) return; // viewer already gone
    const verberg = [e.dims, e.veranda, e.decor.furniture, ...e.decor.potted, e.ledPools].filter((o): o is THREE.Object3D => !!o);
    const huis = maakReflectie(e.renderer, e.scene, pmrem, new THREE.Vector3(0, 1.4, 1.4), verberg);
    e.reflecties = [huis];
    // first compile a copy with the reflection (same shader: same key and onBeforeCompile), then switch
    const leeg = new THREE.BufferGeometry();
    const kopie = glas.clone();
    kopie.onBeforeCompile = glas.onBeforeCompile;
    kopie.customProgramCacheKey = glas.customProgramCacheKey;
    kopie.envMap = huis.texture;
    e.glasKopie = [kopie];
    await post.compileerVoor([new THREE.Mesh(leeg, kopie)]).catch(() => {});
    leeg.dispose();
    if (e.raf === -1) {
      // gone meanwhile: what was made here was not in what destroyEngine cleaned up
      e.reflecties.forEach((r) => r.dispose());
      e.glasKopie.forEach((m) => m.dispose());
      return;
    }
    glas.envMap = huis.texture;
    glas.needsUpdate = true;
    e.dirty = true;
  } finally {
    // reflectieBezig stays true: one attempt, also if it failed
    pmrem.dispose();
  }
}

function disposeDims(e: Engine, dims: THREE.Group) {
  e.scene.remove(dims);
  disposeGroup(dims);
  (dims.userData.dispose as (() => void) | undefined)?.();
  dims.traverse((o) => o instanceof CSS2DObject && o.element.remove());
}

/** Fixed shadow frustum over the terrace and the front of the house (static scene, so no swimming). */
function fitShadow(e: Engine) {
  const r = TERRACE.width / 2 + 5;
  const zc = TERRACE.depth / 2;
  const cam = e.sun.shadow.camera;
  cam.left = -r;
  cam.right = r;
  cam.top = r;
  cam.bottom = -r;
  cam.near = 0.5;
  cam.far = r * 6;
  cam.updateProjectionMatrix();
  e.sun.target.position.set(0, 0, zc);
  // from the direction of the sun in the sky (before it loads the same as before: (0.9, 2.2, 1.4))
  e.sun.position.set(0, 0, zc).addScaledVector(e.zon, r * Math.hypot(0.9, 2.2, 1.4));
  e.sun.target.updateMatrixWorld();
  e.renderer.shadowMap.needsUpdate = true;
}

interface DimParts {
  lines: THREE.Line[];
  labels: { obj: CSS2DObject; value: HTMLSpanElement }[];
  mat: THREE.LineBasicMaterial;
}

function createDimensions() {
  const grp = new THREE.Group();
  grp.name = "dimensions";
  // white, like the text (same look as the dakkapel)
  // no depth write: the ambient occlusion would otherwise see a step in the terrace and break up the line
  const mat = new THREE.LineBasicMaterial({ color: "#ffffff", depthWrite: false });
  const lines = Array.from({ length: 6 }, () => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(6), 3));
    const l = new THREE.Line(geo, mat);
    l.renderOrder = 5;
    l.frustumCulled = false;
    grp.add(l);
    return l;
  });
  const labels = ["Breedte", "Diepte"].map((title) => {
    const el = document.createElement("div");
    // text only, next to the line instead of over it: width below it, depth to the right of it
    el.className = `og-dk-maat og-dk-maat--terras ${title === "Breedte" ? "og-dk-maat--onder" : "og-dk-maat--rechts"}`;
    const small = document.createElement("small");
    small.textContent = title;
    const value = document.createElement("span");
    el.append(small, value);
    const obj = new CSS2DObject(el);
    grp.add(obj);
    return { obj, value };
  });
  grp.userData.parts = { lines, labels, mat } satisfies DimParts;
  grp.userData.dispose = () => mat.dispose();
  return grp;
}

/** Room (px) the depth label needs to the right of its line: text plus margin. */
const DIEPTE_LABEL_BREED = 110;
/** The text stays at least this many px from the right edge of the view. */
const RAND = 8;
const schermPunt = new THREE.Vector3();

/**
 * The depth label stands to the right of its line. With a wide veranda that is close to the edge of
 * the 3D view and the text would fall out, so then it stands to the left of the line (same as the
 * height label of the dakkapel). With width 0 and `padding-right` P the text ends P/2 left of the point.
 */
function diepteLabelKant(grp: THREE.Group, camera: THREE.Camera, breedte: number) {
  const obj = (grp.userData.parts as DimParts).labels[1].obj;
  schermPunt.setFromMatrixPosition(obj.matrixWorld).project(camera);
  const rechts = breedte - ((schermPunt.x + 1) / 2) * breedte;
  const links = rechts < DIEPTE_LABEL_BREED;
  obj.element.classList.toggle("og-dk-maat--rechts", !links);
  obj.element.classList.toggle("og-dk-maat--links", links);
  obj.element.style.paddingRight = links ? `${Math.max(10, 2 * (RAND - rechts))}px` : "";
}

function updateDimensions(grp: THREE.Group, g: Geometry, cfg: ModelConfig) {
  const { lines, labels } = grp.userData.parts as DimParts;
  const y = 0.02;
  const tick = 0.12;
  // z0: a free-standing veranda stands away from the house
  const zb = g.z0;
  const zf = g.z0 + g.D;
  const zw = zf + 0.6; // width line, in front of the veranda
  const xd = g.W / 2 + 0.6; // depth line, on the right-hand side
  const segs: number[][] = [
    [-g.W / 2, zw, g.W / 2, zw],
    [-g.W / 2, zw - tick, -g.W / 2, zw + tick],
    [g.W / 2, zw - tick, g.W / 2, zw + tick],
    [xd, zb, xd, zf],
    [xd - tick, zb, xd + tick, zb],
    [xd - tick, zf, xd + tick, zf],
  ];
  segs.forEach(([x0, z0, x1, z1], i) => {
    const attr = lines[i].geometry.getAttribute("position") as THREE.BufferAttribute;
    attr.setXYZ(0, x0, y, z0);
    attr.setXYZ(1, x1, y, z1);
    attr.needsUpdate = true;
  });
  labels[0].obj.position.set(0, y, zw);
  labels[0].value.textContent = formatSize(cfg.width);
  labels[1].obj.position.set(xd, y, (zb + zf) / 2);
  labels[1].value.textContent = formatSize(cfg.depth);
}

/**
 * Frames the model from a direction (option changes, first load); animates unless `animate` is
 * false. `detail`: a close-up of the right-hand gutter end (its profile) instead of the whole veranda.
 */
function frame(e: Engine, dir: [number, number, number], animate: boolean, detail = false, soort?: FocusSoort) {
  zetLens(e, soort);
  const { fit, target: whole } = computeFit(e);
  applyFit(e, fit);
  e.follow = null;
  let target = whole;
  let distance = Math.max(fit.min, fit.distance * START_ZOOM);
  if (detail && e.geometry) {
    const g = e.geometry;
    // the end cap sits at x = W/2; the profile runs from ~5 cm in front of the gutter to 18 cm behind it
    target = new THREE.Vector3(g.W / 2, (g.hf + g.gutterTop) / 2, g.z0 + g.gutterFront - 0.07);
    const vfov = (e.camera.fov * Math.PI) / 180;
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * e.camera.aspect);
    const span = e.renderer.domElement.clientWidth < 600 ? GUTTER_VIEW_SPAN_SMALL : GUTTER_VIEW_SPAN;
    distance = span / 2 / Math.tan(Math.min(vfov, hfov) / 2);
    // the regular zoom limit would push the camera back out; the user can still zoom out from here
    e.controls.minDistance = Math.min(fit.min, distance);
  }
  if (soort === "onder" && e.geometry) {
    // sitting under the roof near the front, looking up towards the back: the target just under the
    // roof at a third of the depth, the camera at seat height at about 85% of the depth
    const g = e.geometry;
    target = new THREE.Vector3(0, g.hf + 0.1, g.z0 + g.D * 0.3);
    const n = new THREE.Vector3(...dir).normalize();
    distance = (g.D * 0.55) / n.z;
    e.controls.minDistance = Math.min(fit.min, 1);
    e.controls.maxPolarAngle = Math.PI - 0.25;
  }
  if (soort === "achter" && e.geometry?.free) {
    // from behind: as far back as the gap to the house allows
    const n = new THREE.Vector3(...dir).normalize();
    distance = Math.max(2, Math.min(distance, (target.z - MIN_CAMERA_Z - 0.1) / Math.abs(n.z)));
    e.controls.minDistance = Math.min(fit.min, distance);
  }
  const pos = target.clone().addScaledVector(new THREE.Vector3(...dir).normalize(), distance);
  if (animate) {
    e.anim = { from: e.camera.position.clone(), to: pos, tFrom: e.controls.target.clone(), tTo: target, start: performance.now(), dur: 650 };
  } else {
    e.anim = null;
    e.camera.position.copy(pos);
    e.controls.target.copy(target);
    e.controls.update();
  }
  const z = Math.round(((fit.max - distance) / (fit.max - fit.min)) * 100);
  e.onZoom(Math.min(100, Math.max(0, z)));
}

/** Zoom slider / −+ buttons: glide to the distance (same smoothing as a size change, no jumps). */
function zoomTo(e: Engine, z: number) {
  const d = e.fit.max - (z / 100) * (e.fit.max - e.fit.min);
  const target = e.follow ? e.follow.target : e.anim ? e.anim.tTo : e.controls.target.clone();
  e.anim = null;
  e.follow = { target, distance: d };
}

/** Day → evening (and back) takes this long (s): the light fades instead of switching at once. */
const AVOND_DUUR = 0.8;

const kleur = (hex: string) => new THREE.Color(hex);
const DAG_LUCHT = { top: kleur(SKY.day.top), horizon: kleur(SKY.day.horizon), cloud: kleur(SKY.day.cloud) };
const NACHT_LUCHT = { top: kleur(SKY.night.top), horizon: kleur(SKY.night.horizon), cloud: kleur(SKY.night.cloud) };
const MIST = { lucht: kleur(LUCHT_HORIZON), dag: kleur(SKY.day.horizon), nacht: kleur(SKY.night.horizon) };
const ZON = { lucht: kleur("#fff3e2"), dag: kleur("#fff6e8"), nacht: kleur("#9fb6e0") };
const HEMI = { dag: kleur("#f3f8ff"), nacht: kleur("#8aa2c8") };

/**
 * Day and evening light, and everything in between: `t` 0 = day, 1 = evening (eased here, so the
 * fade starts and ends softly). The real sky fades over the dark procedural sky behind it.
 */
function applyLighting(e: Engine, t: number) {
  const k = t * t * (3 - 2 * t);
  const mix = (a: number, b: number) => a + (b - a) * k;
  const u = e.env.sky.material.uniforms;
  u.top.value.lerpColors(DAG_LUCHT.top, NACHT_LUCHT.top, k);
  u.horizon.value.lerpColors(DAG_LUCHT.horizon, NACHT_LUCHT.horizon, k);
  u.cloud.value.lerpColors(DAG_LUCHT.cloud, NACHT_LUCHT.cloud, k);
  u.cover.value = mix(SKY.day.cover, SKY.night.cover);
  if (e.lucht) {
    // real sky by day; towards the evening it fades out over the dark procedural sky, and the sky light goes far down
    e.lucht.dome.visible = k < 1;
    e.lucht.dome.material.uniforms.zicht.value = 1 - k;
    e.env.sky.visible = k > 0;
    e.scene.fog?.color.lerpColors(MIST.lucht, MIST.nacht, k);
    e.scene.environmentIntensity = mix(LUCHT_INTENSITEIT, EVENING.env);
    e.sun.intensity = mix(5.5, EVENING.sun);
    e.sun.color.lerpColors(ZON.lucht, ZON.nacht, k);
  } else {
    e.scene.fog?.color.lerpColors(MIST.dag, MIST.nacht, k);
    e.hemi.intensity = mix(1.15, 0.16);
    e.hemi.color.lerpColors(HEMI.dag, HEMI.nacht, k);
    e.sun.intensity = mix(2.4, 0.12);
    e.sun.color.lerpColors(ZON.dag, ZON.nacht, k);
    e.scene.environmentIntensity = mix(0.55, 0.12);
  }
  // backlight in the leaves: the sun as it falls on a white surface
  e.zonKleur.copy(e.sun.color).multiplyScalar(e.sun.intensity / Math.PI);
  // LED: spots, lights and light pools come up with the dark
  const led = e.kit.led() as THREE.MeshStandardMaterial;
  const heeftLed = e.ledPoints.length > 0;
  led.emissiveIntensity = heeftLed ? mix(0.2, 4) : 0.2;
  const active = e.ledLights.filter((l) => l.userData.active).length;
  const perLight = active ? Math.min(2.2, (e.ledPoints.length * 0.9) / active) : 0;
  e.ledLights.forEach((l) => (l.intensity = heeftLed && l.userData.active ? perLight * k : 0));
  // the pools stay in the scene (compiled once) and are switched with their count
  e.ledPools.count = heeftLed && k > 0 ? (e.ledPools.userData.n as number) ?? 0 : 0;
  e.ledPools.material.opacity = 0.16 * k;
  // candles in the lanterns of the furniture set
  setFurnitureEvening(k);
  // warm windows at night (the photoreal glass replaces the old one on the house)
  const win = e.kit.windowGlass() as THREE.MeshStandardMaterial;
  win.emissive.set("#ffcf8a");
  win.emissiveIntensity = 0.35 * k;
  const glas = e.foto?.glas as THREE.MeshPhysicalMaterial | undefined;
  // the reflection of the house was taken by day: hardly visible at night
  if (glas) glas.envMapIntensity = mix(1, EVENING.env);
  for (const m of glas ? [glas, ...e.dakGlas] : e.dakGlas) {
    m.emissive.set(RAAM_AVOND);
    m.emissiveIntensity = EVENING.window * k;
  }
  e.dirty = true;
}

/** Evening under the real sky (by day the sky lights with 1.0 and the sun with 5.5). */
const EVENING = { env: 0.3, sun: 0.35, window: 0.28 };
/** Warmer than the old window glow: the photoreal glass mixes its light halfway towards grey. */
const RAAM_AVOND = "#ffb000";

/* ---------------------------------------------------------------------------------------------
 * Decoration: the furniture set (built in code, furniture.ts) and the plant from the Blender scene
 * (Garden.config.2.blend → public/models/veranda/plant.glb)
 * ------------------------------------------------------------------------------------------- */

async function loadDecor(e: Engine) {
  const draco = new DRACOLoader().setDecoderPath("/draco/").setDecoderConfig({ type: "wasm" });
  const loader = new GLTFLoader().setDRACOLoader(draco);
  try {
    e.decor.ready = true;
    placeDecor(e);
    const plant = await loader.loadAsync("/models/veranda/plant.glb");
    if (engineGone(e)) return;
    const prep = (root: THREE.Object3D) => {
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        m.castShadow = true;
        m.receiveShadow = true;
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        mats.forEach((mat) => {
          const sm = mat as THREE.MeshStandardMaterial;
          // the frame textures were not packed in the .blend; give the frames a powder-coat look
          if (/metal|aluminum|powder/i.test(sm.name) && !sm.map) {
            sm.color.set("#3b4044");
            sm.metalness = 0.4;
            sm.roughness = 0.5;
          }
          if (sm.alphaMap || sm.transparent) {
            sm.transparent = false;
            sm.alphaTest = 0.5;
          }
        });
      });
      return root;
    };
    e.decor.plant = prep(plant.scene);
    e.decor.plant.scale.setScalar(0.72);
    e.scene.add(e.decor.plant);
    e.decor.key = ""; // place the plant copies in the planters too
    placeDecor(e);
    compileInBackground(e);
  } finally {
    draco.dispose();
  }
}

function engineGone(e: Engine) {
  return !e.renderer.domElement.isConnected;
}

/** While the veranda grows, the set is laid out again at most this often (ms). */
const DECOR_GROW_MS = 80;

/**
 * Furniture set and plants. The set stays in view while the size changes (also while a slider is
 * dragged): it is laid out for the smaller of the shown and the chosen size, so it never pokes
 * through a wall. Shrinking: the final set at once. Growing: the set grows along, rebuilt at most
 * every DECOR_GROW_MS, and exactly for the final size once the veranda is there.
 */
function placeDecor(e: Engine) {
  const g = e.geometry;
  const { decor } = e;
  if (!g) return;
  if (decor.plant) {
    decor.plant.visible = true;
    // against the house, left of the veranda: clear of the dimension lines and of the side views
    decor.plant.position.set(-g.W / 2 - 1.1, 0, 0.6);
  }
  if (!decor.ready) return;
  const cfg = e.cfg;
  const settled = !cfg || (e.shown.w === cfg.width && e.shown.d === cfg.depth);
  const w = cfg ? Math.min(e.shown.w, cfg.width) : e.shown.w;
  const d = cfg ? Math.min(e.shown.d, cfg.depth) : e.shown.d;
  const key = `${w.toFixed(0)}|${d.toFixed(0)}|${g.free}`;
  const now = performance.now();
  // a smaller set is needed at once (it would stick out); a bigger one can wait a moment
  const shrinks = w < decor.size.w - 0.5 || d < decor.size.d - 0.5;
  const due = settled || shrinks || !decor.furniture || now - decor.built >= DECOR_GROW_MS;
  if (key !== decor.key && due) {
    if (decor.furniture) {
      e.scene.remove(decor.furniture);
      disposeGroup(decor.furniture);
    }
    // the set reads only the size and the placement of the geometry
    const set = buildFurniture({ ...g, W: w / 100, D: d / 100 });
    decor.furniture = set.group;
    e.scene.add(set.group);
    // one copy of the plant per planter (shared geometry and materials)
    decor.potted.forEach((p) => e.scene.remove(p));
    decor.potted = decor.plant
      ? set.plants.map((p) => {
          const c = decor.plant!.clone(true);
          c.scale.setScalar(0.5);
          c.position.copy(p);
          e.scene.add(c);
          return c;
        })
      : [];
    decor.key = key;
    decor.size = { w, d };
    decor.built = now;
  }
  if (!decor.furniture) return;
  decor.furniture.visible = true;
  decor.potted.forEach((p) => (p.visible = true));
  e.dirty = true;
  e.renderer.shadowMap.needsUpdate = true;
}
