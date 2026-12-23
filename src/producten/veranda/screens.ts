import type { ScreenId, VerandaConfig } from "./options";

/**
 * How the vertical screens are split, as at OG Veranda (RS screen, Serge Ferrari, Somfy io).
 * A screen covers the whole front (veranda width) or a whole side (veranda depth). The widest RS
 * screen is 550 cm: a longer span gets 2 or 3 equal screens side by side, on a shared guide.
 * The prices are in the offerte rules of Reuzenpanda, not here.
 */
export const SCREEN_MAX_WIDTH = 550;
/** Width columns of the price list (cm): a screen is priced at the first column it fits in. */
const SCREEN_COLUMNS = [100, 150, 200, 250, 300, 350, 400, 450, 500, 550];

/** How a span (cm) is screened: how many equal screens, and the price-list column of each one. */
export function screenSplit(span: number) {
  const count = Math.max(1, Math.ceil(span / SCREEN_MAX_WIDTH));
  const column = SCREEN_COLUMNS.find((c) => span / count <= c) ?? SCREEN_MAX_WIDTH;
  return { count, column };
}

/** The span a screen covers: the front is as wide as the veranda, a side as deep. */
export function screenSpan(screen: ScreenId, cfg: Pick<VerandaConfig, "width" | "depth">) {
  return screen === "voor" ? cfg.width : cfg.depth;
}
