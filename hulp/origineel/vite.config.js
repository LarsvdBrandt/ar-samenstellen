import react from "@vitejs/plugin-react";
import path from "node:path";
import { defineConfig } from "vite";

// BTN_BRON: de map met de bron van Bouw Team Nederland (zie README.md hiernaast).
const btn = path.resolve(process.env.BTN_BRON ?? "../../../btn-bron");

export default defineConfig({
  plugins: [react()],
  publicDir: path.join(btn, "public"),
  resolve: { alias: { "@": path.join(btn, "src") }, dedupe: ["three", "react", "react-dom"] },
  define: { "process.env.NODE_ENV": JSON.stringify("production"), "process.env.NEXT_PUBLIC_DAKHELLING": JSON.stringify("uit") },
  server: { fs: { allow: [btn, "."] } },
});
