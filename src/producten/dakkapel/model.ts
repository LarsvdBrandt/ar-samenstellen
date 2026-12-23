import * as THREE from "three";
import { rondeDoos } from "./rondeDoos";
import { Builder, ROOF, type Roof } from "@/producten/veranda/environment";
import { COLORS, TRIM_COLORS, type DakkapelConfig, type RalId } from "./options";
import { fbm, frac, hash, laadOfMaak, pbr, pbrMateriaal, pnoise, smooth, worley, type PbrMaps } from "./pbr";

/**
 * De dakkapel op het tuindak van het BTN-huis (zelfde huis en tuin als de veranda-configurator).
 *
 * Traditioneel: bekleding (Keralit of Trespa), een plat dak met 23 cm overstek voor en 12 cm opzij,
 * een boeideel rondom en de daktrim erop. Kadermodel: geen overstek; de voorkant zit in één kader
 * van het gekozen boeideelmateriaal. Breedte is de buitenmaat van de wangen; hoogte loopt van de
 * pannen aan de voorkant tot de bovenkant van de daktrim.
 */

const OVER_FRONT = 0.23;
const OVER_SIDE = 0.12;
const BOEIDEEL_H = 0.2;
const EPDM = 0.025;
/** Beginhoogte: de dakkapel begint 85 cm boven de zoldervloer (zoals op een echte zolder). */
const BEGIN = 0.85;
const TRIM_H = 0.045;
/**
 * Breedte (m) van één tegel waarvoor de dakkapeltexturen zijn gemaakt (ook de bestanden in
 * public/textures/dakkapel). Dit getal bepaalt alleen hoe diep het reliëf in de normaalkaarten is
 * (niet hoe groot de dakkapel getekend wordt), zodat uitgerekende en gebakken texturen gelijk blijven.
 */
const TEGEL_M = 1.35;
const KADER_W = 0.14;
const KADER_D = 0.1;
/** Zoveel steekt het kader opzij buiten de wangen uit. */
const KADER_UIT = 0.004;
/** Wangen en voorkant lopen 5 cm de pannen in: geen kier langs het dak. */
const SINK = 0.05;

/** De vergroting waarmee de viewer de dakkapel tekent (zie SHOW_SCALE hieronder); AR bouwt op schaal 1. */
export const TOON_SCHAAL = 1.2;

export interface DakkapelGeometry {
  /** Midden van de dakkapel. */
  cx: number;
  /** Getekende maten (uitvergroot met SHOW_SCALE). */
  W: number;
  H: number;
  /** Pannen aan de voorkant, voorvlak, bovenkant daktrim. */
  yBottom: number;
  zFront: number;
  yTop: number;
  /** Waar het platte dak het schuine dak raakt. */
  zBack: number;
  /** Rechter voorhoek van de daktrim (voor de close-up). */
  trimCorner: [number, number, number];
  /** Het dakvlak waar hij op staat (de helling van het huis). */
  roof: Roof;
}

/**
 * Verfkleur voor de renderer. Lichte RAL-kleuren (wit, crème) zouden met hun volle reflectie (~85%)
 * in de felle zon in de afkapzone van de tone mapping vallen: dan is het vlak egaal en verdwijnen
 * voegen, nerf en schaduw. Boven een knik dempen we de helderheid daarom zacht (de tint blijft gelijk),
 * zodat wit nog wit oogt maar het reliëf zichtbaar blijft. Donkere kleuren veranderen niet.
 */
function verf(hexKleur: string) {
  const c = new THREE.Color(hexKleur);
  const l = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  const KNIK = 0.42;
  if (l > KNIK) c.multiplyScalar((KNIK + (l - KNIK) * 0.45) / l);
  return c;
}
const hex = (id: RalId) => verf(COLORS.find((c) => c.id === id)!.hex);

/** Materialen van de dakkapel, per kleur gecachet (dezelfde aanpak als de MaterialKit van de veranda). */
export class DakkapelKit {
  private cache = new Map<string, THREE.Material>();
  private sets = new Map<string, PbrMaps>();

  constructor(private anisotropy = 4) {}

  private get<T extends THREE.Material>(key: string, make: () => T): T {
    let m = this.cache.get(key) as T | undefined;
    if (!m) {
      m = make();
      this.cache.set(key, m);
    }
    return m;
  }

  /** Namen van de texturen (de bestanden heten zo) en de methode die ze maakt. */
  private static SETS = ["keralit", "trespa", "hout", "zink", "epdm", "lood", "lak"] as const;
  private maak(key: (typeof DakkapelKit.SETS)[number]) {
    const m = { keralit: () => this.keralit(), trespa: () => this.trespa(), hout: () => this.wood(), zink: () => this.zinc(), epdm: () => this.rubber(), lood: () => this.loodvervanger(), lak: () => this.lakwerk() };
    return m[key]();
  }

  /** Eén set laden (of, als het bestand ontbreekt, uitrekenen); elke set maar één keer. */
  private een(key: (typeof DakkapelKit.SETS)[number]) {
    let b = this.bezig.get(key);
    if (!b) {
      b = this.sets.has(key)
        ? Promise.resolve()
        : laadOfMaak(key, () => this.maak(key), this.anisotropy).then((s) => {
            if (!this.sets.has(key)) this.sets.set(key, s);
          });
      this.bezig.set(key, b);
    }
    return b;
  }

