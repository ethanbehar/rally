import qrcode from "qrcode-generator";
import { useMemo } from "react";
import Svg, { Rect } from "react-native-svg";

import { fx } from "@/lib/theme";
/** A scannable code for a link, drawn in the app's ink on paper. */
export function QR({ value, size = 220, ink = fx.ink, paper = fx.cream }: { value: string; size?: number; ink?: string; paper?: string }) {
  const cells = useMemo(() => {
    const q = qrcode(0, "M"); q.addData(value); q.make();
    const n = q.getModuleCount();
    const out: { x: number; y: number }[] = [];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) out.push({ x, y });
    return { n, out };
  }, [value]);
  const pad = 2, u = size / (cells.n + pad * 2);
  return (
    <Svg width={size} height={size} accessibilityLabel="QR code">
      <Rect width={size} height={size} rx={14} fill={paper} />
      {cells.out.map((c) => <Rect key={c.x + "-" + c.y} x={(c.x + pad) * u} y={(c.y + pad) * u} width={u + 0.4} height={u + 0.4} fill={ink} />)}
    </Svg>
  );
}
