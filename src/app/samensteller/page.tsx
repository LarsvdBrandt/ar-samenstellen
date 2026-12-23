import { redirect } from "next/navigation";
import { serverClient } from "@/supabase/server";
import Overzicht, { type SessieRij } from "./Overzicht";

export const metadata = { title: "Sessies" };

export default async function Page() {
  const supabase = await serverClient();
  const { data: gebruiker } = await supabase.auth.getUser();
  if (!gebruiker.user) redirect("/inloggen");
  const { data, error } = await supabase
    .from("sessies")
    .select("id, opslag, staat, versie, gemaakt_op, gewijzigd_op, gesloten_op, ar_opgeruimd_op")
    .order("gemaakt_op", { ascending: false })
    .limit(100);
  return <Overzicht email={gebruiker.user.email ?? ""} sessies={(data ?? []) as SessieRij[]} fout={error ? "De sessies konden niet worden opgehaald." : null} />;
}
