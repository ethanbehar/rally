// "submit photo of the week" from the home page: the theme, pick a photo, crop it to the banner's shape, send it in.
import * as ImagePicker from "expo-image-picker";
import { useEffect, useRef, useState } from "react";
import { Image, Platform, Pressable, Text, View, useWindowDimensions } from "react-native";
import { Icon } from "@/components/Icon";
import { Row, Sheet, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { friendlyError, uploadImage } from "@/lib/supabase";
import { useColors } from "@/lib/theme";

const RATIO = 0.64;   // the home banner's height over its width

/** The whole photo, with a banner-shaped frame laid over it: drag the frame to choose the part, drag its corner
 *  to make it bigger or smaller. Everything outside the frame is dimmed. `onChange` gets the chosen part in the
 *  photo's own pixels. */
function CropBox({ uri, width, onChange }: { uri: string; width: number; onChange: (r: { sx: number; sy: number; sw: number; sh: number }) => void }) {
  const [nat, setNat] = useState<{ w: number; h: number } | null>(null);
  const [box, setBox] = useState({ x: 0, y: 0, w: 0 });   // the frame, in screen points inside the photo
  useEffect(() => { setNat(null); Image.getSize(uri, (w, h) => setNat({ w, h }), () => setNat({ w: 4, h: 3 })); }, [uri]);
  // the photo is shown whole: as wide as the sheet, or shorter if it's a tall one
  const fit = nat ? Math.min(width / nat.w, 400 / nat.h) : 1;
  const dw = (nat?.w ?? 0) * fit, dh = (nat?.h ?? 0) * fit;
  const maxW = Math.min(dw, dh / RATIO);
  useEffect(() => { if (nat) setBox({ w: maxW, x: (dw - maxW) / 2, y: (dh - maxW * RATIO) / 2 }); }, [nat, dw, dh]);   // eslint-disable-line react-hooks/exhaustive-deps
  const bh = box.w * RATIO;
  useEffect(() => { if (nat && box.w) onChange({ sx: box.x / fit, sy: box.y / fit, sw: box.w / fit, sh: bh / fit }); }, [nat, box.x, box.y, box.w]);   // eslint-disable-line react-hooks/exhaustive-deps
  const g = useRef({ x: 0, y: 0, bx: 0, by: 0, bw: 0, mode: "move" as "move" | "size" });
  const pt = (e: any) => { const t = e.nativeEvent.touches?.[0] ?? e.nativeEvent.changedTouches?.[0] ?? e.nativeEvent; return { x: t.pageX as number, y: t.pageY as number }; };
  const clampBox = (b: { x: number; y: number; w: number }) => { const w = Math.max(maxW * 0.35, Math.min(maxW, b.w)); return { w, x: Math.max(0, Math.min(dw - w, b.x)), y: Math.max(0, Math.min(dh - w * RATIO, b.y)) }; };
  // touches here are ours alone: they must not scroll the sheet, pull it down, or reach the page behind
  const grab = (mode: "move" | "size") => ({
    onTouchStart: (e: any) => { e.stopPropagation(); const p = pt(e); g.current = { x: p.x, y: p.y, bx: box.x, by: box.y, bw: box.w, mode }; },
    onTouchMove: (e: any) => {
      e.stopPropagation(); const p = pt(e), c = g.current, dx = p.x - c.x, dy = p.y - c.y;
      if (c.mode === "move") setBox(clampBox({ w: c.bw, x: c.bx + dx, y: c.by + dy }));
      else { const w = Math.max(maxW * 0.35, Math.min(maxW, dw - c.bx, (dh - c.by) / RATIO, c.bw + Math.max(dx, dy / RATIO))); setBox({ x: c.bx, y: c.by, w }); }
    },
    onTouchEnd: (e: any) => e.stopPropagation(),
  });
  const dim = "rgba(20,14,10,0.55)";
  const still = Platform.OS === "web" ? ({ touchAction: "none" } as object) : null;
  if (!nat) return <View style={{ height: 200, alignItems: "center", justifyContent: "center" }}><T size={13} color="#8f8986">loading your photo…</T></View>;
  return (
    <View style={[{ width: dw, height: dh, alignSelf: "center", borderRadius: 14, overflow: "hidden" }, still]}>
      <Image source={{ uri }} style={{ width: dw, height: dh }} />
      <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 0, height: box.y, backgroundColor: dim }} />
      <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: box.y + bh, bottom: 0, backgroundColor: dim }} />
      <View pointerEvents="none" style={{ position: "absolute", left: 0, width: box.x, top: box.y, height: bh, backgroundColor: dim }} />
      <View pointerEvents="none" style={{ position: "absolute", left: box.x + box.w, right: 0, top: box.y, height: bh, backgroundColor: dim }} />
      <View {...grab("move")} style={[{ position: "absolute", left: box.x, top: box.y, width: box.w, height: bh, borderWidth: 2, borderColor: "#fffdf6", borderRadius: 6 }, still]}>
        <View pointerEvents="none" style={{ position: "absolute", left: "33.3%", top: 0, bottom: 0, width: 1, backgroundColor: "rgba(255,253,246,0.45)" }} />
        <View pointerEvents="none" style={{ position: "absolute", left: "66.6%", top: 0, bottom: 0, width: 1, backgroundColor: "rgba(255,253,246,0.45)" }} />
        <View pointerEvents="none" style={{ position: "absolute", top: "33.3%", left: 0, right: 0, height: 1, backgroundColor: "rgba(255,253,246,0.45)" }} />
        <View pointerEvents="none" style={{ position: "absolute", top: "66.6%", left: 0, right: 0, height: 1, backgroundColor: "rgba(255,253,246,0.45)" }} />
        <View {...grab("size")} accessibilityLabel="Resize the crop" style={[{ position: "absolute", right: -14, bottom: -14, width: 44, height: 44, alignItems: "center", justifyContent: "center" }, still]}>
          <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: "#fffdf6", borderWidth: 2, borderColor: "#4E4440" }} />
        </View>
      </View>
    </View>
  );
}