  /**
   * Laadt de vooraf gemaakte texturen van de standaard-dakkapel, allemaal tegelijk. Hout en zink
   * (alleen bij het kadermodel) niet: die vragen we pas met `laadExtra` als het eerste beeld staat,
   * anders delen ze op een trage verbinding de bandbreedte met wat er nú nodig is.
   */
  async laad() {
    await Promise.all([this.een("keralit"), this.een("trespa"), this.een("epdm"), this.een("lood"), this.een("lak")]);
  }

  /** Hout en zink alsnog laden (na het eerste beeld, of zodra iemand ze kiest). */
  laadExtra(): Promise<PbrMaps[]> {
    return Promise.all([this.een("hout"), this.een("zink")]).then(() => (["hout", "zink"] as const).map((k) => this.sets.get(k)!));
  }

  private bezig = new Map<string, Promise<void>>();

  /**
   * Zijn de texturen voor deze keuze er al? Zo niet, dan beginnen we ze te laden en wacht de viewer
   * even met bouwen (het vorige beeld blijft staan), in plaats van ze op de hoofdthread uit te
   * rekenen: dat bevroor de pagina.
   */
  klaarVoor(cfg: DakkapelConfig) {
    if (cfg.type !== "kader" || cfg.boeideel === "trespa") return true;
    if (this.sets.has(cfg.boeideel)) return true;
    void this.een(cfg.boeideel);
    return false;
  }

  /** Eén keer gemaakte PBR-set (kleur, normaal, ORM), gedeeld door alle kleuren. */
  private set(key: string, make: () => PbrMaps) {
    let s = this.sets.get(key);
    if (!s) {
      s = make();
      this.sets.set(key, s);
    }
    return s;
  }

  /** Dezelfde set een kwartslag gedraaid (zelfde beeld op de videokaart), voor staande delen. */
  private staand(s: PbrMaps): PbrMaps {
    return this.set(`${s.map.uuid}:staand`, () => {
      const draai = (t: THREE.Texture) => {
        const c = t.clone();
        c.rotation = Math.PI / 2;
        c.needsUpdate = true;
        return c;
      };
      const map = draai(s.map), normalMap = draai(s.normalMap), orm = draai(s.orm);
      return { map, normalMap, orm, textures: [map, normalMap, orm] };
    });
  }

  /**
   * Keralit: 7 rabatdelen per herhaling (14 cm), elk met een lip onderaan die over het deel eronder
   * valt, een vlak dat 4,5 mm terugloopt, een schaduwnaad en een fijn ingeperste houtnerf in de
   * lengte. Hoogte in echte millimeters, dus de lip werpt licht en schaduw zoals in het echt.
   */
  private keralit() {
    const DELEN = 7;
    return this.set("keralit", () =>
      pbr(1024, TEGEL_M, (u, v, p) => {
        const t = v * DELEN, deel = Math.floor(t), s = t - deel;
        const id = hash(((deel % DELEN) + DELEN) % DELEN, 7);
        const naad = smooth(0.955, 0.972, s);
        const nerf = pnoise(u * 6, v * DELEN * 30, 6, DELEN * 30, 2), fijn = pnoise(u * 24, v * DELEN * 90, 24, DELEN * 90, 3);
        p.h = 0.0045 * (1 - s) - 0.0015 * (1 - smooth(0, 0.06, s)) - 0.002 * naad + 0.00007 * (nerf - 0.5) + 0.00003 * (fijn - 0.5);
        const l = 246 * (1 + 0.025 * (id - 0.5)) * (1 + 0.03 * (nerf - 0.5)) * (1 - 0.25 * naad);
        p.r = p.g = p.b = l;
        p.rough = 0.46 + 0.08 * (nerf - 0.5) + 0.2 * naad;
        p.ao = (1 - 0.6 * smooth(0.82, 1, s)) * (1 - 0.3 * naad);
      }, this.anisotropy),
    );
  }

  /** Trespa (HPL): satijnmat met een haast onzichtbare structuur, een open naad van 3 mm om de meter. */
  private trespa() {
    return this.set("trespa", () =>
      pbr(512, TEGEL_M, (u, v, p) => {
        const d = Math.min(u, 1 - u, v, 1 - v) * TEGEL_M; // afstand tot de naad (m)
        const naad = 1 - smooth(0.0012, 0.0022, d);
        const st = fbm(u, v, 48, 48, 3, 5);
        p.h = 0.00002 * (st - 0.5) - 0.003 * naad;
        const l = 247 * (1 + 0.012 * (st - 0.5)) * (1 - 0.4 * naad);
        p.r = p.g = p.b = l;
        p.rough = 0.55 + 0.04 * (st - 0.5) + 0.3 * naad;
        p.ao = 1 - 0.65 * naad;
      }, this.anisotropy),
    );
  }

