import { maakSchoon, type SchoonModel } from "@/ar/schoon";
import { ArVerandaKit } from "@/producten/veranda/arkit";
import { disposeGroup, metRechteRanden } from "@/producten/veranda/model";
import { buildLamellendak } from "./model";
import type { LamellendakConfig } from "./options";

/**
 * Het lamellendak voor AR: alleen `buildLamellendak`, met de lamellen in de gekozen stand. Vrijstaand
 * staat het in de viewer 3,5 m van de gevel; het nulpunt komt hier midden onder het product.
 */
export async function bouwVoorAR(config: LamellendakConfig): Promise<SchoonModel> {
  const kit = new ArVerandaKit();
  // rechte randen: de afronding van 4 mm zie je in AR niet, en het bestand blijft klein
  const gebouwd = metRechteRanden(() => buildLamellendak(config, kit));
  try {
    return maakSchoon(gebouwd.group, { naam: "lamellendak", plaatsing: "vloer" });
  } finally {
    disposeGroup(gebouwd.group);
    kit.dispose();
  }
}
