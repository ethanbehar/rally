// "submit photo of the week" from the home page: the theme, pick a photo, crop it to the banner's shape, send it in.
import * as ImagePicker from "expo-image-picker";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { publicUrl } from "@/lib/supabase";
import { Image, Platform, Pressable, Text, View, useWindowDimensions } from "react-native";
import { Icon } from "@/components/Icon";
import { LinearGradient } from "expo-linear-gradient";
import { Row, Sheet, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { friendlyError, uploadImage } from "@/lib/supabase";
import { useColors, rad, fx } from "@/lib/theme";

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
    <View style={[{ width: dw, height: dh, alignSelf: "center", borderRadius: rad.md, overflow: "hidden" }, still]}>
      <Image source={{ uri }} style={{ width: dw, height: dh }} />
      <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 0, height: box.y, backgroundColor: dim }} />
      <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: box.y + bh, bottom: 0, backgroundColor: dim }} />
      <View pointerEvents="none" style={{ position: "absolute", left: 0, width: box.x, top: box.y, height: bh, backgroundColor: dim }} />
      <View pointerEvents="none" style={{ position: "absolute", left: box.x + box.w, right: 0, top: box.y, height: bh, backgroundColor: dim }} />
      <View {...grab("move")} style={[{ position: "absolute", left: box.x, top: box.y, width: box.w, height: bh, borderWidth: 2, borderColor: fx.cream, borderRadius: 6 }, still]}>
        <View pointerEvents="none" style={{ position: "absolute", left: "33.3%", top: 0, bottom: 0, width: 1, backgroundColor: "rgba(255,253,246,0.45)" }} />
        <View pointerEvents="none" style={{ position: "absolute", left: "66.6%", top: 0, bottom: 0, width: 1, backgroundColor: "rgba(255,253,246,0.45)" }} />
        <View pointerEvents="none" style={{ position: "absolute", top: "33.3%", left: 0, right: 0, height: 1, backgroundColor: "rgba(255,253,246,0.45)" }} />
        <View pointerEvents="none" style={{ position: "absolute", top: "66.6%", left: 0, right: 0, height: 1, backgroundColor: "rgba(255,253,246,0.45)" }} />
        <View {...grab("size")} accessibilityLabel="Resize the crop" style={[{ position: "absolute", right: -14, bottom: -14, width: 44, height: 44, alignItems: "center", justifyContent: "center" }, still]}>
          <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: fx.cream, borderWidth: 2, borderColor: fx.ink }} />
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
  const st = useQuery({ queryKey: ["potwStatus"], queryFn: api.potwStatus, enabled: open });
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
      toast("you're in · voting opens saturday");
      st.refetch(); onClose(); onSent?.(pid);
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  const BH = Math.round(W * RATIO);
  return (
    <Sheet open={open} onClose={onClose}>
      {/* the title, and where the week is up to: one clear line instead of a timeline */}
      <View style={{ gap: 6 }}>
        <Row gap={10}>
          <T size={22} weight="display" style={{ flex: 1 }}>{uri ? "crop your photo" : "photo of the week"}</T>
          {!uri ? (
            <View style={{ height: 26, paddingHorizontal: 10, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: st.data?.entered ? c.blueTint : c.soft }}>
              {st.data?.entered ? <Icon name="check" size={11} color={c.blueInk} stroke={2.8} /> : <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c.rose }} />}
              <T size={12} weight="bold" color={st.data?.entered ? c.blueInk : c.ink}>{st.data?.entered ? "you're in" : st.data?.voting ? "voting now" : "open till friday night"}</T>
            </View>
          ) : null}
        </Row>
        {!uri && theme ? <T size={14.5} weight="bold" color={c.roseInk} asis>this week: {theme}</T> : null}
      </View>
      {uri ? (
        <>
          {Platform.OS === "web" ? <CropBox uri={uri} width={W} onChange={(r) => { rect.current = r; }} /> : <Image source={{ uri }} style={{ width: W, height: BH, borderRadius: rad.lg }} />}
          <T size={12.5} color={c.muted2} center>drag the frame to choose the banner · drag its corner to resize</T>
          <Pressable onPress={pick} style={{ alignSelf: "center", paddingVertical: 4 }}><T size={13} weight="bold" color={c.muted2}>pick a different photo</T></Pressable>
        </>
      ) : (
        <>
          <T size={14} color={c.muted2} style={{ lineHeight: 20 }}>one from your camera roll is perfect. send it by friday night, everyone votes over the weekend, and the winner is everyone's home banner all next week.</T>
          {/* the drop spot is the banner's own shape, so you can picture it up there */}
          <Pressable accessibilityLabel="Add a photo" onPress={pick} style={({ pressed }) => ({ height: Math.min(BH, 210), borderRadius: rad.xl, overflow: "hidden", alignItems: "center", justifyContent: "center", gap: 10, transform: [{ scale: pressed ? 0.98 : 1 }] })}>
            <LinearGradient colors={[c.pinkTint, c.blueTint]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }} />
            <View style={{ position: "absolute", left: 8, right: 8, top: 8, bottom: 8, borderRadius: rad.md, borderWidth: 1.5, borderStyle: "dashed", borderColor: c.line }} />
            <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: c.card, alignItems: "center", justifyContent: "center", shadowColor: fx.shadow, shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 3 } }}><Icon name="camera" size={22} color={c.ink} /></View>
            <View style={{ alignItems: "center", gap: 1 }}>
              <T size={15} weight="black">{st.data?.entered ? "swap in a different photo" : "add your photo"}</T>
              <T size={12.5} color={c.muted2}>{theme ? "anything from this semester that fits the theme" : "anything from this semester"}</T>
            </View>
          </Pressable>
          <T size={12} color={c.muted2}>one photo each · a new one replaces yours · make sure everyone in it is cool with it</T>
        </>
      )}
      <Pressable accessibilityRole="button" disabled={!uri || busy} onPress={send} style={({ pressed }) => ({ height: 50, borderRadius: rad.md, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: uri ? "transparent" : c.soft, transform: [{ scale: pressed ? 0.98 : 1 }], opacity: busy ? 0.8 : 1 })}>
        {uri ? <LinearGradient colors={[c.pink, c.blue]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }} /> : null}
        <T size={15} weight="bold" color={uri ? c.ink : c.faint}>{busy ? "sending…" : st.data?.entered ? "swap it in" : "send it in"}</T>
      </Pressable>
    </Sheet>
  );
}


