"use client";

/**
 * De stappen van de Cube: dezelfde kaarten en tegels als de configurator van Bouw Team Nederland
 * (src/cube/CubeConfigurator.tsx), zonder offertestap, formulier en tracking.
 */

import { Card, SizeField, Swatches, Tiles } from "@/producten/gedeeld/bouwstenen";
import type { StappenProps } from "@/producten/types";
import { LightingIcon, RoofSwatch } from "@/producten/veranda/icons";
import type { CubeStand } from "./definitie";
import { WallIcon } from "./icons";
import { aantalSpots, COLORS, LIGHTING, RANGES, ROOFS, WALLS, type CubeConfig, type CubeWallId } from "./options";

function WallCard({ title, value, onChange }: { title: string; value: CubeWallId; onChange: (v: CubeWallId) => void }) {
  return (
    <Card title={title}>
      <Tiles label={title} options={WALLS} value={value} onChange={onChange} render={(o) => <WallIcon id={o.id} />} columns={2} />
    </Card>
  );
}

export default function Stappen({ stap, config, wijzig: update }: StappenProps<CubeConfig, CubeStand>) {
  switch (stap) {
    case "dak":
      return (
        <>
          <Card title="Kleur van het aluminium">
            <Swatches label="Kleur" options={COLORS.map(({ id, label, hex }) => ({ id, label, hex }))} value={config.color} onChange={(color) => update({ color })} />
          </Card>
          <Card title="Glas in het dak">
            <Tiles label="Glas in het dak" options={ROOFS} value={config.roof} onChange={(roof) => update({ roof })} render={(o) => <RoofSwatch id={o.id} />} />
          </Card>
        </>
      );
    case "zijkanten":
      return (
        <>
          <p className="og-vc-lead">Links en rechts gezien vanuit de tuin, kijkend naar het huis (zoals in de 3D-weergave).</p>
          <WallCard title="Linkerzijde" value={config.leftSide} onChange={(leftSide) => update({ leftSide })} />
          <WallCard title="Rechterzijde" value={config.rightSide} onChange={(rightSide) => update({ rightSide })} />
        </>
      );
    case "voorkant":
      return <WallCard title="Voorkant" value={config.front} onChange={(front) => update({ front })} />;
    case "afmetingen":
      return (
        <Card title="Hoe groot wordt de Cube?" hint="Breedte langs de gevel, diepte vanaf de gevel.">
          <div className="og-vc-sizes">
            <SizeField id="qb-width" label="Breedte" value={config.width} range={RANGES.width} onChange={(width) => update({ width })} />
            <SizeField id="qb-depth" label="Diepte" value={config.depth} range={RANGES.depth} onChange={(depth) => update({ depth })} />
          </div>
        </Card>
      );
    case "verlichting": {
      const spots = aantalSpots({ ...config, lighting: "led" });
      return (
        <Card title="LED-verlichting" hint={`Warm witte spots in de liggers: ${spots} stuks bij deze maat. Met LED schakelt de 3D-weergave naar avond.`}>
          <Tiles label="LED-verlichting" options={LIGHTING} value={config.lighting} onChange={(lighting) => update({ lighting })} render={(o) => <LightingIcon id={o.id === "led" ? "warm-wit" : "geen"} />} columns={2} />
        </Card>
      );
    }
    default:
      return null;
  }
}
