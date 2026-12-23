"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { samenstellerClient } from "@/supabase/browser";
import { Logo, THEMA } from "@/thema";

/** Inloggen voor samenstellers, met e-mail en wachtwoord. Er is geen registratie: accounts maakt de beheerder aan. */
export default function Inloggen({ ingesteld }: { ingesteld: boolean }) {
  const router = useRouter();
  const [bezig, setBezig] = useState(false);
  const [fout, setFout] = useState<string | null>(null);

  const verstuur = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBezig(true);
    setFout(null);
    const { error } = await samenstellerClient().auth.signInWithPassword({ email: String(f.get("email")), password: String(f.get("wachtwoord")) });
    if (error) {
      setBezig(false);
      setFout(error.status === 400 ? "Het e-mailadres of het wachtwoord klopt niet." : "Inloggen lukt nu niet. Controleer de verbinding en probeer het opnieuw.");
      return;
    }
    router.replace("/samensteller");
    router.refresh();
  };

  return (
    <main className="as-vol">
      <form className="as-inlog" onSubmit={verstuur}>
        <div className="as-inlog__merk">
          <Logo size={40} />
          <div>
            <h1>{THEMA.naam}</h1>
            <p>{THEMA.ondertitel}</p>
          </div>
        </div>
        {!ingesteld ? (
          <p className="as-melding as-melding--fout" role="alert">
            Supabase is nog niet ingesteld. Zet NEXT_PUBLIC_SUPABASE_URL en NEXT_PUBLIC_SUPABASE_KEY in .env.local (zie de README).
          </p>
        ) : (
          <>
            <label className="as-veld">
              <span>E-mailadres</span>
              <input name="email" type="email" autoComplete="username" required autoFocus />
            </label>
            <label className="as-veld">
              <span>Wachtwoord</span>
              <input name="wachtwoord" type="password" autoComplete="current-password" required />
            </label>
            {fout && (
              <p className="as-melding as-melding--fout" role="alert">
                {fout}
              </p>
            )}
            <button className="as-knop" type="submit" disabled={bezig}>
              {bezig ? "Bezig met inloggen…" : "Inloggen"}
            </button>
            <p className="as-inlog__noot">Geen account? Vraag de beheerder om er een aan te maken.</p>
          </>
        )}
      </form>
    </main>
  );
}