/** Two entries side by side inside the daily drop: tap the one you'd put on the banner. */
export function PotwPair({ pair, onDone, height = 150 }: { pair: api.PotwPairItem[]; onDone: () => void; height?: number }) {
  const c = useColors();
  const toast = useToast();
  const [picked, setPicked] = useState<string | null>(null);
  const [a, b] = pair;
  useEffect(() => { setPicked(null); }, [a?.id, b?.id]);
  if (!a || !b) return null;
  const round = a.round ?? 1, rounds = Math.max(round, a.rounds ?? 1);
  const choose = async (w: string, l: string) => {
    if (picked) return;
    setPicked(w);
    try { await api.potwPick(w, l); } catch (e) { toast(friendlyError(e)); }
    // a moment to see your pick and whose photos they were, then the next pair
    setTimeout(onDone, 1300);
  };
  const flag = async (id: string) => { try { await api.potwFlag(id); toast("thanks · we'll take a look"); onDone(); } catch (e) { toast(friendlyError(e)); } };
  const tile = (me: api.PotwPairItem, other: api.PotwPairItem, tilt: number, letter: string) => {
    const mine = picked === me.id;
    return (
      <Pressable accessibilityLabel={`Pick photo ${letter}`} accessibilityState={{ selected: mine }} onPress={() => choose(me.id, other.id)} onLongPress={() => flag(me.id)}
        style={({ pressed }) => ({ flex: 1, padding: 5, borderRadius: 4, backgroundColor: fx.cream, borderWidth: 2, borderColor: mine ? c.rose : "transparent", opacity: picked && !mine ? 0.45 : 1, transform: [{ rotate: `${tilt}deg` }, { scale: pressed || mine ? 0.97 : 1 }], shadowColor: "#3a2a20", shadowOpacity: 0.14, shadowRadius: 5, shadowOffset: { width: 0, height: 3 }, elevation: 2 })}>
        <View style={{ height, borderRadius: 2, overflow: "hidden", backgroundColor: c.soft }}>
          <Image source={{ uri: publicUrl("media", me.image_path)! }} style={{ width: "100%", height: "100%" }} resizeMode="cover" />
          {mine ? (
            <View style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: "rgba(200,135,139,0.25)", alignItems: "center", justifyContent: "center" }}>
              <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: c.rose, alignItems: "center", justifyContent: "center", borderWidth: 3, borderColor: fx.cream }}><Icon name="check" size={24} color={fx.cream} stroke={3} /></View>
            </View>
          ) : null}
        </View>
        {/* the polaroid's strip: a letter while you choose, then whose photo it was */}
        <View style={{ height: 24, alignItems: "center", justifyContent: "center" }}>
          <T size={13} weight="black" color={picked ? c.ink : c.muted2} asis lines={1}>{picked ? (me.author ? `${me.author}'s` : "photo " + letter.toLowerCase()) : `photo ${letter.toLowerCase()}`}</T>
        </View>
      </Pressable>
    );
  };
  return (
    <View style={{ gap: 8 }}>
      <Row gap={8}>
        <T size={12.5} weight="black" color={c.butterInk}>round {round} of {rounds}</T>
        <View style={{ flexDirection: "row", gap: 4, flex: 1 }}>
          {Array.from({ length: rounds }, (_, i) => <View key={i} style={{ flex: 1, maxWidth: 18, height: 5, borderRadius: 3, backgroundColor: i < round - 1 || (i === round - 1 && picked) ? c.butterInk : "rgba(138,90,18,0.2)" }} />)}
        </View>
      </Row>
      <Row gap={12} style={{ paddingVertical: 2 }}>{tile(a, b, -1.6, "A")}{tile(b, a, 1.4, "B")}</Row>
    </View>
  );
}

