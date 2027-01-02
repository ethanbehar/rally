// The top of a page with a look: the photo (or a clip) filling the screen, the name set big on it, the places it links
// to as small marks, and one button. The same cover in the app, on the website and in the editor, where the name and
// the line are typed right on it.
import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Linking, Pressable, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { Pix, wholeOf } from "@/components/Pix";
import { Icon } from "@/components/Icon";
import { LoopClip, useFace } from "@/components/Vibe";
import { EDGE, edgeMask, PhotoFx } from "@/components/PhotoFx";
import { Avatar, T } from "@/components/ui";
import type { OrgPage, PageSection } from "@/lib/api";
import { BRAND } from "@/lib/brandIcons";
import { linkFor, socialOf } from "@/lib/orgBlocks";
import { publicUrl } from "@/lib/supabase";
import { LetterCtx } from "@/lib/theme";
import { useWide } from "@/lib/wide";
import { runs, useLooks } from "@/components/Runs";
import { fontOf, nameVibe } from "@/lib/textLook";
import { fitName, mix, offPhoto, toneOf, vibeOf, type Tone, type Vibe } from "@/lib/vibes";

const ALL = { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 } as const;
/** where the page's links go, as marks: each place once, in the order they're on the page */
export const marksOf = (page: OrgPage) => {
  const out: [string, string][] = [];
  for (const b of page.sections ?? []) if (b.kind === "socials" || b.kind === "buttons" || b.kind === "listen") for (const i of b.items ?? []) {
    const v: string = (b.kind === "socials" ? i.a : i.b) ?? "", to = linkFor(v); if (!to) continue;
    const net = /music\.apple\.com/.test(v) ? "applemusic" : /soundcloud\.com/.test(v) ? "soundcloud" : /bandcamp\.com/.test(v) ? "bandcamp" : socialOf(v);
    if ((BRAND[net] || net === "email") && !out.some((x) => x[0] === net)) out.push([net, to]);
  }
  return out.slice(0, 7);
};

/** what's left for the page once the cover has shown it: its links as marks and its first button aren't said twice */
export const underCover = (sections: PageSection[], button: boolean): PageSection[] => {
  const marks = marksOf({ sections } as OrgPage).map((m) => m[1]);
  const cta = button ? sections.find((b) => b.kind === "buttons")?.items?.find((i) => i.a.trim() && linkFor(i.b)) : undefined;
  return sections.flatMap((b) => {
    if (b.kind === "socials" && b.items?.length && b.items.every((i) => marks.includes(linkFor(i.a) ?? ""))) return [];
    if (b.kind !== "buttons" || !cta || !b.items?.includes(cta)) return [b];
    const items = b.items.filter((i) => i !== cta); return items.length ? [{ ...b, items }] : [];
  });
};

/** until there's a photo: the look's own colours, kept dark where the name sits on it so it still reads */
const blank = (v: Vibe, t: Tone): [string, string, string] => {
  if (offPhoto(v)) return [t.hot, mix(t.hot, t.paper, 0.5), mix(t.paper, t.hot, 0.28)];
  const base = t.dark ? t.paper : mix(t.hot, "#1A120C", 0.5), lit = t.wash && !t.mix ? t.wash[0] : t.mix === "color" && t.wash ? t.wash[0] : t.hot;
  return [mix(base, lit, 0.3), mix(base, lit, 0.62), base];
};

/** with no photo on the page, its cover is their profile picture: as it is where the photo is framed, soft and out of focus
 *  where it fills the screen (they're small). it follows the picture, so a page made for someone fills in when they do */
