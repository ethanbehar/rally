// Things laid over a photo: darker edges, a fade into the page, dots, film grain, a wash of the page's colours. Any of them
// together, on the big photo at the top of a page or on a block of photos. All CSS, so the photo itself is never changed.
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import type { ReactNode } from "react";
import { Platform, Pressable, View } from "react-native";
import { BakedPhoto, BAKES } from "./BakedPhoto";
import { Icon } from "./Icon";
import { Segmented, T } from "./ui";
import { publicUrl } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";
import { isDark } from "@/lib/isDark";
import { FX_ONE, FX_LOOKS, FX_OVER, mix, rnd, type Edge, type Fx } from "@/lib/vibes";

const FILL = { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 } as const;
const a = (hex: string, o: number) => `${hex}${Math.round(Math.max(0, Math.min(1, o)) * 255).toString(16).padStart(2, "0")}`;
const svg = (s: string) => `url("data:image/svg+xml,${encodeURIComponent(s)}")`;
const SPECKLE = svg("<svg xmlns='http://www.w3.org/2000/svg' width='200' height='200'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='1.1' numOctaves='3' stitchTiles='stitch'/><feColorMatrix values='1.9 0 0 0 -.45 1.9 0 0 0 -.45 1.9 0 0 0 -.45 0 0 0 0 1'/></filter><rect width='200' height='200' filter='url(#n)'/></svg>");

const SCRATCH = svg(`<svg xmlns='http://www.w3.org/2000/svg' width='600' height='600' viewBox='0 0 600 600' preserveAspectRatio='xMidYMid slice'><g stroke='white' fill='none' stroke-linecap='round'>${Array.from({ length: 9 }, (_, i) => { const x = Math.round(rnd("sx", i) * 600), y = Math.round(rnd("sy", i) * 420), l = 50 + rnd("sl", i) * 240; return `<path stroke-width='${(0.5 + rnd("sw", i) * 0.9).toFixed(1)}' opacity='${(0.3 + rnd("so", i) * 0.5).toFixed(2)}' d='M${x} ${y}q${Math.round(rnd("sq", i) * 14 - 7)} ${Math.round(l / 2)} ${Math.round(rnd("se", i) * 10 - 5)} ${Math.round(l)}'/>`; }).join("")}</g><g fill='white'>${Array.from({ length: 70 }, (_, i) => `<circle cx='${Math.round(rnd("dx", i) * 600)}' cy='${Math.round(rnd("dy", i) * 600)}' r='${(0.5 + rnd("dr", i) * 1.5).toFixed(1)}' opacity='${(0.3 + rnd("do", i) * 0.6).toFixed(2)}'/>`).join("")}</g></svg>`);

