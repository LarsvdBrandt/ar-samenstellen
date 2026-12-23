"use client";

import type { ViewerProps } from "@/producten/types";
import "@/producten/veranda/veranda.css";
import type { RolluikStand } from "./definitie";
import type { Raam } from "./options";
import RolluikViewer, { type RolluikFocus } from "./RolluikViewer";
import "./rolluik.css";

/** De rolluik-viewer (BTN/OG), met de stand (dicht, dag/avond, binnen/buiten) van buitenaf. */
export default function Viewer({ config, stand, focus, onStand, alleenKijken }: ViewerProps<Raam, RolluikStand>) {
  return <RolluikViewer raam={config} focus={focus as RolluikFocus | null} stand={stand} onStand={onStand} alleenKijken={alleenKijken} />;
}
