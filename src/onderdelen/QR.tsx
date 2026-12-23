import qrcode from "qrcode-generator";

/** Een QR-code als SVG (scherp op elke grootte, geen netwerk nodig). */
export default function QR({ tekst, grootte = 220, label }: { tekst: string; grootte?: number; label: string }) {
  const qr = qrcode(0, "M");
  qr.addData(tekst);
  qr.make();
  const n = qr.getModuleCount();
  const rand = 2;
  let pad = "";
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) pad += `M${x + rand} ${y + rand}h1v1h-1z`;
  return (
    <svg className="as-qr" width={grootte} height={grootte} viewBox={`0 0 ${n + 2 * rand} ${n + 2 * rand}`} role="img" aria-label={label} shapeRendering="crispEdges">
      <rect width="100%" height="100%" fill="#fff" />
      <path d={pad} fill="#000" />
    </svg>
  );
}