/** A photo with its effects on. `by` is how strong, 0 to 1. */
export function PhotoFx({ fx, by = 0.6, hot, paper, children, style, photo }: { /** one still photo of ours: its look is painted into it, so it scrolls like any other photo */ photo?: { path: string; src: string; raw?: boolean }; fx?: Fx[] | null; by?: number; hot: string; paper: string; children: ReactNode; style?: object }) {
  if (!fx?.length || Platform.OS !== "web") return <View style={[{ flex: 1 }, style]}>{children}</View>;
  const on = (k: Fx) => fx.includes(k), filters = [on("film") ? `sepia(${(0.12 + by * 0.2).toFixed(2)}) saturate(${(1 + by * 0.3).toFixed(2)}) contrast(${(1 - by * 0.1).toFixed(2)}) brightness(${(1 + by * 0.08).toFixed(2)})` : "", on("sepia") ? `sepia(${(0.45 + by * 0.5).toFixed(2)}) contrast(.94) brightness(1.06)` : "", on("xerox") ? `grayscale(1) brightness(1.3) contrast(${(1.5 + by * 1.1).toFixed(2)})` : on("duo") ? `grayscale(1) brightness(${(1.25 + by * 0.35).toFixed(2)}) contrast(1.15)` : on("mono") ? `grayscale(1) contrast(${(1 + by * 0.25).toFixed(2)})` : ""].filter(Boolean).join(" ");
  const [light, dark] = isDark(paper) ? [hot, paper] : [paper, hot];
  const masks = [...(on("fade") ? [`linear-gradient(#000 ${Math.round(82 - by * 34)}%, transparent 99%)`] : []), ...(on("soft") ? [`linear-gradient(90deg, transparent, #000 ${Math.round(6 + by * 18)}% ${Math.round(94 - by * 18)}%, transparent)`, `linear-gradient(transparent, #000 ${Math.round(6 + by * 18)}% ${Math.round(94 - by * 18)}%, transparent)`] : [])];
  if (photo && !masks.length) { const rest = fx.filter((k) => !BAKES.includes(k)), plain = <PhotoFx fx={fx} by={by} hot={hot} paper={paper} style={style}>{children}</PhotoFx>, painted = rest.length < fx.length ? <BakedPhoto path={photo.path} src={photo.src} raw={photo.raw} look={{ fx, by, light, dark, hot, paper, grain: SPECKLE.slice(5, -2), dust: SCRATCH.slice(5, -2) }}>{plain}</BakedPhoto> : null;
    if (painted) return rest.length ? <PhotoFx fx={rest} by={by} hot={hot} paper={paper} style={style}>{painted}</PhotoFx> : <View style={[{ flex: 1, overflow: "hidden" }, style]}>{painted}</View>; }
  const over = (css: object, k: string) => <View key={k} pointerEvents="none" style={[FILL, css] as object[]} />;
  return (
    <View style={[{ flex: 1, overflow: "hidden", isolation: "isolate", ...(masks.length ? { maskImage: masks.join(", "), WebkitMaskImage: masks.join(", "), maskComposite: "intersect", WebkitMaskComposite: "source-in" } : null) }, style] as object[]}>
      <View style={{ flex: 1, ...(filters ? { filter: filters } : null) } as object}>{children}</View>
      {/* two inks: the whites take the lighter colour, the blacks the darker one */}
      {on("duo") ? [over({ backgroundColor: light, mixBlendMode: "multiply" }, "l"), over({ backgroundColor: dark, mixBlendMode: "lighten" }, "d")] : null}
      {/* film: the blacks never go fully black, and the whites go warm */}
      {on("film") ? [over({ backgroundColor: `rgb(${[46, 32, 52].map((x) => Math.round(x * (0.5 + by * 0.8))).join(",")})`, mixBlendMode: "lighten" }, "f1"), over({ backgroundColor: mix("#FFFFFF", "#FFE2AE", 0.35 + by * 0.55), mixBlendMode: "multiply" }, "f2")] : null}
      {on("leak") ? over({ backgroundImage: `radial-gradient(70% 90% at 104% 12%, rgba(255,120,20,${(0.45 + by * 0.5).toFixed(2)}), rgba(255,70,40,${(by * 0.4).toFixed(2)}) 42%, transparent 72%), radial-gradient(46% 70% at -6% 96%, rgba(255,190,60,${(0.25 + by * 0.5).toFixed(2)}), transparent 70%)`, mixBlendMode: "screen" }, "k") : null}
      {on("color") ? over({ backgroundImage: `linear-gradient(125deg, ${a(hot, 0.45 + by * 0.5)}, ${a(hot, by * 0.22)} 52%, ${a(paper, 0.3 + by * 0.5)})` }, "c") : null}
      {on("edges") ? over({ backgroundImage: `radial-gradient(ellipse at center, transparent ${Math.round(58 - by * 28)}%, rgba(8,5,4,${(0.4 + by * 0.52).toFixed(2)}) 108%)` }, "e") : null}
      {on("dots") ? over({ backgroundImage: `radial-gradient(rgba(255,255,255,${(0.35 + by * 0.5).toFixed(2)}) 1.3px, transparent 1.7px)`, backgroundSize: "9px 9px", maskImage: "radial-gradient(ellipse at center, transparent 26%, #000 92%)", WebkitMaskImage: "radial-gradient(ellipse at center, transparent 26%, #000 92%)" }, "o") : null}
      {on("lines") ? over({ backgroundImage: `repeating-linear-gradient(rgba(0,0,0,${(0.14 + by * 0.3).toFixed(2)}) 0 1px, transparent 1px 4px)` }, "s") : null}
      {on("dust") ? over({ backgroundImage: SCRATCH, backgroundSize: "cover", mixBlendMode: "screen", opacity: 0.35 + by * 0.6 }, "u") : null}
      {on("grain") ? over({ backgroundImage: SPECKLE, mixBlendMode: "overlay", opacity: 0.2 + by * 0.4 }, "g") : null}
      {/* the black rebate round a frame of film, a little soft at its corners */}
      {on("border") ? <View pointerEvents="none" {...({ dataSet: { round: "1" } } as object)} style={[FILL, { borderColor: "#0D0B0A", borderTopWidth: 7, borderBottomWidth: 7, borderLeftWidth: 11, borderRightWidth: 11, boxShadow: "inset 0 0 0 5px #0D0B0A, inset 0 0 5px 5px #0D0B0A", borderRadius: 0 }] as object[]} /> : null}
    </View>
  );
}

