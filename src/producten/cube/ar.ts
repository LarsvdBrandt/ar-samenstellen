import { maakSchoon, type SchoonModel } from "@/ar/schoon";
import { ArVerandaKit } from "@/producten/veranda/arkit";
import { disposeGroup, metRechteRanden } from "@/producten/veranda/model";
import { buildCube } from "./model";
import type { CubeConfig } from "./options";

/** De Cube voor AR: alleen `buildCube`, met de AR-materialen. */
export async function bouwVoorAR(config: CubeConfig): Promise<SchoonModel> {
  const kit = new ArVerandaKit();
  // rechte randen: de afronding van 4 mm zie je in AR niet, en het bestand blijft klein
  const gebouwd = metRechteRanden(() => buildCube(config, kit));
  try {
    return maakSchoon(gebouwd.group, { naam: "cube", plaatsing: "vloer" });
  } finally {
    disposeGroup(gebouwd.group);
    kit.dispose();
  }
}
