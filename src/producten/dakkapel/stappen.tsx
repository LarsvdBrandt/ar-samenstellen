"use client";

/**
 * De stappen van de dakkapel: dezelfde kaarten, tegels en kleurstalen als de configurator van Bouw
 * Team Nederland (src/dakkapel/DakkapelConfigurator.tsx), zonder offertestap, adres en tracking. Het
 * dak kiest de samensteller zelf (de drie daken en "Weet ik niet").
 */

import { Card, SizeField, Swatches, Tiles } from "@/producten/gedeeld/bouwstenen";
import { CheckIcon } from "@/producten/gedeeld/Icons";
import type { StappenProps } from "@/producten/types";
import type { DakkapelStand } from "./definitie";
import { BOEIDELEN, COLORS, DAKEN, MATERIALS, RANGES, TRIM_COLORS, TRIMS, TYPES, ZONWERINGEN, type DakkapelConfig, type RalId } from "./options";

/** Typen en de schuif per centimeter; −/+ springt naar de volgende standaardmaat. */
const PER_CM = { width: { ...RANGES.width, step: 10 }, height: { ...RANGES.height, step: 10 } };
const kleuren = COLORS.map(({ id, label, hex }) => ({ id, label, hex }));

/** Huisje van opzij met de dakhelling, voor de tegels. */
function DakIcon({ graden }: { graden: number }) {
  const t = Math.tan((graden * Math.PI) / 180), nok = 30 - t * 24, a = Math.atan(t), r = 10;
  const top = Math.min(nok, 4) - 3;
  return (
    <svg viewBox={`0 ${top} 64 ${50 - top}`} aria-hidden="true">
      <rect x="12" y="30" width="40" height="18" fill="#efe9dd" stroke="#c9c3b6" />
      <path d={`M8 30 L32 ${nok} L56 30 Z`} fill="#5b6670" stroke="#3d464e" strokeWidth="1.5" strokeLinejoin="round" />
      <path d={`M${8 + r} 30 A ${r} ${r} 0 0 0 ${8 + r * Math.cos(a)} ${30 - r * Math.sin(a)}`} fill="none" stroke="#c9a24a" strokeWidth="2" />
    </svg>
  );
}

export default function Stappen({ stap, config, wijzig: update }: StappenProps<DakkapelConfig, DakkapelStand>) {
  switch (stap) {
    case "type":
      return (
        <>
          <Card title="Type dakkapel">
            <Tiles label="Type dakkapel" options={TYPES} value={config.type} onChange={(type) => update({ type })} columns={2} />
          </Card>
          {config.type === "traditioneel" ? (
            <Card title="Materiaal">
              <Tiles label="Materiaal" options={MATERIALS} value={config.material} onChange={(material) => update({ material })} columns={2} />
            </Card>
          ) : (
            <Card title="Materiaal boeideel">
              <Tiles label="Materiaal boeideel" options={BOEIDELEN} value={config.boeideel} onChange={(boeideel) => update({ boeideel })} />
            </Card>
          )}
        </>
      );
    case "kleuren":
      return (
        <>
          <Card title="Kleur dakkapel">
            {/* het kozijn gaat mee met de dakkapel; daarna kan het kozijn nog los gekozen worden */}
            <Swatches<RalId> label="Kleur dakkapel" options={kleuren} value={config.color} onChange={(color) => update({ color, frame: color })} />
          </Card>
          <Card title="Kleur kozijn">
            <Swatches<RalId> label="Kleur kozijn" options={kleuren} value={config.frame} onChange={(frame) => update({ frame })} />
          </Card>
        </>
      );
    case "afwerking":
      return (
        <>
          <Card title="Daktrim">
            <Tiles label="Materiaal daktrim" options={TRIMS} value={config.trim} onChange={(trim) => update({ trim })} columns={2} />
            <h4 className="og-vc-sub">Kleur daktrim</h4>
            <Swatches label="Kleur daktrim" options={TRIM_COLORS.map(({ id, label, hex }) => ({ id, label, hex }))} value={config.trimColor} onChange={(trimColor) => update({ trimColor })} />
          </Card>
          <Card title="Zonwering">
            <Tiles label="Zonwering" options={ZONWERINGEN} value={config.zonwering} onChange={(zonwering) => update({ zonwering })} />
          </Card>
        </>
      );
    case "afmetingen": {
      const onbekend = config.dak === "onbekend";
      return (
        <>
          <Card title="Welk dak lijkt er het meest op?">
            <Tiles
              label="Welk dak lijkt er het meest op?"
              options={DAKEN}
              value={onbekend ? null : config.dak}
              onChange={(dak) => update({ dak })}
              render={(o) => <DakIcon graden={DAKEN.find((d) => d.id === o.id)!.graden} />}
            />
            <button type="button" className={`og-dk-weetniet${onbekend ? " is-selected" : ""}`} aria-pressed={onbekend} onClick={() => update({ dak: "onbekend" })}>
              <span className="og-dk-weetniet__icon">{onbekend ? <CheckIcon size={15} /> : "?"}</span>
              <strong>Weet ik niet</strong>
            </button>
          </Card>
          <Card title="Hoe groot wordt de dakkapel?">
            <div className="og-vc-sizes">
              <SizeField id="dk-width" label="Breedte" value={config.width} range={PER_CM.width} knopStap={RANGES.width.step} schuifStap={50} unit="mm" onChange={(width) => update({ width })} />
              <SizeField id="dk-height" label="Hoogte" value={config.height} range={PER_CM.height} knopStap={RANGES.height.step} schuifStap={50} unit="mm" onChange={(height) => update({ height })} />
            </div>
          </Card>
        </>
      );
    }
    default:
      return null;
  }
}