  /**
   * Hout (western red cedar, geolied), 1 m per herhaling; u loopt in de lengte van de plank.
   * Zoals echt plankhout (dosse gezaagd): jaarringen die als vlammen en bogen over de plank lopen in
   * plaats van strakke lijntjes, ringen die per plek breder en smaller zijn, brede kleurstrepen in de
   * lengte, en fijne poriën als streepjes langs de nerf. De donkere zomerhoutlijn staat iets hoger
   * en glanst iets meer (zo slijt hout). Warm bruin met wat rood, niet oranje. Alles periodiek.
   */
  private wood() {
    return this.set("hout", () =>
      pbr(1024, TEGEL_M, (u, v, p) => {
        // ringcoördinaat: over de plank oplopend, met grote golven langs de plank (de vlammen/bogen)
        // lang en rustig: één brede boog per herhaling, een kleinere eroverheen, nauwelijks kringels
        const golf = 10 * pnoise(u * 1, v * 1, 1, 1) + 2.4 * pnoise(u * 3, v * 2, 3, 2, 1) + 0.35 * pnoise(u * 9, v * 5, 9, 5, 2);
        // ringen per plek breder of smaller (opgeteld, niet vermenigvuldigd: dan blijft de tegel naadloos)
        const R = v * 46 + golf + 5 * pnoise(u * 1, v * 3, 1, 3, 3);
        const ring = frac(R);
        const laat = smooth(0.5, 0.88, ring) * (1 - smooth(0.92, 1, ring));
        // brede kleurstrepen in de lengte en wat toonverschil over de plank
        const streep = pnoise(u * 1, v * 9, 1, 9, 4);
        const toon = pnoise(u * 2, v * 2, 2, 2, 5);
        const vezel = pnoise(u * 90, v * 700, 90, 700, 6) - 0.5;
        const porie = smooth(0.72, 0.86, pnoise(u * 240, v * 1300, 240, 1300, 7)) * (0.4 + 0.6 * laat);
        const d = Math.min(1, Math.max(0, 0.3 * laat + 0.38 * streep + 0.28 * toon + 0.08 * vezel + 0.16 * porie));
        // licht vroeghout → donker zomerhout (sRGB)
        p.r = 170 - 64 * d;
        p.g = 127 - 52 * d;
        p.b = 99 - 44 * d;
        p.h = 0.00014 * laat + 0.00003 * vezel - 0.00008 * porie;
        p.rough = 0.64 + 0.12 * streep - 0.08 * laat + 0.1 * porie;
        p.ao = 1 - 0.35 * porie;
      }, this.anisotropy),
    );
  }

  /**
   * Voorgepatineerd zink (zoals Quartz-Zinc), 1 m per herhaling: mat middengrijs met een fijne,
   * rustige wolkigheid en haarfijne walsstrepen in de lengte. Geen naden: op een smal kader lezen
   * die als blokjes.
   */
  private zinc() {
    return this.set("zink", () =>
      pbr(1024, TEGEL_M, (u, v, p) => {
        const wolk = 0.6 * pnoise(u * 6, v * 6, 6, 6) + 0.4 * pnoise(u * 17, v * 17, 17, 17) - 0.5;
        const wals = pnoise(u * 4, v * 260, 4, 260) - 0.5;
        const korrel = pnoise(u * 500, v * 500, 500, 500, 4) - 0.5;
        const l = 1 + 0.045 * wolk + 0.03 * wals + 0.022 * korrel;
        p.h = 0.00002 * wals + 0.00001 * korrel;
        p.r = 104 * l;
        p.g = 111 * l;
        p.b = 118 * l;
        p.rough = 0.5 + 0.08 * wolk;
        p.metal = 0.6;
      }, this.anisotropy),
    );
  }

  /**
   * Gepoedercoat plaatwerk: een fijne "sinaasappelhuid" (lak op ~2 mm schaal) en een heel lichte
   * golving van het paneel zelf (op ~0,5 m). Dat zie je niet als patroon, wel in hoe het licht en
   * de lucht erin spiegelen: precies wat echt plaatwerk van een egaal 3D-vlak onderscheidt.
   */
  private lakwerk() {
    return this.set("lak", () =>
      pbr(512, TEGEL_M, (u, v, p) => {
        const schil = fbm(u, v, 96, 96, 3, 41);
        const golf = fbm(u, v, 2, 3, 3, 43);
        const vlek = fbm(u, v, 5, 5, 3, 47);
        p.h = 0.000018 * (schil - 0.5) + 0.0007 * (golf - 0.5);
        p.r = p.g = p.b = 246 * (1 + 0.012 * (vlek - 0.5));
        p.rough = 0.4 + 0.07 * (vlek - 0.5) + 0.03 * (schil - 0.5);
      }, this.anisotropy),
    );
  }

  /** EPDM: mat zwart rubber met een fijne korrel (1 m per herhaling). */
  private rubber() {
    return this.set("epdm", () =>
      pbr(256, TEGEL_M, (u, v, p) => {
        const k = fbm(u, v, 40, 40, 3, 9);
        p.h = 0.0002 * (k - 0.5);
        p.r = p.g = 40 * (0.95 + 0.1 * k);
        p.b = 42 * (0.95 + 0.1 * k);
        p.rough = 0.82 + 0.1 * (k - 0.5);
      }, this.anisotropy),
    );
  }

  /** Loodvervanger op de pannen: donker, mat glanzend, met fijne plooitjes en een gehamerde structuur. */
  private loodvervanger() {
    return this.set("lood", () =>
      pbr(512, TEGEL_M, (u, v, p) => {
        const deuk = worley(u, v, 70, 2);
        const plooi = Math.sin(2 * Math.PI * (u * 90 + 0.6 * fbm(u, v, 6, 6, 2, 8)));
        const wolk = fbm(u, v, 6, 6, 4, 6);
        p.h = 0.00035 * smooth(0, 0.6, deuk) + 0.00012 * plooi;
        const l = (0.92 + 0.12 * wolk) * (0.97 + 0.03 * plooi);
        p.r = 50 * l;
        p.g = 54 * l;
        p.b = 57 * l;
        p.rough = 0.55 + 0.15 * (wolk - 0.5);
        p.ao = 0.9 + 0.1 * smooth(0, 0.5, deuk);
      }, this.anisotropy),
    );
  }

