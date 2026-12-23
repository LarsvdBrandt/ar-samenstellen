/**
 * Wat de 3D-weergave nodig heeft voor het eerste beeld. Klein en zonder three: RolluikLader laat de
 * browser deze bestanden al ophalen terwijl de pagina nog laadt, in plaats van pas als de 3D-code er is.
 */

/** De vooraf gemaakte WebP-sets uit public/textures/dakkapel die kit.ts laadt (kleur, normaal, ORM). */
export const KIT_SETS = ["lak", "gevelhout", "terras", "hout", "schors"] as const;

/** De zichtbare lucht (de veranda-versie, 2k). */
export const LUCHT_JPG = "/hdri/veranda-lucht.jpg";

export const VOORAF = [
  ...KIT_SETS.flatMap((n) => ["kleur", "normaal", "orm"].map((s) => `/textures/dakkapel/${n}-${s}.webp`)),
  // het omgevingslicht: vaste naam in dakkapel/lucht.ts
  "/hdri/dakkapel-lucht.hdr",
  LUCHT_JPG,
];
