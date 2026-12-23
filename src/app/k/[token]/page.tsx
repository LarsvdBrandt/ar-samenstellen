import type { Metadata } from "next";
import { THEMA } from "@/thema";
import KlantScherm from "./KlantScherm";

// De klantlink is een geheim: nooit in zoekmachines. (next.config.ts zet ook de X-Robots-Tag-kop.)
export const metadata: Metadata = {
  title: "Meekijken",
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false, noimageindex: true } },
  referrer: "no-referrer",
};

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  // de server doet niets met het token: de pagina haalt de sessie zelf op, met de rechten van een klant
  return <KlantScherm token={token} naam={THEMA.naam} />;
}
