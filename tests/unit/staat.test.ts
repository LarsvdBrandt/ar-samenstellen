import { describe, expect, it } from "vitest";
import { beginStaat, gaNaarStap, inBeeld, kiesProduct, leesStaat, wijzigConfig, zetStand } from "@/sessie/staat";

describe("sessiestaat", () => {
  it("begint bij de veranda, met voor elk product de standaard", () => {
    const s = beginStaat();
    expect(s.product).toBe("veranda");
    expect(Object.keys(s.configs)).toEqual(["veranda", "cube", "lamellendak", "rolluik", "dakkapel"]);
    expect(s.focus).toBeNull();
  });

  it("elk product onthoudt zijn eigen samenstelling bij het wisselen", () => {
    let s = wijzigConfig(beginStaat(), { width: 650, color: "zwart" }).staat;
    s = kiesProduct(s, "rolluik");
    expect(s.focus).toBeNull();
    s = wijzigConfig(s, { breedte: 222 }).staat;
    s = kiesProduct(s, "veranda");
    expect(inBeeld(s).config).toMatchObject({ width: 650, color: "zwart" });
    expect(s.configs.rolluik).toMatchObject({ breedte: 222 });
    expect(kiesProduct(s, "kozijn")).toBe(s);
  });

  it("een keuze volgt de regels van het product en laat de camera springen", () => {
    const a = wijzigConfig(beginStaat(), { roof: "glas-opaal" }).staat;
    expect(a.focus).toEqual({ id: "dak", n: 1 });
    const b = wijzigConfig(a, { roof: "glas-helder" }).staat;
    expect(b.focus).toEqual({ id: "dak", n: 2 }); // dezelfde plek nog eens: de teller loopt op
    expect(wijzigConfig(b, { width: 99999 }).staat.configs.veranda).toMatchObject({ width: 1200 });
    // een eigen focus (het glas van de schuifwand links) gaat voor
    expect(wijzigConfig(b, { slidingGlass: "getint" }, "links").staat.focus).toEqual({ id: "links", n: 3 });
  });

  it("LED kiezen maakt het avond, en meldt wat een regel heeft aangepast", () => {
    const led = wijzigConfig(beginStaat(), { lighting: "warm-wit" }).staat;
    expect(led.standen.veranda).toMatchObject({ avond: true });
    const panelen = wijzigConfig(led, { leftSide: "geisoleerde-panelen" }).staat;
    const creme = wijzigConfig(panelen, { color: "creme" });
    expect(creme.melding).toMatch(/niet leverbaar in Crème/);
    expect(creme.staat.configs.veranda).toMatchObject({ leftSide: "geen-zijwand" });
  });

  it("de stand van de viewer: alleen geldige waarden", () => {
    const s = kiesProduct(beginStaat(), "rolluik");
    expect(zetStand(s, { dicht: 1 }).standen.rolluik).toMatchObject({ dicht: 1 });
    expect(zetStand(s, { dicht: 12 }).standen.rolluik).toMatchObject({ dicht: 0.55 });
    const kleur = gaNaarStap(s, "raam", "kleur");
    expect(kleur.standen.rolluik).toEqual({ dicht: 1, avond: false, binnen: false });
    expect(kleur.focus).toEqual({ id: "kleur", n: 1 });
  });

  it("leest een staat van buiten en herstelt wat niet klopt", () => {
    const s = wijzigConfig(beginStaat(), { width: 500 }).staat;
    expect(leesStaat(JSON.parse(JSON.stringify(s)))).toEqual(s);
    expect(leesStaat({ product: "kozijn", configs: {}, standen: {}, focus: null })).toBeNull();
    expect(leesStaat("x")).toBeNull();
    const half = leesStaat({ product: "cube", configs: { cube: { width: 5, color: "paars" } }, standen: 3, focus: { id: 4 } })!;
    expect(half.configs.cube).toMatchObject({ width: 300, color: "antraciet" });
    expect(half.standen.rolluik).toEqual({ dicht: 0.55, avond: false, binnen: false });
    expect(half.focus).toBeNull();
  });
});
