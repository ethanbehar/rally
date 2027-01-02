// A picture that fills whatever it's put in, showing the part somebody chose. Where it sits is kept on the end of its path
// (`…/a.jpg#at=30,20,1.4`: how far across, how far down, how close), so the picture itself stays whole and can be moved again.
import { Image } from "expo-image";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { publicUrl } from "@/lib/supabase";

export type At = [number, number, number];
export const atOf = (p?: string | null): At | null => { const m = p?.match(/#at=([\d.]+),([\d.]+),([\d.]+)$/); return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null; };
export const wholeOf = (p: string) => p.replace(/#at=.*$/, "");
export const withAt = (p: string, at: At | null) => (at ? `${wholeOf(p)}#at=${at.map((n) => Math.round(n * 100) / 100).join(",")}` : wholeOf(p));
/** how a browser draws that: for an <img> on the website */
export const atCss = (p?: string | null) => { const a = atOf(p); return a ? { objectPosition: `${a[0]}% ${a[1]}%`, transform: a[2] > 1 ? `scale(${a[2]})` : undefined, transformOrigin: `${a[0]}% ${a[1]}%` } : undefined; };
export function Pix({ path, uri, style, from = "center", blur = 0, fade }: { path: string; /** when it isn't one of ours */ uri?: string; style?: StyleProp<ViewStyle>; /** where it sits until someone moves it */ from?: "center" | "top"; blur?: number; fade?: number }) {
  const a = atOf(path), src = uri ?? publicUrl("media", wholeOf(path))!;
  return <View style={[{ overflow: "hidden" }, style]}><Image source={{ uri: src.replace(/#at=.*$/, "") }} blurRadius={blur} transition={fade} style={[{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }, a && a[2] > 1 ? ({ transform: [{ scale: a[2] }], transformOrigin: `${a[0]}% ${a[1]}%` } as object) : null]} contentFit="cover" contentPosition={a ? { left: `${a[0]}%`, top: `${a[1]}%` } : from} /></View>;
}