export const faceOf = (path?: string | null) => (path ? "face:" + (/^https?:/.test(path) ? path : publicUrl("avatars", path)) : undefined);
const isFace = (p?: string | null) => !!p?.startsWith("face:"), urlOf = (p: string) => (isFace(p) ? p.slice(5) : p.startsWith("/") ? p : publicUrl("media", p)!);
/** The photo itself with the look's wash over it, filling whatever it's put in. */
/** the big photos one after another: on its own, or with the dots */
function Reel({ page, photo, v, t }: { page: OrgPage; photo?: string | null; v: Vibe; t: Tone }) {
  const all = picsOf(page, photo).slice(0, 8), [n, setN] = useState(0), held = useRef(false);
  useEffect(() => { if (all.length < 2) return; const k = setInterval(() => { if (!held.current) setN((x) => (x + 1) % all.length); }, 4500); return () => clearInterval(k); }, [all.length]);
  const at = n % Math.max(1, all.length);
  return <View style={[ALL, { overflow: "hidden" }]}>
    {(all.length ? all : [undefined]).map((p, i) => <View key={p ?? i} style={[ALL, { transform: [{ translateX: `${(i - at) * 100}%` as `${number}%` }], transitionProperty: "transform", transitionDuration: "650ms", transitionTimingFunction: "cubic-bezier(.2,.8,.2,1)" } as object]}><Shot path={p} v={v} t={t} n={i} /></View>)}
    <LinearGradient pointerEvents="none" colors={["rgba(10,8,6,0.36)", "rgba(10,8,6,0.06)", "rgba(10,8,6,0.72)"]} locations={[0, 0.4, 1]} style={ALL} />
    {all.length > 1 ? <View style={{ position: "absolute", bottom: 12, left: 0, right: 0, flexDirection: "row", justifyContent: "center", gap: 2, zIndex: 4 }}>{all.map((p, i) => <Pressable key={p} accessibilityRole="button" accessibilityLabel={`Photo ${i + 1} of ${all.length}`} onPress={() => { held.current = true; setN(i); }} style={{ width: 18, height: 22, alignItems: "center", justifyContent: "center" }}><View {...({ dataSet: { round: "1" } } as object)} style={{ width: i === at ? 14 : 6, height: 6, borderRadius: 3, backgroundColor: "#FFFDF6", opacity: i === at ? 1 : 0.5 }} /></Pressable>)}</View> : null}
  </View>;
}
export function CoverPhoto({ page, photo, children }: { page: OrgPage; /** instead of the page's own (a booking page's first photo) */ photo?: string | null; children?: ReactNode }) {
  const v = vibeOf(page) as Vibe;
  const t: Tone = toneOf(v, page.tone), src: string | null | undefined = page.banner_path ?? photo;
  const shade: [string, string, string] = offPhoto(v) || t.mix === "multiply" ? ["rgba(10,8,6,0)", "rgba(10,8,6,0)", "rgba(10,8,6,0)"] : v.spot === "top" || v.spot === "side" ? ["rgba(10,8,6,0.42)", "rgba(10,8,6,0.04)", "rgba(10,8,6,0.4)"] : v.spot === "middle" ? ["rgba(10,8,6,0.22)", "rgba(10,8,6,0.16)", "rgba(10,8,6,0.3)"] : ["rgba(10,8,6,0.34)", "rgba(10,8,6,0.04)", "rgba(10,8,6,0.72)"];
  return (
    <View {...({ dataSet: { sq: "1", flat: "1" } } as object)} style={[ALL, { padding: v.frame ? 14 : 0 }, v.frame ? { backgroundColor: t.paper } : null, offPhoto(v) ? null : edgeMask(v.edge)] as object[]}>
      <PhotoFx fx={src || page.cover_clip ? v.fx : v.fx?.filter((k) => k !== "mono" && k !== "duo")} by={v.fxBy} hot={t.hot} paper={t.paper}><View style={{ flex: 1, overflow: "hidden", backgroundColor: src || page.cover_clip ? t.paper : t.hot, isolation: "isolate" } as object}>
        {/* no photo yet: the look's own colours, so it's still a cover */}
        {src || page.cover_clip ? null : <LinearGradient colors={blank(v, t)} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={ALL} />}
        <View style={[ALL, t.mix ? ({ filter: "grayscale(1) contrast(1.12)" } as object) : null]}>
          {src ? <Pix path={src} uri={urlOf(src)} style={[ALL, isFace(src) && !offPhoto(v) ? { transform: [{ scale: 1.5 }] } : null]} blur={isFace(src) && !offPhoto(v) ? 24 : 0} from={isFace(src) ? "center" : "top"} fade={200} /> : null}
          {page.cover_clip ? <View style={ALL}><LoopClip uri={publicUrl("media", page.cover_clip)!} /></View> : null}
        </View>
        {t.wash && (src || page.cover_clip) ? <View style={[ALL, { backgroundColor: t.wash[0], opacity: t.wash[1] }, t.mix ? ({ mixBlendMode: t.mix } as object) : null]} /> : null}
        <LinearGradient pointerEvents="none" colors={shade} locations={[0, 0.42, 1]} style={ALL} />
        {children}
      </View></PhotoFx>
    </View>
  );
}

