"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { useArKlaarzetten } from "@/ar/klaarzetten";
import Kop from "@/onderdelen/Kop";
import QR from "@/onderdelen/QR";
import Samensteller from "@/onderdelen/Samensteller";
import { useAdres } from "@/onderdelen/venster";
import { useSamenstellerSessie } from "@/sessie/samensteller";
import { sluitSessie } from "@/sessie/sluiten";
import { inBeeld, type SessieStaat } from "@/sessie/staat";
import { samenstellerClient } from "@/supabase/browser";

export interface SessieGegevens {
  id: string;
  token: string;
  opslag: string;
  staat: SessieStaat;
  versie: number;
  arHashes: string[];
  open: boolean;
}

export default function SessieScherm({ email, sessie, basis }: { email: string; sessie: SessieGegevens; basis: string }) {
  const router = useRouter();
  const client = samenstellerClient();
  const [open, setOpen] = useState(sessie.open);
  const { staat, zetStaat, opslaan, klantKijkt } = useSamenstellerSessie(client, { id: sessie.id, staat: sessie.staat, versie: sessie.versie, open });
  const { product, config, stand } = inBeeld(staat);
  const ar = useArKlaarzetten({ client, sessieId: sessie.id, opslag: sessie.opslag, productId: product.id, config, stand, bekend: sessie.arHashes, aan: open });

  // de klantlink: pas in de browser bekend als er geen vast adres is ingesteld
  const oorsprong = useAdres((l) => l.origin, "");
  const start = basis ? basis.replace(/\/$/, "") : oorsprong;
  const link = start ? `${start}/k/${sessie.token}` : "";

  const deel = useRef<HTMLDialogElement>(null);
  const [gekopieerd, setGekopieerd] = useState(false);
  const kopieer = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setGekopieerd(true);
      window.setTimeout(() => setGekopieerd(false), 2500);
    } catch {
      // geen klembord (oude browser, geen https): de link staat er en is te selecteren
    }
  };

  const [sluiten, setSluiten] = useState<"" | "vraag" | "bezig" | "fout">("");
  const sluit = async () => {
    setSluiten("bezig");
    try {
      await sluitSessie(client, sessie);
    } catch {
      // de link is al dood als het sluiten zelf lukte; opruimen probeert het overzicht opnieuw
      setSluiten("fout");
    }
    setOpen(false);
    router.replace("/samensteller");
    router.refresh();
  };

  if (!open) {
    return (
      <>
        <Kop email={email} />
        <main className="as-vol as-vol--onderkop">
          <div className="as-vol__kaart">
            <h1>Deze sessie is gesloten</h1>
            <p>De klantlink werkt niet meer en de AR-bestanden zijn verwijderd.</p>
            <Link className="as-knop" href="/samensteller">
              Naar het overzicht
            </Link>
          </div>
        </main>
      </>
    );
  }

  return (
    <>
      <Kop
        email={email}
        rechts={
          <>
            <button type="button" className="as-knop as-knop--klein" onClick={() => deel.current?.showModal()}>
              Delen met klant
            </button>
            <button type="button" className="as-knop as-knop--klein as-knop--gevaar" onClick={() => setSluiten("vraag")}>
              Sessie sluiten
            </button>
          </>
        }
      >
        <span className={`as-status${klantKijkt ? " as-status--aan" : ""}`} data-test="klant-status">
          {klantKijkt ? "Klant kijkt mee" : "Klant kijkt nog niet mee"}
        </span>
        <span className={`as-status${opslaan === "fout" ? " as-status--fout" : opslaan === "bezig" ? " as-status--bezig" : " as-status--aan"}`} data-test="opslaan-status">
          {opslaan === "fout" ? "Geen verbinding: wordt opnieuw geprobeerd" : opslaan === "bezig" ? "Versturen…" : "Bijgewerkt"}
        </span>
        <span className={`as-status${ar.fase === "klaar" ? " as-status--aan" : ar.fase === "fout" ? " as-status--fout" : " as-status--bezig"}`} data-test="ar-status" data-hash={ar.hash}>
          {ar.fase === "klaar" ? "AR staat klaar" : ar.fase === "fout" ? "AR klaarzetten mislukt" : "AR wordt klaargezet…"}
        </span>
        {ar.fase === "fout" && (
          <button type="button" className="as-knop as-knop--klein as-knop--licht" onClick={ar.opnieuw}>
            Opnieuw proberen
          </button>
        )}
      </Kop>

      <Samensteller staat={staat} zetStaat={zetStaat} />

      <dialog ref={deel} className="as-dialoog" aria-labelledby="deel-titel">
        <h2 id="deel-titel">Delen met de klant</h2>
        <p className="as-zacht">Laat de klant de code scannen met de camera van zijn telefoon, of stuur de link. Een account is niet nodig; de klant kijkt alleen mee.</p>
        {link && <QR tekst={link} label="QR-code van de klantlink" />}
        <div className="as-link">
          <input readOnly value={link} aria-label="Klantlink" onFocus={(e) => e.currentTarget.select()} data-test="klantlink" />
          <button type="button" className="as-knop as-knop--klein" onClick={kopieer}>
            {gekopieerd ? "Gekopieerd" : "Kopieer link"}
          </button>
        </div>
        <p className={`as-status${klantKijkt ? " as-status--aan" : ""}`}>{klantKijkt ? "De klant kijkt mee" : "De klant kijkt nog niet mee"}</p>
        <form method="dialog">
          <button className="as-knop as-knop--licht">Sluiten</button>
        </form>
      </dialog>

      {sluiten !== "" && (
        <div className="as-waas" role="alertdialog" aria-modal="true" aria-labelledby="sluit-titel">
          <div className="as-dialoog as-dialoog--los">
            <h2 id="sluit-titel">Sessie sluiten?</h2>
            <p className="as-zacht">De klantlink werkt daarna niet meer en de AR-bestanden worden verwijderd. Dit kan niet ongedaan worden gemaakt.</p>
            <div className="as-knoppen">
              <button type="button" className="as-knop as-knop--licht" onClick={() => setSluiten("")} disabled={sluiten === "bezig"}>
                Annuleren
              </button>
              <button type="button" className="as-knop as-knop--gevaar" onClick={sluit} disabled={sluiten === "bezig"}>
                {sluiten === "bezig" ? "Bezig met sluiten…" : "Sessie sluiten"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
