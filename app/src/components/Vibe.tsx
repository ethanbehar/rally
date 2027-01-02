// What draws a page's vibe (lib/vibes.ts): the wrapper that repaints everything inside it, and the parts only these
// pages have: photos laid out like a mess on a table, a film strip, edge to edge, moving words, stickers, "right now".
import { Sideways } from "@/components/Sideways";
import { Pix } from "@/components/Pix";
import { Image } from "expo-image";
import * as Font from "expo-font";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Platform, Pressable, ScrollView, View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { PhotoFx } from "./PhotoFx";
import { Row, T } from "./ui";
import type { BlockItem, OrgPage, PageSection } from "@/lib/api";
import { ownClip } from "@/lib/orgBlocks";
import { publicUrl } from "@/lib/supabase";
import { LetterCtx, PaintCtx, rad, useColors } from "@/lib/theme";
import { backOf, hotOf, lean, mix, onHotOf, paintOf, rnd, shapeOf, toneOf, VIBE_CSS, vibeKey, vibeOf, type Shape, type Vibe } from "@/lib/vibes";

// the lettering only comes down when a page that uses it is opened
const face = (n: string, from: () => Promise<unknown>) => async () => Font.loadAsync({ [n]: ((await from()) as Record<string, number>)[n] });
const FACES: Record<string, () => Promise<unknown>> = {
  Anton_400Regular: face("Anton_400Regular", () => import("@expo-google-fonts/anton")),
  PoiretOne_400Regular: face("PoiretOne_400Regular", () => import("@expo-google-fonts/poiret-one")),
  BebasNeue_400Regular: face("BebasNeue_400Regular", () => import("@expo-google-fonts/bebas-neue")),
  Italiana_400Regular: face("Italiana_400Regular", () => import("@expo-google-fonts/italiana")),
  JosefinSans_300Light: face("JosefinSans_300Light", () => import("@expo-google-fonts/josefin-sans")),
  BowlbyOne_400Regular: face("BowlbyOne_400Regular", () => import("@expo-google-fonts/bowlby-one")),
  PlayfairDisplay_700Bold: face("PlayfairDisplay_700Bold", () => import("@expo-google-fonts/playfair-display")),
  CourierPrime_700Bold: async () => { const m = await import("@expo-google-fonts/courier-prime"); await Font.loadAsync({ CourierPrime_400Regular: m.CourierPrime_400Regular, CourierPrime_700Bold: m.CourierPrime_700Bold }); },
  ArchivoBlack_400Regular: face("ArchivoBlack_400Regular", () => import("@expo-google-fonts/archivo-black")),
  AbrilFatface_400Regular: face("AbrilFatface_400Regular", () => import("@expo-google-fonts/abril-fatface")),
  Caveat_700Bold: face("Caveat_700Bold", () => import("@expo-google-fonts/caveat")),
  SpaceGrotesk_400Regular: face("SpaceGrotesk_400Regular", () => import("@expo-google-fonts/space-grotesk")),
  SpaceGrotesk_700Bold: face("SpaceGrotesk_700Bold", () => import("@expo-google-fonts/space-grotesk")),
  Lora_400Regular: face("Lora_400Regular", () => import("@expo-google-fonts/lora")),
  Lora_700Bold: face("Lora_700Bold", () => import("@expo-google-fonts/lora")),
  CourierPrime_400Regular: face("CourierPrime_400Regular", () => import("@expo-google-fonts/courier-prime")),
  Shrikhand_400Regular: face("Shrikhand_400Regular", () => import("@expo-google-fonts/shrikhand")),
  Oswald_600SemiBold: face("Oswald_600SemiBold", () => import("@expo-google-fonts/oswald")),
  Poppins_700Bold: face("Poppins_700Bold", () => import("@expo-google-fonts/poppins")),
  Poppins_400Regular: face("Poppins_400Regular", () => import("@expo-google-fonts/poppins")),
  LilitaOne_400Regular: face("LilitaOne_400Regular", () => import("@expo-google-fonts/lilita-one")),
  Righteous_400Regular: face("Righteous_400Regular", () => import("@expo-google-fonts/righteous")),
  InstrumentSerif_400Regular: face("InstrumentSerif_400Regular", () => import("@expo-google-fonts/instrument-serif")),
  Sacramento_400Regular: face("Sacramento_400Regular", () => import("@expo-google-fonts/sacramento")),
  Yellowtail_400Regular: face("Yellowtail_400Regular", () => import("@expo-google-fonts/yellowtail")),
};
/** the soft light over whatever you're on in the editor: lighter than the page, or a touch darker on a white one */
const pickFill = (h: string) => { const n = (i: number) => parseInt(h.slice(i, i + 2), 16), l = (n(1) * 3 + n(3) * 6 + n(5)) / 10; return l > 243 ? "rgba(40,28,20,0.055)" : l > 120 ? "rgba(255,255,255,0.46)" : "rgba(255,255,255,0.1)"; };
export function useFace(...names: string[]) {
  const key = names.join();
  const [, up] = useState(0);   // names are sized by measuring the lettering, so draw again once it's here
  useEffect(() => { let on = true; key.split(",").forEach((n) => { if (FACES[n] && !Font.isLoaded(n)) FACES[n]().then(() => { if (on) up((x) => x + 1); }, () => {}); }); return () => { on = false; }; }, [key]);
}

