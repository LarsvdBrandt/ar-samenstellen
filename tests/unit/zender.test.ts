import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { arHash, sha256, vasteJson } from "@/ar/hash";
import { product } from "@/producten";
import { maakZender, type ZendStatus } from "@/sessie/zender";

describe("zender: versturen met een rem", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("stuurt tijdens het slepen ongeveer 10 keer per seconde, en altijd de eindstand", async () => {
    const verstuurd: number[] = [];
    const z = maakZender<number>(async (v) => void verstuurd.push(v));
    // een seconde slepen: 60 wijzigingen
    for (let i = 1; i <= 60; i++) {
      z.zet(i);
      await vi.advanceTimersByTimeAsync(1000 / 60);
    }
    await vi.advanceTimersByTimeAsync(200);
    expect(verstuurd.length).toBeGreaterThanOrEqual(9);
    expect(verstuurd.length).toBeLessThanOrEqual(12);
    expect(verstuurd.at(-1)).toBe(60);
    expect([...verstuurd].sort((a, b) => a - b)).toEqual(verstuurd); // nooit een oudere na een nieuwere
  });

  it("de eerste wijziging gaat meteen weg", async () => {
    const verstuurd: string[] = [];
    const z = maakZender<string>(async (v) => void verstuurd.push(v));
    z.zet("a");
    await vi.advanceTimersByTimeAsync(0);
    expect(verstuurd).toEqual(["a"]);
  });

  it("één verzoek tegelijk: wat intussen verandert gaat daarna als één stand", async () => {
    const verstuurd: number[] = [];
    let klaar!: () => void;
    const z = maakZender<number>((v) => new Promise<void>((ok) => { verstuurd.push(v); klaar = ok; }));
    z.zet(1);
    await vi.advanceTimersByTimeAsync(0);
    z.zet(2);
    z.zet(3);
    await vi.advanceTimersByTimeAsync(500);
    expect(verstuurd).toEqual([1]); // het eerste verzoek loopt nog
    klaar();
    await vi.advanceTimersByTimeAsync(150);
    expect(verstuurd).toEqual([1, 3]);
  });

  it("na een mislukt verzoek gaat de nieuwste stand alsnog, en niets raakt kwijt", async () => {
    const verstuurd: number[] = [];
    const statussen: ZendStatus[] = [];
    let online = false;
    const z = maakZender<number>(async (v) => {
      if (!online) throw new Error("geen verbinding");
      verstuurd.push(v);
    }, { bijStatus: (s) => statussen.push(s) });
    z.zet(1);
    await vi.advanceTimersByTimeAsync(50);
    expect(statussen.at(-1)).toBe("fout");
    z.zet(2);
    await vi.advanceTimersByTimeAsync(3000);
    expect(verstuurd).toEqual([]);
    online = true;
    await vi.advanceTimersByTimeAsync(6000);
    expect(verstuurd).toEqual([2]);
    expect(statussen.at(-1)).toBe("rust");
    await z.leeg();
  });
});

describe("hash van een AR-bestand", () => {
  it("sha256 klopt met de bekende waarden", () => {
    expect(sha256("")).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
    expect(sha256("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(sha256("abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq")).toBe("248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1");
    // en met die van Node, ook rond de blokgrenzen (55, 56, 64 bytes) en met tekens buiten ASCII
    for (const tekst of ["a".repeat(55), "a".repeat(56), "a".repeat(64), "a".repeat(1000), "crème · 400 × 300", JSON.stringify(product("veranda").standaard)]) {
      expect(sha256(tekst), tekst.slice(0, 20)).toBe(createHash("sha256").update(tekst).digest("hex"));
    }
  });

  it("dezelfde inhoud geeft dezelfde tekst, in welke volgorde de sleutels ook staan", () => {
    expect(vasteJson({ b: 1, a: [2, { d: 3, c: null }], e: undefined })).toBe('{"a":[2,{"c":null,"d":3}],"b":1}');
  });

  it("verandert met het model, en niet met wat het model niet raakt", () => {
    const v = product("veranda");
    const basis = arHash("veranda", v.standaard, v.standaardStand);
    expect(basis).toMatch(/^[0-9a-f]{64}$/);
    expect(arHash("veranda", { ...v.standaard }, { ...v.standaardStand, avond: true })).toBe(basis);
    expect(arHash("veranda", { ...v.standaard, width: 410 }, v.standaardStand)).not.toBe(basis);
    expect(arHash("cube", product("cube").standaard, {})).not.toBe(basis);
  });
});

describe("AR starten", () => {
  it("de intent voor Scene Viewer: openbare https-URL, schalen aan, muur alleen voor het rolluik", async () => {
    const { sceneViewerIntent } = await import("@/ar/start");
    const glb = "https://project.supabase.co/storage/v1/object/public/ar/map/hash.glb";
    const vloer = sceneViewerIntent(glb, { plaatsing: "vloer", titel: "Veranda", terug: "https://voorbeeld.nl/k/abc#ar-niet-gelukt" });
    expect(vloer).toMatch(/^intent:\/\/arvr\.google\.com\/scene-viewer\/1\.2\?/);
    expect(vloer).toContain(`file=${encodeURIComponent(glb)}`);
    expect(vloer).toContain("mode=ar_preferred");
    expect(vloer).toContain("package=com.google.android.googlequicksearchbox");
    expect(vloer).toContain(`S.browser_fallback_url=${encodeURIComponent("https://voorbeeld.nl/k/abc#ar-niet-gelukt")}`);
    // schalen met twee vingers blijft aan, en de klant kan het product vrij neerzetten
    expect(vloer).not.toMatch(/resizable=false|enable_vertical_placement/);
    expect(sceneViewerIntent(glb, { plaatsing: "muur", titel: "Rolluik", terug: "https://voorbeeld.nl" })).toContain("enable_vertical_placement=true");
  });
});
