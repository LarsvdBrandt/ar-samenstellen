import { describe, expect, it } from "vitest";
import { PRODUCTEN as ALLE, product, type EnigProduct } from "@/producten";
import type { VerandaConfig } from "@/producten/veranda/options";

const PRODUCTEN: readonly EnigProduct[] = ALLE;

describe("productregister", () => {
  it("heeft de vijf producten, elk met stappen en een plaatsing voor AR", () => {
    expect(PRODUCTEN.map((p) => p.id)).toEqual(["veranda", "cube", "lamellendak", "rolluik", "dakkapel"]);
    for (const p of PRODUCTEN) {
      expect(p.stappen.length).toBeGreaterThan(2);
      expect(["vloer", "muur"]).toContain(p.ar.plaatsing);
    }
    expect(product("rolluik").ar.plaatsing).toBe("muur");
    expect(() => product("kozijn")).toThrow();
  });

  for (const p of PRODUCTEN) {
    describe(p.naam, () => {
      it("leest zijn eigen standaard ongewijzigd terug", () => {
        expect(p.schema.parse(p.standaard)).toEqual(p.standaard);
        expect(p.standSchema.parse(p.standaardStand)).toEqual(p.standaardStand);
      });

      it("valt bij onzin terug op de standaard, per veld", () => {
        expect(p.schema.parse(null)).toEqual(p.standaard);
        expect(p.schema.parse("x")).toEqual(p.standaard);
        const kapot = Object.fromEntries(Object.keys(p.standaard).map((k) => [k, { nee: true }]));
        expect(p.schema.parse(kapot)).toEqual(p.standaard);
        expect(p.standSchema.parse({ avond: "ja", dicht: 7, onbekend: 1 })).toEqual(p.standaardStand);
      });

      it("houdt maten binnen de grenzen van de bron", () => {
        const getallen = Object.entries(p.standaard).filter(([, v]) => typeof v === "number").map(([k]) => k);
        expect(getallen.length).toBe(2);
        const klein = p.schema.parse({ ...p.standaard, ...Object.fromEntries(getallen.map((k) => [k, -5])) }) as Record<string, number>;
        const groot = p.schema.parse({ ...p.standaard, ...Object.fromEntries(getallen.map((k) => [k, 99999999])) }) as Record<string, number>;
        for (const k of getallen) {
          expect(klein[k]).toBeGreaterThan(0);
          expect(groot[k]).toBeGreaterThan(klein[k]);
          expect(groot[k]).toBeLessThan(99999999);
        }
      });

      it("heeft een maat en een samenvatting zonder prijzen", () => {
        expect(p.maat(p.standaard)).toMatch(/\d+ × [\d.]+ (cm|mm)/);
        const tekst = JSON.stringify(p.samenvatting(p.standaard));
        expect(tekst).not.toMatch(/€|prijs|incl\. btw/i);
      });
    });
  }
});

describe("regels uit de bron", () => {
  const veranda = product("veranda");
  const v = (patch: Partial<VerandaConfig>, basis = veranda.standaard as VerandaConfig) => veranda.applyChange(basis, patch) as VerandaConfig;

  it("veranda: geïsoleerde panelen zijn er niet in crème", () => {
    const metPanelen = v({ leftSide: "geisoleerde-panelen" });
    expect(metPanelen.leftSpie).toBe("aluminium-spie"); // een wand krijgt altijd zijn spie
    expect(v({ color: "creme" }, metPanelen).leftSide).toBe("geen-zijwand");
  });

  it("veranda: een achterwand alleen bij vrijstaand, een screen niet voor een dichte wand", () => {
    expect(v({ backSide: "glazen-schuifwanden" }).backSide).toBe("geen-zijwand");
    expect(v({ placement: "vrijstaand", backSide: "glazen-schuifwanden" }).backSide).toBe("glazen-schuifwanden");
    expect(v({ leftSide: "aluminium-zijwand", screens: ["links", "voor"] }).screens).toEqual(["voor"]);
  });

  it("veranda: de openslaande deuren van OG Veranda doen mee, met een glazen spie", () => {
    const c = v({ rightSide: "aluminium-openslaand", front: "aluminium-openslaand" });
    expect(c.rightSide).toBe("aluminium-openslaand");
    expect(c.rightSpie).toBe("glazen-spie");
    expect(c.front).toBe("aluminium-openslaand");
  });

  it("lamellendak: tegen het huis is er geen achterkant", () => {
    const l = product("lamellendak");
    const vrij = l.applyChange(l.standaard, { plaatsing: "vrijstaand", back: "schuifpui" }) as { back: string };
    expect(vrij.back).toBe("schuifpui");
    expect((l.applyChange(vrij, { plaatsing: "gevel" }) as { back: string }).back).toBe("open");
  });

  it("wat een keuze met camera en licht doet", () => {
    expect(veranda.bijWijziging!(veranda.standaard, { lighting: "warm-wit" }, veranda.standaard)).toEqual({ focus: "licht", stand: { avond: true } });
    expect(veranda.bijWijziging!(veranda.standaard, { screens: ["voor"] }, veranda.standaard)).toEqual({ focus: "voor", stand: { schermenOp: false, avond: false } });
    expect(veranda.bijWijziging!(veranda.standaard, { color: "zwart" }, veranda.standaard)).toEqual({});
    const r = product("rolluik");
    expect(r.bijStap!(r.standaard, "raam", "kleur", null)).toEqual({ focus: "kleur", stand: { binnen: false, avond: false, dicht: 1 } });
  });

  it("de hash-invoer voor AR laat weg wat het model niet verandert", () => {
    const r = product("rolluik");
    const a = r.ar.invoer({ ...r.standaard, gevel: "voorgevel", etage: "begane" }, { dicht: 1, avond: false, binnen: false });
    const b = r.ar.invoer({ ...r.standaard, gevel: "achtergevel", etage: "tweede" }, { dicht: 1, avond: true, binnen: true });
    expect(a).toEqual(b);
    expect(r.ar.invoer(r.standaard, { dicht: 0, avond: false, binnen: false })).not.toEqual(a);
    // screens: de stand telt alleen als er screens zijn
    expect(veranda.ar.invoer(veranda.standaard, { avond: true, schermenOp: true })).toEqual(veranda.ar.invoer(veranda.standaard, { avond: false, schermenOp: false }));
  });
});
