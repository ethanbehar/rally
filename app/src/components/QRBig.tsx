// A code shown large, for putting up on a screen at a meeting or saving into a slide or a flyer.
import qrcode from "qrcode-generator";
import { Platform, View, useWindowDimensions } from "react-native";
import { QR } from "@/components/QR";
import { Button, Sheet, T, useToast } from "@/components/ui";
import { useColors, rad, fx } from "@/lib/theme";

/** Draws the code as a picture and downloads it (web). 1200px, cream card, the title under it. */
function savePng(value: string, title: string, sub: string) {
  const q = qrcode(0, "M"); q.addData(value); q.make();
  const n = q.getModuleCount(), S = 1200, pad = 110, u = (S - pad * 2) / n;
  const cv = document.createElement("canvas"); cv.width = S; cv.height = S + 190;
  const g = cv.getContext("2d")!;
  g.fillStyle = fx.cream; g.fillRect(0, 0, cv.width, cv.height);
  g.fillStyle = fx.ink;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) g.fillRect(pad + x * u, pad + y * u, u + 0.6, u + 0.6);
  g.textAlign = "center";
  g.font = "700 58px Outfit_700Bold, system-ui, sans-serif"; g.fillText(title.length > 34 ? title.slice(0, 33) + "…" : title, S / 2, S + 40);
  g.font = "500 36px Figtree_500Medium, system-ui, sans-serif"; g.fillStyle = "#8A6450"; g.fillText(sub, S / 2, S + 110);
  const a = document.createElement("a"); a.href = cv.toDataURL("image/png"); a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40) || "rally"}-qr.png`; a.click();
}

export function QRBig({ open, onClose, value, title, sub }: { open: boolean; onClose: () => void; value: string; title: string; sub: string }) {
  const c = useColors();
  const toast = useToast();
  const { width } = useWindowDimensions();
  const size = Math.min(width - 72, 340);
  return (
    <Sheet open={open} onClose={onClose} max="92%">
      <View style={{ alignItems: "center", gap: 10, paddingVertical: 4 }}>
        <T size={22} weight="display" asis center>{title}</T>
        <View style={{ padding: 10, borderRadius: rad.xl, backgroundColor: fx.cream }}><QR value={value} size={size} /></View>
        <T size={13.5} color={c.muted2} center>{sub}</T>
      </View>
      {Platform.OS === "web" ? <Button kind="soft" icon="download" label="save as a picture" onPress={() => { try { savePng(value, title, sub); toast("saved · drop it into your slides or flyer"); } catch { toast("couldn't save it · take a screenshot instead"); } }} /> : null}
    </Sheet>
  );
}
