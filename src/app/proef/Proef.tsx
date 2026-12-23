"use client";

import { useState } from "react";
import Samensteller from "@/onderdelen/Samensteller";
import { isProductId } from "@/producten";
import { beginStaat, leesStaat, type SessieStaat } from "@/sessie/staat";
import { Logo, THEMA } from "@/thema";

function begin(product?: string, ruw?: string): SessieStaat {
  if (ruw) {
    try {
      const s = leesStaat(JSON.parse(ruw));
      if (s) return s;
    } catch {
      // geen geldige JSON: de standaard
    }
  }
  return beginStaat(isProductId(product) ? product : undefined);
}

export default function Proef({ product, staat: ruw }: { product?: string; staat?: string }) {
  const [staat, setStaat] = useState<SessieStaat>(() => begin(product, ruw));
  return (
    <>
      <header className="as-kop">
        <span className="as-kop__merk">
          <Logo /> {THEMA.naam}
        </span>
        <span className="as-kop__midden">Proefpagina: zonder sessie, niets wordt opgeslagen of gedeeld</span>
      </header>
      <Samensteller staat={staat} zetStaat={setStaat} />
    </>
  );
}