/** The name, set the way the look sets it. Hand-cut looks stretch each letter a little differently. */
export function CoverName({ page, name, px, align }: { page: OrgPage; name: string; px: number; align: "left" | "center" | "right" }) {
  const v: Vibe = nameVibe(vibeOf(page)!), t = toneOf(v, page.tone), nl = v.nameLook;
  useFace(v.font); useLooks(nl);
  const at = align === "center" ? "center" : align === "right" ? "flex-end" : "flex-start";
  if (v.warp) return (
    <View accessible accessibilityLabel={name} style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: at, columnGap: px * 0.3, paddingVertical: px * 0.16 }}>
      {name.toUpperCase().split(/\s+/).map((w, k) => { const n = w.length; return (
        <View key={k} style={{ flexDirection: "row" }}>{[...w].map((ch, i) => { const x = n > 1 ? (i / (n - 1)) * 2 - 1 : 0, tall = 1.02 + 0.42 * x * x + 0.1 * Math.sin((i + k) * 2.4); return (
          <LetterCtx.Provider key={i} value={{ ...v.letters, size: 1 }}><View style={{ transform: [{ translateY: -px * 0.1 * x * x + (i % 2 ? px * 0.03 : 0) }, { scaleY: tall }, { rotate: `${Math.round(x * 5 + Math.sin(i * 3.1) * 2)}deg` }], marginHorizontal: -px * 0.015 }}><T size={px} weight="display" asis color={t.name}>{ch}</T></View></LetterCtx.Provider>); })}</View>); })}
    </View>);
  return <LetterCtx.Provider value={{ ...v.letters, size: 1, ...(v.spot === "sleeve" ? { track: 0.42, upper: true } : null) }}><T size={px} weight="display" asis center={align === "center"} color={t.name} style={align === "right" ? { textAlign: "right" } : undefined}>{runs(name, nl)}</T></LetterCtx.Provider>;
}
export const alignOf = (v: Vibe) => (v.align ? v.align : v.spot === "corner" ? "right" : v.spot === "left" || v.spot === "split" || v.spot === "plainleft" || v.spot === "long" ? "left" : "center") as "left" | "center" | "right";

type Nav = { id: string; title: string; on: boolean; go: () => void }[];
type Words = {
  page: OrgPage; name: string; line?: string | null; photo?: string | null; /** their small picture, for the header that's just that */ logo?: string | null; /** the one thing to press */ button?: { label: string; onPress: () => void } | null;
  /** small things that belong under the line (who keeps it up) */ meta?: ReactNode; /** the page's other pages */ nav?: Nav;
  /** in the editor: boxes drawn in place of the words, in the same lettering and size */ edit?: { name: (px: number, v: Vibe, color: string) => ReactNode; line: (color: string, align: "left" | "center" | "right", px?: number, script?: boolean) => ReactNode };
};
function Marks({ page, color, size = 21 }: { page: OrgPage; color: string; size?: number }) {
  const marks = marksOf(page);
  return marks.length ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4, marginHorizontal: -9 }}>{marks.map(([net, to]) => (
    <Pressable key={net} accessibilityRole="link" accessibilityLabel={net} onPress={(e) => {
      // while it's being made, pressing one is how you change it, not a way off the page
      if (typeof window !== "undefined" && (e?.target as unknown as HTMLElement | null)?.closest?.("[data-canvas]")) { e.stopPropagation?.(); window.dispatchEvent(new Event("rally-links")); return; }
      Linking.openURL(to).catch(() => {}); }} style={({ pressed }) => ({ width: size + 19, height: 40, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.6 : 1 })}>{BRAND[net] ? <Svg width={size} height={size} viewBox="0 0 24 24"><Path d={BRAND[net]} fill={color} /></Svg> : <Icon name="mail" size={size + 1} color={color} />}</Pressable>))}</View> : null;
}

/** every picture the page has, its big one first: for covers that show a few */
const picsOf = (page: OrgPage, photo?: string | null) => { const all = [page.banner_path ?? photo, ...(page.banners ?? []), ...(page.sections ?? []).filter((b) => b.kind === "photos").flatMap((b) => (b.items ?? []).map((i) => i.img))].filter((x): x is string => !!x && !/\.(mp4|mov|webm)$/i.test(x)), had = new Set<string>(); return all.filter((x) => { const k = wholeOf(x); if (had.has(k)) return false; had.add(k); return true; }); };
/** one of them, with the page's effects, or the page's colours until there is one */
const Shot = ({ path, v, t, n }: { path?: string; v: Vibe; t: Tone; n: number }) => <PhotoFx fx={path ? v.fx : null} by={v.fxBy} hot={t.hot} paper={t.paper}>{path ? <Pix path={path} uri={urlOf(path)} style={ALL} /> : <LinearGradient colors={n % 2 ? [mix(t.paper, t.ink, 0.3), t.rim ?? t.card] : [t.rim ?? t.hot, mix(t.paper, t.ink, 0.22)]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={ALL} />}</PhotoFx>;
/** a photo as a little computer window, or a print with tape on it */
function Loose({ path, v, t, n, name }: { path?: string; v: Vibe; t: Tone; n: number; name: string }) {
  const shadow = { shadowColor: "#1B1208", shadowOpacity: 0.24, shadowRadius: 16, shadowOffset: { width: 0, height: 8 } };
  if (v.scatter === "print") return <View style={{ flex: 1, backgroundColor: "#FFFEFA", padding: 7, paddingBottom: 20, ...shadow, transform: [{ rotate: `${[-5, 4, 3, -4, 6, -3][n % 6]}deg` }] }}><View style={{ flex: 1, overflow: "hidden" }}><Shot path={path} v={v} t={t} n={n} /></View><View style={{ position: "absolute", top: -9, left: "34%", width: 58, height: 19, backgroundColor: t.rim ?? t.hot, opacity: 0.72, transform: [{ rotate: `${[3, -6, 2, 7, -3, 4][n % 6]}deg` }] }} /></View>;
  return <View style={{ flex: 1, backgroundColor: "#E4E3E8", overflow: "hidden", borderWidth: 1, borderColor: "rgba(20,22,31,0.18)", ...shadow }}><View style={{ height: 20, flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 7 }}>{["#E5716B", "#EFC35B", "#86C26A"].map((k) => <View key={k} {...({ dataSet: { round: "1" } } as object)} style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: k }} />)}<T size={10} weight="bold" asis lines={1} color="#2A2C36" style={{ flex: 1, marginLeft: 4 }}>{name}</T></View><View style={{ flex: 1, overflow: "hidden" }}><Shot path={path} v={v} t={t} n={n} /></View></View>;
}
const WIDE_AT = [[5, 15, 20, 44], [76, 12, 18, 34], [80, 50, 16, 38], [9, 64, 15, 29], [66, 69, 13, 24], [26, 76, 11, 19]];

