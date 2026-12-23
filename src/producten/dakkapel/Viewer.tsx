"use client";

import type { ViewerProps } from "@/producten/types";
import "@/producten/veranda/veranda.css";
import DakkapelViewer, { type Focus } from "./DakkapelViewer";
import type { DakkapelStand } from "./definitie";
import type { DakkapelConfig } from "./options";

/** De dakkapel-viewer van BTN. */
export default function Viewer({ config, focus, alleenKijken }: ViewerProps<DakkapelConfig, DakkapelStand>) {
  return <DakkapelViewer config={config} focus={focus as Focus | null} alleenKijken={alleenKijken} />;
}
