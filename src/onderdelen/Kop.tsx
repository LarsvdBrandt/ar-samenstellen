"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { samenstellerClient } from "@/supabase/browser";
import { Logo, THEMA } from "@/thema";

/** De kop van de pagina's van de samensteller: merk, wat erbij hoort (`children`) en uitloggen. */
export default function Kop({ email, children, rechts }: { email?: string; children?: ReactNode; rechts?: ReactNode }) {
  const router = useRouter();
  const uit = async () => {
    await samenstellerClient().auth.signOut();
    router.replace("/inloggen");
    router.refresh();
  };
  return (
    <header className="as-kop">
      <Link href="/samensteller" className="as-kop__merk" title="Naar het sessieoverzicht">
        <Logo /> {THEMA.naam}
      </Link>
      <div className="as-kop__midden">{children}</div>
      <div className="as-kop__rechts">
        {rechts}
        {email !== undefined && (
          <button type="button" className="as-knop as-knop--klein as-knop--licht" onClick={uit} title={email}>
            Uitloggen
          </button>
        )}
      </div>
    </header>
  );
}
