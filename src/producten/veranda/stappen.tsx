"use client";

/**
 * De stappen van de veranda: dezelfde kaarten, tegels en kleurstalen als de configurator van Bouw Team
 * Nederland (src/veranda/VerandaConfigurator.tsx; de stapfuncties zijn ongewijzigd overgenomen). De
 * offertestap, het formulier en de tracking zijn weggelaten.
 */

import { Card, CheckTiles, SizeField, Tiles } from "@/producten/gedeeld/bouwstenen";
import type { StappenProps } from "@/producten/types";
import type { VerandaStand } from "./definitie";
import { BackIcon, FrontIcon, GutterIcon, LightingIcon, PlacementIcon, RoofSwatch, ScreenIcon, SideIcon, SpieIcon, SunshadeIcon } from "./icons";
import {
  BACKS,
  COLORS,
  FRONTS,
  GUTTERS,
  LIGHTING,
  PLACEMENTS,
  RANGES,
  ROOFS,
  SCREEN_COLORS,
  SCREENS,
  SIDES,
  SLIDING_GLASS,
  SPIES,
  SUNSHADES,
  screenAvailable,
  sideAvailable,
  spieAvailable,
  type ScreenId,
  type SideId,
  type VerandaConfig,
} from "./options";

type StepProps = { config: VerandaConfig; update: (patch: Partial<VerandaConfig>, at?: string) => void };

export default function Stappen({ stap, config, wijzig }: StappenProps<VerandaConfig, VerandaStand>) {
  const p: StepProps = { config, update: wijzig };
  switch (stap) {
    case "dak":
      return <StepColorRoof {...p} />;
    case "zijkanten":
      return <StepSides {...p} />;
    case "voorkant":
      return <StepFront {...p} />;
    case "afmetingen":
      return <StepDimensions {...p} />;
    case "comfort":
      return <StepComfort {...p} />;
    default:
      return null;
  }
}

/** Clear or tinted glass, for all glazen schuifwanden together (shown under each one). */
function GlassChoice({ value, onChange }: { value: VerandaConfig["slidingGlass"]; onChange: (v: VerandaConfig["slidingGlass"]) => void }) {
  return (
    <>
      <h4 className="og-vc-sub">Glas <span>geldt voor alle glazen schuifwanden</span></h4>
      <div className="og-dk-kleuren" role="radiogroup" aria-label="Glas schuifwanden">
        {SLIDING_GLASS.map((g) => (
          <button key={g.id} type="button" role="radio" aria-checked={value === g.id} className={`og-dk-kleur${value === g.id ? " is-selected" : ""}`} onClick={() => onChange(g.id)}>
            <span className="og-dk-kleur__chip" style={{ background: g.hex }} />
            <span className="og-dk-kleur__label">{g.label}</span>
          </button>
        ))}
      </div>
    </>
  );
}

function StepDimensions({ config, update }: StepProps) {
  return (
    <>
      <Card title="Hoe groot wordt de veranda?" hint="Breedte langs de gevel, diepte vanaf de gevel (of de achterste staanders) tot en met de goot.">
        <div className="og-vc-sizes">
          <SizeField id="vc-width" label="Breedte" value={config.width} range={RANGES.width} onChange={(width) => update({ width })} />
          <SizeField id="vc-depth" label="Diepte" value={config.depth} range={RANGES.depth} onChange={(depth) => update({ depth })} />
        </div>
      </Card>
    </>
  );
}

function StepColorRoof({ config, update }: StepProps) {
  return (
    <>
      {/* zelfde kleurstalen als de dakkapel: rond, alleen de naam; de gekozen kleur krijgt een ring */}
      <Card title="Kleur van het aluminium">
        <div className="og-dk-kleuren" role="radiogroup" aria-label="Kleur">
          {COLORS.map((c) => (
            <button key={c.id} type="button" role="radio" aria-checked={config.color === c.id} className={`og-dk-kleur${config.color === c.id ? " is-selected" : ""}`} onClick={() => update({ color: c.id })}>
              <span className="og-dk-kleur__chip" style={{ background: c.hex }} />
              <span className="og-dk-kleur__label">{c.label}</span>
            </button>
          ))}
        </div>
      </Card>
      <Card title="Dakbedekking">
        <Tiles label="Dakbedekking" options={ROOFS} value={config.roof} onChange={(roof) => update({ roof })} render={(o) => <RoofSwatch id={o.id} />} columns={2} />
      </Card>
      <Card title="Goot">
        <Tiles label="Goot" options={GUTTERS} value={config.gutter} onChange={(gutter) => update({ gutter })} render={(o) => <GutterIcon id={o.id} />} />
      </Card>
      {/* last card of the first step: the sides and the back (free-standing only) depend on it */}
      <Card title="Waar komt de veranda?">
        <Tiles label="Plaatsing" options={PLACEMENTS} value={config.placement} onChange={(placement) => update({ placement })} render={(o) => <PlacementIcon id={o.id} />} columns={2} />
      </Card>
    </>
  );
}

