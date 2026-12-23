"use client";

import { useSyncExternalStore } from "react";

const bijHash = (klaar: () => void) => {
  window.addEventListener("hashchange", klaar);
  return () => window.removeEventListener("hashchange", klaar);
};

/**
 * Iets uit het adres van het venster (de server kent dat niet; daar geldt `opServer`). Zo hoeft een
 * component er geen effect met setState voor te hebben.
 */
export function useAdres<T extends string | boolean>(lees: (l: Location) => T, opServer: T): T {
  return useSyncExternalStore(bijHash, () => lees(window.location), () => opServer);
}
