"use client";

import type { ViewerProps } from "@/producten/types";
import type { VerandaStand } from "./definitie";
import type { VerandaConfig } from "./options";
import VerandaViewer, { type Focus } from "./VerandaViewer";
import "./veranda.css";

/** De veranda-viewer van BTN, met de stand (dag/avond, screens) van buitenaf. */
export default function Viewer({ config, stand, focus, onStand, alleenKijken }: ViewerProps<VerandaConfig, VerandaStand>) {
  return <VerandaViewer config={config} focus={focus as Focus | null} stand={stand} onStand={onStand} alleenKijken={alleenKijken} naam="veranda" />;
}