type V = { v: Vibe; page: OrgPage; seed: string; hot: string; on: string };
const VibeCtx = createContext<V | null>(null);
export const useVibe = () => useContext(VibeCtx);

/** Everything inside takes the page's vibe. A page on rally's own look is left exactly as it is. */
export function VibePage({ page, id, children, style, flat }: { page: OrgPage; id: string; children: ReactNode; style?: StyleProp<ViewStyle>; /** only the colours and lettering, no paper (it's already on paper) */ flat?: boolean }) {
  const v = vibeOf(page), up = useVibe();
  useFace(v?.font ?? "", v?.say ? "Yellowtail_400Regular" : "", v?.letters.body ?? "", v?.letters.bold ?? "");
  const was = { paint: useContext(PaintCtx), letter: useContext(LetterCtx) };
  // laid out the same with and without a look: giving a page its first one used to rebuild everything inside, which shut the editor's panel
  if (!v) return <PaintCtx.Provider value={was.paint}><LetterCtx.Provider value={was.letter}><VibeCtx.Provider value={up}>{style ? <View style={style}>{null}{children}</View> : children}</VibeCtx.Provider></LetterCtx.Provider></PaintCtx.Provider>;
  const c = paintOf(page)!, paper = !flat && up?.page.vibe !== page.vibe;
  return (
    <PaintCtx.Provider value={c}><LetterCtx.Provider value={v.letters}><VibeCtx.Provider value={{ v, page, seed: `${id}${page.seed ?? 0}`, hot: hotOf(page)!, on: onHotOf(page)! }}>
      {paper ? <View {...({ dataSet: { vibe: vibeKey(page) } } as object)} style={[{ backgroundColor: c.bg, "--vr": `${v.round ?? 2}px`, "--vb": `${v.btnRound ?? v.round ?? 2}px`, "--pick": pickFill(c.bg), ...(Platform.OS === "web" ? backOf(v, toneOf(v, page.tone)) : null) } as object, style]}>{Platform.OS === "web" ? <style dangerouslySetInnerHTML={{ __html: VIBE_CSS }} /> : null}{children}</View> : style ? <View style={style}>{children}</View> : children}
    </VibeCtx.Provider></LetterCtx.Provider></PaintCtx.Provider>
  );
}
/** Back to the app's own look, for the editor's controls and popups drawn from inside a page. */
export const Plain = ({ children }: { children: ReactNode }) => <PaintCtx.Provider value={null}><LetterCtx.Provider value={null}><VibeCtx.Provider value={null}>{children}</VibeCtx.Provider></LetterCtx.Provider></PaintCtx.Provider>;

const d = (o: Record<string, string>) => ({ dataSet: o } as object);
const url = (p: string) => (p.startsWith("avatar:") ? publicUrl("avatars", p.slice(7)) : publicUrl("media", p))!;

