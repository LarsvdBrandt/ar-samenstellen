"use client";

import dynamic from "next/dynamic";
import type { ComponentType } from "react";
import { PRODUCTEN } from "@/producten";
import type { Focus, StappenProps, ViewerProps } from "@/producten/types";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- elk product heeft zijn eigen samenstelling en stand
type Elk = any;

const Laden = () => (
  <div className="og-vc-viewer">
    <div className="og-vc-viewer__msg">3D-weergave laden…</div>
  </div>
);

/*
 * Viewer en stappen per product, pas geladen als het product in beeld komt (three.js en de 3D-code
 * van een product zitten dus niet in de bundel van de andere). De viewers zijn alleen voor de browser.
 */
const VIEWERS = Object.fromEntries(
  PRODUCTEN.map((p) => [p.id, dynamic(p.laadViewer as () => Promise<{ default: ComponentType<ViewerProps<Elk, Elk>> }>, { ssr: false, loading: Laden })]),
) as Record<string, ComponentType<ViewerProps<Elk, Elk>>>;

const STAPPEN = Object.fromEntries(
  PRODUCTEN.map((p) => [p.id, dynamic(p.laadStappen as () => Promise<{ default: ComponentType<StappenProps<Elk, Elk>> }>, { ssr: false })]),
) as Record<string, ComponentType<StappenProps<Elk, Elk>>>;

/** De 3D-weergave van een product uit het register. `key`: een ander product is een nieuwe viewer. */
export function ProductViewer({ productId, config, stand, focus, onStand, alleenKijken }: {
  productId: string;
  config: object;
  stand: object;
  focus: Focus | null;
  onStand?: (patch: object) => void;
  alleenKijken?: boolean;
}) {
  const Viewer = VIEWERS[productId];
  return <Viewer key={productId} config={config} stand={stand} focus={focus} onStand={onStand} alleenKijken={alleenKijken} />;
}

/** De keuzes van één stap van een product uit het register. */
export function ProductStappen({ productId, ...rest }: { productId: string } & StappenProps<Elk, Elk>) {
  const Stappen = STAPPEN[productId];
  return <Stappen key={productId} {...rest} />;
}
