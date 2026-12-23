"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useReducer } from "react";
import { leesStaat, type SessieStaat } from "./staat";

/** Zo vaak meldt de klant dat hij er is; hetzelfde verzoek vertelt hem of hij nog bij is. */
const LEVENSTEKEN_MS = 10_000;

export type KlantFase =
  /** De eerste staat wordt opgehaald. */
  | "laden"
  | "open"
  /** De samensteller heeft de sessie gesloten, of de link bestaat niet (voor de klant hetzelfde). */
  | "gesloten"
  /** De eerste keer ophalen lukte niet (geen verbinding). */
  | "fout";

export interface KlantSessie {
  fase: KlantFase;
  staat: SessieStaat | null;
  versie: number;
  /** De map met AR-bestanden, en de hashes waarvoor ze klaarstaan. */
  opslag: string;
  arHashes: string[];
  /** Is de live verbinding er? Zo niet, dan toont de pagina dat en haalt hij de staat op zodra het weer kan. */
  verbonden: boolean;
}

type Actie =
  | { soort: "staat"; staat: unknown; versie: number; opslag?: string; arHashes?: string[] }
  | { soort: "ar"; arHashes: string[] }
  | { soort: "gesloten" }
  | { soort: "fout" }
  | { soort: "verbonden"; aan: boolean };

function verwerk(s: KlantSessie, a: Actie): KlantSessie {
  switch (a.soort) {
    case "staat": {
      // oudere versies negeren: een bericht dat onderweg is ingehaald, of een trage ophaalactie
      if (s.fase === "gesloten" || (s.staat && a.versie <= s.versie)) return a.arHashes && s.fase !== "gesloten" ? { ...s, arHashes: a.arHashes } : s;
      const staat = leesStaat(a.staat);
      if (!staat) return s;
      return { ...s, fase: "open", staat, versie: a.versie, opslag: a.opslag ?? s.opslag, arHashes: a.arHashes ?? s.arHashes };
    }
    case "ar":
      return s.fase === "gesloten" ? s : { ...s, arHashes: a.arHashes };
    case "gesloten":
      return { ...s, fase: "gesloten", staat: null, arHashes: [], verbonden: false };
    case "fout":
      return s.fase === "laden" ? { ...s, fase: "fout" } : s;
    case "verbonden":
      return s.verbonden === a.aan ? s : { ...s, verbonden: a.aan };
  }
}

const BEGIN: KlantSessie = { fase: "laden", staat: null, versie: 0, opslag: "", arHashes: [], verbonden: false };

/**
 * De sessie aan de kant van de klant: alleen lezen.
 *
 *   - bij het openen haalt hij de actuele staat op (ook als de samensteller al een tijd bezig is);
 *   - daarna komen wijzigingen binnen over het besloten Realtime-kanaal van de sessie;
 *   - valt de verbinding weg (telefoon op slot, tunnel, wifi), dan haalt hij de staat opnieuw op zodra
 *     het kanaal terug is, de pagina weer zichtbaar wordt of het toestel weer online komt. Het
 *     levensteken (elke 10 s) is het vangnet: dat vertelt ook zonder Realtime of hij achterloopt.
 */
export function useKlantSessie(client: SupabaseClient, token: string): KlantSessie {
  const [sessie, doe] = useReducer(verwerk, BEGIN);

  useEffect(() => {
    let weg = false;
    let gesloten = false;

    const ophalen = async () => {
      const { data, error } = await client.rpc("klant_sessie", { p_token: token });
      if (weg) return;
      if (error) return doe({ soort: "fout" });
      const rij = (data as { staat: unknown; versie: number; opslag: string; ar_hashes: string[] }[] | null)?.[0];
      if (!rij) {
        gesloten = true;
        return doe({ soort: "gesloten" });
      }
      doe({ soort: "staat", staat: rij.staat, versie: rij.versie, opslag: rij.opslag, arHashes: rij.ar_hashes });
    };

    const kanaal = client.channel(`klant:${token}`, { config: { private: true } });
    kanaal
      .on("broadcast", { event: "staat" }, (m) => {
        const p = m.payload as { staat?: unknown; versie?: unknown };
        if (typeof p.versie === "number") doe({ soort: "staat", staat: p.staat, versie: p.versie });
      })
      .on("broadcast", { event: "ar" }, (m) => {
        const h = (m.payload as { ar_hashes?: unknown }).ar_hashes;
        if (Array.isArray(h)) doe({ soort: "ar", arHashes: h.filter((x): x is string => typeof x === "string") });
      })
      .on("broadcast", { event: "gesloten" }, () => {
        gesloten = true;
        doe({ soort: "gesloten" });
      })
      .subscribe((status) => {
        if (weg) return;
        doe({ soort: "verbonden", aan: status === "SUBSCRIBED" });
        // (opnieuw) verbonden: wat we misten halen we op
        if (status === "SUBSCRIBED") void ophalen();
      });

    void ophalen();

    // levensteken: laat de samensteller zien dat de klant meekijkt, en merkt of we achterlopen of gesloten zijn
    let versieHier = 0;
    const levensteken = async () => {
      if (gesloten || document.visibilityState !== "visible") return;
      const { data, error } = await client.rpc("klant_aanwezig", { p_token: token });
      if (weg || error) return;
      if (data === null) return void ophalen(); // gesloten: ophalen bevestigt het
      if (typeof data === "number" && data > versieHier) {
        versieHier = data;
        void ophalen();
      }
    };
    void levensteken();
    const timer = window.setInterval(levensteken, LEVENSTEKEN_MS);
    const terug = () => {
      if (document.visibilityState !== "visible" || gesloten) return;
      // de telefoon was op slot of het netwerk was weg: niet wachten tot de verbinding het zelf merkt
      if (!client.realtime.isConnected()) client.realtime.connect();
      void ophalen();
      void levensteken();
    };
    document.addEventListener("visibilitychange", terug);
    window.addEventListener("online", terug);
    window.addEventListener("pageshow", terug);

    return () => {
      weg = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", terug);
      window.removeEventListener("online", terug);
      window.removeEventListener("pageshow", terug);
      void client.removeChannel(kanaal);
    };
  }, [client, token]);

  return sessie;
}