/** Cut the chosen part out in the browser, as a jpeg the uploader can send. */
async function cropOnWeb(uri: string, r: { sx: number; sy: number; sw: number; sh: number }): Promise<string> {
  const img = await new Promise<HTMLImageElement>((ok, no) => { const i = new window.Image(); i.onload = () => ok(i); i.onerror = no; i.src = uri; });
  const W = Math.min(1600, Math.round(r.sw)), H = Math.round(W * RATIO);
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  cv.getContext("2d")!.drawImage(img, r.sx, r.sy, r.sw, r.sh, 0, 0, W, H);
  return cv.toDataURL("image/jpeg", 0.88);
}

export function PhotoWeekSheet({ open, onClose, theme, onSent }: { open: boolean; onClose: () => void; theme?: string | null; onSent?: (postId: string) => void }) {
  const c = useColors();
  const toast = useToast();
  const { width } = useWindowDimensions();
  const W = Math.min(width, 520) - 32;
  const [uri, setUri] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const rect = useRef<{ sx: number; sy: number; sw: number; sh: number } | null>(null);
  useEffect(() => { if (!open) setUri(null); }, [open]);
  const pick = async () => {
    // the phone app crops in the system's own editor; the web app crops here
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.9, allowsEditing: Platform.OS !== "web", aspect: [25, 16] });
    if (!r.canceled) setUri(r.assets[0].uri);
  };
  const send = async () => {
    if (!uri) return;
    setBusy(true);
    try {
      const final = Platform.OS === "web" && rect.current ? await cropOnWeb(uri, rect.current) : uri;
      const pid = await api.submitPhoto(await uploadImage("media", final, "potw"), "");
      toast("you're in · most upvotes wins next week's banner");
      onClose(); onSent?.(pid);
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  return (
    <Sheet open={open} onClose={onClose}>
      <Text style={{ fontFamily: "Caveat_700Bold", fontSize: 31, lineHeight: 34, color: c.roseInk, transform: [{ rotate: "-2deg" }], alignSelf: "flex-start", marginTop: 2 }}>{uri ? "crop your photo" : "submit photo of the week"}</Text>
      {uri ? (
        <>
          {Platform.OS === "web" ? <CropBox uri={uri} width={W} onChange={(r) => { rect.current = r; }} /> : <Image source={{ uri }} style={{ width: W, height: Math.round(W * RATIO), borderRadius: 18 }} />}
          <T size={12.5} color={c.muted2} center>drag the frame to choose the banner · drag its corner to resize</T>
          <Pressable onPress={pick} style={{ alignSelf: "center", paddingVertical: 4 }}><T size={13} weight="bold" color={c.muted2}>pick a different photo</T></Pressable>
        </>
      ) : (
        <>
          <T size={14} color={c.muted2} style={{ lineHeight: 20 }}>the best campus photo becomes rally's banner for the week. finalists go to a vote. make sure everyone in it is cool with it.</T>
          <View style={{ paddingVertical: 12, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1, borderColor: c.line, gap: 2 }}>
            <T size={11.5} weight="black" color={c.muted2} style={{ letterSpacing: 0.8, textTransform: "uppercase" }}>this week's theme</T>
            <T size={18} weight="black">{theme || "anything on campus"}</T>
            <T size={12.5} color={c.muted2}>taken this week · one per person</T>
          </View>
          <Pressable accessibilityLabel="Add a photo" onPress={pick} style={({ pressed }) => ({ height: 150, borderRadius: 18, borderWidth: 1.5, borderStyle: "dashed", borderColor: c.line, alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: pressed ? c.press : "transparent" })}>
            <Icon name="camera" size={24} color={c.muted2} />
            <T size={14} weight="bold" color={c.muted2}>tap to add a photo</T>
          </Pressable>
        </>
      )}
      <Pressable accessibilityRole="button" disabled={!uri || busy} onPress={send} style={({ pressed }) => ({ height: 50, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: uri ? c.ink : c.soft, opacity: pressed || busy ? 0.9 : 1 })}>
        <T size={15} weight="bold" color={uri ? c.bg : c.faint}>{busy ? "sending…" : "submit for next week"}</T>
      </Pressable>
    </Sheet>
  );
}
