import { publicUrl } from "@/lib/supabase";
import { Image } from "expo-image";
import { pol } from "@/lib/frost";
// The things on home that are waiting on you today (a check-in, an event you're hosting, "still going?", how was it),
// as one card you slide through instead of a stack that pushes the feed down the page.
import { Children, createContext, type ReactNode, useContext, useState } from "react";
import { Platform, Pressable, View } from "react-native";
import { rad, useColors } from "@/lib/theme";
import { Icon, type IconName } from "./Icon";
import { Avatar, Bounce, Row, Sheet, T } from "./ui";

/** how a today card draws itself inside the today card: the banner on top, or one of the rows under it */
type Mode = false | "hero" | "row";
const ModeCtx = createContext<Mode>(false);
/** whose day it is: the banner draws it as its top line, straight on the picture like a post's author */
const WhoCtx = createContext<{ name: string; path?: string | null } | null>(null);
/** true inside the today card, for a card that draws itself and should hand over to TodayCard there */
export const useTodaySquare = () => !!useContext(ModeCtx);

/** Home's today section (Dec 22, fourth pass, the user's pick of two mockups joined): one card. the first thing is a
 *  banner with its picture, the next three are rows under it, and when there's more the bottom line counts what's
 *  there and opens the whole list. the card is the same height on a day with five things or fifty. */
