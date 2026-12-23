/**
 * De twee openbare gegevens van het Supabase-project. De publishable key mag in de browser: wat
 * iemand ermee kan, bepalen de policies in de database (supabase/migrations). De secret key komt
 * in de app niet voor; alleen scripts/gebruiker-aanmaken.mjs gebruikt hem, vanaf de computer van de beheerder.
 */
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_KEY ?? "";

export const supabaseIngesteld = () => SUPABASE_URL !== "" && SUPABASE_KEY !== "";
