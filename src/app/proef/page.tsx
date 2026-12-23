import { notFound } from "next/navigation";
import Proef from "./Proef";

export const metadata = { title: "Proef" };

/**
 * Alleen voor ontwikkelen: het samenstellersscherm zonder sessie en zonder Supabase, om de vijf
 * producten te bekijken en naast het origineel te leggen. In productie bestaat deze pagina niet,
 * tenzij PROEF=1 is gezet.
 *
 * ?product=cube begint bij dat product; ?staat=<json> bij een hele staat (voor de vergelijkingsbeelden).
 */
export default async function Page({ searchParams }: { searchParams: Promise<{ product?: string; staat?: string }> }) {
  if (process.env.NODE_ENV === "production" && process.env.PROEF !== "1") notFound();
  const { product, staat } = await searchParams;
  return <Proef product={product} staat={staat} />;
}
