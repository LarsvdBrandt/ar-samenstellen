/**
 * Rekent de texturen uit `texturen.ts` buiten de hoofdthread uit. Vraag: een lijst namen; antwoord:
 * per naam de pixels (de buffers worden overgedragen, niet gekopieerd).
 */

import { pixels, SETS, type SetNaam } from "./texturen";

const ctx = self as unknown as {
  onmessage: ((e: MessageEvent<SetNaam[]>) => void) | null;
  postMessage(msg: unknown, transfer: Transferable[]): void;
};

ctx.onmessage = (e) => {
  for (const naam of e.data) {
    const px = pixels(SETS[naam]);
    ctx.postMessage({ naam, ...px }, [px.map.buffer, px.nor.buffer, px.orm.buffer]);
  }
};
