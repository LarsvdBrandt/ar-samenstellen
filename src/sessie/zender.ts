/**
 * Verstuurt de laatste waarde, met een rem: tijdens het slepen aan een maatschuif verandert de staat
 * tientallen keren per seconde; versturen doen we hooguit eens per `tussentijd` (100 ms, dus
 * ongeveer 10 keer per seconde), één verzoek tegelijk, en altijd de eindstand.
 *
 * Mislukt een verzoek (verbinding weg), dan blijft de laatste waarde staan en proberen we het opnieuw,
 * steeds wat later (tot 5 s). Niets raakt kwijt: zodra het weer lukt, gaat de nieuwste stand erheen.
 */

export type ZendStatus = "rust" | "bezig" | "fout";

export interface Zender<T> {
  /** De nieuwste waarde; vervangt wat nog wachtte. */
  zet: (waarde: T) => void;
  /** Klaar als alles verstuurd is (of het versturen blijft mislukken tot `stop`). */
  leeg: () => Promise<void>;
  stop: () => void;
}

export function maakZender<T>(
  stuur: (waarde: T) => Promise<void>,
  opties: { tussentijd?: number; bijStatus?: (status: ZendStatus) => void; nu?: () => number } = {},
): Zender<T> {
  const tussentijd = opties.tussentijd ?? 100;
  const nu = opties.nu ?? (() => Date.now());
  let wachtend: { waarde: T } | null = null;
  let bezig = false;
  let laatst = -Infinity;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let mislukt = 0;
  let gestopt = false;
  let wachters: (() => void)[] = [];

  const status = (s: ZendStatus) => opties.bijStatus?.(s);
  const klaar = () => {
    if (wachtend || bezig) return;
    const w = wachters;
    wachters = [];
    w.forEach((f) => f());
  };

  const plan = () => {
    if (gestopt || bezig || !wachtend || timer) return;
    const uitstel = mislukt ? Math.min(5000, 500 * 2 ** (mislukt - 1)) : Math.max(0, laatst + tussentijd - nu());
    timer = setTimeout(() => {
      timer = null;
      void verstuur();
    }, uitstel);
  };

  const verstuur = async () => {
    if (gestopt || bezig || !wachtend) return;
    const nuAanDeBeurt = wachtend;
    wachtend = null;
    bezig = true;
    laatst = nu();
    status("bezig");
    try {
      await stuur(nuAanDeBeurt.waarde);
      mislukt = 0;
      if (!wachtend) status("rust");
    } catch {
      mislukt++;
      // niets nieuwers gekomen: dezelfde waarde nog eens
      wachtend ??= nuAanDeBeurt;
      status("fout");
    } finally {
      bezig = false;
      plan();
      klaar();
    }
  };

  return {
    zet(waarde) {
      if (gestopt) return;
      wachtend = { waarde };
      // een nieuwe keuze na een fout: meteen proberen, niet de volle wachttijd uitzitten
      if (mislukt && timer) {
        clearTimeout(timer);
        timer = null;
        mislukt = 1;
      }
      plan();
    },
    leeg: () => new Promise<void>((ok) => (wachtend || bezig ? wachters.push(ok) : ok())),
    stop() {
      gestopt = true;
      if (timer) clearTimeout(timer);
      wachtend = null;
      wachters.forEach((f) => f());
    },
  };
}
