"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState } from "react";
import type { SessieStaat } from "./staat";
import { maakZender, type ZendStatus, type Zender } from "./zender";

/** Hoe vers het levensteken van de klant moet zijn om "kijkt mee" te tonen (hij meldt zich elke 10 s). */
const MEEKIJKEN_S = 25;

/**
 * De sessie aan de kant van de samensteller. Het beeld reageert direct (de staat staat lokaal); het
 * versturen gaat met een rem (zie zender.ts) naar de database, die het doorzet naar de klant.
 */
export function useSamenstellerSessie(client: SupabaseClient, begin: { id: string; staat: SessieStaat; versie: number; open: boolean }) {
  const [staat, setStaat] = useState(begin.staat);
  const [opslaan, setOpslaan] = useState<ZendStatus>("rust");
  const [klantKijkt, setKlantKijkt] = useState(false);
  const versie = useRef(begin.versie);
  const huidig = useRef(begin.staat);
  const zender = useRef<Zender<{ staat: SessieStaat; versie: number }> | null>(null);

  useEffect(() => {
    if (!begin.open) return;
    const z = maakZender<{ staat: SessieStaat; versie: number }>(
      async (w) => {
        const { data, error } = await client.rpc("sessie_bijwerken", { p_id: begin.id, p_staat: w.staat, p_versie: w.versie });
        if (error) throw error;
        // een ander tabblad was verder: daarboven verder tellen, zodat de volgende keuze hier weer telt
        if (typeof data === "number" && data > versie.current) versie.current = data;
      },
      { bijStatus: setOpslaan },
    );
    zender.current = z;
    return () => {
      z.stop();
      zender.current = null;
    };
  }, [client, begin.id, begin.open]);

  const zetStaat = useCallback((wijzig: (vorige: SessieStaat) => SessieStaat) => {
    const nieuw = wijzig(huidig.current);
    if (nieuw === huidig.current) return;
    huidig.current = nieuw;
    versie.current += 1;
    setStaat(nieuw);
    zender.current?.zet({ staat: nieuw, versie: versie.current });
  }, []);

  // kijkt de klant mee? De database meet de tijd sinds zijn laatste levensteken.
  useEffect(() => {
    if (!begin.open) return;
    let weg = false;
    const kijk = async () => {
      const { data, error } = await client.rpc("sessie_klant_gezien", { p_id: begin.id });
      if (!weg && !error) setKlantKijkt(typeof data === "number" && data < MEEKIJKEN_S);
    };
    void kijk();
    const t = window.setInterval(kijk, 4000);
    return () => {
      weg = true;
      window.clearInterval(t);
    };
  }, [client, begin.id, begin.open]);

  return { staat, zetStaat, opslaan, klantKijkt };
}