function SideCard({ title, side, spie, onSide, onSpie, color, glass, onGlass }: {
  title: string;
  glass: VerandaConfig["slidingGlass"];
  onGlass: (g: VerandaConfig["slidingGlass"]) => void;
  side: SideId;
  spie: VerandaConfig["leftSpie"];
  onSide: (s: SideId) => void;
  onSpie: (s: VerandaConfig["leftSpie"]) => void;
  color: VerandaConfig["color"];
}) {
  return (
    <Card title={title}>
      <h4 className="og-vc-sub">Zijwand</h4>
      <Tiles
        label={`${title}: zijwand`}
        options={SIDES}
        value={side}
        onChange={onSide}
        render={(o) => <SideIcon id={o.id} />}
        disabled={(o) => (!sideAvailable(o.id, color) ? "Niet leverbaar in Crème" : false)}
      />
      {side === "glazen-schuifwanden" && <GlassChoice value={glass} onChange={onGlass} />}
      <h4 className="og-vc-sub">Spie <span>de driehoek tussen zijwand en dak</span></h4>
      <Tiles
        label={`${title}: spie`}
        options={SPIES}
        value={spie}
        onChange={onSpie}
        render={(o) => <SpieIcon id={o.id} side={side} />}
        disabled={(o) => (!spieAvailable(o.id, side) ? "Alleen zonder zijwand" : false)}
        compact
      />
    </Card>
  );
}

function StepSides({ config, update }: StepProps) {
  return (
    <>
      <p className="og-vc-lead">Links en rechts gezien vanuit de tuin, kijkend naar het huis (zoals in de 3D-weergave).</p>
      <SideCard title="Linkerzijde" side={config.leftSide} spie={config.leftSpie} color={config.color} onSide={(leftSide) => update({ leftSide })} onSpie={(leftSpie) => update({ leftSpie })} glass={config.slidingGlass} onGlass={(slidingGlass) => update({ slidingGlass }, "links")} />
      <SideCard title="Rechterzijde" side={config.rightSide} spie={config.rightSpie} color={config.color} onSide={(rightSide) => update({ rightSide })} onSpie={(rightSpie) => update({ rightSpie })} glass={config.slidingGlass} onGlass={(slidingGlass) => update({ slidingGlass }, "rechts")} />
    </>
  );
}

/** Front, and for a free-standing veranda the back too (same page, as in the Reuzenpanda form). */
function StepFront({ config, update }: StepProps) {
  return (
    <>
      <Card title="Voorkant">
        <Tiles label="Voorkant" options={FRONTS} value={config.front} onChange={(front) => update({ front })} render={(o) => <FrontIcon id={o.id} />} />
        {config.front === "glazen-schuifwanden" && <GlassChoice value={config.slidingGlass} onChange={(slidingGlass) => update({ slidingGlass }, "voor")} />}
      </Card>
      {config.placement === "vrijstaand" && (
        <Card title="Achterkant">
          <Tiles
            label="Achterkant"
            options={BACKS}
            value={config.backSide}
            onChange={(backSide) => update({ backSide })}
            render={(o) => <BackIcon id={o.id} />}
            disabled={(o) => (!sideAvailable(o.id, config.color) ? "Niet leverbaar in Crème" : false)}
          />
          {config.backSide === "glazen-schuifwanden" && <GlassChoice value={config.slidingGlass} onChange={(slidingGlass) => update({ slidingGlass }, "achterkant")} />}
        </Card>
      )}
    </>
  );
}

function StepComfort({ config, update }: StepProps) {
  return (
    <>
      <Card title="LED-verlichting" hint="Kiest u LED, dan schakelt de 3D-weergave naar avond, zodat u de spots ziet branden.">
        <Tiles label="LED-verlichting" options={LIGHTING} value={config.lighting} onChange={(lighting) => update({ lighting })} render={(o) => <LightingIcon id={o.id} />} />
      </Card>
      <Card title="Zonwering">
        <Tiles label="Zonwering" options={SUNSHADES} value={config.sunshade} onChange={(sunshade) => update({ sunshade })} render={(o) => <SunshadeIcon id={o.id} />} columns={2} />
      </Card>
      <Card title="Screens" hint="Verticale screens van Serge Ferrari-doek met een Somfy io-motor, met afstandsbediening. Ze rollen onzichtbaar weg in een cassette onder de goot. Meerdere zijden mogelijk. Cassette en geleiders krijgen de kleur van de veranda.">
        <CheckTiles<ScreenId>
          label="Screens"
          options={SCREENS}
          value={config.screens}
          onChange={(next) => update({ screens: next })}
          render={(o) => <ScreenIcon id={o.id} />}
          disabled={(o) => (!screenAvailable(o.id, config) ? "Niet bij een dichte zijwand" : false)}
          columns={3}
        />
        {config.screens.length > 0 && (
          <>
            <h4 className="og-vc-sub">Kleur doek</h4>
            <div className="og-dk-kleuren" role="radiogroup" aria-label="Kleur doek">
              {SCREEN_COLORS.map((c) => (
                <button key={c.id} type="button" role="radio" aria-checked={config.screenColor === c.id} className={`og-dk-kleur${config.screenColor === c.id ? " is-selected" : ""}`} onClick={() => update({ screenColor: c.id })}>
                  <span className="og-dk-kleur__chip" style={{ background: c.hex }} />
                  <span className="og-dk-kleur__label">{c.label}</span>
                </button>
              ))}
            </div>
          </>
        )}
      </Card>
    </>
  );
}
