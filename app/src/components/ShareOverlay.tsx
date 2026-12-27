import { Image } from "expo-image";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Pressable, Text, View } from "react-native";
import * as api from "@/lib/api";
import { Icon } from "./Icon";
import { T } from "./ui";
import type { OverlayLook, OverlaySpec } from "@/lib/overlayTypes";
import { fonts, useColors } from "@/lib/theme";

const CREAM = "#FBF6EE", SOFT = "#E8DFD2", INK = "#4E3A2E", MUTED = "#6E5A50";
const DUCK = require("../../assets/duck/plain.png");

/** What the next overlay screen should show. Set right before opening /overlay (a photo's local address doesn't
 *  survive a page address, so it is handed over here, not in the link). */
export type OverlayAsk = OverlaySpec & { photo?: string | null; look?: OverlayLook; /** the small line over the title on the "done" screen */ context?: string | null; /** the words by the duck on that screen, when "done. nice." doesn't fit */ lead?: string };
let ask: OverlayAsk | null = null;
export const setOverlayAsk = (a: OverlayAsk) => { ask = a; };
export const takeOverlayAsk = () => ask;
/** Offer the overlay for something just finished. */
export const openOverlay = (a: OverlayAsk) => { ask = a; router.push("/overlay" as never); };
/** "dec 26": the date as the overlays write it */
export const today = () => new Date().toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase();

/** The overlay as it will be saved, drawn at any width (the saved picture is the same layout at 1080 wide; see
 *  lib/overlay.web.ts, which mirrors this). */
export function OverlayPreview({ photo, look, spec, w, radius = 18 }: { photo?: string | null; look: OverlayLook; spec: OverlaySpec; w: number; radius?: number }) {
  const k = w / 390, h = (w * 16) / 9;
  const sh = { textShadowColor: "rgba(0,0,0,0.55)", textShadowRadius: 10 * k, textShadowOffset: { width: 0, height: k } } as const;
  const display = (px: number, color: string, shadow = true) => ({ fontFamily: fonts.displayBold, fontSize: px * k, lineHeight: px * k * 1.02, letterSpacing: -0.02 * px * k, color, ...(shadow ? sh : null) });
  const body = (px: number, color: string, shadow = true, bold = false) => ({ fontFamily: bold ? fonts.bodyBold : fonts.bodySemi, fontSize: px * k, color, ...(shadow ? sh : null) });
  const mark = (color: string, size = 26, shadow = true) => (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 7 * k }}>
      <Image source={DUCK} style={{ width: size * k, height: size * k }} contentFit="contain" />
      <Text allowFontScaling={false} style={display(size * 0.65, color, shadow)}>rally</Text>
    </View>
  );
  const stats = (spec.stats ?? []).slice(0, 3);
  return (
    <View style={{ width: w, height: h, borderRadius: radius, overflow: "hidden", backgroundColor: "#0b1020" }}>
      {photo ? <Image source={{ uri: photo }} style={{ position: "absolute", left: 0, top: 0, width: w, height: h }} contentFit="cover" /> : null}
      {look === "sticker" ? (
        <View style={{ position: "absolute", left: 34 * k, top: 150 * k, width: 232 * k, paddingVertical: 16 * k, paddingHorizontal: 18 * k, borderRadius: 14 * k, backgroundColor: CREAM, gap: 6 * k, transform: [{ rotate: "-4deg" }], shadowColor: "#000", shadowOpacity: 0.28, shadowRadius: 18 * k, shadowOffset: { width: 0, height: 6 * k } }}>
          <Text allowFontScaling={false} style={body(13, MUTED, false, true)}>{spec.kicker}</Text>
          <Text allowFontScaling={false} style={display(34, INK, false)}>{spec.n ? `${spec.n} ${spec.title}` : spec.title}</Text>
          <View style={{ paddingTop: 4 * k }}>{mark(INK, 22, false)}</View>
        </View>
      ) : look === "big" ? (
        <>
          <View style={{ position: "absolute", left: 26 * k, right: 26 * k, top: 86 * k, gap: 8 * k }}>
            {spec.n ? (
              <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 10 * k }}>
                <Text allowFontScaling={false} style={[display(96, CREAM), { lineHeight: 84 * k }]}>{spec.n}</Text>
                <Text allowFontScaling={false} style={[body(17, CREAM), { paddingBottom: 6 * k }]}>{spec.kicker}</Text>
              </View>
            ) : <Text allowFontScaling={false} style={body(17, CREAM)}>{spec.kicker}</Text>}
            <Text allowFontScaling={false} numberOfLines={3} style={display(44, CREAM)}>{spec.title}</Text>
            {spec.sub ? <Text allowFontScaling={false} style={body(13, SOFT)}>{spec.sub}</Text> : null}
          </View>
          <View style={{ position: "absolute", left: 26 * k, bottom: 34 * k }}>{mark(CREAM)}</View>
        </>
      ) : (
        <View style={{ position: "absolute", left: 26 * k, right: 26 * k, bottom: 34 * k, gap: 14 * k }}>
          <View style={{ gap: 2 * k }}>
            <Text allowFontScaling={false} style={body(17, CREAM)}>{spec.n ? `${spec.n} ${spec.kicker}` : spec.kicker}</Text>
            <Text allowFontScaling={false} numberOfLines={3} style={display(46, CREAM)}>{spec.title}</Text>
          </View>
          {stats.length ? (
            <View style={{ flexDirection: "row", gap: 22 * k }}>
              {stats.map(([v, l]) => (
                <View key={v + l}>
                  <Text allowFontScaling={false} style={display(22, CREAM)}>{v}</Text>
                  <Text allowFontScaling={false} style={body(12, SOFT)}>{l}</Text>
                </View>
              ))}
            </View>
          ) : spec.sub ? <Text allowFontScaling={false} style={body(13, SOFT)}>{spec.sub}</Text> : null}
          <View style={{ paddingTop: 6 * k }}>{mark(CREAM)}</View>
        </View>
      )}
    </View>
  );
}

/** The quiet line on the you tab: your month as a sticker for your story. Shows once there's something to show
 *  (three or more events and quests together), so it isn't on offer for an empty month. */
export function ShareMonthLine() {
  const c = useColors();
  const q = useQuery({ queryKey: ["myMonth"], queryFn: api.myMonth, staleTime: 10 * 60_000 });
  const m = q.data;
  if (!m || m.events + m.quests < 3) return null;
  const n = (k: number, one: string, many: string) => (k ? `${k} ${k === 1 ? one : many}` : null);
  const title = [n(m.events, "event", "events"), n(m.quests, "quest", "quests")].filter(Boolean).join(", ");
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Share your month" onPress={() => openOverlay({ kicker: "this month", title, look: "sticker", context: "your month", lead: "so far. not bad." })}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 40, paddingHorizontal: 16, opacity: pressed ? 0.6 : 1 })}>
      <Icon name="share" size={13} color={c.muted2} />
      <T size={13.5} color={c.muted2} asis style={{ flex: 1 }}>this month: <T size={13.5} weight="bold" color={c.ink} asis>{title}</T></T>
      <Icon name="chevron" size={12} color={c.muted} />
    </Pressable>
  );
}