  cladding(material: DakkapelConfig["material"], color: RalId) {
    return this.get(`clad:${material}:${color}`, () =>
      pbrMateriaal(material === "keralit" ? this.keralit() : this.trespa(), { color: hex(color), normaal: 1 }),
    );
  }

  /** Kader van hout of zink; `staand`: de nerf (of walsrichting) loopt verticaal mee met het deel. */
  boeideel(kind: DakkapelConfig["boeideel"], color: RalId, staand = false) {
    if (kind === "trespa") return this.cladding("trespa", color);
    return this.get(`boei:${kind}:${staand ? "v" : "h"}`, () => {
      const basis = kind === "hout" ? this.wood() : this.zinc();
      const set = staand ? this.staand(basis) : basis;
      return kind === "hout" ? pbrMateriaal(set, { normaal: 1 }) : pbrMateriaal(set, { normaal: 1, metalnessMap: set.orm, metalness: 1 });
    });
  }

  /** Glad, gepoedercoat plaatwerk (boeideel, onderkant overstek, hoekprofielen) in RAL-kleur: lak, geen kaal metaal. */
  smooth(color: RalId) {
    return this.get(`smooth:${color}`, () => pbrMateriaal(this.lakwerk(), { color: hex(color), normaal: 1 }));
  }

  /** Kunststof kozijn in RAL-kleur: satijnglans. */
  frame(color: RalId) {
    return this.get(`frame:${color}`, () => new THREE.MeshStandardMaterial({ color: hex(color), roughness: 0.45, metalness: 0 }));
  }

  /** Daktrim: blank geanodiseerd aluminium is metaal, de gekleurde varianten zijn gelakt. */
  trim(id: DakkapelConfig["trimColor"]) {
    const c = TRIM_COLORS.find((o) => o.id === id)!;
    return this.get(`trim:${id}`, () =>
      new THREE.MeshStandardMaterial({ color: id === "blanco" ? c.hex : verf(c.hex), metalness: id === "blanco" ? 0.85 : 0, roughness: id === "blanco" ? 0.3 : 0.4, side: THREE.DoubleSide }),
    );
  }

  /** Beglazingsrubber: zwart EPDM rond het glas. */
  beglazing() {
    return this.get("beglazing", () => new THREE.MeshStandardMaterial({ color: "#121314", roughness: 0.62 }));
  }

  /** Cassettes van de zonwering. */
  dark() {
    return this.get("dark", () => new THREE.MeshStandardMaterial({ color: "#2b2e31", roughness: 0.6 }));
  }

  /** EPDM op het platte dak. */
  epdm() {
    return this.get("epdm", () => pbrMateriaal(this.rubber(), { normaal: 1 }));
  }

  lead() {
    return this.get("lead", () => pbrMateriaal(this.loodvervanger(), { normaal: 1 }));
  }

  screen() {
    return this.get("screen", () => new THREE.MeshStandardMaterial({ color: "#34383c", roughness: 0.95, transparent: true, opacity: 0.88 }));
  }

  dispose() {
    this.cache.forEach((m) => m.dispose());
    this.sets.forEach((s) => s.textures.forEach((t) => t.dispose()));
    this.cache.clear();
    this.sets.clear();
  }
}

/**
 * De voorkant ligt waar de pannen op beginhoogte boven de zoldervloer liggen; op een steil dak
 * (dan ligt dat punt al bij de goot) altijd minstens 20 cm achter de gevel.
 */
const voorZ = (roof: Roof) => Math.min(-(roof.floor + BEGIN - roof.top(0)) / roof.slope, -0.2);

type SizeInput = Pick<DakkapelConfig, "width" | "height"> & { type?: DakkapelConfig["type"] };

/**
 * De dakkapel wordt zoveel groter getekend dan hij is: op het brede dak (14 m) viel een dakkapel op
 * ware grootte wat weg. De labels tonen de echte maten.
 * Vergroot vanuit het punt waar de voorkant de pannen raakt: dat ligt in het dakvlak, dus de wangen
 * sluiten na het vergroten nog precies op de pannen aan.
 */
const SHOW_SCALE = TOON_SCHAAL;

/** Echte maten (zonder vergroting): het model wordt hierop gebouwd. */
function realGeometry(cfg: SizeInput, roof: Roof): DakkapelGeometry {
  const W = cfg.width / 1000;
  const H = cfg.height / 1000;
  const zFront = voorZ(roof);
  const yBottom = roof.top(zFront);
  const yTop = yBottom + H;
  const trad = (cfg.type ?? "traditioneel") === "traditioneel";
  const trimCorner: [number, number, number] = trad ? [W / 2 + OVER_SIDE, yTop, zFront + OVER_FRONT] : [W / 2, yTop, zFront + KADER_D - 0.02];
  return { cx: 0, W, H, yBottom, zFront, yTop, zBack: zFront - (yTop - TRIM_H - yBottom) / roof.slope, trimCorner, roof };
}

