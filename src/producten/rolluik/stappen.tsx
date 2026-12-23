"use client";

/**
 * De stappen van het rolluik: dezelfde kaarten en tegels als de configurator van Bouw Team Nederland
 * (src/rolluik/RolluikConfigurator.tsx), zonder het mandje en de aanvraag.
 */

import { Card, SizeField, Swatches, Tiles } from "@/producten/gedeeld/bouwstenen";
import type { StappenProps } from "@/producten/types";
import type { RolluikStand } from "./definitie";
import { ETAGES, GEVELS, KLEUREN, LIJST_MAX, MOTOREN, RANGES, type Raam, type RolluikMotorId } from "./options";

export default function Stappen({ stap, config: huidig, wijzig: zet }: StappenProps<Raam, RolluikStand>) {
  switch (stap) {
    case "raam":
      return (
        <>
          <Card title="Waar komt het rolluik?">
            <Tiles label="Waar komt het rolluik" options={GEVELS} value={huidig.gevel} onChange={(gevel) => zet({ gevel })} columns={2} compact />
          </Card>
          <Card title="Op welke verdieping?">
            <Tiles label="Verdieping" options={ETAGES.map((e) => ({ id: e.id, label: e.label }))} value={huidig.etage} onChange={(etage) => zet({ etage })} columns={3} compact />
          </Card>
        </>
      );
    case "kleur":
      return (
        <Card title="Kleur">
          <Swatches label="Kleur" options={KLEUREN} value={huidig.kleur} onChange={(kleur) => zet({ kleur })} />
        </Card>
      );
    case "motor":
      return (
        <Card title="Motor">
          <Tiles
            label="Motor"
            options={MOTOREN.map((m) => ({ id: m.id, label: m.label, text: m.text, badge: m.id === "solar" ? "Geen kabel nodig" : undefined }))}
            value={huidig.motor}
            onChange={(motor) => zet({ motor })}
            render={(o) => <MotorBeeld id={o.id} />}
            columns={2}
          />
        </Card>
      );
    case "maat":
      return (
        <Card title="Afmetingen" hint="De maat van het rolluik, met de kast erbij.">
          <div className="og-vc-sizes">
            <SizeField id="rl-breedte" label="Breedte" value={huidig.breedte} range={RANGES.breedte} knopStap={10} schuifStap={10} onChange={(breedte) => zet({ breedte })} />
            <SizeField id="rl-hoogte" label="Hoogte" value={huidig.hoogte} range={RANGES.hoogte} knopStap={10} schuifStap={10} onChange={(hoogte) => zet({ hoogte })} />
          </div>
          {(huidig.breedte > LIJST_MAX.breedte || huidig.hoogte > LIJST_MAX.hoogte) && (
            <p className="og-rl-let">Groter dan {LIJST_MAX.breedte} × {LIJST_MAX.hoogte} cm is speciaal maatwerk.</p>
          )}
        </Card>
      );
    default:
      return null;
  }
}

/** Kleine tekening in de tegel: de kast met een stekker, of met een zonnepaneel en de zon. */
function MotorBeeld({ id }: { id: RolluikMotorId }) {
  return (
    <svg viewBox="0 0 64 48" aria-hidden="true">
      <rect x="6" y="10" width="52" height="12" rx="2" fill="currentColor" opacity="0.9" />
      {Array.from({ length: 5 }, (_, i) => (
        <rect key={i} x="9" y={24 + i * 4.4} width="46" height="3.4" rx="1" fill="currentColor" opacity={0.55 - i * 0.07} />
      ))}
      {id === "solar" ? (
        <>
          <rect x="36" y="12" width="18" height="8" rx="1" fill="#1d2a44" stroke="#9fb3d1" strokeWidth=".6" />
          <path d="M42 12v8M48 12v8" stroke="#9fb3d1" strokeWidth=".4" />
          <circle cx="56" cy="5" r="3.4" fill="#e3a72f" />
        </>
      ) : (
        <path d="M58 16h3v9M59.5 25h3v4h-3z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      )}
    </svg>
  );
}
