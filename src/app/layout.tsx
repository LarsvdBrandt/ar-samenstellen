import type { Metadata, Viewport } from "next";
import { cssVariabelen, THEMA } from "@/thema";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: THEMA.naam, template: `%s · ${THEMA.naam}` },
  description: THEMA.ondertitel,
  // een intern hulpmiddel: nergens in zoekmachines (de klantpagina zet dit nog eens expliciet)
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: THEMA.kleuren.inkt900 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="nl" style={cssVariabelen()}>
      <body>{children}</body>
    </html>
  );
}