/** lettering for the one line when it's in a script, and a cut-out edge round it when it's stuck on a photo */
export const SCRIPT = { display: "Yellowtail_400Regular", size: 1, line: 1.24, track: 0 };
const cutout = (h: string) => ({ textShadow: Array.from({ length: 16 }, (_, i) => `${(Math.cos((i * Math.PI) / 8) * 4).toFixed(1)}px ${(Math.sin((i * Math.PI) / 8) * 4).toFixed(1)}px 0 ${h}`).join(",") }) as object;

/** The whole cover at a height: photo and words. `aside` is when it runs down the side of a computer. */
export function Cover({ page, name, line, photo, logo, button, meta, nav, edit, height, aside }: Words & { height: number; aside?: boolean }) {
  const v: Vibe = vibeOf(page)!, t = toneOf(v, page.tone);
  const [w, setW] = useState(0), vn = nameVibe(v), ll = v.lineLook, lineFace = fontOf(ll?.font);
  useFace(v.font, vn.font); useLooks(ll);
  const side = v.frame ? 30 : v.fx?.includes("border") && !offPhoto(v) ? 36 : 20, align = alignOf(v), at = align === "center" ? "center" : align === "right" ? "flex-end" : "flex-start";
  const two = v.spot === "split" && w > 760, room = Math.max(0, two ? w * 0.46 - 64 : Math.min(w - side * 2, v.spot === "flyer" ? 760 : v.spot === "scatter" && w > 700 ? w * 0.48 : v.spot === "pair" && w > 760 ? w * 0.56 : 1e4)), px = room ? Math.round((v.by ?? 1) * fitName(name || "name", vn, room, v.spot === "sleeve" ? 34 : height * (offPhoto(v) && w > 760 ? 0.17 : 0.24), height * (v.spot === "split" || v.spot === "pair" ? 0.5 : offPhoto(v) ? 0.3 : 0.42))) : 0, sleeve = v.spot === "sleeve", off = offPhoto(v);   // off: the words are on the page, not on the photo
  const big = edit ? edit.name(px, vn, t.name) : px ? <CoverName page={page} name={name} px={px} align={align} /> : null;
  const said = v.say && room ? Math.round(Math.min(w > 620 ? 42 : 34, Math.max(20, room / (Math.max(10, line?.length ?? 10) * 0.4)))) : 0;
  const small = (color0: string, al = align, halo?: string) => { const color = v.lineLook?.color ?? color0, lk = v.lineLook?.size ?? 1; return (said ? (edit ? edit.line(color, al, Math.round(said * lk), true) : line ? <LetterCtx.Provider value={lineFace ? { ...SCRIPT, display: lineFace.family } : SCRIPT}><T size={Math.round(said * lk)} weight="display" asis center={al === "center"} color={color} style={[halo ? cutout(halo) : off ? undefined : lift, ll?.upper ? { textTransform: "uppercase" } : null] as never}>{runs(line, ll)}</T></LetterCtx.Provider> : null) : edit ? edit.line(color, al, Math.round(16 * lk)) : line ? <T size={16 * lk} weight="semi" asis center={al === "center"} color={color} style={{ maxWidth: 520, lineHeight: Math.round(22 * lk), ...(off ? null : lift), ...(al === "right" ? { textAlign: "right" } : null), ...(lineFace ? { fontFamily: lineFace.family } : null), ...(ll?.upper ? { textTransform: "uppercase" } : null) }}>{runs(line, ll)}</T> : null); };
  // small words on a photo are near-white with a soft shadow whatever colour the name is, so they read over anything
  const line1 = (color: string, al = align) => { const x = small(color, al); return x && v.mark ? <View style={{ backgroundColor: t.rim, paddingHorizontal: 12, paddingVertical: edit ? 2 : 6, ...(edit ? { width: "70%" } : null) }}>{x}</View> : x; };
  const say = off && !sleeve ? t.ink : sleeve || t.mix === "multiply" || v.spot === "side" ? t.name : "#FFFDF6", lift = (off || t.name < "#5" ? {} : { textShadowColor: "rgba(10,8,6,0.55)", textShadowRadius: 10, textShadowOffset: { width: 0, height: 1 } }) as object;
  const on = t.onHot, press = (ink: string, fill: string | null, words: string) => button ? <Pressable {...({ dataSet: { btn: "1" } } as object)} accessibilityRole="button" onPress={button.onPress} style={({ pressed }) => ({ minHeight: 46, paddingHorizontal: sleeve && w < 620 ? 14 : 24, justifyContent: "center", borderWidth: 1.5, borderColor: fill ?? ink, backgroundColor: fill ?? (pressed ? "rgba(255,255,255,0.16)" : "transparent"), opacity: pressed ? 0.85 : 1, ...(v.button === "hard" ? { borderColor: words, boxShadow: `4px 4px 0 ${words}` } : null) }) as never}><T size={15.5} weight="bold" asis color={words}>{button.label}</T></Pressable> : null;
  const solid = v.button !== "line" && v.button !== "soft", pill = v.button === "soft" ? press(off ? t.ink : t.name, mix(off ? t.paper : t.dark ? t.paper : t.ink, off ? t.ink : "#FFFFFF", 0.14), off ? t.ink : "#FFFDF6") : press(off ? t.ink : t.name, solid ? (v.frame ? t.ink : t.hot) : null, solid ? (v.frame ? t.paper : on) : off ? t.ink : t.name);
  // the other pages: a line of words, or (down the side) tags stuck on the photo
  const pages = nav && nav.length > 1 ? v.spot === "side" ? (
    <View style={{ gap: 8, alignItems: "flex-start" }}>{nav.map((n) => <Pressable key={n.id} accessibilityRole="link" onPress={n.go} style={({ pressed }) => ({ paddingHorizontal: 11, minHeight: 34, justifyContent: "center", backgroundColor: n.on ? t.hot : "#0E0E0E", opacity: pressed ? 0.8 : 1 })}><T size={16} weight="black" color={n.on ? t.onHot : t.hot} style={{ fontStyle: "italic", textTransform: "uppercase" }}>{n.title}</T></Pressable>)}</View>
  ) : v.pills ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: at }}>{nav.map((n) => <Pressable key={n.id} {...({ dataSet: { round: "1" } } as object)} accessibilityRole="link" onPress={n.go} style={({ pressed }) => ({ minHeight: 34, paddingHorizontal: 15, borderRadius: 17, borderWidth: 1, borderColor: say, justifyContent: "center", backgroundColor: n.on ? t.ink : pressed ? t.card : "transparent" })}><T size={14} weight="semi" color={n.on ? t.paper : say}>{n.title}</T></Pressable>)}</View>
    : <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 20, rowGap: 2, justifyContent: at }}>{nav.map((n) => <Pressable key={n.id} {...({ dataSet: { flat: "1" } } as object)} accessibilityRole="link" onPress={n.go} style={{ minHeight: 34, justifyContent: "center", borderBottomWidth: n.on ? 1.5 : 0, borderBottomColor: say }}><T size={14} weight="bold" color={say} style={lift}>{n.title}</T></Pressable>)}</View> : null;
  // on a computer the other pages go across the very top, like any website's menu
  const onTop = w > 900 && !!pages && v.spot !== "side", menu = onTop ? <View style={{ position: "absolute", top: v.frame ? 30 : 20, left: 76, right: 76, alignItems: "center", zIndex: 3 }}>{pages}</View> : null, under = onTop ? null : pages;
  if (v.spot === "flyer") return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ minHeight: height, paddingHorizontal: side, paddingTop: 66, paddingBottom: 26, alignItems: "center" }}>{menu}
      <View style={{ width: "100%", maxWidth: 760, flexGrow: 1, gap: 14 }}>
        <View style={{ alignItems: "center", gap: 6 }}>{big}{under}</View>
        <View style={{ flexGrow: 1, minHeight: Math.round(height * 0.5) }}>
          <View style={{ flex: 1, overflow: "hidden", borderWidth: t.rim ? 8 : 0, borderColor: t.rim }}><CoverPhoto page={page} photo={photo} /></View>
          {v.sticker && (edit || line) ? <View style={{ position: "absolute", left: w > 820 ? -44 : -4, bottom: 34, maxWidth: "78%", minWidth: edit ? "50%" : undefined, transform: [{ rotate: "-8deg" }] }}>{small(t.hot, "left", t.card)}</View> : null}
        </View>
        <View style={{ flexDirection: room > 560 ? "row" : "column", alignItems: room > 560 ? "center" : "stretch", justifyContent: "space-between", gap: 14 }}>
          <View style={{ flexShrink: 1, gap: 6, alignItems: "flex-start" }}>{v.sticker ? null : small(v.say ? t.hot : t.ink, "left")}<Marks page={page} color={t.ink} />{meta}</View><View style={{ alignItems: "flex-start" }}>{pill}</View>
        </View>
      </View>
    </View>);
  if (v.spot === "scatter") {
    const all = picsOf(page, photo), roomy = w > 700, show = WIDE_AT.slice(0, Math.max(4, Math.min(WIDE_AT.length, all.length)));
    // a phone hasn't the room to scatter: two over the words, two under
    const pairOf = (from: number) => <View style={{ width: "100%", height: Math.max(120, Math.round(height * 0.22)), flexDirection: "row", gap: 16, paddingHorizontal: 4, alignItems: from ? "flex-start" : "flex-end" }}>{[from, from + 1].map((n) => <View key={n} style={{ flex: n % 3 ? 0.85 : 1, height: n % 3 ? "82%" : "100%" }}><Loose path={all[n]} v={v} t={t} n={n} name={`photo ${n + 1}.png`} /></View>)}</View>;
    if (!roomy) return (
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ minHeight: height, paddingHorizontal: side, paddingTop: 72, paddingBottom: 26, gap: 22, alignItems: "center", justifyContent: "space-between" }}>
        {pairOf(0)}<View style={{ width: "100%", gap: 12, alignItems: "center" }}>{big}{line1(t.ink, "center")}{under}{pill}<Marks page={page} color={t.ink} />{meta}</View>{pairOf(2)}
      </View>);
    return (
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ minHeight: height, paddingHorizontal: side, alignItems: "center", justifyContent: "center" }}>{menu}
        {w ? show.map(([l, top, ww, hh], n) => <View key={n} pointerEvents="none" style={{ position: "absolute", left: `${l}%`, top: `${top}%`, width: `${ww}%`, height: `${hh}%`, zIndex: n === 1 ? 2 : 1 }}><Loose path={all[n]} v={v} t={t} n={n} name={`photo ${n + 1}.png`} /></View>) : null}
        <View style={{ width: room || "100%", gap: 12, alignItems: "center", zIndex: 3, paddingVertical: 20 }}>{big}{line1(t.ink, "center")}{under}{pill}<Marks page={page} color={t.ink} />{meta}</View>
      </View>);
  }
  const foot = <>{under}{pill}<Marks page={page} color={t.ink} />{meta}</>, box = { paddingHorizontal: w > 760 ? 44 : side, paddingTop: 74, paddingBottom: 28 } as const;
  if (v.spot === "logo" || v.spot === "plain" || v.spot === "plainleft") {
    const d = Math.min(w > 620 ? 190 : 140, height * 0.3), left = v.spot === "plainleft";
    return <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ minHeight: Math.round(height * (v.spot === "logo" ? 0.78 : 0.62)), ...box, alignItems: left ? "flex-start" : at, justifyContent: left ? "flex-end" : "center", gap: 18 }}>{menu}
      {v.spot === "logo" ? <View {...({ dataSet: { round: "1" } } as object)} style={{ width: d, height: d, borderRadius: d * 0.28, overflow: "hidden", shadowColor: "#1B1208", shadowOpacity: 0.18, shadowRadius: 22, shadowOffset: { width: 0, height: 10 } }}><Avatar name={name || "name"} path={logo} size={d} square /></View> : null}
      <View style={{ width: "100%", gap: 12, alignItems: at }}>{big}{small(v.say ? t.hot : t.ink)}{foot}</View>
    </View>;
  }
  if (v.spot === "long") return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ minHeight: height }}>{menu}
      <View {...({ dataSet: { flat: "1" } } as object)} style={{ height: Math.round(height * 0.5), overflow: "hidden" }}><CoverPhoto page={page} photo={photo} /></View>
      <View style={{ ...box, paddingTop: 26, gap: 12, alignItems: at }}>{big}{small(v.say ? t.hot : t.ink)}{foot}</View>
    </View>);
  if (v.spot === "row" || v.spot === "peek") {
    const all = picsOf(page, photo), peek = v.spot === "peek", roomy = w > 620, n = peek ? 3 : roomy ? 4 : 3, tall = Math.round(height * (peek ? 0.44 : roomy ? 0.36 : 0.26));
    return (
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ minHeight: height, overflow: "hidden", justifyContent: "space-between" }}>{menu}
        <View style={{ ...box, flexGrow: 1, justifyContent: "center", gap: 12, alignItems: at }}>{big}{small(v.say ? t.hot : t.ink)}{foot}</View>
        {peek ? <View style={{ flexDirection: "row", justifyContent: "center", alignItems: "flex-end", height: tall, marginBottom: -Math.round(tall * 0.16) }}>{[1, 0, 2].map((k, i) => <View key={k} {...({ dataSet: { round: "1" } } as object)} style={{ width: Math.min(300, w * 0.34), height: i === 1 ? tall : Math.round(tall * 0.84), marginHorizontal: -Math.min(14, w * 0.015), zIndex: i === 1 ? 2 : 1, borderRadius: 14, overflow: "hidden", borderWidth: 6, borderColor: "#FFFEFA", transform: [{ rotate: `${[-7, 1.5, 7][i]}deg` }], shadowColor: "#1B1208", shadowOpacity: 0.26, shadowRadius: 18, shadowOffset: { width: 0, height: 6 } }}><Shot path={all[k]} v={v} t={t} n={k} /></View>)}</View>
          : <View style={{ flexDirection: "row", gap: roomy ? 14 : 8, paddingHorizontal: roomy ? 44 : side, paddingBottom: 26 }}>{Array.from({ length: n }, (_, k) => <View key={k} style={{ flex: 1, height: tall, overflow: "hidden", borderRadius: 12 }}><Shot path={all[k]} v={v} t={t} n={k} /></View>)}</View>}
      </View>);
  }
  if (v.spot === "pair") {
    const all = picsOf(page, photo), roomy = w > 760;
    return (
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ minHeight: height }}>{menu}
        <View style={{ flexDirection: roomy ? "row" : "column", alignItems: roomy ? "center" : "flex-start", gap: roomy ? 50 : 14, paddingHorizontal: roomy ? 44 : side, paddingTop: 74, paddingBottom: 28 }}>
          <View style={{ width: room || "100%" }}>{big}</View><View style={{ flexShrink: 1, gap: 12, alignItems: "flex-start" }}>{small(v.say ? t.hot : t.ink, "left")}{under}{pill}<Marks page={page} color={t.ink} />{meta}</View>
        </View>
        <View style={{ flexGrow: 1, flexDirection: "row", gap: roomy ? 12 : 6, minHeight: Math.round(height * 0.42) }}>{[0, 1].map((n) => <View key={n} style={{ flex: 1, overflow: "hidden" }}><Shot path={all[n]} v={v} t={t} n={n} /></View>)}</View>
      </View>);
  }
  if (v.spot === "split") {
    const shot = <View style={{ flex: 1, overflow: "hidden", borderWidth: t.rim && two ? 5 : 0, borderColor: t.rim }}><CoverPhoto page={page} photo={photo} /></View>;
    const words = <View style={{ gap: 16, alignItems: "flex-start" }}>{big}{small(v.say ? t.hot : t.ink, "left")}{under}{pill}<Marks page={page} color={t.ink} />{meta}</View>;
    return (
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ minHeight: height }}>{menu}
        {two ? <View style={{ flexDirection: "row", flexGrow: 1, alignItems: "stretch", paddingHorizontal: 44, paddingTop: 74, paddingBottom: 30, gap: 40 }}><View style={{ width: room, justifyContent: "center" }}>{words}</View>{shot}</View>
          : <><View style={{ paddingHorizontal: side, paddingTop: 74, paddingBottom: 26 }}>{words}</View><View {...({ dataSet: { flat: "1" } } as object)} style={{ flexGrow: 1, minHeight: Math.round(height * 0.5) }}>{shot}</View></>}
      </View>);
  }
  if (sleeve) {
    const sq = Math.min(room * (w > 620 ? 0.5 : 0.84), height - 210), roomy = w > 620;
    return (
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ minHeight: height, backgroundColor: t.paper, paddingHorizontal: side, paddingTop: 70, paddingBottom: 34, gap: 26, alignItems: "center" }}>
        <View style={{ width: "100%", gap: 10, alignItems: "center" }}>{big}{pages}</View>
        {w ? <View style={{ width: roomy ? Math.min(room, sq * 1.75) : room, paddingBottom: roomy ? 0 : 74 }}>
          <View style={{ width: sq, height: sq, shadowColor: "#000", shadowOpacity: 0.42, shadowRadius: 34, shadowOffset: { width: 0, height: 22 } }}><CoverPhoto page={page} photo={photo} /></View>
          <View style={{ position: "absolute", right: 0, bottom: roomy ? sq * 0.16 : 0, width: roomy ? "56%" : "78%", backgroundColor: t.hot, padding: roomy ? 34 : 22, gap: 14, alignItems: "flex-start" }}>{small(on, "left")}{press(on, null, on)}<Marks page={page} color={on} /></View>
        </View> : null}
        {meta}
      </View>);
  }
  if (v.spot === "card" || v.spot === "badge") {
    const badge = v.spot === "badge", wideRoom = w > 620, d = Math.min(wideRoom ? 220 : 168, height * 0.34), rest = <>{small(v.say ? t.hot : say)}{under}{pill}<Marks page={page} color={t.ink} />{meta}</>;
    return (
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ minHeight: height, paddingHorizontal: side, paddingTop: 66, paddingBottom: 26, alignItems: "center", justifyContent: "center", gap: 20 }}>{menu}
        {badge ? <View {...({ dataSet: { round: "1", disc: "1" } } as object)} style={{ width: d, height: d, borderRadius: d / 2, overflow: "hidden", borderWidth: 4, borderColor: t.card }}><CoverPhoto page={page} photo={photo} /></View>
          : <View style={{ width: "100%", maxWidth: 980, flexGrow: 1, minHeight: height * 0.44, overflow: "hidden", borderWidth: t.rim ? 8 : 0, borderColor: t.rim }}><CoverPhoto page={page} photo={photo} /></View>}
        <View style={{ width: "100%", maxWidth: 980, gap: 12, alignItems: "center" }}>{big}{rest}</View>
      </View>);
  }
  // a shaped edge, a fade or the page sliding over it all take the bottom of the photo, so the words stop above that
  const lost = v.edge === "overlap" ? 84 : Math.round(height * Math.max(v.edge && v.edge !== "straight" ? EDGE : 0, v.fx?.includes("fade") ? 0.2 : 0));
  const top = v.spot === "top" || v.spot === "left" || v.spot === "side";
  return (
    <View style={{ height }}>
      {v.spot === "reel" ? <Reel page={page} photo={photo} v={v} t={t} /> : <CoverPhoto page={page} photo={photo} />}{menu}
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} pointerEvents={v.spot === "reel" ? "box-none" : "auto"} style={{ flex: 1, paddingHorizontal: side, paddingTop: 66, paddingBottom: (v.frame ? 38 : 26) + lost, justifyContent: top ? "space-between" : v.spot === "middle" ? "center" : "flex-end", gap: 16 }}>
        {v.spot === "side" ? <><View style={{ gap: 10, alignItems: "center" }}>{big}{small(t.name, "center")}</View><View style={{ gap: 16, alignItems: "flex-start" }}>{pages}{pill}{aside ? null : <Marks page={page} color={t.hot} />}{meta}</View></>
          : top ? <><View style={{ gap: v.spot === "left" ? 4 : 10, alignItems: at }}>{big}{small(say)}{under}</View><View style={{ gap: 12, alignItems: at }}>{meta}{pill}<Marks page={page} color={t.name} /></View></>
            : <>{v.spot === "low" ? <View style={{ alignItems: at }}><Marks page={page} color={t.name} /></View> : null}<View style={{ gap: 8, alignItems: at }}>{big}{small(say)}</View><View style={{ gap: 14, alignItems: at }}>{under}{pill}{v.spot === "low" ? null : <Marks page={page} color={t.name} />}{meta}</View></>}
      </View>
    </View>
  );
}

