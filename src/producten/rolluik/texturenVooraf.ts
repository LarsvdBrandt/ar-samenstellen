/**
 * Start het uitrekenen van de eigen texturen (texturen.ts) in twee Web Workers, al zodra de pagina
 * bedienbaar is (RolluikLader), niet pas als de 3D-code binnen is. De kit haalt het resultaat op met
 * `neemTexturen()`. Klein en zonder three: dit staat in de bundel van de productpagina's, maar draait
 * alleen op de rolluikenpagina.
 */

import type { Pixels, SetNaam } from "./texturen";

export const EIGEN_SETS: SetNaam[] = ["stuc", "kalk", "boucle", "travertin", "haag", "gras"];

let lopend: Promise<Map<SetNaam, Pixels>> | null = null;

/** Begint met uitrekenen (als dat nog niet loopt). */
export function startTexturen() {
  lopend ??= reken(EIGEN_SETS);
}

/**
 * Het resultaat, voor één kit: daarna is het weg, zodat een volgende viewer (terug naar de pagina)
 * opnieuw begint en we de ~16 MB pixels niet blijven vasthouden.
 */
export function neemTexturen() {
  startTexturen();
  const p = lopend!;
  lopend = null;
  return p;
}

/**
 * Om en om over twee workers verdeeld (dan zijn ze ongeveer even lang bezig). Lukt een worker niet
 * (oude browser, CSP), dan rekenen we wat ontbreekt op de hoofdthread uit, zoals vroeger: tussen twee
 * sets even de pagina vrijgeven. Het beeld is in beide gevallen hetzelfde.
 */
async function reken(namen: SetNaam[]): Promise<Map<SetNaam, Pixels>> {
  const uit = new Map<SetNaam, Pixels>();
  const workers: Worker[] = [];
  const delen = [namen.filter((_, i) => i % 2 === 0), namen.filter((_, i) => i % 2 === 1)].filter((d) => d.length);
  try {
    await Promise.all(
      delen.map(
        (deel) =>
          new Promise<void>((klaar, fout) => {
            const w = new Worker(new URL("./texturen.worker.ts", import.meta.url));
            workers.push(w);
            let n = 0;
            w.onmessage = (e: MessageEvent<Pixels & { naam: SetNaam }>) => {
              uit.set(e.data.naam, e.data);
              if (++n === deel.length) klaar();
            };
            w.onerror = w.onmessageerror = () => fout(new Error("texturen-worker"));
            w.postMessage(deel);
          }),
      ),
    );
  } catch {
    // hieronder alsnog uitrekenen
  } finally {
    workers.forEach((w) => w.terminate());
  }
  if (namen.some((n) => !uit.has(n))) {
    const { pixels, SETS } = await import("./texturen");
    for (const naam of namen) {
      if (uit.has(naam)) continue;
      await new Promise((r) => setTimeout(r, 0));
      uit.set(naam, pixels(SETS[naam]));
    }
  }
  return uit;
}
