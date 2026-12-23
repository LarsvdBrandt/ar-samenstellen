import type { CubeWallId } from "./options";

/**
 * Lijntekening voor de keuzetegels van de wanden (64 × 48, currentColor = navy), in dezelfde stijl
 * als de veranda: een aanzicht van één zijde van de Cube, twee staanders en de balk erboven.
 */

const GLASS = "#cfe6f3";
const GLASS_LINE = "#8fb9d3";
const TINT = "#6f7b82";

export function WallIcon({ id }: { id: CubeWallId }) {
  const x = 10;
  const y = 13;
  const w = 44;
  const h = 30.5;
  return (
    <svg viewBox="0 0 64 48" width="64" height="48" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 44h60" opacity=".45" />
      {(id === "glas-helder" || id === "glas-getint") && (
        <>
          <rect x={x} y={y} width={w} height={h} fill={id === "glas-getint" ? TINT : GLASS} opacity={id === "glas-getint" ? 0.75 : 1} stroke="none" />
          {[21, 32, 43].map((lx) => <path key={lx} d={`M${lx} ${y}v${h}`} stroke={GLASS_LINE} strokeWidth="1.2" />)}
        </>
      )}
      {id === "schuifpui" && (
        <>
          <rect x={x} y={y} width={w} height={h} fill={GLASS} stroke="none" />
          <rect x={x + 1} y={y + 1} width={w / 2 - 1.5} height={h - 2} strokeWidth="2.2" />
          <rect x={x + w / 2 + 0.5} y={y + 1} width={w / 2 - 1.5} height={h - 2} strokeWidth="2.2" />
        </>
      )}
      {id === "open" && <path d="M22 44c3-7 7-11 10-11s7 4 10 11" opacity=".35" />}
      {/* staanders en de rondlopende balk */}
      <rect x="5" y="6" width="54" height="7" fill="currentColor" stroke="none" />
      <rect x="5" y="6" width="5" height="38" fill="currentColor" stroke="none" />
      <rect x="54" y="6" width="5" height="38" fill="currentColor" stroke="none" />
    </svg>
  );
}