/** A clip that just plays, quietly and on repeat, while it's on screen. */
export function LoopClip({ uri, raw }: { uri: string; /** keep its own shape */ raw?: boolean }) {
  const el = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    const x = el.current; if (!x || typeof IntersectionObserver === "undefined") return;
    const still = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches; if (still) return;
    x.muted = true;
    const o = new IntersectionObserver(([e]) => { if (e.isIntersecting) x.play().catch(() => {}); else x.pause(); }, { threshold: 0.25 });
    o.observe(x); return () => o.disconnect();
  }, [uri]);
  if (Platform.OS !== "web") return <View style={{ flex: 1, backgroundColor: "#1E140F" }} />;
  return <video ref={el} src={`${uri}#t=0.1`} muted loop playsInline preload="metadata" style={{ width: "100%", height: raw ? "auto" : "100%", objectFit: "cover", display: "block" }} />;
}
/** what the block these photos are in lays over them */
const FxCtx = createContext<Pick<PageSection, "fx" | "fxBy"> | null>(null);
const Over = ({ children, raw, photo }: { children: ReactNode; raw?: boolean; photo?: { path: string; src: string; raw?: boolean } }) => { const f = useContext(FxCtx), me = useVibe(), c = useColors(); return f ? <PhotoFx photo={photo} fx={f.fx} by={f.fxBy} hot={me?.hot ?? c.roseInk} paper={c.bg} style={raw ? { flexGrow: 0, flexShrink: 0, flexBasis: "auto", width: "100%" } : undefined}>{children}</PhotoFx> : <>{children}</>; };
/** A photo in its own shape, never cropped. */
function Raw({ path }: { path: string }) {
  const [r, setR] = useState(0.8);
  if (ownClip(path)) return <Over raw><View style={{ width: "100%" }}><LoopClip uri={url(path)} raw /></View></Over>;
  return <Over raw photo={{ path, src: url(path).replace(/#at=.*$/, ""), raw: true }}><Image source={{ uri: url(path) }} style={{ width: "100%", aspectRatio: r }} contentFit="cover" onLoad={(e) => { const { width, height } = e.source; if (width && height) setR(Math.max(0.45, Math.min(2.4, width / height))); }} /></Over>;
}
const Fill = ({ path }: { path: string }) => <Over photo={ownClip(path) ? undefined : { path, src: url(path).replace(/#at=.*$/, "") }}>{ownClip(path) ? <LoopClip uri={url(path)} /> : <Pix path={path} style={{ flex: 1 }} />}</Over>;

/** One photo, framed the way the vibe frames things. */
function Framed({ shot, i, n, w, h, seed, onPress, tilt, small }: { i: BlockItem; n: number; w: number; h: number; seed: string; onPress: () => void; tilt: number; small?: boolean; /** which of the card's things it is, for moving it about in the editor */ shot?: string }) {
  const me = useVibe(), c = useColors(), how = me?.v.photo ?? "bare";
  const edge = how === "tape" ? (small ? 6 : 10) : how === "ink" ? 3 : how === "strip" ? (small ? 5 : 8) : 0, foot = how === "tape" ? (i.a ? 0 : small ? 12 : 24) : 0;
  return (
    <Pressable {...d({ snap: "1", ...(shot ? { shot } : {}), ...(how === "ink" ? { ink: "1" } : {}), in: "1" })} accessibilityLabel={i.a || `Photo ${n + 1}`} onPress={onPress}
      style={{ width: w, transform: tilt ? [{ rotate: `${lean(seed, n, tilt)}deg` }] : undefined, padding: edge, backgroundColor: how === "tape" ? "#FFFEFA" : how === "ink" ? c.ink : how === "strip" ? "#171512" : "transparent", borderRadius: how === "tape" ? 3 : how === "bare" ? rad.sm : 2,
        ...(how === "tape" ? { shadowColor: "#2b1c10", shadowOpacity: 0.2, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } } : how === "ink" ? { shadowColor: c.ink, shadowOpacity: 1, shadowRadius: 0, shadowOffset: { width: 5, height: 5 } } : null) }}>
      <View style={{ height: h - edge * 2 - foot, overflow: "hidden", borderRadius: how === "bare" ? rad.sm : 1 }}><Fill path={i.img!} />
        {/* a frame number, like the edge of a negative. never a date: we don't know when it was taken */}
        {how === "strip" && !small ? <T size={12} weight="bold" color="#FF9A3C" style={{ position: "absolute", right: 8, bottom: 6, opacity: 0.9 }}>{`▸ ${n + 1}A`}</T> : null}
      </View>
      {i.a && how === "tape" ? <T size={small ? 12 : 15} weight="display" asis lines={2} center color="#3B2C23" style={{ paddingVertical: small ? 3 : 7 }}>{i.a}</T> : i.a ? <T size={12.5} weight="bold" asis lines={2} color={how === "ink" ? c.bg : how === "strip" ? "#EFE7D8" : c.muted2} style={{ paddingTop: 6, paddingHorizontal: how === "bare" ? 0 : 3, paddingBottom: how === "bare" ? 0 : 2 }}>{i.a}</T> : null}
      {how === "tape" && !small ? <View pointerEvents="none" style={{ position: "absolute", top: -9, left: `${24 + rnd(seed, n + 9) * 38}%`, width: 68, height: 20, backgroundColor: me ? me.hot : c.ink, opacity: 0.34, transform: [{ rotate: `${lean(seed, n + 20, 7)}deg` }] }} /> : null}
    </Pressable>
  );
}

/** Photos, the ways a vibe can lay them out. Every one works with no captions and any number of pictures. */
export function PhotoSpread(p: { b: PageSection; pics: BlockItem[]; w: number; open: (n: number) => void }) {
  const me = useVibe(), fx = p.b.fx ?? me?.v.blockFx;   // a template can start every photo with a look
  return <FxCtx.Provider value={fx?.length ? { fx, fxBy: p.b.fxBy ?? me?.v.fxBy } : null}><Spread {...p} /></FxCtx.Provider>;
}
function Spread({ b, pics, w, open }: { b: PageSection; pics: BlockItem[]; w: number; open: (n: number) => void }) {
  const me = useVibe(), seed = `${b.id}${me?.seed ?? ""}`, W = w || 300, tilt = me?.v.tilt ?? 0, how = b.layout ?? "mess", no = (i: BlockItem) => String((b.items ?? []).indexOf(i));
  if (how === "full") return <View style={{ marginHorizontal: -16, gap: 3 }}>{pics.map((i, n) => (
    <Pressable key={n} {...d({ shot: no(i), in: "1" })} accessibilityLabel={i.a || `Photo ${n + 1}`} onPress={() => open(n)} style={{ width: "100%", overflow: "hidden" }}>
      {pics.length === 1 || ownClip(i.img) ? <View style={{ maxHeight: 760, overflow: "hidden" }}><Raw path={i.img!} /></View> : <View style={{ height: Math.round((W + 32) * (n % 3 === 1 ? 0.62 : 0.84)) }}><Fill path={i.img!} /></View>}
      {i.a ? <T size={20} weight="display" asis color="#FFFDF6" style={{ position: "absolute", left: 16, right: 16, bottom: 14, textShadowColor: "rgba(0,0,0,.5)", textShadowRadius: 12 }}>{i.a}</T> : null}
    </Pressable>))}</View>;
  if (how === "tall") { const cols = W > 560 ? 3 : 2, g = me?.v.photo === "tape" ? 12 : 8; return (
    <View style={{ flexDirection: "row", gap: g }}>{Array.from({ length: cols }, (_, k) => <View key={k} style={{ flex: 1, gap: g, paddingTop: k % 2 ? 26 : 0 }}>{pics.map((i, n) => (n % cols === k ? (
      <Pressable key={n} {...d({ shot: no(i), snap: "1", in: "1", ...(me?.v.photo === "ink" ? { ink: "1" } : {}) })} accessibilityLabel={i.a || `Photo ${n + 1}`} onPress={() => open(n)} style={{ gap: 5, ...(me?.v.photo === "ink" ? { borderWidth: 3, borderColor: paintOf(me.page)!.ink } : null) }}><Raw path={i.img!} />{i.a ? <T size={12.5} asis weight="bold">{i.a}</T> : null}</Pressable>) : null))}</View>)}</View>); }
  if (how === "strip" || how === "carousel") { const h = Math.min(420, Math.round(W * (how === "carousel" ? 0.78 : 0.6))); return (
    <View style={{ marginHorizontal: -16, ...(me?.v.photo === "strip" || (how === "strip" && me?.v.photo !== "tape") ? { backgroundColor: "#141210", paddingVertical: 24 } : { paddingVertical: me?.v.photo === "tape" ? 14 : 0 }) }}>
      {me?.v.photo === "strip" || (how === "strip" && me?.v.photo !== "tape") ? [6, undefined].map((top, k) => <View key={k} pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top, bottom: top === undefined ? 6 : undefined, height: 11, flexDirection: "row", gap: 11, overflow: "hidden" }}>{Array.from({ length: 70 }, (_, x) => <View key={x} style={{ width: 14, height: 11, flexShrink: 0, borderRadius: 2, backgroundColor: paintOf(me?.page)?.bg ?? "#EFEBE1" }} />)}</View>) : null}
      <Sideways contentContainerStyle={{ gap: me?.v.photo === "tape" ? 16 : 6, paddingHorizontal: 16 }}>
        {pics.map((i, n) => me?.v.photo === "tape" ? <Framed shot={no(i)} key={n} i={i} n={n} w={Math.round(h * 0.82)} h={h} seed={seed} tilt={tilt} onPress={() => open(n)} /> : (
          <Pressable key={n} {...d({ shot: no(i) })} accessibilityLabel={i.a || `Photo ${n + 1}`} onPress={() => open(n)} style={{ height: h, width: Math.round(h * (how === "carousel" ? 1.2 : [0.75, 1.33, 1][Math.floor(rnd(seed, n) * 3)])), overflow: "hidden" }}><Fill path={i.img!} />
            {i.a ? <T size={12.5} weight="bold" asis color="#FFFDF6" style={{ position: "absolute", left: 10, bottom: 8, right: 10, textShadowColor: "rgba(0,0,0,.6)", textShadowRadius: 8 }}>{i.a}</T> : null}</Pressable>))}
      </Sideways>
    </View>); }
  if (how === "two" || how === "grid") { const cols = how === "two" ? 2 : 3, g = me?.v.photo === "tape" || me?.v.photo === "ink" ? 14 : 6, cw = Math.floor((W - g * (cols - 1)) / cols); return <View style={{ flexDirection: "row", flexWrap: "wrap", gap: g }}>{pics.map((i, n) => <Framed shot={no(i)} key={n} i={i} n={n} w={cw} h={Math.round(cw * (cols === 2 ? 1.18 : 1.05))} seed={seed} tilt={tilt * 0.7} small={cols === 3} onPress={() => open(n)} />)}</View>; }
  if (how === "steps") {
    // a display: every photo a print standing on its own block, rows of them stepping down toward you, light coming up behind
    const cols = Math.min(W > 820 ? 5 : W > 560 ? 4 : W > 420 ? 3 : 2, Math.max(2, pics.length)), rows = Math.ceil(pics.length / cols), cell = (W + 32) / (cols + 0.35), ph = Math.round(cell * 0.9), step = Math.round(cell * 1.06);
    const base = me?.hot ?? "#4C7A3A", top = mix(base, "#FFFFFF", 0.3), foot = Math.round(cell * 0.5), tall = ph + 30 + (rows - 1) * step + Math.round(cell * 0.45) + foot;
    return (
      <View style={{ marginHorizontal: -16, height: tall, overflow: "hidden", backgroundColor: mix(base, "#FFFFFF", 0.12), ...({ backgroundImage: `radial-gradient(ellipse 62% 55% at 50% 34%, ${mix(base, "#FFF2BF", 0.86)}, ${mix(base, "#FFF2BF", 0.42)} 48%, ${mix(base, "#000000", 0.08)} 100%)` } as object) }}>
        {pics.map((i, n) => {
          const r = Math.floor(n / cols), inRow = Math.min(cols, pics.length - r * cols), k = n % cols, lift = rnd(seed, n + 17) * cell * 0.3;
          const x = (W + 32 - inRow * cell) / 2 + k * cell + (r % 2 ? 1 : -1) * cell * 0.12, y = 30 + r * step + (cell * 0.3 - lift), w1 = cell * (0.84 + rnd(seed, n + 40) * 0.14), face = mix(base, "#000000", 0.05 + rnd(seed, n + 5) * 0.12), pw = Math.round(w1 * 0.76);
          return (
            <View key={n} style={{ position: "absolute", left: x + (cell - w1) / 2, top: y, width: w1, height: tall, zIndex: r * 2 }}>
              {/* the block, square whatever the page's corners are: the top you can see, and its front running down behind the row before it */}
              <View {...d({ flat: "1" })} style={{ position: "absolute", left: 0, right: 0, top: ph - cell * 0.13, height: cell * 0.2, backgroundColor: top, ...({ clipPath: "polygon(9% 0, 91% 0, 100% 100%, 0 100%)" } as object) }} />
              <View {...d({ flat: "1" })} style={{ position: "absolute", left: 0, right: 0, top: ph + cell * 0.065, bottom: 0, backgroundColor: face, ...({ backgroundImage: `linear-gradient(180deg, ${mix(face, "#FFFFFF", 0.06)}, ${mix(face, "#000000", 0.28)} ${Math.round(cell * 1.3)}px)` } as object) }} />
              <Pressable {...d({ shot: no(i), snap: "1", flat: "1", sq: "1" })} accessibilityLabel={i.a || `Photo ${n + 1}`} onPress={() => open(n)} style={{ position: "absolute", left: (w1 - pw) / 2, top: 0, width: pw, height: ph, padding: 5, paddingBottom: i.a ? 5 : 14, backgroundColor: "#FFFDF8", transform: [{ rotate: `${(rnd(seed, n + 70) - 0.5) * 7}deg` }], transformOrigin: "50% 100%", shadowColor: "#120C06", shadowOpacity: 0.34, shadowRadius: 14, shadowOffset: { width: 0, height: 9 } } as object}>
                <View {...d({ flat: "1" })} style={{ flex: 1, overflow: "hidden" }}><Fill path={i.img!} /></View>
                {i.a ? <T size={11.5} weight="bold" asis center lines={1} color="#2A211A" style={{ paddingTop: 4 }}>{i.a}</T> : null}
              </Pressable>
            </View>);
        })}
      </View>);
  }
  // a collage: one wide, then two side by side at the same height, one broader than the other, swapping sides as it goes. nothing
  // overlaps and both edges line up (the overlapping one looked like a mistake: Jan 2)
  const g = me?.v.photo === "tape" || me?.v.photo === "ink" ? 16 : 10, rows: number[][] = [];
  for (let n = 0, k = 0; n < pics.length; k++) { const one = pics.length - n === 1 || (pics.length % 2 === 1 && k === 0); rows.push(one ? [n] : [n, n + 1]); n += one ? 1 : 2; }
  return <View style={{ gap: g }}>{rows.map((r, k) => {
    if (r.length === 1) return <Framed shot={no(pics[r[0]])} key={k} i={pics[r[0]]} n={r[0]} w={W} h={Math.round(W * 0.56)} seed={seed} tilt={tilt * 0.5} onPress={() => open(r[0])} />;
    const broad = Math.round((W - g) * 0.58), h = Math.round(W * 0.5);
    return <View key={k} style={{ flexDirection: "row", gap: g }}>{r.map((n, s) => <Framed shot={no(pics[n])} key={n} i={pics[n]} n={n} w={(s === 0) === (k % 2 === 0) ? broad : W - g - broad} h={h} seed={seed} tilt={tilt} onPress={() => open(n)} />)}</View>;
  })}</View>;
}

/** Words that run across the page, edge to edge. */
export function Ticker({ items, seed }: { items: string[]; seed: string }) {
  const me = useVibe(), c = useColors(), bg = me?.hot ?? c.ink, fg = me?.on ?? c.bg, line = items.filter(Boolean);
  if (!line.length) return null;
  const once = Array.from({ length: Math.max(2, Math.ceil(70 / Math.max(1, line.join("").length))) }, () => line).flat();
  return (
    <View {...d({ blkclip: "1" })} accessible accessibilityLabel={line.join(", ")} style={{ marginHorizontal: -22, overflow: "hidden", backgroundColor: bg, paddingVertical: 9, transform: me?.v.tilt ? [{ rotate: `${lean(seed, 3, 1.4)}deg` }] : undefined }}>
      {/* words fade in and out at the edges instead of being cut by them */}
      <View style={{ maskImage: "linear-gradient(90deg,transparent 10px,#000 64px,#000 calc(100% - 64px),transparent calc(100% - 10px))" } as object}><View {...({ dataSet: { run: "1" } } as object)} style={{ flexDirection: "row", alignSelf: "flex-start", ...({ "--run": `${Math.max(14, once.join("").length / 5)}s`, width: "max-content" } as object) }}>
        {[...once, ...once].map((t, n) => <Row key={n} gap={0} style={{ flexShrink: 0 }}><T size={20} weight="display" asis lines={1} color={fg} style={{ paddingHorizontal: 14 }}>{t}</T><Svg width={13} height={13} viewBox="0 0 24 24"><Path d={BURST} fill={fg} /></Svg></Row>)}
      </View></View>
    </View>
  );
}

const star = (points: number, inner: number) => Array.from({ length: points * 2 }, (_, i) => { const a = (Math.PI * i) / points - Math.PI / 2, r = i % 2 ? 12 * inner : 12; return `${i ? "L" : "M"}${(12 + Math.cos(a) * r).toFixed(2)} ${(12 + Math.sin(a) * r).toFixed(2)}`; }).join("") + "Z";
const BURST = star(4, 0.34), SUN = star(14, 0.82);
const FLOWER = Array.from({ length: 6 }, (_, i) => { const a = (Math.PI * i) / 3; return [12 + Math.cos(a) * 6, 12 + Math.sin(a) * 6]; });
/** One sticker: a shape with a word or two on it. */
export function Sticker({ text, shape, fill, ink, size = 112, turn = 0 }: { text: string; shape: Shape; fill: string; ink: string; size?: number; turn?: number }) {
  const wide = shape === "ticket" || shape === "label", W = wide ? size * 1.45 : size, H = wide ? size * 0.56 : size;
  const big = useVibe()?.v.letters.size ?? 1;   // some lettering runs large: the words still have to fit the shape
  const px = (1 / Math.max(0.8, big / 1.35)) * Math.min(wide ? 20 : 17, Math.max(10, (wide ? 200 : 118) / Math.max(5, Math.max(...text.split(/\s+/).map((x) => x.length)) * (wide ? 1.6 : 1.15))));
  const one = wide && text.length < 16, fit = one ? Math.min(px, (W * 0.74) / (Math.max(4, text.length) * 0.6 * big)) : px;
  return (
    <View {...d({ snap: "1" })} style={{ width: W, height: H, alignItems: "center", justifyContent: "center", transform: [{ rotate: `${turn}deg` }], ...(shape === "label" ? { backgroundColor: fill } : null) }}>
      {shape === "label" ? null : <Svg width={W} height={H} viewBox={wide ? "0 0 58 22.4" : "0 0 24 24"} style={{ position: "absolute" }}>
        {shape === "burst" ? <Path d={SUN} fill={fill} /> : shape === "stamp" ? <><Circle cx={12} cy={12} r={11.5} fill={fill} /><Circle cx={12} cy={12} r={10.2} fill="none" stroke={ink} strokeWidth={0.35} strokeDasharray="1 0.7" /></> : shape === "flower" ? <>{FLOWER.map(([x, y], k) => <Circle key={k} cx={x} cy={y} r={5.4} fill={fill} />)}<Circle cx={12} cy={12} r={7} fill={fill} /></> : <><Path d="M0 0H58V7.5A3.7 3.7 0 0 0 58 14.9V22.4H0V14.9A3.7 3.7 0 0 0 0 7.5Z" fill={fill} /><Rect x={5.5} y={3} width={47} height={16.4} fill="none" stroke={ink} strokeWidth={0.5} strokeDasharray="1.6 1.2" /></>}
      </Svg>}
      <View style={{ width: wide ? W * 0.76 : W * 0.68 }}><T size={fit} weight="display" asis center lines={wide ? (one ? 1 : 2) : 3} color={ink}>{text}</T></View>
    </View>
  );
}
export function Stickers({ items, seed }: { items: BlockItem[]; seed: string }) {
  const me = useVibe(), c = useColors();
  const pairs: [string, string][] = me ? [[me.hot, me.on], [c.ink, c.bg], [c.card, c.ink]] : [[c.ink, c.bg], [c.butter, c.butterInk], [c.pink, c.pinkInk]];
  return <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: rnd(seed, 1) > 0.5 ? "flex-end" : "center", gap: 6 }}>
    {items.map((i, n) => { const [f, k] = pairs[(n + Math.floor(rnd(seed, 7) * 3)) % 3]; return <View key={n} style={{ marginTop: Math.round(rnd(seed, n + 11) * 14) }}><Sticker text={i.a} shape={shapeOf(i.url, n)} fill={f} ink={k} turn={lean(seed, n + 2, 13)} /></View>; })}
  </View>;
}

/** What's going on with them at the moment. */
export function RightNow({ items }: { items: BlockItem[] }) {
  const me = useVibe(), c = useColors();
  return <View style={{ gap: 10 }}>{items.map((i, n) => (
    <Row key={n} gap={10} style={{ alignItems: "baseline" }}>
      <View {...d({ blip: "1" })} style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: me?.hot ?? c.roseInk }} />
      <T size={14} asis color={c.muted2}>{i.a}</T><T size={i.b && i.b.length < 26 ? 19 : 16} weight="display" asis style={{ flex: 1 }}>{i.b}</T>
    </Row>))}</View>;
}