/** Zoals hij in beeld staat (uitvergroot met SHOW_SCALE): voor de camera en de maatlijnen. */
export function computeGeometry(cfg: SizeInput, roof: Roof = ROOF): DakkapelGeometry {
  const g = realGeometry(cfg, roof);
  const k = SHOW_SCALE;
  const [tx, ty, tz] = g.trimCorner;
  return {
    ...g,
    W: g.W * k,
    H: g.H * k,
    yTop: g.yBottom + g.H * k,
    zBack: g.zFront + (g.zBack - g.zFront) * k,
    trimCorner: [g.cx + (tx - g.cx) * k, g.yBottom + (ty - g.yBottom) * k, g.zFront + (tz - g.zFront) * k],
  };
}

/**
 * Zoals de Builder van het huis, maar elk blok krijgt afgeronde randen (2–3 mm, binnen de maat:
 * de buitenmaten blijven exact gelijk). Echte profielen, boeidelen en kozijnen zijn nooit
 * messcherp; juist op die rondingen valt het licht, en dat maakt het verschil met een 3D-blok.
 * Glas en rubber blijven recht.
 */
class RondeBuilder extends Builder {
  constructor(private recht: Set<THREE.Material>) {
    super();
  }

  box(w: number, h: number, d: number, material: THREE.Material, pos: [number, number, number], opts: { rot?: [number, number, number]; tile?: number; cast?: boolean } = {}) {
    const r = Math.min(0.003, Math.min(w, h, d) * 0.3);
    if (this.recht.has(material) || r < 0.0004) return super.box(w, h, d, material, pos, opts);
    // met `tile` rekent de Builder de UVs zelf uit (op ware grootte): dan hoeven die van de doos niet
    this.add(rondeDoos(w, h, d, 2, r, !opts.tile), material, pos, opts);
  }
}

/**
 * Wat `buildDakkapel` van de materialen nodig heeft. De viewer geeft de DakkapelKit; de AR-export een
 * eigen, lichte set (dakkapel/ar.ts).
 */
export type DakkapelBouwKit = Pick<DakkapelKit, "cladding" | "smooth" | "boeideel" | "trim" | "frame" | "beglazing" | "dark" | "epdm" | "lead" | "screen">;

/**
 * Bouwt de dakkapel (een paar samengevoegde meshes, per materiaal één), uitvergroot getekend.
 * `schaal`: de vergroting; de viewer tekent hem 1,2 keer zo groot (SHOW_SCALE), de AR-export op ware
 * grootte (1).
 */
export function buildDakkapel(cfg: DakkapelConfig, kit: DakkapelBouwKit, glass: THREE.Material, roof: Roof = ROOF, schaal = SHOW_SCALE) {
  const real = realGeometry(cfg, roof);
  const b = new RondeBuilder(new Set([glass, kit.beglazing()]));
  const k = schaal;
  const anchor = new THREE.Vector3(real.cx, real.yBottom, real.zFront);
  const grow = new THREE.Matrix4()
    .makeTranslation(anchor.x, anchor.y, anchor.z)
    .multiply(new THREE.Matrix4().makeScale(k, k, k))
    .multiply(new THREE.Matrix4().makeTranslation(-anchor.x, -anchor.y, -anchor.z));
  b.transformed(grow, () => draw(b, cfg, kit, glass, real, schaal));
  const group = b.build();
  group.name = "dakkapel";
  return { group, geometry: computeGeometry(cfg, roof) };
}

