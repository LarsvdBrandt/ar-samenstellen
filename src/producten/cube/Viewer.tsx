"use client";

import type { ViewerProps } from "@/producten/types";
import VerandaViewer, { type Focus } from "@/producten/veranda/VerandaViewer";
import "@/producten/veranda/veranda.css";
import type { CubeStand } from "./definitie";
import { buildCube } from "./model";
import type { CubeConfig } from "./options";

/** De Cube in de veranda-viewer van BTN (prop `bouw`), met dag/avond van buitenaf. */
export default function Viewer({ config, stand, focus, onStand, alleenKijken }: ViewerProps<CubeConfig, CubeStand>) {
  return (
    <VerandaViewer
      config={config}
      focus={focus as Focus | null}
      bouw={buildCube}
      naam="Cube"
      stand={{ avond: stand.avond, schermenOp: false }}
      onStand={onStand ? (p) => p.avond !== undefined && onStand({ avond: p.avond }) : undefined}
      alleenKijken={alleenKijken}
    />
  );
}
