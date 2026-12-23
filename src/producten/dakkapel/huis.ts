/* Uit DakkapelViewer.tsx gehaald, zodat ook de AR-export (zonder de viewer) dezelfde dakhelling gebruikt. */

import { dakGraden, type DakkapelConfig } from "./options";

/**
 * Helling van het huis in beeld: die van het dak van de klant (gemeten of gekozen), anders 45°.
 * Begrensd: onder 27° past de hoogste dakkapel (1,75 m, uitvergroot getekend) niet meer onder de
 * nok, boven 60° wordt het huis een toren.
 */
export const HUIS_HELLING = { min: 27, max: 60, anders: 45 };
export const huisGraden = (cfg: DakkapelConfig) =>
  Math.min(HUIS_HELLING.max, Math.max(HUIS_HELLING.min, Math.round(dakGraden(cfg) ?? HUIS_HELLING.anders)));
