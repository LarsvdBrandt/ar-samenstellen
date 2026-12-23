import { describe, expect, it } from "vitest";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { rondeDoos } from "./rondeDoos";

describe("rondeDoos", () => {
  it("geeft bit-gelijke posities, normalen en UV's als RoundedBoxGeometry", () => {
    const maten: [number, number, number, number][] = [
      [1, 1, 1, 0.1],
      [3.52, 0.068, 0.12, 0.003],
      [0.05, 1.6, 0.02, 0.003],
      [0.0021, 0.4, 0.9, 0.003], // straal wordt begrensd door de kleinste zijde
      [5.99, 0.21, 0.018, 0.0012],
    ];
    for (const [w, h, d, r] of maten) {
      const a = new RoundedBoxGeometry(w, h, d, 2, r);
      const b = rondeDoos(w, h, d, 2, r);
      for (const naam of ["position", "normal", "uv"] as const) {
        expect(Array.from(b.attributes[naam].array)).toEqual(Array.from(a.attributes[naam].array));
      }
      expect(b.index).toBeNull();
      expect(b.groups).toEqual(a.groups);
    }
  });
});