export function TodayStrip({ children, counts, who }: { children: ReactNode; /** whose day it is, for the line at the top that every other card in the feed has */ who?: { name: string; path?: string | null }; /** what's in today by kind, for the bottom line ("3 plans · 7 events") */ counts?: { n: number; label: string }[] }) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const all = Children.toArray(children);
  if (!all.length) return null;
  if (all.length === 1) return <View key="one" style={{ marginHorizontal: 6 }}>{all[0]}</View>;
  const kinds = (counts ?? []).filter((k) => k.n > 0);
  return (
    <View key="card" style={{ marginHorizontal: 6, borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, overflow: "hidden" }}>
      <WhoCtx.Provider value={who ?? null}><ModeCtx.Provider value="hero">{all[0]}</ModeCtx.Provider></WhoCtx.Provider>
      {/* only the banner and one line under it (Dec 22, later): the three rows made the card busy. the rest is one tap away */}
      {all.length > 1 ? (
        kinds.length >= 2 ? (
          <Pressable accessibilityRole="button" accessibilityLabel="See everything today" onPress={() => setOpen(true)} style={({ pressed }) => ({ flexDirection: "row", borderTopWidth: 1, borderTopColor: c.div, backgroundColor: pressed ? c.press : "transparent" })}>
            {kinds.slice(0, 3).map((k, i) => (
              <View key={k.label} style={{ flex: 1, paddingVertical: 10, alignItems: "center", borderLeftWidth: i ? 1 : 0, borderLeftColor: c.div }}>
                <T size={18} weight="display" style={{ lineHeight: 22 }}>{k.n}</T>
                <T size={12} weight="bold" color={c.muted2}>{k.n === 1 ? k.label.replace(/s$/, "") : k.label}</T>
              </View>
            ))}
          </Pressable>
        ) : (
          <Pressable accessibilityRole="button" onPress={() => setOpen(true)} style={({ pressed }) => ({ height: 42, alignItems: "center", justifyContent: "center", borderTopWidth: 1, borderTopColor: c.div, backgroundColor: pressed ? c.press : "transparent" })}>
            <T size={13.5} weight="bold">see all today</T>
          </Pressable>
        )
      ) : null}
      <Sheet open={open} onClose={() => setOpen(false)} title="today">
        <ModeCtx.Provider value="row">{open ? all : null}</ModeCtx.Provider>
      </Sheet>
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
  const mode = useContext(ModeCtx);
  const who = useContext(WhoCtx);
  const by = (ink: string, soft: string) => (who && mode === "hero" ? (
    <Row gap={8}>
      <Avatar name={who.name} path={who.path} size={30} />
      <T size={14} weight="black" color={ink}>you</T>
      <T size={13} color={soft}>· today</T>
    </Row>
  ) : null);
  // when it is, as words that lead the small line ("today 7pm · you're hosting")
  const day = (() => {
    if (!at) return null;
    const d = new Date(at), now = new Date(), days = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 864e5);
    const t = d.toLocaleTimeString("en-US", { hour: "numeric", minute: d.getMinutes() ? "2-digit" : undefined }).toLowerCase().replace(" ", "");
    return days === 0 ? `today ${t}` : days === 1 ? `tmrw ${t}` : days > 1 && days < 7 ? `${d.toLocaleDateString("en-US", { weekday: "short" }).toLowerCase()} ${t}` : null;
  })();
  const pics = (faces?.paths ?? []).filter(Boolean).slice(0, 4) as string[];
  const art = cover ? [cover] : pics.map((p) => (/^https?:/.test(p) ? p : publicUrl("avatars", p)!)).filter(Boolean);
  // the banner: an event's picture, or the faces of who's in a plan, fill it behind the words under a dark wash
  if (mode === "hero" && art.length) {
    const go = onPress ?? actions?.find((a) => a.main)?.onPress ?? actions?.[0]?.onPress;
    const small = [day, kicker, sub, faces?.names.length ? `${faces.names.length} in` : null].filter(Boolean).join(" · ");
    return (
      <Bounce scale={0.99} label={label ?? title} onPress={go} style={{ height: 176, backgroundColor: "#3B2F2A", overflow: "hidden" }}>
        <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, flexDirection: "row" }}>
          {art.map((u, n) => <Image key={u + n} source={{ uri: u }} style={{ flex: 1, height: "100%" }} contentFit="cover" />)}
        </View>
        <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(30,22,16,0.38)" }} />
        <View style={[{ position: "absolute", left: 0, right: 0, bottom: 0, height: 96 }, Platform.OS === "web" ? ({ backgroundImage: "linear-gradient(to bottom, rgba(30,22,16,0), rgba(30,22,16,0.82))" } as object) : { backgroundColor: "rgba(30,22,16,0.4)" }]} />
        <View style={{ paddingHorizontal: 14, paddingTop: 12 }}>{by("#fff", "rgba(255,255,255,0.86)")}</View>
        <Row gap={10} style={{ flex: 1, alignItems: "flex-end", padding: 14 }}>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <T size={20} weight="display" color="#fff" asis lines={2} style={{ lineHeight: 24 }}>{title}</T>
            {small ? <T size={13} weight="bold" color={day?.startsWith("today") ? "#FFC9D6" : "rgba(255,255,255,0.9)"} asis lines={1}>{small}</T> : null}
          </View>
          {(actions ?? []).filter((a) => a.main).slice(0, 1).map((a) => (
            <Pressable key={a.label} accessibilityRole="button" accessibilityLabel={a.label} onPress={a.onPress} hitSlop={6} style={({ pressed }) => ({ height: 34, paddingHorizontal: 14, borderRadius: rad.sm, backgroundColor: "#fff", alignItems: "center", justifyContent: "center", opacity: pressed ? 0.85 : 1 })}>
              <T size={13} weight="bold" color="#2A1E16">{a.label}</T>
            </Pressable>
          ))}
        </Row>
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
  const line = [mode ? day : null, kicker, sub].filter(Boolean).join(" · ");
  // inside the today card it's a flat row (a hairline above it, no card of its own); alone it's a card
  const shell = mode === "row" ? { borderTopWidth: 1, borderTopColor: c.div } : mode === "hero" ? { backgroundColor: tint ?? c.soft } : { borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card };
  return (
    <Bounce scale={0.99} label={label ?? title} onPress={onPress} style={[{ paddingVertical: 12, paddingHorizontal: 14, gap: 8, justifyContent: "center" }, shell, mode ? null : style]}>
      {by(c.ink, c.muted2)}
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
