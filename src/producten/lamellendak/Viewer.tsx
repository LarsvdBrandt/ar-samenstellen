"use client";

import type { ViewerProps } from "@/producten/types";
import VerandaViewer, { type Focus } from "@/producten/veranda/VerandaViewer";
import "@/producten/veranda/veranda.css";
import type { LamellendakStand } from "./definitie";
import { buildLamellendak } from "./model";
import type { LamellendakConfig } from "./options";

/** Het lamellendak in de veranda-viewer van BTN (prop `bouw`), met dag/avond van buitenaf. */
export default function Viewer({ config, stand, focus, onStand, alleenKijken }: ViewerProps<LamellendakConfig, LamellendakStand>) {
  return (
    <VerandaViewer
      config={config}
      focus={focus as Focus | null}
      bouw={buildLamellendak}
      naam="lamellendak"
      stand={{ avond: stand.avond, schermenOp: false }}
      onStand={onStand ? (p) => p.avond !== undefined && onStand({ avond: p.avond }) : undefined}
      alleenKijken={alleenKijken}
    />
  );
}