function draw(b: Builder, cfg: DakkapelConfig, kit: DakkapelBouwKit, glass: THREE.Material, g: DakkapelGeometry, schaal: number) {
  const { W, yBottom: yB, zFront: zF, yTop } = g;
  const trad = cfg.type === "traditioneel";
  const body = trad ? kit.cladding(cfg.material, cfg.color) : kit.cladding("trespa", cfg.color);
  const paint = kit.smooth(cfg.color);
  const edge = trad ? paint : cfg.boeideel === "trespa" ? paint : kit.boeideel(cfg.boeideel, cfg.color);
  const trim = kit.trim(cfg.trimColor);
  const frameMat = kit.frame(cfg.frame);
  const yR = yTop - TRIM_H; // bovenkant dak (op de EPDM)
  // textures op ware grootte: de UV's komen uit de (uitvergrote) beeldmaten, dus de herhaling schaalt mee
  const tile = (m: number) => ({ tile: m * schaal });
  const fasciaH = trad ? BOEIDEEL_H : KADER_W;
  const yW = yR - fasciaH; // onderkant overstek / bovenkant raamopening
  const roofAt = (y: number) => zF - (y - yB) / g.roof.slope; // waar hoogte y het schuine dak raakt
  const zRoofBack = roofAt(yR);

  // wangen: driehoeken van de voorkant tot waar het dak het schuine dak raakt
  const cheek = new THREE.Shape([
    new THREE.Vector2(zF, yB - SINK),
    new THREE.Vector2(zF, yW),
    new THREE.Vector2(roofAt(yW) - SINK, yW),
  ]);
  const cheekT = 0.04;
  for (const s of [-1, 1]) {
    const geo = new THREE.ExtrudeGeometry(cheek, { depth: cheekT, bevelEnabled: false });
    geo.rotateY(-Math.PI / 2); // vorm-x wordt wereld-z
    geo.translate(cheekT / 2, 0, 0);
    b.add(geo, body, [s * (W / 2 - cheekT / 2), 0, 0], tile(1));
  }

  // dak: een gekleurde dakrand (boeideel en onderkant overstek) met een dunne laag EPDM erop
  const overF = trad ? OVER_FRONT : 0;
  const overS = trad ? OVER_SIDE : 0;
  const roofW = W + 2 * overS;
  const zEdge = zF + overF;
  const roofD = zEdge - zRoofBack;
  // met UV's: bij hout of zink is de zijkant hiervan te zien, boven de wangen
  b.box(roofW, fasciaH - EPDM, roofD, trad ? paint : edge, [0, yW + (fasciaH - EPDM) / 2, zEdge - roofD / 2], tile(1));
  // bij het kadermodel stopt de EPDM achter het kader (anders flikkeren die twee vlakken)
  const epdmGap = trad ? 0.01 : 0.025;
  b.box(roofW - 0.02, EPDM, roofD - epdmGap, kit.epdm(), [0, yR - EPDM / 2, zEdge - roofD / 2 - epdmGap / 2], tile(1));

  // raamopening
  const inset = trad ? 0.09 : KADER_W - KADER_UIT;
  const sill = trad ? 0.15 : KADER_W;
  const win = { x0: -W / 2 + inset, x1: W / 2 - inset, y0: yB + sill, y1: yW - (trad ? 0.04 : 0) };

  if (trad) {
    // De voorkant staat 2 mm voor de wangen en is 2 mm per kant smaller; het hoekprofiel steekt 2 mm
    // buiten de wang. Zo liggen er nergens twee vlakken op dezelfde plek (dat flikkert langs de hoek).
    const fz = zF - 0.018;
    const fw = W - 0.004;
    // borstwering, stroken naast het raam en een smalle strook erboven
    b.box(fw, win.y0 - (yB - SINK), 0.04, body, [0, (win.y0 + yB - SINK) / 2, fz], tile(1));
    for (const s of [-1, 1]) b.box(inset - 0.002, win.y1 - win.y0, 0.04, body, [s * (fw / 2 - (inset - 0.002) / 2), (win.y0 + win.y1) / 2, fz], tile(1));
    b.box(fw, yW - win.y1, 0.04, body, [0, (yW + win.y1) / 2, fz], tile(1));
    // hoekprofielen: de bekleding loopt niet kaal de hoek om
    for (const s of [-1, 1]) b.box(0.035, yW - yB + SINK, 0.035, paint, [s * (W / 2 - 0.0175 + 0.002), (yW + yB - SINK) / 2, zF + 0.0025]);
    trimAlong(b, cfg.trim, trim, roofW, yR, zEdge, roofD);
  } else {
    // kadermodel: één kader rondom de voorkant, 8 cm voor de wangen uit. Het kader steekt een paar
    // mm buiten de wangen (geen vlakken op dezelfde plek: die flikkeren), de staande delen lopen
    // door en de liggende zitten ertussen (geen overlap in de hoeken), en de nerf loopt mee.
    const kd = KADER_D;
    const kz = zF + kd / 2 - 0.02;
    const kh = yR - (yB - SINK);
    const KW = W + 2 * KADER_UIT;
    const staand = cfg.boeideel === "trespa" ? paint : kit.boeideel(cfg.boeideel, cfg.color, true);
    const tussen = KW - 2 * KADER_W;
    b.box(tussen, KADER_W, kd, edge, [0, yR - KADER_W / 2, kz], tile(1));
    b.box(tussen, KADER_W + SINK, kd, edge, [0, yB - SINK + (KADER_W + SINK) / 2, kz], tile(1));
    for (const s of [-1, 1]) b.box(KADER_W, kh, kd, staand, [s * (KW / 2 - KADER_W / 2), yB - SINK + kh / 2, kz], tile(1));
    trimAlong(b, cfg.trim, trim, KW, yR, zF + kd - 0.02, roofD + kd - 0.02);
  }

  kozijn(b, frameMat, glass, win, zF - (trad ? 0.03 : 0.07), kit.beglazing());
  zonwering(b, cfg, kit, frameMat, win, zF - (trad ? 0.0 : 0.02));

  // loodvervanger: strook over de pannen onder de voorkant
  const lz = zF + 0.11;
  b.box(W + 0.1, 0.01, 0.22, kit.lead(), [0, g.roof.top(lz) + 0.004, lz], { rot: [g.roof.angle, 0, 0], ...tile(1) });
}

/**
 * Daktrim langs voor- en zijkanten, als één doorlopend profiel over de dakrand getrokken.
 * Aluminium: strakke verstekhoek. Kraal: alles wat buiten de dakrand steekt buigt rond om de hoek
 * (zoals een profiel dat je om de hoek zet), dus geen punten of kieren onder de kraal.
 * Profielen in (x = naar buiten vanaf de dakrand, y = vanaf de bovenkant van de trim).
 */
