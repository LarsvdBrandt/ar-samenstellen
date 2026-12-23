"use client";

/**
 * De stappen van het lamellendak: dezelfde kaarten en tegels als de configurator van Bouw Team
 * Nederland (src/lamellendak/LamellendakConfigurator.tsx), zonder offertestap, formulier en tracking.
 */

import { WallIcon } from "@/producten/cube/icons";
import { Card, SizeField, Swatches, Tiles } from "@/producten/gedeeld/bouwstenen";
import type { StappenProps } from "@/producten/types";
import { LightingIcon } from "@/producten/veranda/icons";
import type { LamellendakStand } from "./definitie";
import { GebruikIcon, PlaatsingIcon } from "./icons";
import { COLORS, GEBRUIK, MOMENTEN, PLAATSINGEN, RANGES, WALLS, type LamellendakConfig, type LamelWallId } from "./options";

function WallCard({ title, value, onChange }: { title: string; value: LamelWallId; onChange: (v: LamelWallId) => void }) {
  return (
    <Card title={title}>
      <Tiles label={title} options={WALLS} value={value} onChange={onChange} render={(o) => <WallIcon id={o.id} />} columns={2} />
    </Card>
  );
}

export default function Stappen({ stap, config, wijzig: update }: StappenProps<LamellendakConfig, LamellendakStand>) {
  const vrij = config.plaatsing === "vrijstaand";
  switch (stap) {
    case "plaatsing":
      return (
        <Card title="Waar komt het lamellendak te staan?" hint={PLAATSINGEN.find((p) => p.id === config.plaatsing)!.text}>
          <Tiles label="Plaatsing" options={PLAATSINGEN} value={config.plaatsing} onChange={(plaatsing) => update({ plaatsing })} render={(o) => <PlaatsingIcon id={o.id} />} columns={2} />
        </Card>
      );
    case "kleur":
      return (
        <>
          <Card title="Kleur van het aluminium">
            <Swatches label="Kleur" options={COLORS.map(({ id, label, hex }) => ({ id, label, hex }))} value={config.color} onChange={(color) => update({ color })} />
          </Card>
          <Card title="Waar wordt het lamellendak vooral voor gebruikt?" hint="De lamellen draaien met de afstandsbediening. In de 3D is van onder het dak te zien hoe dat eruitziet.">
            <Tiles label="Vooral voor" options={GEBRUIK} value={config.gebruik} onChange={(gebruik) => update({ gebruik })} render={(o) => <GebruikIcon id={o.id} />} />
          </Card>
        </>
      );
    case "zijkanten":
      return (
        <>
          <p className="og-vc-lead">Links en rechts gezien vanuit de tuin, kijkend naar het huis (zoals in de 3D-weergave).</p>
          <WallCard title="Linkerzijde" value={config.leftSide} onChange={(leftSide) => update({ leftSide })} />
          <WallCard title="Rechterzijde" value={config.rightSide} onChange={(rightSide) => update({ rightSide })} />
          {vrij && <WallCard title="Achterkant (naar het huis)" value={config.back} onChange={(back) => update({ back })} />}
        </>
      );
    case "voorkant":
      return <WallCard title="Voorkant" value={config.front} onChange={(front) => update({ front })} />;
    case "afmetingen":
      return (
        <Card title="Hoe groot wordt het lamellendak?" hint={vrij ? "Breedte en diepte van het lamellendak zelf, buitenwerks." : "Breedte langs de gevel, diepte vanaf de gevel."}>
          <div className="og-vc-sizes">
            <SizeField id="ld-width" label="Breedte" value={config.width} range={RANGES.width} onChange={(width) => update({ width })} />
            <SizeField id="ld-depth" label="Diepte" value={config.depth} range={RANGES.depth} onChange={(depth) => update({ depth })} />
          </div>
        </Card>
      );
    case "verlichting":
      return (
        <Card title="Wanneer wordt er vooral gezeten?" hint="LED-verlichting rondom onder de balk en elektrische bediening met afstandsbediening zitten er altijd bij.">
          <Tiles label="Wanneer" options={MOMENTEN} value={config.moment} onChange={(moment) => update({ moment })} render={(o) => <LightingIcon id={o.id === "avond" ? "warm-wit" : "geen"} />} columns={2} />
        </Card>
      );
    default:
      return null;
  }
}
