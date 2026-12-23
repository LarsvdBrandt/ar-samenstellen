import { maakSchoon, type SchoonModel } from "@/ar/schoon";
import { ArVerandaKit } from "./arkit";
import type { VerandaStand } from "./definitie";
import { buildVeranda, disposeGroup, metRechteRanden } from "./model";
import type { VerandaConfig } from "./options";

/**
 * De veranda voor AR: alleen `buildVeranda` (geen huis, terras, meubels, lucht of maatlijnen), met de
 * screens in de stand die de klant ziet. Een vrijstaande veranda staat in de viewer 2,5 m de tuin
 * in; het nulpunt komt hier gewoon midden onder het product.
 */
export async function bouwVoorAR(config: VerandaConfig, stand: VerandaStand): Promise<SchoonModel> {
  const kit = new ArVerandaKit();
  // rechte randen: de afronding van 4 mm zie je in AR niet, en het bestand blijft klein
  const gebouwd = metRechteRanden(() => buildVeranda(config, kit));
  // screens: 1 = omlaag, 0 = opgerold in de cassette
  for (const scherm of gebouwd.screens ?? []) scherm.set(stand.schermenOp ? 0 : 1);
  try {
    return maakSchoon(gebouwd.group, { naam: "veranda", plaatsing: "vloer" });
  } finally {
    disposeGroup(gebouwd.group);
    kit.dispose();
  }
}