function trimAlong(b: Builder, kind: DakkapelConfig["trim"], mat: THREE.Material, width: number, yR: number, zFront: number, depth: number) {
  const strips: Strip[] = [];
  if (kind === "aluminium") {
    // hoekprofiel: valt 7,5 cm over de rand, ligt 5 cm op het dak, met een klein druipkantje onderaan
    const face = 0.075, t = 0.012, top = 0.05;
    strips.push(poly([[-top, -t], [0, -t], [0, -face], [t + 0.01, -face], [t + 0.01, -face + 0.008], [t, -face + 0.008], [t, 0], [-top, 0]]));
  } else {
    // kraalprofiel: een ronde kraal bovenop, een flens over de rand en een flens op het dak
    const r = 0.026, cx = 0.008, cy = -r, n = 32;
    const pts: THREE.Vector2[] = [], nrms: THREE.Vector2[] = [];
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      nrms.push(new THREE.Vector2(Math.cos(a), Math.sin(a)));
      pts.push(new THREE.Vector2(cx + Math.cos(a) * r, cy + Math.sin(a) * r));
    }
    strips.push({ pts, nrms, ring: true }, rect(0, -0.085, 0.006, cy), rect(-0.07, -TRIM_H, cx - r * 0.6, -TRIM_H + 0.006));
  }
  const y = yR + TRIM_H, xL = -width / 2, xR = width / 2, zB = zFront - depth;
  const path = [new THREE.Vector3(xL, y, zB), new THREE.Vector3(xL, y, zFront), new THREE.Vector3(xR, y, zFront), new THREE.Vector3(xR, y, zB)];
  const st = stations(path, kind === "kraal");
  // werpt geen schaduw: een dun profiel in zijn eigen schaduw geeft een ruitjespatroon
  for (const s of strips) b.add(sweep(s, st), mat, [0, 0, 0], { cast: false });
}

/** Een profiel: losse lijnstukken per twee punten (harde randen) of één gesloten ring (de kraal). */
type Strip = { pts: THREE.Vector2[]; nrms: THREE.Vector2[]; ring: boolean };

/** Gesloten omtrek (tegen de klok in) met harde randen: per zijde twee punten en de normaal naar buiten. */
function poly(corners: [number, number][]): Strip {
  const c = corners.map(([x, y]) => new THREE.Vector2(x, y));
  const pts: THREE.Vector2[] = [], nrms: THREE.Vector2[] = [];
  c.forEach((a, i) => {
    const b2 = c[(i + 1) % c.length];
    const n = new THREE.Vector2(b2.y - a.y, a.x - b2.x).normalize();
    pts.push(a, b2);
    nrms.push(n, n);
  });
  return { pts, nrms, ring: false };
}

const rect = (x0: number, y0: number, x1: number, y1: number) => poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);

/**
 * Doorsneden langs het pad. `outward` (x > 0) en `inward` (x ≤ 0) zijn de verschuivingen per meter
 * profiel, `nrm` de richting van de normaal; `brk` begint een nieuw stuk (harde naad).
 */
type Station = { p: THREE.Vector3; outward: THREE.Vector3; inward: THREE.Vector3; nrm: THREE.Vector3; brk?: boolean };

function stations(path: THREE.Vector3[], round: boolean): Station[] {
  const normal = (i: number) => {
    const t = path[i + 1].clone().sub(path[i]).normalize();
    return new THREE.Vector3(-t.z, 0, t.x); // naar buiten: het pad loopt van links via voor naar rechts
  };
  const first = normal(0), last = normal(path.length - 2);
  const out: Station[] = [{ p: path[0], outward: first, inward: first, nrm: first }];
  for (let i = 1; i < path.length - 1; i++) {
    const a = normal(i - 1), c = normal(i);
    const m = a.clone().add(c).normalize();
    m.multiplyScalar(1 / m.dot(c)); // verstek
    if (!round) {
      out.push({ p: path[i], outward: m, inward: m, nrm: a }, { p: path[i], outward: m, inward: m, nrm: c, brk: true });
      continue;
    }
    // ronde hoek: naar buiten draait het profiel in een boog om de hoekpunt, naar binnen in verstek
    const a0 = Math.atan2(a.z, a.x);
    let da = Math.atan2(c.z, c.x) - a0;
    if (da > Math.PI) da -= Math.PI * 2;
    if (da < -Math.PI) da += Math.PI * 2;
    for (let k = 0; k <= 16; k++) {
      const ang = a0 + (da * k) / 16;
      const dir = new THREE.Vector3(Math.cos(ang), 0, Math.sin(ang));
      out.push({ p: path[i], outward: dir, inward: m, nrm: dir });
    }
  }
  out.push({ p: path[path.length - 1], outward: last, inward: last, nrm: last });
  return out;
}

