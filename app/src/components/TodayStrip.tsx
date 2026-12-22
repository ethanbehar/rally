import { publicUrl } from "@/lib/supabase";
import { Image } from "expo-image";
import { pol } from "@/lib/frost";
// The things on home that are waiting on you today (a check-in, an event you're hosting, "still going?", how was it),
// as one card you slide through instead of a stack that pushes the feed down the page.
import { Children, cloneElement, createContext, isValidElement, type ReactNode, useContext, useRef, useState } from "react";
import { Animated, Platform, Pressable, ScrollView, View } from "react-native";
import { rad, useColors } from "@/lib/theme";
import { Icon, type IconName } from "./Icon";
import { Bounce, Row, T, Faces } from "./ui";

/** inside the row of squares, a today card draws itself as a small square */
const SquareCtx = createContext(false);
/** true inside the row of squares, for a card that draws itself and needs to become a square there */
export const useTodaySquare = () => useContext(SquareCtx);
/** every square in the today row is this size */
const SQ = 124;

export function TodayStrip({ children }: { children: ReactNode }) {
  const c = useColors();
  const [w, setW] = useState(0);
  const x = useRef(new Animated.Value(0)).current;   // how far the cards have slid, so the dots can follow along
  const [at_, setAt] = useState(0);
  const [hs, setHs] = useState<Record<number, number>>({});   // each card's height, so the strip is only as tall as the one showing
  const kids = Children.toArray(children).slice(0, 5);   // five at most: yours come first, the extras fill what's left
  const at = Math.min(at_, Math.max(0, kids.length - 1));
  if (!kids.length) return null;
  if (kids.length === 1) return <View key="one" style={{ marginHorizontal: 6 }}>{kids[0]}</View>;
  // three or more (Dec 22): small squares in a row you can see at a glance, the picture and two lines, tap one for the
  // rest. one wide card at a time meant sliding through every invite to find out what was there
  const all = Children.toArray(children).slice(0, 12);
  if (all.length >= 3) return (
    <View key="squares" style={{ gap: 6 }}>
      <Row gap={8} style={{ paddingHorizontal: 12 }}><T size={12.5} weight="black" color={c.muted2} style={{ flex: 1 }}>today</T><T size={12} weight="bold" color={c.muted}>{all.length}</T></Row>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 6, paddingBottom: 4 }}>
        <SquareCtx.Provider value>{all}</SquareCtx.Provider>
      </ScrollView>
    </View>
  );
  // 8 (the sheet) + 6 here = the same 14pt edge as the posts in the feed; cards are 14 in, like the posts
  const gap = 8, cw = Math.max(0, w - 36);
  // every card is as tall as the tallest one, so the strip doesn't change height as you slide and the feed below stays put
  const tall = Math.max(0, ...Object.values(hs));
  const fill = (k: ReactNode) => {
    if (!tall || !isValidElement(k)) return k;
    const st = (k.props as any).style;
    return cloneElement(k as any, { style: typeof st === "function" ? (a: unknown) => [st(a), { minHeight: tall }] : [st, { minHeight: tall }] });
  };
  return (
    // its own key: going from one card to several must mount a fresh view, or the web never measures it and the cards don't appear
    <View key="many" onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ gap: 6 }}>
      <Row gap={8} style={{ paddingHorizontal: 12 }}>
        <T size={12.5} weight="black" color={c.muted2} style={{ flex: 1 }}>today</T>
        <View accessibilityLabel={`${at + 1} of ${kids.length}`} style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
          {/* small and quiet; the long one stretches from dot to dot as the cards move, not after they land */}
          {kids.map((_, i) => {
            const step = Math.max(1, cw + gap), near = [(i - 1) * step, i * step, (i + 1) * step];
            return <Animated.View key={i} style={{ height: 4, borderRadius: 2, backgroundColor: c.muted2,
              width: x.interpolate({ inputRange: near, outputRange: [4, 10, 4], extrapolate: "clamp" }),
              opacity: x.interpolate({ inputRange: near, outputRange: [0.28, 0.6, 0.28], extrapolate: "clamp" }) }} />;
          })}
        </View>
      </Row>
      {w ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} pagingEnabled={false} snapToInterval={cw + gap} snapToAlignment="start" decelerationRate="fast" scrollEventThrottle={16}
          // on the web the browser does the snapping itself, one card per flick
          style={[tall ? { height: tall + 2 } : null, Platform.OS === "web" ? ({ scrollSnapType: "x mandatory", overscrollBehaviorX: "contain" } as object) : null]}
          onScroll={(e) => { x.setValue(e.nativeEvent.contentOffset.x); setAt(Math.max(0, Math.min(kids.length - 1, Math.round(e.nativeEvent.contentOffset.x / (cw + gap))))); }}
          contentContainerStyle={{ paddingHorizontal: 6, gap, alignItems: "flex-start" }}>
          {kids.map((k, i) => <View key={i} style={[{ width: cw }, Platform.OS === "web" ? ({ scrollSnapAlign: "start", scrollSnapStop: "always", scrollMarginLeft: 6 } as object) : null]} onLayout={(e) => { const h = Math.ceil(e.nativeEvent.layout.height); if (h && (hs[i] ?? 0) < h) setHs((x) => ({ ...x, [i]: h })); }}>{fill(k)}</View>)}
        </ScrollView>
      ) : null}
    </View>
  );
}

