"use client";

import { useEffect, useState, type ReactNode } from "react";
import { PRODUCTEN } from "@/producten";
import { InfoIcon } from "@/producten/gedeeld/Icons";
import "@/producten/veranda/veranda.css";
import "@/producten/rolluik/rolluik.css";
import { gaNaarStap, inBeeld, kiesProduct, wijzigConfig, zetStand, type SessieStaat } from "@/sessie/staat";
import { ProductStappen, ProductViewer } from "./ProductBeeld";

/**
 * Het scherm van de samensteller: links het product, de stappen en de keuzes van de open stap,
 * rechts groot de 3D. Dezelfde indeling en bedieningselementen als de configuratoren van BTN, maar
 * de stappen zijn tabbladen (vrij heen en weer springen) en er is geen offertestap.
 *
 * De staat komt van buiten (`staat`, `zetStaat`): de sessiepagina stuurt hem door naar de klant, de
 * proefpagina houdt hem alleen lokaal bij.
 */
export default function Samensteller({ staat, zetStaat, onder }: {
  staat: SessieStaat;
  /** Krijgt de vorige staat en geeft de nieuwe: snelle wijzigingen overschrijven elkaar niet. */
  zetStaat: (wijzig: (vorige: SessieStaat) => SessieStaat) => void;
  /** Onder de keuzes (bijvoorbeeld het delen met de klant). */
  onder?: ReactNode;
}) {
  const { product, config, stand } = inBeeld(staat);
  // welke stap open staat is van de samensteller alleen (de klant ziet geen opties); per product onthouden
  const [stapPer, setStapPer] = useState<Record<string, string>>({});
  const stap = stapPer[product.id] ?? product.stappen[0].id;
  const [melding, setMelding] = useState<string | null>(null);

  useEffect(() => {
    if (!melding) return;
    const t = window.setTimeout(() => setMelding(null), 6000);
    return () => window.clearTimeout(t);
  }, [melding]);

  const wijzig = (patch: object, focus?: string) => {
    // de melding hoort bij de staat van nu (wat de samensteller zag toen hij koos)
    const nu = wijzigConfig(staat, patch, focus);
    if (nu.melding) setMelding(nu.melding);
    zetStaat((vorige) => wijzigConfig(vorige, patch, focus).staat);
  };

  const naarStap = (naar: string) => {
    if (naar === stap) return;
    setStapPer((s) => ({ ...s, [product.id]: naar }));
    zetStaat((vorige) => gaNaarStap(vorige, stap, naar));
  };

  return (
    <section className={`og-vc as-werk${product.klasse ? ` ${product.klasse}` : ""}`} aria-label={`${product.naam} samenstellen`}>
      <div className="og-vc__stage">
        <ProductViewer productId={product.id} config={config} stand={stand} focus={staat.focus} onStand={(patch) => zetStaat((vorige) => zetStand(vorige, patch))} />
      </div>

      <div className="og-vc__panel">
        <div className="og-vc__scroll">
          <div className="as-producten" role="group" aria-label="Product">
            {PRODUCTEN.map((p) => (
              <button key={p.id} type="button" aria-pressed={p.id === product.id} title={p.omschrijving} onClick={() => zetStaat((vorige) => kiesProduct(vorige, p.id))}>
                {p.naam}
              </button>
            ))}
          </div>

          <div className="as-stappen" role="tablist" aria-label="Stappen">
            {product.stappen.map((s, i) => (
              <button key={s.id} type="button" role="tab" aria-selected={s.id === stap} onClick={() => naarStap(s.id)}>
                {i + 1}. {typeof s.titel === "function" ? s.titel(config) : s.titel}
              </button>
            ))}
          </div>

          {melding && (
            <p className="og-vc-notice" role="status">
              <InfoIcon size={18} /> {melding}
            </p>
          )}

          <div className="og-vc__steps" role="tabpanel">
            <ProductStappen productId={product.id} stap={stap} config={config} stand={stand} wijzig={wijzig} zetStand={(patch) => zetStaat((vorige) => zetStand(vorige, patch))} />
          </div>

          <p className="as-maat">
            {product.naam} · {product.maat(config)}
          </p>
          {onder}
        </div>
      </div>
    </section>
  );
}