/** Trekt een profiel langs de doorsneden, met normalen uit het profiel zelf (geen schaduwvlekken op lange stukken). */
function sweep(s: Strip, st: Station[]) {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [];
  const v = new THREE.Vector3();
  const put = (k: Station, p: THREE.Vector2, n: THREE.Vector2) => {
    v.copy(k.p).addScaledVector(p.x > 0 ? k.outward : k.inward, p.x);
    pos.push(v.x, v.y + p.y, v.z);
    v.copy(k.nrm).multiplyScalar(n.x);
    v.y = n.y;
    v.normalize();
    nor.push(v.x, v.y, v.z);
  };
  const ring = s.pts.length;
  st.forEach((k) => s.pts.forEach((p, j) => put(k, p, s.nrms[j])));
  for (let i = 0; i < st.length - 1; i++) {
    if (st[i + 1].brk) continue;
    for (let j = 0; j < ring - 1; j += s.ring ? 1 : 2) {
      const a = i * ring + j, c = (i + 1) * ring + j;
      idx.push(a, c, a + 1, a + 1, c, c + 1);
    }
  }
  if (s.ring) {
    // dopjes op de uiteinden, waar de trim het schuine dak in loopt
    const mid = s.pts.reduce((m, p) => m.add(p), new THREE.Vector2()).divideScalar(ring);
    for (const [k, sign] of [[st[0], 1], [st[st.length - 1], -1]] as const) {
      const t = new THREE.Vector3(-k.nrm.z, 0, k.nrm.x).multiplyScalar(-sign); // langs het pad, naar buiten het uiteinde uit
      const base = pos.length / 3;
      for (const p of [mid, ...s.pts]) {
        v.copy(k.p).addScaledVector(k.inward, p.x);
        pos.push(v.x, v.y + p.y, v.z);
        nor.push(t.x, t.y, t.z);
      }
      for (let j = 1; j < ring; j++) idx.push(base, base + j, base + j + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

type Rect = { x0: number; x1: number; y0: number; y1: number };

/**
 * Kunststof kozijn als één geheel met even grote vakken (ongeveer 1,1 m per vak, minstens twee). De
 * vakken hebben allemaal hetzelfde profiel, dus overal even veel glas. Het glas is dat van de ramen van het huis.
 */
function kozijn(b: Builder, mat: THREE.Material, glass: THREE.Material, o: Rect, z: number, rubber?: THREE.Material) {
  const w = o.x1 - o.x0, h = o.y1 - o.y0, cx = (o.x0 + o.x1) / 2, cy = (o.y0 + o.y1) / 2;
  const f = 0.068, d = 0.07, bar = 0.08;
  b.box(w, f, d, mat, [cx, o.y1 - f / 2, z]);
  b.box(w, f, d, mat, [cx, o.y0 + f / 2, z]);
  b.box(f, h - 2 * f, d, mat, [o.x0 + f / 2, cy, z]);
  b.box(f, h - 2 * f, d, mat, [o.x1 - f / 2, cy, z]);
  const inner = w - 2 * f;
  const aantal = Math.max(2, Math.round(inner / 1.1));
  const vakken = Array.from({ length: aantal }, () => (inner - bar * (aantal - 1)) / aantal);
  const n = vakken.length;
  const s = 0.055, sd = 0.06, sz = z + 0.012;
  const fh = h - 2 * f;
  let x0 = o.x0 + f;
  for (let i = 0; i < n; i++) {
    const colW = vakken[i], fx = x0 + colW / 2;
    if (i > 0) b.box(bar, fh, d, mat, [x0 - bar / 2, cy, z]);
    // elk vak hetzelfde profiel rondom, zodat het zichtbare glas overal even groot is
    b.box(colW, s, sd, mat, [fx, cy + fh / 2 - s / 2, sz]);
    b.box(colW, s, sd, mat, [fx, cy - fh / 2 + s / 2, sz]);
    b.box(s, fh - 2 * s, sd, mat, [x0 + s / 2, cy, sz]);
    b.box(s, fh - 2 * s, sd, mat, [x0 + colW - s / 2, cy, sz]);
    b.box(colW - 0.01, fh - 0.01, 0.014, glass, [fx, cy, z - 0.015], { cast: false });
    if (rubber) {
      // 5 mm zwart rubber langs de binnenkant van de vleugel, op het glas (zoals bij een echt kozijn)
      const g = 0.005, gd = 0.03, gz = z - 0.008 + gd / 2 - 0.001;
      const iw = colW - 2 * s, ih = fh - 2 * s;
      b.box(iw, g, gd, rubber, [fx, cy + ih / 2 - g / 2, gz], { cast: false });
      b.box(iw, g, gd, rubber, [fx, cy - ih / 2 + g / 2, gz], { cast: false });
      b.box(g, ih - 2 * g, gd, rubber, [x0 + s + g / 2, cy, gz], { cast: false });
      b.box(g, ih - 2 * g, gd, rubber, [x0 + colW - s - g / 2, cy, gz], { cast: false });
    }
    x0 += colW + bar;
  }
  // waterslag onder het raam: 4 mm boven de onderregel, anders liggen twee vlakken op elkaar (flikkert)
  b.box(w + 0.06, 0.022, 0.09, mat, [cx, o.y0 - 0.007, z + 0.055]);
}

/** Zipscreen of rolluik: cassette boven het raam, geleiders opzij en het doek een derde omlaag. */
function zonwering(b: Builder, cfg: DakkapelConfig, kit: DakkapelBouwKit, frameMat: THREE.Material, o: Rect, zFront: number) {
  if (cfg.zonwering === "geen") return;
  const w = o.x1 - o.x0, cx = (o.x0 + o.x1) / 2;
  const box = 0.12;
  const z = zFront + box / 2 + 0.005;
  const cassette = cfg.zonwering === "rolluik" ? frameMat : kit.dark();
  b.box(w + 0.04, box, box, cassette, [cx, o.y1 - box / 2, z]);
  for (const s of [-1, 1]) b.box(0.035, o.y1 - box - o.y0, 0.05, cassette, [cx + s * (w / 2 + 0.002), (o.y1 - box + o.y0) / 2, z - 0.02]);
  const drop = (o.y1 - box - o.y0) * 0.35;
  const curtain = cfg.zonwering === "rolluik" ? frameMat : kit.screen();
  b.box(w - 0.02, drop, 0.012, curtain, [cx, o.y1 - box - drop / 2, z - 0.02], { cast: false });
  if (cfg.zonwering === "rolluik") {
    for (let y = o.y1 - box - 0.04; y > o.y1 - box - drop; y -= 0.045) b.box(w - 0.02, 0.006, 0.016, cassette, [cx, y, z - 0.016], { cast: false });
  } else {
    b.box(w - 0.02, 0.03, 0.03, kit.dark(), [cx, o.y1 - box - drop, z - 0.02]);
  }
}
