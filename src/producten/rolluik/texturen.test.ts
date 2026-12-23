import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { pbr } from "@/producten/dakkapel/pbr";
import { pixels, SETS, type SetNaam } from "./texturen";

/**
 * `pixels()` (de worker) moet precies dezelfde pixels geven als `pbr()` op de hoofdthread: dan ziet de
 * 3D-weergave er hetzelfde uit, waar de textuur ook is uitgerekend. Een nep-canvas vangt wat `pbr()`
 * in zijn ImageData's zet.
 */
const opgevangen = new Map<object, Uint8ClampedArray>();
const oud = (globalThis as { document?: unknown }).document;

beforeAll(() => {
  (globalThis as { document?: unknown }).document = {
    createElement: () => {
      const canvas = {
        width: 0,
        height: 0,
        getContext: () => ({
          createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
          putImageData: (img: { data: Uint8ClampedArray }) => opgevangen.set(canvas, img.data),
        }),
      };
      return canvas;
    },
  };
});

afterAll(() => {
  (globalThis as { document?: unknown }).document = oud;
});

describe("texturen", () => {
  for (const naam of Object.keys(SETS) as SetNaam[]) {
    it(`${naam}: zelfde pixels als pbr()`, () => {
      const def = SETS[naam];
      const maps = pbr(def.size, def.meters, def.fill);
      const px = pixels(def);
      expect(px.size).toBe(def.size);
      expect(Buffer.from(px.map).equals(Buffer.from(opgevangen.get(maps.map.image as object)!))).toBe(true);
      expect(Buffer.from(px.nor).equals(Buffer.from(opgevangen.get(maps.normalMap.image as object)!))).toBe(true);
      expect(Buffer.from(px.orm).equals(Buffer.from(opgevangen.get(maps.orm.image as object)!))).toBe(true);
    });
  }
});
