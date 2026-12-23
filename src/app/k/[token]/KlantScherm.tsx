"use client";

import { useMemo, useRef, useState } from "react";
import { arHash, arPad } from "@/ar/hash";
import { AR_UITLEG, arSteun, startAR, type ArSteun } from "@/ar/start";
import { ProductViewer } from "@/onderdelen/ProductBeeld";
import QR from "@/onderdelen/QR";
import { useAdres } from "@/onderdelen/venster";
import "@/producten/veranda/veranda.css";
import "@/producten/rolluik/rolluik.css";
import { useKlantSessie } from "@/sessie/klant";
import { inBeeld } from "@/sessie/staat";
import { klantClient } from "@/supabase/browser";
import { SUPABASE_URL } from "@/supabase/omgeving";
import { Logo } from "@/thema";
import "./klant.css";

const openbaar = (pad: string) => `${SUPABASE_URL}/storage/v1/object/public/ar/${pad}`;

/**
 * Het scherm van de klant: alleen de 3D-weergave van wat er nu wordt samengesteld, met onderin de
 * AR-knop. Geen opties, geen formulier, geen prijzen. Draaien en zoomen mag; iets veranderen kan niet.
 */
export default function KlantScherm({ token, naam }: { token: string; naam: string }) {
  const sessie = useKlantSessie(klantClient(), token);
  const [steun] = useState<ArSteun>(arSteun);
  const code = useRef<HTMLDialogElement>(null);
  const adres = useAdres((l) => l.href.split("#")[0], "");
  // Android kon Scene Viewer niet openen en stuurde ons terug (zie startAR)
  const mislukt = useAdres((l) => l.hash === "#ar-niet-gelukt", false);

  const beeld = sessie.staat ? inBeeld(sessie.staat) : null;
  // de hash van wat er nu in beeld is: alleen als precies dat bestand klaarstaat is de knop actief
  const hash = useMemo(() => (beeld ? arHash(beeld.product.id, beeld.config, beeld.stand) : ""), [beeld]);
  const arKlaar = hash !== "" && sessie.arHashes.includes(hash);

  if (sessie.fase === "laden") {
    return (
      <main className="as-vol">
        <div className="as-vol__kaart">
          <div className="as-draai" aria-hidden="true" />
          <h1>De sessie wordt geopend…</h1>
        </div>
      </main>
    );
  }
  if (sessie.fase === "gesloten") {
    return (
      <main className="as-vol">
        <div className="as-vol__kaart">
          <Logo size={40} />
          <h1>Deze sessie is gesloten</h1>
          <p>De link werkt niet meer. Vraag uw adviseur om een nieuwe link als u opnieuw wilt meekijken.</p>
        </div>
      </main>
    );
  }
  if (sessie.fase === "fout" || !beeld) {
    return (
      <main className="as-vol">
        <div className="as-vol__kaart">
          <Logo size={40} />
          <h1>Geen verbinding</h1>
          <p>De sessie kon niet worden geopend. Controleer de internetverbinding.</p>
          <button type="button" className="as-knop" onClick={() => window.location.reload()}>
            Opnieuw proberen
          </button>
        </div>
      </main>
    );
  }

  const toonAR = () => {
    if (steun === "computer") return code.current?.showModal();
    if ((steun !== "ios" && steun !== "android") || !arKlaar) return;
    startAR(steun, { glb: openbaar(arPad(sessie.opslag, hash, "glb")), usdz: openbaar(arPad(sessie.opslag, hash, "usdz")) }, { plaatsing: beeld.product.ar.plaatsing, titel: beeld.product.naam });
  };
  const kanAR = steun === "ios" || steun === "android";

  return (
    <main className="as-klant">
      <div className={`og-vc as-klant__beeld${beeld.product.klasse ? ` ${beeld.product.klasse}` : ""}`}>
        <ProductViewer productId={beeld.product.id} config={beeld.config} stand={beeld.stand} focus={sessie.staat!.focus} alleenKijken />
      </div>

      <header className="as-klant__kop">
        <span className="as-klant__merk">
          <Logo size={22} /> {naam}
        </span>
        <span className={`as-status${sessie.verbonden ? " as-status--aan" : " as-status--bezig"}`} data-test="verbinding">
          {sessie.verbonden ? "Live" : "Verbinden…"}
        </span>
      </header>

      {!sessie.verbonden && (
        <p className="as-klant__band" role="status">
          De verbinding is verbroken. Het beeld wordt bijgewerkt zodra de verbinding terug is.
        </p>
      )}

      <footer className="as-klant__onder">
        <p className="as-klant__wat" data-test="wat">
          <strong>{beeld.product.naam}</strong> · {beeld.product.maat(beeld.config)}
        </p>
        {steun === "geen" ? (
          <p className="as-klant__uitleg">{AR_UITLEG.geen}</p>
        ) : (
          <button type="button" className="as-knop as-klant__ar" onClick={toonAR} disabled={kanAR && !arKlaar} data-test="ar-knop" data-klaar={arKlaar ? "ja" : "nee"} data-hash={hash}>
            {kanAR && !arKlaar ? (
              <>
                <span className="as-draai as-draai--klein" aria-hidden="true" /> AR wordt klaargezet…
              </>
            ) : (
              <>
                <ArIcoon /> In AR tonen
              </>
            )}
          </button>
        )}
        {mislukt && (
          <p className="as-klant__uitleg" role="alert">
            AR openen lukte niet op dit toestel. Het werkt in Chrome op een Android-telefoon met Google Play-services voor AR.
          </p>
        )}
      </footer>

      <dialog ref={code} className="as-dialoog" aria-labelledby="code-titel">
        <h2 id="code-titel">In AR bekijken</h2>
        <p className="as-zacht">{AR_UITLEG.computer}</p>
        {adres && <QR tekst={adres} label="QR-code om deze sessie op een telefoon te openen" />}
        <form method="dialog">
          <button className="as-knop as-knop--licht">Sluiten</button>
        </form>
      </dialog>
    </main>
  );
}

function ArIcoon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3 20 7.5v9L12 21l-8-4.5v-9L12 3Z" />
      <path d="M4.3 7.7 12 12l7.7-4.3M12 12v8.8" />
    </svg>
  );
}
