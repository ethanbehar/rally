// The main colour of a picture, for washing the page it sits on in that colour (the way a lock screen takes on the
// album art). Web only: the picture is drawn tiny on a canvas and averaged. Anything that goes wrong means no tint.
import { useEffect, useState } from "react";
import { Platform } from "react-native";

const seen = new Map<string, string | null>();
export function useImageTint(url?: string | null, alpha = 0.34): string | null {
  const [tint, setTint] = useState<string | null>(url ? seen.get(url) ?? null : null);
  useEffect(() => {
    if (!url || Platform.OS !== "web" || typeof document === "undefined") { setTint(null); return; }
    if (seen.has(url)) { setTint(seen.get(url) ?? null); return; }
    let off = false;
    const img = new window.Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const cv = document.createElement("canvas"); cv.width = 16; cv.height = 16;
        const cx = cv.getContext("2d"); if (!cx) return;
        cx.drawImage(img, 0, 0, 16, 16);
        const d = cx.getImageData(0, 0, 16, 16).data;
        let r = 0, g = 0, b = 0, n = 0;
        for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
        const out = `rgba(${Math.round(r / n)},${Math.round(g / n)},${Math.round(b / n)},${alpha})`;
        seen.set(url, out); if (!off) setTint(out);
      } catch { seen.set(url, null); }
    };
    img.onerror = () => { seen.set(url, null); };
    img.src = url;
    return () => { off = true; };
  }, [url, alpha]);
  return tint;
}