/** Friday to Sunday, in the feed: two entries side by side, tap the one that should be next week's banner. A few
 *  pairs each and you're done; nobody has to scroll through every entry. */
export function PotwVoteCard({ pair, onDone }: { pair: { id: string; image_path: string }[]; onDone: () => void }) {
  const c = useColors();
  const toast = useToast();
  const [picked, setPicked] = useState<string | null>(null);
  const [a, b] = pair;
  useEffect(() => { setPicked(null); }, [a?.id, b?.id]);
  if (!a || !b) return null;
  const choose = async (w: string, l: string) => {
    if (picked) return;
    setPicked(w);
    try { await api.potwPick(w, l); } catch (e) { toast(friendlyError(e)); }
    setTimeout(onDone, 650);
  };
  const flag = async (id: string) => { try { await api.potwFlag(id); toast("thanks · we'll take a look"); onDone(); } catch (e) { toast(friendlyError(e)); } };
  const tile = (me: { id: string; image_path: string }, other: { id: string; image_path: string }) => (
    <Pressable accessibilityLabel="Pick this photo" onPress={() => choose(me.id, other.id)} onLongPress={() => flag(me.id)} style={{ flex: 1, height: 150, borderRadius: rad.md, overflow: "hidden", backgroundColor: c.soft, opacity: picked && picked !== me.id ? 0.35 : 1, borderWidth: picked === me.id ? 3 : 0, borderColor: c.rose }}>
      <Image source={{ uri: publicUrl("media", me.image_path)! }} style={{ width: "100%", height: "100%" }} resizeMode="cover" />
      {picked === me.id ? <View style={{ position: "absolute", right: 8, top: 8, width: 26, height: 26, borderRadius: 13, backgroundColor: c.rose, alignItems: "center", justifyContent: "center" }}><Icon name="check" size={14} color={fx.cream} stroke={2.8} /></View> : null}
    </Pressable>
  );
  return (
    <View style={{ padding: 12, gap: 10, borderRadius: rad.md, borderWidth: 1, borderColor: c.div, backgroundColor: c.card }}>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
        <Text maxFontSizeMultiplier={1.3} style={{ fontFamily: "Caveat_700Bold", fontSize: 24, lineHeight: 26, color: c.roseInk }}>photo of the week</Text>
        <T size={12.5} color={c.muted2} style={{ flex: 1 }}>tap the one you'd put on the banner</T>
      </View>
      <Row gap={8}>{tile(a, b)}{tile(b, a)}</Row>
      <T size={11.5} color={c.muted}>voting closes sunday night · hold a photo to report it</T>
    </View>
  );
}
