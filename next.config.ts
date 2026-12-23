import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Next waarschuwt in dev als de geïnstalleerde versie een beveiligingsadvies heeft.
  experimental: { agentUpgrade: "security" },
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "no-referrer" },
          // AR loopt via Quick Look (iOS) en Scene Viewer (Android): de pagina zelf vraagt geen camera.
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
      // De klantlink is een geheim: nooit in zoekmachines, nooit als referrer mee naar buiten.
      { source: "/k/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" }] },
    ];
  },
};

export default nextConfig;
