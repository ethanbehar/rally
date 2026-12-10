// A QR code as a file to print: a big, sharp PNG with a white border and, under it, the link written out (so it
// still works if the code doesn't scan). On the web it downloads; in the phone apps it opens the share sheet with
// the image, so it can go to Photos, AirDrop or a print shop.
import qrcode from "qrcode-generator";
import { Platform, Share } from "react-native";

export function qrPngDataUrl(text: string, label?: string, px = 1200): string | null {
  if (Platform.OS !== "web" || typeof document === "undefined") return null;
  const q = qrcode(0, "M"); q.addData(text); q.make();
  const n = q.getModuleCount(), quiet = 4, cell = Math.floor(px / (n + quiet * 2)), side = cell * (n + quiet * 2);
  const foot = label ? Math.round(side * 0.09) : 0;
  const cv = document.createElement("canvas"); cv.width = side; cv.height = side + foot;
  const g = cv.getContext("2d"); if (!g) return null;
  g.fillStyle = "#FFFFFF"; g.fillRect(0, 0, cv.width, cv.height);
  g.fillStyle = "#000000";
  for (let r = 0; r < n; r++) for (let col = 0; col < n; col++) if (q.isDark(r, col)) g.fillRect((col + quiet) * cell, (r + quiet) * cell, cell, cell);
  if (label) {
    g.fillStyle = "#2A211C"; g.textAlign = "center"; g.textBaseline = "middle";
    let size = Math.round(foot * 0.5); g.font = `700 ${size}px system-ui, sans-serif`;
    while (g.measureText(label).width > side * 0.9 && size > 10) { size -= 2; g.font = `700 ${size}px system-ui, sans-serif`; }
    g.fillText(label, side / 2, side + foot * 0.35);
  }
  return cv.toDataURL("image/png");
}

/** Downloads (web) or shares (phone) a printable QR code. `name` is the file name without ".png". */
export async function saveQR(text: string, name: string, label?: string) {
  const url = qrPngDataUrl(text, label);
  if (url) {
    const a = document.createElement("a"); a.href = url; a.download = `${name.replace(/[^\w\- ]+/g, "").trim() || "rally"} qr.png`;
    document.body.appendChild(a); a.click(); a.remove();
    return;
  }
  await Share.share({ message: text });
}
