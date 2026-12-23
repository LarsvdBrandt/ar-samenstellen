import type { LamelGebruikId, LamelPlaatsingId } from "./options";

/**
 * Lijntekeningen voor de keuzetegels (64 × 48, currentColor = navy), in dezelfde stijl als de Cube
 * en de veranda. De wanden gebruiken de tekening van de Cube (`cube/icons.tsx`).
 */

/** Tegen het huis: de gevel links en twee staanders; vrijstaand: vier staanders los op het gras. */
export function PlaatsingIcon({ id }: { id: LamelPlaatsingId }) {
  return (
    <svg viewBox="0 0 64 48" width="64" height="48" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 44h60" opacity=".45" />
      {id === "gevel" ? (
        <>
          {/* de gevel met een raam, het dak er vast tegenaan */}
          <rect x="3" y="4" width="14" height="40" fill="currentColor" opacity=".18" stroke="none" />
          <path d="M3 4h14v40" opacity=".6" />
          <rect x="7" y="20" width="6" height="10" opacity=".6" />
          <rect x="17" y="12" width="42" height="6" fill="currentColor" stroke="none" />
          <rect x="54" y="12" width="5" height="32" fill="currentColor" stroke="none" />
          <rect x="40" y="18" width="4" height="26" fill="currentColor" stroke="none" opacity=".45" />
        </>
      ) : (
        <>
          {/* in perspectief: vier staanders, los in de tuin */}
          <path d="M12 12h40l-6-5H18z" fill="currentColor" opacity=".25" stroke="none" />
          <rect x="10" y="12" width="44" height="6" fill="currentColor" stroke="none" />
          <rect x="10" y="12" width="5" height="32" fill="currentColor" stroke="none" />
          <rect x="49" y="12" width="5" height="32" fill="currentColor" stroke="none" />
          <rect x="19" y="7" width="3" height="31" fill="currentColor" stroke="none" opacity=".45" />
          <rect x="43" y="7" width="3" height="31" fill="currentColor" stroke="none" opacity=".45" />
          <path d="M4 44c2-3 4-3 6 0M56 44c2-3 4-3 6 0" opacity=".5" />
        </>
      )}
    </svg>
  );
}

/** Waar het dak vooral voor is: de lamellen in doorsnede, met zon (open, half) of regen (dicht). */
export function GebruikIcon({ id }: { id: LamelGebruikId }) {
  const xs = [12, 20, 28, 36, 44, 52];
  const lamel = (x: number) =>
    id === "zon" ? `M${x - 1} 33l2 -10` : id === "schaduw" ? `M${x - 3.5} 31l7 -6` : `M${x - 4.5} 28h9`;
  return (
    <svg viewBox="0 0 64 48" width="64" height="48" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <rect x="4" y="19" width="56" height="3" fill="currentColor" stroke="none" opacity=".3" />
      {xs.map((x) => <path key={x} d={lamel(x)} strokeWidth="2.6" />)}
      {id === "regen" ? (
        <path d="M16 4v6M28 7v6M40 4v6M52 7v6" stroke="#4f8fc0" opacity=".8" />
      ) : (
        <>
          <circle cx="52" cy="8" r="4" fill="#e0a82e" stroke="none" opacity={id === "zon" ? 1 : 0.55} />
          {id === "zon" && <path d="M40 6l-5 9M30 6l-5 9" stroke="#e0a82e" opacity=".8" />}
        </>
      )}
      <path d="M2 44h60" opacity=".45" />
      {id !== "regen" && <path d={id === "zon" ? "M14 44h36" : "M14 44h6M26 44h6M38 44h6"} stroke="currentColor" strokeWidth="3" opacity=".25" />}
    </svg>
  );
}
