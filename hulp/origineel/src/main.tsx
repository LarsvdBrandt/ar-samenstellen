import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import VerandaViewer from "@/veranda/VerandaViewer";
import DakkapelViewer from "@/dakkapel/DakkapelViewer";
import RolluikViewer from "@/rolluik/RolluikViewer";
import { DEFAULT_CONFIG as VERANDA } from "@/veranda/options";
import { DEFAULT_CONFIG as CUBE } from "@/cube/options";
import { DEFAULT_CONFIG as LAMEL } from "@/lamellendak/options";
import { DEFAULT_CONFIG as DAKKAPEL } from "@/dakkapel/options";
import { DEFAULT_RAAM } from "@/rolluik/options";
import { buildCube } from "@/cube/model";
import { buildLamellendak } from "@/lamellendak/model";
import "@/veranda/veranda.css";
import "@/rolluik/rolluik.css";

const q = new URLSearchParams(location.search);
const product = q.get("product") ?? "veranda";
const cfg = q.get("config") ? JSON.parse(q.get("config")!) : {};
const doelFocus = q.get("focus") ? { id: q.get("focus") as never, n: 1, evening: q.get("avond") === "1" ? true : undefined } : null;

function App() {
  // de originele viewer volgt alleen een focus die verandert: pas zetten als de viewer er staat
  const [focus, setFocus] = useState<typeof doelFocus>(null);
  useEffect(() => { const t = setTimeout(() => setFocus(doelFocus), 2500); return () => clearTimeout(t); }, []);
  return (
    <section className="og-vc og-rl"><div className="stage">
      {product === "veranda" && <VerandaViewer config={{ ...VERANDA, ...cfg }} focus={focus} />}
      {product === "cube" && <VerandaViewer config={{ ...CUBE, ...cfg }} focus={focus} bouw={buildCube as never} naam="Cube" />}
      {product === "lamellendak" && <VerandaViewer config={{ ...LAMEL, ...cfg }} focus={focus} bouw={buildLamellendak as never} naam="lamellendak" />}
      {product === "dakkapel" && <DakkapelViewer config={{ ...DAKKAPEL, ...cfg }} focus={focus} />}
      {product === "rolluik" && <RolluikViewer raam={{ ...DEFAULT_RAAM, ...cfg }} focus={focus} />}
    </div></section>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
