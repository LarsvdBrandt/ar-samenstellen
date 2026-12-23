/**
 * AR starten vanaf de klantpagina. Bewust op bestanden en niet op WebXR: op iPhones is een
 * WebXR-camerasessie niet betrouwbaar.
 *
 *   - iPhone/iPad: AR Quick Look met de USDZ, via een link met rel="ar";
 *   - Android: Scene Viewer met de GLB, via een intent. Scene Viewer haalt het bestand zelf op, dus
 *     het moet een openbare https-URL zijn (een blob:-URL werkt niet).
 *
 * In beide kan de klant het product verplaatsen, draaien en met twee vingers schalen. Schalen blijft
 * dus aan: geen allowsContentScaling=0 (iOS) en geen resizable=false (Android).
 *
 * @google/model-viewer gebruiken we niet: zijn peer dependency (three ^0.183) past niet bij three 0.186.
 */

import type { ArPlaatsing } from "@/producten/types";

export type ArSteun =
  /** AR Quick Look (Safari en andere browsers op iPhone en iPad). */
  | "ios"
  /** Scene Viewer (Chrome en andere browsers op Android, via de Google-app). */
  | "android"
  /** Een computer: AR kan op de telefoon. */
  | "computer"
  /** Een telefoon of tablet zonder AR in deze browser. */
  | "geen";

export function arSteun(): ArSteun {
  if (typeof navigator === "undefined" || typeof document === "undefined") return "computer";
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  if (ios) return document.createElement("a").relList.supports("ar") ? "ios" : "geen";
  if (/Android/i.test(ua)) return "android";
  return /Mobi|Tablet/i.test(ua) ? "geen" : "computer";
}

/** Eén zin over wat wel werkt, voor wie geen AR heeft. */
export const AR_UITLEG: Record<Exclude<ArSteun, "ios" | "android">, string> = {
  computer: "AR werkt op een telefoon of tablet: scan de code om deze sessie daar te openen.",
  geen: "AR werkt in Safari op een iPhone of iPad en in Chrome op een Android-telefoon; het 3D-beeld hierboven werkt overal.",
};

/** De intent waarmee Android Scene Viewer opent. `terug`: waar de browser heen gaat als dat niet lukt. */
export function sceneViewerIntent(glbUrl: string, opties: { plaatsing: ArPlaatsing; titel: string; terug: string }) {
  const q = new URLSearchParams({ file: glbUrl, mode: "ar_preferred", title: opties.titel });
  // een rolluik hangt aan de muur: Scene Viewer zoekt dan ook verticale vlakken
  if (opties.plaatsing === "muur") q.set("enable_vertical_placement", "true");
  return `intent://arvr.google.com/scene-viewer/1.2?${q}#Intent;scheme=https;package=com.google.android.googlequicksearchbox;action=android.intent.action.VIEW;S.browser_fallback_url=${encodeURIComponent(opties.terug)};end;`;
}

/** Opent AR. Moet rechtstreeks vanuit een tik van de klant worden aangeroepen. */
export function startAR(steun: "ios" | "android", urls: { glb: string; usdz: string }, opties: { plaatsing: ArPlaatsing; titel: string }) {
  if (steun === "ios") {
    // AR Quick Look opent bij een link met rel="ar" die precies één <img> bevat
    const a = document.createElement("a");
    a.rel = "ar";
    a.href = urls.usdz;
    a.appendChild(document.createElement("img"));
    a.click();
    return;
  }
  const terug = new URL(window.location.href);
  terug.hash = "ar-niet-gelukt";
  window.location.href = sceneViewerIntent(urls.glb, { ...opties, terug: terug.toString() });
}
