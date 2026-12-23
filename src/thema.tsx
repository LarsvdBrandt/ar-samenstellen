/**
 * De huisstijl op één plek: naam, logo en kleuren. Pas dit bestand aan voor een andere uitstraling;
 * de rest van de app (ook de overgenomen configurator-opmaak) leest de kleuren via CSS-variabelen
 * die `cssVariabelen()` op <html> zet.
 */

import type { CSSProperties } from "react";

export const THEMA = {
  naam: "AR Samenstellen",
  /** Onder de naam, op het inlogscherm en in het tabblad. */
  ondertitel: "Samen samenstellen, bij de klant in beeld",
  kleuren: {
    /** Donkerste tint: koppen, de gekozen tegel, de hoofdknop. */
    inkt950: "#0f1b24",
    inkt900: "#16303d",
    inkt800: "#1d3f4f",
    inkt700: "#27566b",
    inkt600: "#35708a",
    inkt100: "#dfeaef",
    inkt50: "#f1f6f8",
    papier: "#ffffff",
    zand100: "#f5f4f1",
    zand200: "#e9e7e1",
    tekst: "#17212a",
    tekstZacht: "#5c6b76",
    lijn: "#dcdfe3",
    tekstOpDonkerZacht: "#b9c7cf",
    /** Klein accent: de labels "Meest gekozen". */
    accent: "#b7791f",
    goed: "#1f7a4d",
    fout: "#b3261e",
  },
  lettertype: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
} as const;

/** Het logo: een kubus met een kijkhoek (3D en AR). Neutraal, zonder merk. */
export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill={THEMA.kleuren.inkt900} />
      <path d="M16 7.5 23.5 11.6v8.8L16 24.5l-7.5-4.1v-8.8L16 7.5Z" stroke="#fff" strokeWidth="1.7" strokeLinejoin="round" />
      <path d="M8.7 11.8 16 15.9l7.3-4.1M16 15.9v8.4" stroke="#fff" strokeWidth="1.7" strokeLinejoin="round" opacity=".75" />
    </svg>
  );
}

/**
 * De kleuren als CSS-variabelen. De namen (--navy-*, --sand-*, --gold-500 …) zijn die waar de
 * overgenomen opmaak van de configuratoren naar verwijst; zo volgt die vanzelf dit thema.
 */
export function cssVariabelen(): CSSProperties {
  const k = THEMA.kleuren;
  return {
    "--navy-950": k.inkt950,
    "--navy-900": k.inkt900,
    "--navy-800": k.inkt800,
    "--navy-700": k.inkt700,
    "--navy-600": k.inkt600,
    "--navy-100": k.inkt100,
    "--navy-50": k.inkt50,
    "--paper": k.papier,
    "--sand-100": k.zand100,
    "--sand-200": k.zand200,
    "--text-on-light": k.tekst,
    "--text-on-light-muted": k.tekstZacht,
    "--line-light": k.lijn,
    "--text-on-dark-muted": k.tekstOpDonkerZacht,
    "--gold-500": k.accent,
    "--goed": k.goed,
    "--fout": k.fout,
    "--font-display": THEMA.lettertype,
    "--font-body": THEMA.lettertype,
    "--radius-lg": "16px",
    "--shadow-sm": "0 1px 2px rgba(15, 27, 36, 0.06), 0 2px 8px rgba(15, 27, 36, 0.06)",
    "--shadow-md": "0 8px 28px rgba(15, 27, 36, 0.14)",
    "--header-h": "56px",
  } as CSSProperties;
}
