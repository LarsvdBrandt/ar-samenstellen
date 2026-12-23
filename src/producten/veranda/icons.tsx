import type { ReactNode } from "react";
import type { FrontId, GutterId, LightingId, PlacementId, RoofId, ScreenId, SideId, SpieId, SunshadeId } from "./options";

/**
 * Small line illustrations for the option tiles (64 × 48, currentColor = navy).
 * Side and wedge icons are a side elevation: house wall left, roof sloping to the front post.
 */

const GLASS = "#cfe6f3";
const GLASS_LINE = "#8fb9d3";
const OPAL = "#f1f1ee";

function Frame({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 64 48" width="64" height="48" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  );
}

/** Elevation skeleton shared by the side and wedge icons. */
function SideBase() {
  return (
    <>
      <path d="M4 44h56" opacity=".45" />
      <path d="M6 4v40" strokeWidth="2.4" />
      <path d="M6 10 58 17" strokeWidth="2.6" />
      <path d="M55 18v26" strokeWidth="2.4" />
    </>
  );
}

const WALL = { x: 8, y: 20, w: 45, h: 23.5 };
const SPIE = "M8 12.3 8 19.5 53 19.5Z";

function wallFill(id: SideId) {
  const { x, y, w, h } = WALL;
  switch (id) {
    case "aluminium-zijwand":
      return <rect x={x} y={y} width={w} height={h} fill="currentColor" opacity=".8" stroke="none" />;
    case "geisoleerde-panelen":
      return (
        <>
          <rect x={x} y={y} width={w} height={h} fill="currentColor" opacity=".7" stroke="none" />
          {[26, 32, 38].map((ly) => <path key={ly} d={`M${x} ${ly}h${w}`} stroke="#fff" strokeWidth="1" opacity=".7" />)}
        </>
      );
    case "glazen-schuifwanden":
      return (
        <>
          <rect x={x} y={y} width={w} height={h} fill={GLASS} stroke="none" />
          {[19, 30, 41].map((lx) => <path key={lx} d={`M${lx} ${y}v${h}`} stroke={GLASS_LINE} strokeWidth="1.2" />)}
          <path d={`M${x} ${y}h${w}`} strokeWidth="2" />
        </>
      );
    case "aluminium-schuifpui":
      return (
        <>
          <rect x={x} y={y} width={w} height={h} fill={GLASS} stroke="none" />
          <rect x={x + 1} y={y + 1} width={w / 2 - 1.5} height={h - 2} strokeWidth="2.2" />
          <rect x={x + w / 2 + 0.5} y={y + 1} width={w / 2 - 1.5} height={h - 2} strokeWidth="2.2" />
        </>
      );
    case "aluminium-openslaand":
      return <HingedDoors x={x} y={y} w={w} h={h} leaves={4} />;
    default:
      return <rect x={x} y={y} width={w} height={h} strokeDasharray="2.5 2.5" opacity=".45" />;
  }
}

/* Overgenomen uit de configurator van OG Veranda (components/veranda/icons.tsx). */
/** Hinged doors: framed leaves in pairs, a handle on both meeting stiles, a hint of the swing below. */
function HingedDoors({ x, y, w, h, leaves }: { x: number; y: number; w: number; h: number; leaves: number }) {
  const lw = w / leaves;
  return (
    <>
      <rect x={x} y={y} width={w} height={h} fill={GLASS} stroke="none" />
      {Array.from({ length: leaves }, (_, i) => (
        <rect key={i} x={x + i * lw + 0.8} y={y + 1} width={lw - 1.6} height={h - 2} strokeWidth="2" />
      ))}
      {Array.from({ length: leaves / 2 }, (_, p) => {
        const m = x + (2 * p + 1) * lw;
        return (
          <g key={p}>
            <path d={`M${m - 2.6} ${y + h * 0.42}v${h * 0.2}M${m + 2.6} ${y + h * 0.42}v${h * 0.2}`} strokeWidth="1.6" />
            <path d={`M${m - lw + 1} ${y + h}a${lw - 1} ${lw - 1} 0 0 0 ${lw - 1} ${-(lw - 1) * 0.35}M${m + lw - 1} ${y + h}a${lw - 1} ${lw - 1} 0 0 1 ${-(lw - 1)} ${-(lw - 1) * 0.35}`} strokeWidth=".9" strokeDasharray="1.6 1.6" opacity=".5" />
          </g>
        );
      })}
    </>
  );
}

function spieFill(id: SpieId) {
  switch (id) {
    case "aluminium-spie":
      return <path d={SPIE} fill="currentColor" opacity=".8" stroke="none" />;
    case "glazen-spie":
      return <path d={SPIE} fill={GLASS} stroke={GLASS_LINE} strokeWidth="1" />;
    case "polycarbonaat-opaal":
      return (
        <>
          <path d={SPIE} fill={OPAL} stroke="currentColor" strokeWidth="1" opacity=".9" />
          {[14, 20, 26].map((lx) => <path key={lx} d={`M${lx} ${12.3 + (lx - 8) * 0.156}V19.5`} strokeWidth=".8" opacity=".35" />)}
        </>
      );
    case "polycarbonaat-helder":
      return (
        <>
          <path d={SPIE} fill={GLASS} stroke={GLASS_LINE} strokeWidth="1" />
          {[14, 20, 26].map((lx) => <path key={lx} d={`M${lx} ${12.3 + (lx - 8) * 0.156}V19.5`} stroke={GLASS_LINE} strokeWidth=".8" />)}
        </>
      );
    default:
      return <path d={SPIE} strokeDasharray="2.5 2.5" opacity=".45" />;
  }
}

export function SideIcon({ id }: { id: SideId }) {
  return (
    <Frame>
      {wallFill(id)}
      <SideBase />
    </Frame>
  );
}

export function SpieIcon({ id, side }: { id: SpieId; side: SideId }) {
  return (
    <Frame>
      <g opacity=".3">{wallFill(side)}</g>
      {spieFill(id)}
      <SideBase />
    </Frame>
  );
}

export function FrontIcon({ id }: { id: FrontId }) {
  const x = 9, y = 15, w = 46, h = 28.5;
  return (
    <Frame>
      {id === "glazen-schuifwanden" && (
        <>
          <rect x={x} y={y} width={w} height={h} fill={GLASS} stroke="none" />
          {[18.2, 27.4, 36.6, 45.8].map((lx) => <path key={lx} d={`M${lx} ${y}v${h}`} stroke={GLASS_LINE} strokeWidth="1.2" />)}
        </>
      )}
      {id === "aluminium-schuifpui" && (
        <>
          <rect x={x} y={y} width={w} height={h} fill={GLASS} stroke="none" />
          <rect x={x + 1} y={y + 1} width={w / 3 - 1.4} height={h - 2} strokeWidth="2.2" />
          <rect x={x + w / 3 + 0.4} y={y + 1} width={w / 3 - 1} height={h - 2} strokeWidth="2.2" />
          <rect x={x + (2 * w) / 3 + 0.6} y={y + 1} width={w / 3 - 1.6} height={h - 2} strokeWidth="2.2" />
        </>
      )}
      {id === "aluminium-openslaand" && <HingedDoors x={x} y={y} w={w} h={h} leaves={4} />}
      {id === "open-voorkant" && <path d="M22 44c3-7 7-11 10-11s7 4 10 11" opacity=".35" />}
      <path d="M4 44h56" opacity=".45" />
      <path d="M5 9h54v5H5z" fill="currentColor" stroke="none" />
      <path d="M7.5 14v30M56.5 14v30" strokeWidth="3" />
    </Frame>
  );
}

/**
 * The back wall of a free-standing veranda (like OG Veranda), seen from behind: back beam and posts,
 * the wall between them. Its own drawing, so the side icons stay exactly as they are.
 */
export function BackIcon({ id }: { id: SideId }) {
  const x = 9, y = 15, w = 46, h = 28.5;
  const lines = (n: number) => Array.from({ length: n - 1 }, (_, i) => i + 1);
  const panes = 3;
  return (
    <Frame>
      {id === "aluminium-zijwand" && <rect x={x} y={y} width={w} height={h} fill="currentColor" opacity=".8" stroke="none" />}
      {id === "geisoleerde-panelen" && (
        <>
          <rect x={x} y={y} width={w} height={h} fill="currentColor" opacity=".7" stroke="none" />
          {lines(4).map((i) => <path key={i} d={`M${x} ${y + (h * i) / 4}h${w}`} stroke="#fff" strokeWidth="1" opacity=".7" />)}
        </>
      )}
      {id === "glazen-schuifwanden" && (
        <>
          <rect x={x} y={y} width={w} height={h} fill={GLASS} stroke="none" />
          {lines(4).map((i) => <path key={i} d={`M${x + (w * i) / 4} ${y}v${h}`} stroke={GLASS_LINE} strokeWidth="1.2" />)}
        </>
      )}
      {id === "aluminium-schuifpui" && (
        <>
          <rect x={x} y={y} width={w} height={h} fill={GLASS} stroke="none" />
          {Array.from({ length: panes }, (_, i) => (
            <rect key={i} x={x + (i * w) / panes + 1} y={y + 1} width={w / panes - 1.5} height={h - 2} strokeWidth="2.2" />
          ))}
        </>
      )}
      {id === "aluminium-openslaand" && <HingedDoors x={x} y={y} w={w} h={h} leaves={4} />}
      {id === "geen-zijwand" && <rect x={x} y={y} width={w} height={h} strokeDasharray="2.5 2.5" opacity=".45" />}
      <path d="M4 44h56" opacity=".45" />
      <path d="M5 9h54v5H5z" fill="currentColor" stroke="none" />
      <path d="M7.5 14v30M56.5 14v30" strokeWidth="3" />
    </Frame>
  );
}

/** Ook voor het getinte glas van de Cube. */
/** Against the house wall, or free-standing with posts at the back too (side elevation). */
export function PlacementIcon({ id }: { id: PlacementId }) {
  const free = id === "vrijstaand";
  return (
    <Frame>
      <path d="M4 44h56" opacity=".45" />
      {!free && <path d="M6 4v40" strokeWidth="2.4" />}
      {!free && <path d="M2 4h4M2 12h4M2 20h4M2 28h4M2 36h4" strokeWidth="1" opacity=".45" />}
      <path d={free ? "M14 12 58 18" : "M6 10 58 17"} strokeWidth="2.6" />
      {free && <path d="M17 13v31" strokeWidth="2.4" />}
      <path d="M55 18v26" strokeWidth="2.4" />
      {free && <path d="M4 38c2-4 4-4 6 0M24 40c1-3 3-3 4 0" strokeWidth="1.1" opacity=".5" />}
    </Frame>
  );
}

export function RoofSwatch({ id }: { id: RoofId | "glas-getint" }) {
  const tint = id === "glas-getint";
  const poly = id.startsWith("polycarbonaat");
  const opal = id.endsWith("opaal");
  // looking up through the roof: sky with sun and a cloud, the panel over it, rafters and gutter in front
  return (
    <svg viewBox="0 0 64 48" width="64" height="48" aria-hidden="true">
      <defs>
        <linearGradient id={`rs-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5fa8dc" />
          <stop offset="1" stopColor="#cfe7f6" />
        </linearGradient>
        <radialGradient id={`rg-${id}`} cx="47" cy="13" r={opal ? 26 : 10} gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#fffbe8" stopOpacity={opal ? 0.95 : 1} />
          <stop offset={opal ? 0.25 : 0.45} stopColor="#fff3c4" stopOpacity={opal ? 0.7 : 0.9} />
          <stop offset="1" stopColor="#fff3c4" stopOpacity="0" />
        </radialGradient>
        <clipPath id={`rc-${id}`}>
          <rect x="1" y="1" width="62" height="46" rx="6" />
        </clipPath>
      </defs>
      <g clipPath={`url(#rc-${id})`}>
        <rect width="64" height="48" fill={`url(#rs-${id})`} />
        <path d="M6 30c0-4 4-6 7-5 1-4 7-5 9-1 3-1 6 1 6 4 2 0 3 2 2 4H8c-2 0-3-1-2-2z" fill="#fff" opacity=".95" />
        {opal ? (
          // milky panel: no view, the sun only as a soft bright patch
          <>
            <rect width="64" height="48" fill={poly ? "#eef1f1" : "#f4f5f3"} opacity=".9" />
            <rect width="64" height="48" fill={`url(#rg-${id})`} />
          </>
        ) : (
          <>
            <circle cx="47" cy="13" r="10" fill={`url(#rg-${id})`} />
            <circle cx="47" cy="13" r="3.6" fill="#fffdf2" />
            <rect width="64" height="48" fill={poly ? "#d9eef7" : "#e9f6fb"} opacity={poly ? 0.32 : 0.12} />
          </>
        )}
        {/* tinted glass: the same view, darker */}
        {tint && <rect width="64" height="48" fill="#2b3134" opacity=".42" />}
        {/* multiwall channels */}
        {poly && Array.from({ length: 21 }, (_, i) => <path key={i} d={`M${1.5 + i * 3} 0v48`} stroke={opal ? "#d5dadb" : "#ffffff"} strokeOpacity={opal ? 1 : 0.55} strokeWidth=".7" />)}
        {/* glass: crisp reflections */}
        {!poly && <path d={opal ? "M4 40 22 4" : "M4 40 22 4M11 40 29 4"} stroke="#fff" strokeWidth={opal ? 2 : 2.4} opacity={opal ? 0.45 : 0.6} />}
        {/* rafters and gutter in anthracite */}
        <rect x="19" y="0" width="3" height="48" fill="#383e42" />
        <rect x="42" y="0" width="3" height="48" fill="#383e42" />
        <rect x="0" y="41" width="64" height="7" fill="#2f3438" />
        <rect x="0" y="41" width="64" height="1" fill="#565d62" />
      </g>
      <rect x="1" y="1" width="62" height="46" rx="6" fill="none" stroke="#c9d3da" />
    </svg>
  );
}

/** Gutter cover cross-sections, traced from the ALUFILE drawings (2002, 2003, 2015). */
export function GutterIcon({ id }: { id: GutterId }) {
  const cover =
    id === "facet"
      ? "M40 6h-8l-10 12v16l10 8h8"
      : id === "klassiek"
        ? "M40 6h-4c-2 14-12 20-16 34h12"
        : "M40 6H25v36h15";
  return (
    <Frame>
      <path d="M40 10v28h18V12" opacity=".55" />
      <path d={cover} strokeWidth="2.6" />
    </Frame>
  );
}

export function LightingIcon({ id }: { id: LightingId }) {
  const on = id !== "geen";
  return (
    <Frame>
      <path d="M4 12h56" strokeWidth="3" />
      {[16, 32, 48].map((x) => (
        <g key={x}>
          <path d={`M${x - 3} 14h6`} strokeWidth="2.4" />
          {on && <path d={`M${x - 9} 40 ${x - 2} 16h4l7 24Z`} fill="#ffd58a" stroke="none" opacity={id === "warm-wit-dimbaar" ? 0.45 : 0.75} />}
        </g>
      ))}
      {!on && <path d="M24 30h16" opacity=".4" />}
      {id === "warm-wit-dimbaar" && <rect x="49" y="28" width="9" height="15" rx="2" fill="#fff" />}
    </Frame>
  );
}

const FABRIC = "#575c60";

/**
 * Screen tiles: the veranda seen from the garden in perspective (house wall at the back, both sides
 * visible), with the screen rolled down on the chosen side: cassette under the roof, fabric, bottom bar.
 */
export function ScreenIcon({ id }: { id: ScreenId }) {
  return (
    <Frame>
      {/* house wall and floor */}
      <path d="M3 36h58" opacity=".3" />
      <path d="M20 36 9 44M44 36l11 8" opacity=".3" />
      <path d="M20 8v28M44 8v28" strokeWidth="1.4" opacity=".55" />
      {/* side screens (behind the front) */}
      {id === "links" && (
        <>
          <path d="M20 9.8 10.4 15.2V40.4L20 33Z" fill={FABRIC} stroke="none" />
          <path d="M20 9.4 10.4 14.8" strokeWidth="2.6" />
          <path d="M20 33 10.4 40.4" strokeWidth="1.8" />
        </>
      )}
      {id === "rechts" && (
        <>
          <path d="M44 9.8 53.6 15.2V40.4L44 33Z" fill={FABRIC} stroke="none" />
          <path d="M44 9.4 53.6 14.8" strokeWidth="2.6" />
          <path d="M44 33 53.6 40.4" strokeWidth="1.8" />
        </>
      )}
      {/* glass roof sloping to the front */}
      <path d="M20 8h24l10 5H10Z" fill={GLASS} stroke={GLASS_LINE} strokeWidth="1" />
      <path d="M28 8 26 13M36 8l2 5" stroke={GLASS_LINE} strokeWidth=".9" />
      {id === "voor" && (
        <>
          <rect x="11.4" y="15" width="41.2" height="25.4" fill={FABRIC} stroke="none" />
          {[19, 26.5, 34, 41.5, 49].map((x) => <path key={x} d={`M${x} 15.6v24.4`} stroke="#fff" strokeWidth=".6" opacity=".18" />)}
          <path d="M11 14.9h42" strokeWidth="2.6" />
          <path d="M11.4 40.4h41.2" strokeWidth="1.8" />
        </>
      )}
      {/* front posts and gutter */}
      <path d="M10 13v31M54 13v31" strokeWidth="2.6" />
      <path d="M9 13h46" strokeWidth="3" />
    </Frame>
  );
}

export function SunshadeIcon({ id }: { id: SunshadeId }) {
  return (
    <Frame>
      <path d="M4 44h56" opacity=".45" />
      <path d="M6 4v40M55 20v24" strokeWidth="2.4" />
      <path d="M6 14 58 21" strokeWidth="2.6" />
      {id === "ja" && (
        <>
          <path d="M8 9 56 15.5" strokeWidth="3.2" stroke="#6d7174" />
          <rect x="6" y="6" width="7" height="5" rx="1" fill="currentColor" stroke="none" />
          <circle cx="50" cy="8" r="4" stroke="#f5b301" />
        </>
      )}
      {id === "nee" && <circle cx="50" cy="8" r="4" fill="#f5b301" stroke="none" />}
    </Frame>
  );
}

/* ---------------------------------------------------------------------------------------------
 * Interface icons (knoppen, 3D-balk, adreszoeker): in de lijnstijl van components/Icons.tsx
 * ------------------------------------------------------------------------------------------- */

function Ui({ size = 16, children }: { size?: number; children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  );
}

type UiProps = { size?: number };

export const ArrowLeftIcon = (p: UiProps) => <Ui {...p}><path d="M19 12H5M11 6l-6 6 6 6" /></Ui>;
export const MinusIcon = (p: UiProps) => <Ui {...p}><path d="M5 12h14" /></Ui>;
/** Screens up / down (the roll button in the viewer): an arrow to a line. */
export const RollUpIcon = (p: UiProps) => <Ui {...p}><path d="M5 4h14M12 20V8M7 13l5-5 5 5" /></Ui>;
export const RollDownIcon = (p: UiProps) => <Ui {...p}><path d="M5 20h14M12 4v12M7 11l5 5 5-5" /></Ui>;
export const SunIcon = (p: UiProps) => (
  <Ui {...p}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </Ui>
);
export const MoonIcon = (p: UiProps) => <Ui {...p}><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" /></Ui>;
export const CubeIcon = (p: UiProps) => (
  <Ui {...p}>
    <path d="m12 2.5 8.5 4.75v9.5L12 21.5l-8.5-4.75v-9.5Z" />
    <path d="m3.5 7.25 8.5 4.75 8.5-4.75M12 12v9.5" />
  </Ui>
);
export const HandIcon = (p: UiProps) => (
  <Ui {...p}>
    <path d="M9 11V5a1.5 1.5 0 0 1 3 0v5M12 10V4a1.5 1.5 0 0 1 3 0v6M15 10V6a1.5 1.5 0 0 1 3 0v8a7 7 0 0 1-7 7h-.5a6 6 0 0 1-4.6-2.2L3.6 16a1.6 1.6 0 0 1 2.4-2.1L9 16.5V11" />
  </Ui>
);
export const SpinnerIcon = (p: UiProps) => (
  <span className="og-vc-spin">
    <Ui {...p}><path d="M21 12a9 9 0 1 1-6.2-8.6" /></Ui>
  </span>
);