/** A page with a look, whole: the cover, then everything else. On a computer the "side" looks keep the cover down the left
 *  while the rest scrolls beside it. `tall` is how much of the window there is to fill. */
export function CoverPage({ tall, children, ...cover }: Words & { tall: number; children: ReactNode }) {
  const wide = useWide(), v: Vibe = vibeOf(cover.page)!, t = toneOf(v, cover.page.tone), rest = useRef<React.ComponentRef<typeof View>>(null);
  // the cover fills the screen, so a page picked on it changed something you couldn't see: bring it up, with the header still showing above it
  const show = () => setTimeout(() => { const el = rest.current as unknown as HTMLElement | null; if (!el?.getBoundingClientRect) return; if (el.getBoundingClientRect().top > window.innerHeight * 0.45) { const to = el.querySelector<HTMLElement>("[data-pageblocks]") ?? el; to.style.scrollMarginTop = "42vh"; to.scrollIntoView({ behavior: "smooth", block: "start" }); } }, 160);
  cover = { ...cover, nav: cover.nav?.map((n) => ({ ...n, go: () => { n.go(); show(); } })) };
  const body = { width: "100%", maxWidth: 860, alignSelf: "center", paddingHorizontal: 16, paddingTop: 24, paddingBottom: 56, gap: 20 } as const;
  if (wide && v.spot === "side") return (
    <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
      <View style={{ position: "sticky", top: 0, width: "36%", maxWidth: 460, height: tall } as object}><Cover {...cover} height={tall} aside /></View>
      <View style={{ flex: 1, minWidth: 0, minHeight: tall }}>
        <View style={{ alignItems: "flex-end", paddingLeft: 34, paddingRight: 72, paddingTop: 18 }}><Marks page={cover.page} color={t.hot} size={25} /></View>
        <View style={[body, { paddingHorizontal: 34 }]}>{children}</View>
      </View>
    </View>);
  return <View><Cover {...cover} height={Math.round(Math.max(440, Math.min(tall * (wide ? 0.84 : 0.8), 900)))} /><View ref={rest} style={v.edge === "overlap" && !offPhoto(v) ? [body, { marginTop: -84, paddingTop: 34, paddingHorizontal: wide ? 44 : 20, maxWidth: wide ? 980 : undefined, width: wide ? "100%" : "92%", backgroundColor: t.paper }] : body}>{children}</View></View>;
}
