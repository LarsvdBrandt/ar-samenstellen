import { notFound, redirect } from "next/navigation";
import { leesStaat } from "@/sessie/staat";
import { serverClient } from "@/supabase/server";
import SessieScherm from "./SessieScherm";

export const metadata = { title: "Sessie" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supabase = await serverClient();
  const { data: gebruiker } = await supabase.auth.getUser();
  if (!gebruiker.user) redirect("/inloggen");
  // de policy laat alleen eigen sessies zien: een sessie van een ander bestaat hier niet
  const { data } = await supabase.from("sessies").select("id, token, opslag, staat, versie, ar_hashes, gesloten_op").eq("id", id).maybeSingle();
  if (!data) notFound();
  const staat = leesStaat(data.staat);
  if (!staat) notFound();
  return (
    <SessieScherm
      email={gebruiker.user.email ?? ""}
      sessie={{ id: data.id, token: data.token, opslag: data.opslag, staat, versie: data.versie, arHashes: data.ar_hashes ?? [], open: !data.gesloten_op }}
      // de link naar de klant: het adres waarop de app publiek staat (zie README), anders dat van dit venster
      basis={process.env.NEXT_PUBLIC_SITE_URL ?? ""}
    />
  );
}