/** One card in the today strip, kept slim (about 56 points, like the old hosting row): a 38-point picture, the
 *  title, one grey line under it ("who or what · the detail"), and its answers at the end of the line (the main one
 *  dark brown). More than two short answers go in a row underneath. Everything on home that waits on you today is
 *  built from this so the strip reads as one set. */
export function TodayCard({ thumb, tint, bare, at, faces, cover, kicker, title, sub, onPress, onClose, actions, extra, under, label, style }: {
  /** the thumb draws itself (a face): no tile behind it */ bare?: boolean;
  /** a picture that fills a square behind the words (an event's cover) */ cover?: string | null;
  /** when it happens, for the day chip on a square */ at?: string | null; /** who is already in or going, shown as faces on a square */ faces?: { names: string[]; paths: (string | null)[] };
  /** what's in the square: a photo, an avatar or an icon */ thumb: ReactNode; /** the square's colour behind an icon */ tint?: string;
  kicker?: string | null; title: string; sub?: string | null; onPress?: () => void; onClose?: () => void;
  actions?: { label: string; onPress: () => void; main?: boolean; icon?: IconName }[]; /** under the words, full width */ extra?: ReactNode; /** under the words, in their column (a thin progress bar) */ under?: ReactNode; label?: string; style?: any }) {
  const c = useColors();
  const square = useContext(SquareCtx);
  if (square) {
    const go = onPress ?? actions?.find((a) => a.main)?.onPress ?? actions?.[0]?.onPress;
    // when it is, as words that lead the small line ("today 7pm · you're hosting"): one line, not a chip and a line
    const day = (() => {
      if (!at) return null;
      const d = new Date(at), now = new Date(), days = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 864e5);
      const t = d.toLocaleTimeString("en-US", { hour: "numeric", minute: d.getMinutes() ? "2-digit" : undefined }).toLowerCase().replace(" ", "");
      return days === 0 ? `today ${t}` : days === 1 ? `tmrw ${t}` : days > 1 && days < 7 ? `${d.toLocaleDateString("en-US", { weekday: "short" }).toLowerCase()} ${t}` : null;
    })();
    const hot = !!day && day.startsWith("today");
    const line = [day, kicker ?? (day ? null : sub)].filter(Boolean).join(" · ");
    const pics = (faces?.paths ?? []).filter(Boolean).slice(0, 4) as string[];
    const art = cover ? [cover] : pics.map((p) => (/^https?:/.test(p) ? p : publicUrl("avatars", p)!)).filter(Boolean);
    // every square is the same size (Dec 22, third pass). an event's picture, or the faces of who's in a plan, fill
    // the whole square behind the words, faded under a dark wash so the words read
    if (art.length) return (
      <Bounce scale={0.97} label={label ?? title} onPress={go} style={{ width: SQ, height: SQ, borderRadius: rad.lg, overflow: "hidden", backgroundColor: "#3B2F2A" }}>
        <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, flexDirection: "row", flexWrap: "wrap" }}>
          {art.map((u, n) => <Image key={u + n} source={{ uri: u }} style={{ width: art.length === 1 ? "100%" : "50%", height: art.length <= 2 ? "100%" : "50%", ...(art.length === 3 && n === 2 ? { width: "100%" } : null) }} contentFit="cover" />)}
        </View>
        <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(30,22,16,0.38)" }} />
        <View style={[{ position: "absolute", left: 0, right: 0, bottom: 0, height: SQ * 0.7 }, Platform.OS === "web" ? ({ backgroundImage: "linear-gradient(to bottom, rgba(30,22,16,0), rgba(30,22,16,0.82))" } as object) : { backgroundColor: "rgba(30,22,16,0.4)" }]} />
        <View style={{ flex: 1, justifyContent: "flex-end", padding: 10, gap: 2 }}>
          {line ? <T size={11} weight="black" color={hot ? "#FFC9D6" : "rgba(255,255,255,0.86)"} asis lines={1} style={{ lineHeight: 14 }}>{line}</T> : null}
          <T size={14} weight="display" color="#fff" asis lines={2} style={{ lineHeight: 17 }}>{title}</T>
          {faces?.names.length ? <T size={11} weight="bold" color="rgba(255,255,255,0.86)" asis lines={1}>{faces.names.length} in</T> : null}
        </View>
      </Bounce>
    );
    return (
      <Bounce scale={0.97} label={label ?? title} onPress={go} style={{ width: SQ, height: SQ, padding: 10, borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, justifyContent: "space-between" }}>
        {bare ? <View style={{ width: 40, height: 40, alignItems: "center", justifyContent: "center" }}>{thumb}</View> : <View style={{ width: 40, height: 40, borderRadius: 11, overflow: "hidden", backgroundColor: tint ?? c.wheatSoft, alignItems: "center", justifyContent: "center" }}>{thumb}</View>}
        <View style={{ gap: 2 }}>
          {line ? <T size={11} weight="black" color={hot ? c.roseInk : c.muted2} asis lines={1} style={{ lineHeight: 14 }}>{line}</T> : null}
          <T size={13.5} weight="display" asis lines={2} style={{ lineHeight: 16 }}>{title}</T>
          {faces?.names.length ? <T size={11} weight="bold" color={c.muted2} asis lines={1}>{faces.names.length} in</T> : null}
        </View>
      </Bounce>
    );
  }
  const inline = !!actions?.length && actions.length <= 2 && actions.reduce((n, a) => n + a.label.length, 0) <= 16;
  const btn = (a: NonNullable<typeof actions>[number], grow?: boolean) => (
    <Pressable key={a.label} accessibilityRole="button" accessibilityLabel={a.label} onPress={a.onPress} hitSlop={6}
      style={({ pressed }) => ({ ...(grow ? { flex: 1 } : null), height: 30, paddingHorizontal: 10, borderRadius: rad.sm, borderWidth: a.main ? 0 : 1, borderColor: c.line, backgroundColor: a.main ? c.ink : pressed ? c.press : c.card, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5, transform: [{ scale: pressed ? 0.985 : 1 }] })}>
      {a.icon && grow ? <Icon name={a.icon} size={12} color={a.main ? c.bg : c.ink} stroke={2.4} /> : null}
      <T size={12.5} weight="bold" color={a.main ? c.bg : c.ink}>{a.label}</T>
    </Pressable>
  );
  // one grey line: who or what, then the detail ("Maya asked in costume crew · ends tomorrow")
  const line = [kicker, sub].filter(Boolean).join(" · ");
  return (
    <Bounce scale={0.99} label={label ?? title} onPress={onPress} style={[{ paddingVertical: 12, paddingHorizontal: 14, gap: 8, borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, justifyContent: "center" }, style]}>
      <Row gap={9}>
        {bare ? <View style={{ width: 42, height: 42, alignItems: "center", justifyContent: "center" }}>{thumb}</View> : <View style={{ width: 42, height: 42, borderRadius: 12, overflow: "hidden", backgroundColor: tint ?? c.wheatSoft, alignItems: "center", justifyContent: "center" }}>{thumb}</View>}
        <View style={{ flex: 1, minWidth: 0 }}>
          <T size={15.5} weight="display" asis lines={1} style={{ lineHeight: 19 }}>{title}</T>
          {line ? <T size={12} color={c.muted2} asis lines={1} style={{ lineHeight: 16 }}>{line}</T> : null}
          {under}
        </View>
        {inline ? <Row gap={6}>{actions!.map((a) => btn(a))}</Row> : null}
        {onClose ? <Pressable accessibilityLabel="Not now" hitSlop={10} onPress={onClose} style={{ alignSelf: "flex-start" }}><Icon name="close" size={13} color={c.muted} /></Pressable> : null}
      </Row>
      {extra}
      {actions?.length && !inline ? <Row gap={8}>{actions.map((a) => btn(a, true))}</Row> : null}
    </Bounce>
  );
}