const torn = Array.from({ length: 41 }, (_, i) => `L${1200 - i * 30} ${Math.round(30 + rnd("torn", i) * 52 + (i % 2) * 14)}`).join("");
const SHAPE: Partial<Record<Edge, string>> = {
  wave: "<path fill-opacity='.45' d='M0 0H1200V62C1060 4 930 20 760 66S330 118 190 52C120 20 60 12 0 22Z'/><path d='M0 0H1200V40C1090 0 960 4 800 40S400 96 230 44C140 14 70 2 0 12Z'/>",
  curve: "<path d='M0 0H1200V4Q600 196 0 4Z'/>",
  slant: "<path d='M0 0H1200V4L0 100Z'/>",
  torn: `<path d='M0 0H1200${torn}Z'/>`,
};
/** how much of the photo's height its bottom edge takes up */
export const EDGE = 0.13;
/** the bottom edge of the big photo, cut to a shape so the page shows through */
export const edgeMask = (e?: Edge): object => {
  const d = e && SHAPE[e]; if (!d || Platform.OS !== "web") return {};
  const img = `${svg(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1200 100' preserveAspectRatio='none'>${d}</svg>`)}, linear-gradient(#000, #000)`, size = `100% ${EDGE * 100}%, 100% ${100 - EDGE * 100 + 0.2}%`;
  return { maskImage: img, WebkitMaskImage: img, maskSize: size, WebkitMaskSize: size, maskPosition: "bottom, top", WebkitMaskPosition: "bottom, top", maskRepeat: "no-repeat", WebkitMaskRepeat: "no-repeat" };
};

/** Every effect shown on your own photo: pick one look (round), then tick anything to go over it (square). */
export function FxPicker({ fx, by = 0.6, src, hot, paper, onChange }: { fx?: Fx[]; by?: number; src?: string | null; hot: string; paper: string; onChange: (fx: Fx[], by: number) => void }) {
  const c = useColors(), now = fx ?? [], same = (l: Fx[]) => l.length === now.length && l.every((k) => now.includes(k));
  // the ready-made one that's on exactly, or else the one whose colours the photo has
  const base = now.filter((k) => FX_ONE.includes(k)), look = (FX_LOOKS.find(([, l]) => same(l)) ?? FX_LOOKS.find(([, l]) => l.length && l.length === base.length && l.every((k) => base.includes(k))) ?? FX_LOOKS[0])[0];
  const tile = (label: string, list: Fx[], on: boolean, go: () => void, one: boolean) => (
    <Pressable key={label} accessibilityRole={one ? "radio" : "checkbox"} accessibilityState={{ checked: on }} accessibilityLabel={label} onPress={go} style={{ width: "31.3%", gap: 4 }}>
      <View style={{ height: 62, borderRadius: rad.md, overflow: "hidden", borderWidth: 2, borderColor: on ? c.ink : "transparent", backgroundColor: paper }}>
        <PhotoFx fx={list} by={Math.max(0.55, by)} hot={hot} paper={paper}>{src ? <Image source={{ uri: publicUrl("media", src)! }} style={FILL} contentFit="cover" /> : <LinearGradient colors={["#5F7F9E", "#C9B79A", "#7B8A5A"]} start={{ x: 0, y: 0 }} end={{ x: 0.3, y: 1 }} style={FILL} />}</PhotoFx>
        {one && !on ? null : <View style={{ position: "absolute", top: 5, right: 5, width: 17, height: 17, borderRadius: one ? 9 : 5, alignItems: "center", justifyContent: "center", borderWidth: on ? 0 : 1.5, borderColor: "#FFFDF6", backgroundColor: on ? c.ink : "rgba(30,20,15,0.28)" }}>{on ? <Icon name="check" size={10} color={c.bg} stroke={3.2} /> : null}</View>}
      </View>
      <T size={12.5} weight={on ? "bold" : "semi"} center lines={1}>{label}</T>
    </Pressable>);
  const row = { flexDirection: "row", flexWrap: "wrap", columnGap: "3%" as unknown as number, rowGap: 10 } as const;
  return (
    <View style={{ gap: 14 }}>
      <View accessibilityRole="radiogroup" accessibilityLabel="The photo's look, one at a time" style={row}>{FX_LOOKS.map(([label, list, strong]) => tile(label, list, look === label, () => onChange(list, strong ?? by), true))}</View>
      {now.length ? <Segmented look="row" options={[["0.3", "soft"], ["0.6", "medium"], ["1", "strong"]]} value={String([0.3, 0.6, 1].reduce((x, y) => (Math.abs(y - by) < Math.abs(x - by) ? y : x)))} onChange={(x) => onChange(now, Number(x))} /> : null}
      <T size={13} weight="bold" color={c.muted2}>over it, as many as you like</T>
      <View style={row}>{FX_OVER.map(([k, label]) => tile(label, [k], now.includes(k), () => onChange(now.includes(k) ? now.filter((x) => x !== k) : [...now, k], by), false))}</View>
    </View>
  );
}
