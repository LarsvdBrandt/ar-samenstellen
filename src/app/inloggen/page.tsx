import { supabaseIngesteld } from "@/supabase/omgeving";
import Inloggen from "./Inloggen";

export const metadata = { title: "Inloggen" };

export default function Page() {
  return <Inloggen ingesteld={supabaseIngesteld()} />;
}
