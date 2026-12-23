"use client";

/**
 * De AR-bestanden klaarzetten, in de browser van de samensteller.
 *
 * Staat de samenstelling ongeveer een seconde stil, dan maakt de computer van de samensteller de GLB
 * en de USDZ en zet ze in Storage. De computer is sneller dan de telefoon, en bij de klant opent AR
 * dan direct bij de tik. De bestandsnaam is de hash (zie hash.ts): bestaat die al, dan gebeurt er niets.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { product } from "@/producten";
import { CONTENTTYPE, naarGLB, naarUSDZ } from "./exporteer";
import { arHash, arPad } from "./hash";

/** Zo lang moet de samenstelling stilstaan voor de export begint. */
export const STILSTAND_MS = 1000;

export type ArFase = "wacht" | "bezig" | "klaar" | "fout";

interface Opdracht {
  hash: string;
  productId: string;
  config: object;
  stand: object;
}

/** Bouwt, exporteert en uploadt één model. De groep wordt daarna opgeruimd. */
async function zetKlaar(client: SupabaseClient, sessieId: string, opslag: string, o: Opdracht) {
  const p = product(o.productId);
  const model = await p.ar.bouw(o.config, o.stand);
  let glb: ArrayBuffer, usdz: ArrayBuffer;
  try {
    glb = await naarGLB(model.groep);
    usdz = await naarUSDZ(model.groep, p.ar.plaatsing);
  } finally {
    model.opruimen();
  }
  const bucket = client.storage.from("ar");
  for (const [soort, data] of [["glb", glb], ["usdz", usdz]] as const) {
    // de naam is de hash van de inhoud: het bestand verandert nooit meer en mag lang in de cache
    const { error } = await bucket.upload(arPad(opslag, o.hash, soort), new Blob([data], { type: CONTENTTYPE[soort] }), { contentType: CONTENTTYPE[soort], upsert: true, cacheControl: "31536000" });
    if (error) throw error;
  }
  // pas nu weet de klant ervan: beide bestanden staan er
  const { error } = await client.rpc("sessie_ar_gereed", { p_id: sessieId, p_hash: o.hash });
  if (error) throw error;
}

export function useArKlaarzetten({ client, sessieId, opslag, productId, config, stand, bekend, aan }: {
  client: SupabaseClient;
  sessieId: string;
  opslag: string;
  productId: string;
  config: object;
  stand: object;
  /** De hashes waarvoor de bestanden er al staan (uit de database). */
  bekend: readonly string[];
  /** Uit: de sessie is gesloten. */
  aan: boolean;
}) {
  const hash = useMemo(() => arHash(productId, config, stand), [productId, config, stand]);
  const [fasen, setFasen] = useState<Record<string, ArFase>>(() => Object.fromEntries(bekend.map((h) => [h, "klaar" as const])));
  const [poging, setPoging] = useState(0);
  // de nieuwste opdracht, en of er al een export loopt (één tegelijk: de export houdt de browser even bezig)
  const nieuwste = useRef<Opdracht>({ hash, productId, config, stand });
  const bezig = useRef(false);
  const fasenRef = useRef(fasen);

  useEffect(() => {
    nieuwste.current = { hash, productId, config, stand };
    fasenRef.current = fasen;
  });

  const draai = useCallback(async () => {
    if (bezig.current) return;
    bezig.current = true;
    try {
      // steeds de nieuwste: wat tijdens een export veranderde komt daarna aan de beurt, tussenstanden niet
      for (;;) {
        const o = nieuwste.current;
        const fase = fasenRef.current[o.hash];
        if (fase === "klaar" || fase === "fout") break;
        setFasen((f) => ({ ...f, [o.hash]: "bezig" }));
        fasenRef.current = { ...fasenRef.current, [o.hash]: "bezig" };
        try {
          await zetKlaar(client, sessieId, opslag, o);
          fasenRef.current = { ...fasenRef.current, [o.hash]: "klaar" };
          setFasen((f) => ({ ...f, [o.hash]: "klaar" }));
        } catch (e) {
          console.error("AR-export mislukt", e);
          fasenRef.current = { ...fasenRef.current, [o.hash]: "fout" };
          setFasen((f) => ({ ...f, [o.hash]: "fout" }));
        }
      }
    } finally {
      bezig.current = false;
    }
  }, [client, sessieId, opslag]);

  useEffect(() => {
    if (!aan || fasenRef.current[hash] === "klaar" || fasenRef.current[hash] === "fout") return;
    const t = window.setTimeout(() => void draai(), STILSTAND_MS);
    return () => window.clearTimeout(t);
  }, [hash, aan, poging, draai]);

  /** "Opnieuw proberen" na een mislukte export. */
  const opnieuw = useCallback(() => {
    const h = nieuwste.current.hash;
    const zonder = { ...fasenRef.current };
    delete zonder[h];
    fasenRef.current = zonder;
    setFasen(zonder);
    setPoging((n) => n + 1);
  }, []);

  return { hash, fase: (fasen[hash] ?? "wacht") as ArFase, opnieuw };
}
