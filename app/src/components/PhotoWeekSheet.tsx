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

/** Drag the photo around inside the banner-shaped frame, zoom with the buttons. `onChange` gets the part showing. */
function CropBox({ uri, width, onChange }: { uri: string; width: number; onChange: (r: { sx: number; sy: number; sw: number; sh: number }) => void }) {
  const c = useColors();
  const H = Math.round(width * RATIO);
  const [nat, setNat] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [off, setOff] = useState({ x: 0, y: 0 });
  const g = useRef({ x: 0, y: 0, ox: 0, oy: 0 });
  useEffect(() => { Image.getSize(uri, (w, h) => setNat({ w, h }), () => setNat({ w: 4, h: 3 })); setZoom(1); setOff({ x: 0, y: 0 }); }, [uri]);
  const s = nat ? Math.max(width / nat.w, H / nat.h) * zoom : 1;
  const dw = (nat?.w ?? 0) * s, dh = (nat?.h ?? 0) * s;
  const clamp = (o: { x: number; y: number }) => ({ x: Math.max(-(dw - width) / 2, Math.min((dw - width) / 2, o.x)), y: Math.max(-(dh - H) / 2, Math.min((dh - H) / 2, o.y)) });
  const o = clamp(off);
  const left = (width - dw) / 2 + o.x, top = (H - dh) / 2 + o.y;
  useEffect(() => { if (nat) onChange({ sx: -left / s, sy: -top / s, sw: width / s, sh: H / s }); }, [nat, left, top, s]);   // eslint-disable-line react-hooks/exhaustive-deps
  const pt = (e: any) => { const t = e.nativeEvent.touches?.[0] ?? e.nativeEvent; return { x: t.pageX as number, y: t.pageY as number }; };
  const zb = { width: 40, height: 40, borderRadius: 20, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" } as const;
  return (
    <View style={{ gap: 10 }}>
      <View
        onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true} onResponderTerminationRequest={() => false}
        onResponderGrant={(e) => { const p = pt(e); g.current = { x: p.x, y: p.y, ox: o.x, oy: o.y }; }}
        onResponderMove={(e) => { const p = pt(e); setOff(clamp({ x: g.current.ox + p.x - g.current.x, y: g.current.oy + p.y - g.current.y })); }}
        style={{ width, height: H, borderRadius: 18, overflow: "hidden", backgroundColor: c.soft }}>
        {nat ? <Image source={{ uri }} style={{ position: "absolute", left, top, width: dw, height: dh }} /> : null}
        <View pointerEvents="none" style={{ position: "absolute", left: 10, bottom: 10, height: 24, paddingHorizontal: 9, borderRadius: 12, backgroundColor: "rgba(30,20,15,0.5)", justifyContent: "center" }}><T size={11.5} weight="bold" color="#fffdf6">drag to move</T></View>
      </View>
      <Row gap={10} style={{ justifyContent: "center" }}>
        <Pressable accessibilityLabel="Zoom out" disabled={zoom <= 1} onPress={() => setZoom(Math.max(1, +(zoom - 0.25).toFixed(2)))} style={[zb, { opacity: zoom <= 1 ? 0.4 : 1 }]}><T size={20} weight="black">−</T></Pressable>
        <T size={13} weight="bold" color={c.muted2} style={{ width: 96, textAlign: "center" }}>this is how it shows as the banner</T>
        <Pressable accessibilityLabel="Zoom in" disabled={zoom >= 3} onPress={() => setZoom(Math.min(3, +(zoom + 0.25).toFixed(2)))} style={[zb, { opacity: zoom >= 3 ? 0.4 : 1 }]}><Icon name="plus" size={16} color={c.ink} /></Pressable>
      </Row>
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
