"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import Kop from "@/onderdelen/Kop";
import { isProductId, product, PRODUCTEN } from "@/producten";
import { ruimArOp, sluitSessie } from "@/sessie/sluiten";
import { beginStaat, leesStaat } from "@/sessie/staat";
import { samenstellerClient } from "@/supabase/browser";

export interface SessieRij {
  id: string;
  opslag: string;
  staat: unknown;
  versie: number;
  gemaakt_op: string;
  gewijzigd_op: string;
  gesloten_op: string | null;
  ar_opgeruimd_op: string | null;
}

const datum = new Intl.DateTimeFormat("nl-NL", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** Wat er in een sessie wordt samengesteld: "Veranda · 400 × 300 cm". Een sessie heeft geen naam (geen klantgegevens). */
function inhoud(ruw: unknown) {
  const s = leesStaat(ruw);
  if (!s) return "Onbekend";
  const p = product(s.product);
  return `${p.naam} · ${p.maat(s.configs[s.product])}`;
}

export default function Overzicht({ email, sessies, fout }: { email: string; sessies: SessieRij[]; fout: string | null }) {
  const router = useRouter();
  const [bezig, setBezig] = useState<string | null>(null);
  const [melding, setMelding] = useState<string | null>(fout);
  const open = sessies.filter((s) => !s.gesloten_op);
  const gesloten = sessies.filter((s) => s.gesloten_op);

  // een gesloten sessie waarvan het opruimen eerder mislukte (tabblad dicht, verbinding weg): nog eens
  const geprobeerd = useRef(false);
  useEffect(() => {
    if (geprobeerd.current) return;
    geprobeerd.current = true;
    const rest = sessies.filter((s) => s.gesloten_op && !s.ar_opgeruimd_op);
    if (!rest.length) return;
    void Promise.allSettled(rest.map((s) => ruimArOp(samenstellerClient(), s))).then(() => router.refresh());
  }, [sessies, router]);

  const nieuw = async (productId: string) => {
    setBezig("nieuw");
    setMelding(null);
    const { data, error } = await samenstellerClient().from("sessies").insert({ staat: beginStaat(isProductId(productId) ? productId : undefined) }).select("id").single();
    if (error || !data) {
      setBezig(null);
      setMelding("Een nieuwe sessie starten lukte niet. Probeer het opnieuw.");
      return;
    }
    router.push(`/samensteller/${data.id}`);
  };

  const doe = async (id: string, actie: () => Promise<unknown>, mislukt: string) => {
    setBezig(id);
    setMelding(null);
    try {
      await actie();
    } catch {
      setMelding(mislukt);
    }
    setBezig(null);
    router.refresh();
  };

  return (
    <>
      <Kop email={email} />
      <main className="as-pagina">
        <section className="as-blok">
          <h1>Nieuwe sessie</h1>
          <p className="as-zacht">Kies het product om mee te beginnen. Tijdens de sessie kun je altijd van product wisselen.</p>
          <div className="as-start">
            {PRODUCTEN.map((p) => (
              <button key={p.id} type="button" className="as-start__knop" disabled={bezig === "nieuw"} onClick={() => nieuw(p.id)}>
                <strong>{p.naam}</strong>
                <span>{p.omschrijving}</span>
              </button>
            ))}
          </div>
          {melding && (
            <p className="as-melding as-melding--fout" role="alert">
              {melding}
            </p>
          )}
        </section>

        <section className="as-blok">
          <h2>Open sessies</h2>
          {open.length === 0 ? (
            <p className="as-zacht">Er zijn geen open sessies.</p>
          ) : (
            <ul className="as-lijst">
              {open.map((s) => (
                <li key={s.id}>
                  <Link href={`/samensteller/${s.id}`} className="as-lijst__hoofd">
                    <strong>{inhoud(s.staat)}</strong>
                    <span>Gestart {datum.format(new Date(s.gemaakt_op))} · laatst gewijzigd {datum.format(new Date(s.gewijzigd_op))}</span>
                  </Link>
                  <Link href={`/samensteller/${s.id}`} className="as-knop as-knop--klein">
                    Openen
                  </Link>
                  <button type="button" className="as-knop as-knop--klein as-knop--gevaar" disabled={bezig === s.id} onClick={() => doe(s.id, () => sluitSessie(samenstellerClient(), s), "Sluiten lukte niet helemaal. Probeer het opnieuw.")}>
                    {bezig === s.id ? "Bezig…" : "Sluiten"}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {gesloten.length > 0 && (
          <section className="as-blok">
            <h2>Gesloten sessies</h2>
            <p className="as-zacht">De klantlink van een gesloten sessie werkt niet meer en de AR-bestanden zijn verwijderd.</p>
            <ul className="as-lijst">
              {gesloten.map((s) => (
                <li key={s.id}>
                  <span className="as-lijst__hoofd">
                    <strong>{inhoud(s.staat)}</strong>
                    <span>
                      Gesloten {datum.format(new Date(s.gesloten_op!))}
                      {!s.ar_opgeruimd_op && " · AR-bestanden worden nog opgeruimd"}
                    </span>
                  </span>
                  <button
                    type="button"
                    className="as-knop as-knop--klein as-knop--licht"
                    disabled={bezig === s.id}
                    onClick={() =>
                      doe(
                        s.id,
                        async () => {
                          const client = samenstellerClient();
                          if (!s.ar_opgeruimd_op) await ruimArOp(client, s);
                          const { error } = await client.rpc("sessie_verwijderen", { p_id: s.id });
                          if (error) throw error;
                        },
                        "Verwijderen lukte niet. Probeer het opnieuw.",
                      )
                    }
                  >
                    Verwijderen
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </>
  );
}
