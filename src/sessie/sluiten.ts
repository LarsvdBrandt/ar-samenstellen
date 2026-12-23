import type { SupabaseClient } from "@supabase/supabase-js";

/** Verwijdert alle AR-bestanden van een sessie uit Storage en legt vast dat het gedaan is. */
export async function ruimArOp(client: SupabaseClient, sessie: { id: string; opslag: string }) {
  const bucket = client.storage.from("ar");
  for (;;) {
    const { data, error } = await bucket.list(sessie.opslag, { limit: 100 });
    if (error) throw error;
    if (!data?.length) break;
    const weg = await bucket.remove(data.map((f) => `${sessie.opslag}/${f.name}`));
    if (weg.error) throw weg.error;
  }
  const { error } = await client.rpc("sessie_ar_opgeruimd", { p_id: sessie.id });
  if (error) throw error;
}

/**
 * Sluit een sessie: eerst werkt de link niet meer (en hoort de klant dat), daarna gaan de
 * AR-bestanden weg. Mislukt het opruimen, dan blijft de sessie als "nog op te ruimen" staan en
 * probeert het overzicht het opnieuw.
 */
export async function sluitSessie(client: SupabaseClient, sessie: { id: string; opslag: string }) {
  const { error } = await client.rpc("sessie_sluiten", { p_id: sessie.id });
  if (error) throw error;
  await ruimArOp(client, sessie);
}
