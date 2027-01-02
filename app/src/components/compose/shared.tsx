// Part of the posting sheet (app/compose.tsx). Split out of one 1,500-line file on Dec 20.
import { Image } from "expo-image";
import { Appear } from "@/components/Motion";
import { polished, pol, cardFill } from "@/lib/frost";
import { announcePosted } from "@/lib/posted";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import { lazy, useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, Platform, Pressable, TextInput, View } from "react-native";
import { RichEditor, richBold, richList } from "@/components/compose/RichEditor";
import { Icon, type IconName } from "@/components/Icon";
import { Avatar, Sheet, T, Left } from "@/components/ui";
import { useMe } from "@/hooks/data";
import * as api from "@/lib/api";
import { onNudge, scrollToNode } from "@/lib/nudge";
import { type PType } from "@/lib/postType";
import { fonts, useColors, rad, fx } from "@/lib/theme";

// how long a task takes: five plain choices
export const DUR_OPTS = [["15", "15m"], ["30", "30m"], ["60", "1h"], ["120", "2h"], ["240", "½ day"]] as const;
// the flyer maker is a big tool few people open: it loads when it is opened, not with the composer
export const FlyerMaker = lazy(() => import("@/components/FlyerMaker").then((m) => ({ default: m.FlyerMaker })));

export type Kind = "task" | "event" | "pin" | "post" | "plan" | "list";
export type Draft = { id: string; kind: Kind; title: string; body: string; at: number };
const DRAFTS = "rally.drafts";
export const loadDrafts = async (): Promise<Draft[]> => { try { const v = await AsyncStorage.getItem(DRAFTS); return v ? JSON.parse(v) : []; } catch { return []; } };
export const saveDrafts = (d: Draft[]) => AsyncStorage.setItem(DRAFTS, JSON.stringify(d.slice(0, 12))).catch(() => {});
export const close = () => (router.canGoBack() ? router.back() : router.replace("/"));
/** After any post: close the menu first, then send the plane off, so it flies over the feed instead of under a page. */
/** the open compose sheet puts its own animated close here, so posting sinks the sheet away instead of cutting */
export const closer: { current: null | (() => void) } = { current: null };
export const afterPost = () => { (closer.current ?? close)(); setTimeout(announcePosted, 280); qcRef.current?.invalidateQueries({ queryKey: ["myOut"] }); };
// set by the compose screen so the shared ending can refresh "what you have out"
export const qcRef: { current: ReturnType<typeof useQueryClient> | null } = { current: null };

/** What each form hands the frame: its body, and how the bar at the bottom should read. */
export type Bar = { label: string; ready: boolean; busy: boolean; onPost: () => void; onSchedule: () => void; scheduled: boolean; note?: string; /** post pressed before it's ready: take them to what's missing */ onBlocked?: () => void };
export type FormProps = { frame: (body: ReactNode, bar: Bar) => ReactNode; report: (t: { title: string; body: string }) => void; restore: Draft | null; setKind?: (k: Kind) => void };

export function DraftList({ drafts, kind, onBack, onPick, onDelete }: { drafts: Draft[]; kind: Kind; onBack: () => void; onPick: (d: Draft) => void; onDelete: (d: Draft) => void }) {
  const c = useColors();
  return (
    <>
      <Pressable onPress={onBack} style={{ alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 6, height: 40, paddingLeft: 10, paddingRight: 14, borderRadius: rad.md, ...pol(c, c.soft)}}>
        <Icon name="back" size={14} color={c.ink} /><T size={14} weight="semi">back to your post</T>
      </Pressable>
      {!drafts.length ? <T size={13.5} color={c.muted2} center style={{ paddingVertical: 24 }}>no drafts · closing a post you started keeps it here</T> : null}
      {drafts.map((d) => (
        <View key={d.id} style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 10, paddingRight: 6, borderRadius: rad.md, backgroundColor: c.card }}>
          <Pressable onPress={() => onPick(d)} style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 10 }}>
            <View style={{ width: 44, height: 44, borderRadius: rad.sm, backgroundColor: d.kind === "event" ? c.pink : d.kind === "pin" ? c.butter : c.blue, alignItems: "center", justifyContent: "center" }}><T size={11} weight="semi">{d.kind}</T></View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <T size={14} weight="semi" asis lines={1}>{d.title || d.body.replace(/\*\*/g, "")}</T>
              <T size={12} color={c.muted}>{d.kind} · saved {new Date(d.at).toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase()}{d.kind !== kind ? ` · opens in ${d.kind}` : ""}</T>
            </View>
          </Pressable>
          <Pressable accessibilityLabel="Delete draft" onPress={() => onDelete(d)} style={{ width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" }}><Icon name="trash" size={16} color={c.muted} /></Pressable>
        </View>
      ))}
    </>
  );
}

export const NO_RING = (Platform.OS === "web" ? { outlineStyle: "none" } : null) as object | null;
/** The little circle on a pickable chip: empty until it's picked, so the chip never changes size. */
export function Tick({ on, plus }: { on: boolean; plus?: boolean }) {
  const c = useColors();
  return (
    <View style={{ width: 16, height: 16, borderRadius: 8, borderWidth: 1.5, borderColor: on ? c.ink : c.grey2, backgroundColor: on ? c.ink : "transparent", alignItems: "center", justifyContent: "center" }}>
      {on ? <Icon name="check" size={9} color={c.bg} stroke={3.4} /> : plus ? <Icon name="plus" size={8} color={c.muted2} stroke={3} /> : null}
    </View>
  );
}
// quick picks for an event's highlight tags (free food and the like have their own switches further down)
export const HL_IDEAS = ["beginners welcome", "bring a friend", "live music", "prizes", "no experience needed", "outdoors", "snacks", "free merch", "free coffee", "21+", "bring your id", "dress up"];
/** "posting as" you or one of the clubs you run, as a card that opens into a list. */
/** With `fixed` it only says who (a task or a pin is always from you); there is nothing to open. `note` sits under the name. */
export function HostMenu({ host = null, setHost, orgs = [], fixed, note, noMe }: { host?: string | null; setHost?: (id: string | null) => void; orgs?: { id: string; name: string; logo_path: string | null; color: string; /** a person, not a club: a round picture */ round?: boolean }[]; fixed?: boolean; note?: string; /** leave yourself off the list (before launch) */ noMe?: boolean }) {
  const c = useColors();
  const me = useMe();
  const [open, setOpen] = useState(false);
  const opts = [{ id: null as string | null, name: me.data?.full_name ?? "you", logo_path: me.data?.avatar_path ?? null, color: c.soft, round: true }, ...orgs].slice(noMe && orgs.length ? 1 : 0);
  const cur = opts.find((o) => o.id === host) ?? opts[0];
  return (
    <View>
      <Pressable accessibilityRole="button" accessibilityLabel={`Posting as ${cur.name}`} disabled={fixed || opts.length < 2} accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 40, paddingLeft: 10, paddingRight: 8 }}>
        <Avatar name={cur.name} path={cur.logo_path} id={cur.id} size={26} square={!cur.round} bg={cur.round ? undefined : cur.color} />
        <View style={{ flexShrink: 1, minWidth: 0 }}><T size={14.5} weight="semi" asis lines={1}>{cur.name}</T>{note ? <T size={11.5} color={c.muted2} lines={2}>{note}</T> : null}</View>
        {fixed || opts.length < 2 ? null : <View style={{ transform: [{ rotate: open ? "-90deg" : "90deg" }] }}><Icon name="chevron" size={10} color={c.muted} stroke={2.6} /></View>}
      </Pressable>
      {open && !fixed ? (
        <Appear from={-6} style={{ borderRadius: rad.md, ...cardFill(c), marginTop: 2 }}>
          {opts.map((o) => (
            <Pressable key={o.id ?? "me"} accessibilityState={{ selected: o.id === host }} onPress={() => { setHost?.(o.id); setOpen(false); }} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48, paddingLeft: 8, paddingRight: 12 }}>
              <Avatar name={o.name} path={o.logo_path} id={o.id} size={30} square={!o.round} bg={o.round ? undefined : o.color} />
              <T size={14} weight="body" asis lines={1} style={{ flex: 1 }}>{o.name}</T>
              {o.id === host ? <Icon name="check" size={15} color={c.ink} stroke={2.6} /> : null}
            </Pressable>
          ))}
        </Appear>
      ) : null}
    </View>
  );
}

/** The first row of every tab: who it's from (left) and who sees it (right). One row, the same place, on all four. */
export function HeadRow({ left, right }: { left: ReactNode; right?: ReactNode }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8, marginHorizontal: 2, paddingBottom: 8, marginBottom: -6, borderBottomWidth: 1, borderBottomColor: c.div }}>
      <View style={{ flex: 1, minWidth: 0 }}>{left}</View>
      {right ? <View style={{ paddingTop: 4, flexShrink: 0, maxWidth: "52%" }}>{right}</View> : null}
    </View>
  );
}
/** The audience pill at the top right. With `options` it opens a short list to pick from; with `onPress` it opens
 *  whatever the tab already has; with neither it only says where the post goes. */
export function Audience<K extends string>({ label, title = "who sees it", options, value, onChange, onPress, note, icon = "people", plain }: { /** no arrow: it adds something, it isn't a choice to change */ plain?: boolean; /** the small mark before the words: people by default, a plus for "add something" */ icon?: IconName; label: string; title?: string; options?: readonly { key: K; label: string; sub?: string }[]; value?: K; onChange?: (k: K) => void; onPress?: () => void; note?: string }) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const can = !!options || !!onPress;
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={`${title}: ${label}`} disabled={!can} onPress={() => (onPress ? onPress() : setOpen(true))}
        style={({ pressed }) => ({ height: 32, paddingLeft: 10, paddingRight: can && !plain ? 8 : 10, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: c.div, opacity: pressed ? 0.7 : 1 })}>
        <Icon name={icon} size={13} color={c.muted2} stroke={icon === "plus" ? 2.6 : undefined} />
        <T size={13} weight="semi" asis lines={1} style={{ flexShrink: 1 }}>{label}</T>
        {can && !plain ? <View style={{ transform: [{ rotate: "90deg" }] }}><Icon name="chevron" size={9} color={c.muted} stroke={2.6} /></View> : null}
      </Pressable>
      {options ? (
        <Sheet open={open} onClose={() => setOpen(false)} title={title} sub={note}>
          <View>
            {options.map((o) => (
              <Pressable key={o.key} accessibilityRole="radio" accessibilityState={{ selected: o.key === value }} onPress={() => { onChange?.(o.key); setOpen(false); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52, paddingVertical: 6, opacity: pressed ? 0.7 : 1 })}>
                <View style={{ flex: 1 }}>
                  <T size={15.5} weight={o.key === value ? "black" : "bold"} asis>{o.label}</T>
                  {o.sub ? <T size={12.5} color={c.muted2} asis>{o.sub}</T> : null}
                </View>
                {o.key === value ? <Icon name="check" size={16} color={c.ink} stroke={2.6} /> : null}
              </Pressable>
            ))}
          </View>
        </Sheet>
      ) : null}
    </>
  );
}

/** The title line and the rich details under it, with bold and bullets (and highlights on events). */
export function TitleBox({ title, setTitle, body, setBody, ask, detailsPh, id, extra, lead, media }: { /** the photo button: first in the tool row under the words, with what was picked shown above it */ media?: { uri: string | null; onPick: () => void; onClear?: () => void; label: string; /** the photo matters here (an event's cover): a named button, not just the small camera */ big?: boolean }; title: string; setTitle: (v: string) => void; body: string; setBody: (v: string) => void; ask: string; detailsPh: string; id: string; extra?: ReactNode; /** left of the title: the event's photo square */ lead?: ReactNode }) {
  const c = useColors();
  const tool = { width: 32, height: 28, borderRadius: rad.sm, alignItems: "center" as const, justifyContent: "center" as const };
  const glow = useRef(new Animated.Value(0)).current;
  const input = useRef<import("react").ComponentRef<typeof TextInput>>(null);
  const box = useRef<import("react").ComponentRef<typeof View>>(null);
  const flash = (wait: number) => {
    const beat = (to: number, ms: number) => Animated.timing(glow, { toValue: to, duration: ms, useNativeDriver: false });
    const a = Animated.sequence([Animated.delay(wait), beat(1, 300), beat(0, 620)]);
    a.start();
    return a;
  };
  useEffect(() => {
    // one soft beige flash, to show where to start
    const a = flash(380);
    // pressing post with no title brings you back here, flashes it again and puts the cursor in it
    const off = onNudge("title", () => { scrollToNode(box.current); flash(120); input.current?.focus(); });
    return () => { a.stop(); off(); };
  }, [glow]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <Animated.View ref={box as never} style={{ flexDirection: "row", alignItems: "center", margin: 4, marginBottom: 0, ...(lead ? { paddingLeft: 8, paddingTop: 8, gap: 2 } : null), borderRadius: rad.md, backgroundColor: glow.interpolate({ inputRange: [0, 1], outputRange: ["rgba(214,190,160,0)", "rgba(214,190,160,0.28)"] }) }}>
        {lead}
        <TextInput ref={input} maxFontSizeMultiplier={1.3} accessibilityLabel="Title" value={title} onChangeText={(v) => setTitle(v.slice(0, 60))} placeholder={ask} placeholderTextColor={c.ph} returnKeyType="next" autoCapitalize="sentences" blurOnSubmit={false}
          onSubmitEditing={() => { if (Platform.OS === "web") document.getElementById(id)?.focus(); }}
          style={{ flex: 1, minHeight: 46, paddingTop: 6, paddingLeft: 12, paddingRight: 12, fontSize: 21, fontFamily: fonts.displayBold, color: c.ink }} />
      </Animated.View>
      <Left value={title} max={60} style={{ marginRight: 16, marginTop: -4 }} />
      {/* no line between them: one note, the title big and the details under it (Dec 21) */}
      <View style={{ height: 2 }} />
      <RichEditor id={id} value={body} onChange={setBody} placeholder={detailsPh} />
      {body.length > 200 ? <T size={11} weight="semi" color={body.length > 260 ? c.roseInk : c.muted} style={{ alignSelf: "flex-end", marginRight: 16, marginTop: -8 }}>{body.length}/280</T> : null}
      {media?.uri ? (
        <View style={{ alignSelf: "flex-start", marginLeft: 12, marginBottom: 8 }}>
          <Pressable accessibilityLabel={`Change the ${media.label}`} onPress={media.onPick}><Image source={{ uri: media.uri }} style={{ width: 96, height: 96, borderRadius: rad.md }} contentFit="cover" /></Pressable>
          {media.onClear ? <Pressable hitSlop={8} accessibilityLabel={`Remove the ${media.label}`} onPress={media.onClear} style={{ position: "absolute", right: -6, top: -6, width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: c.bg, backgroundColor: c.ink, alignItems: "center", justifyContent: "center" }}><Icon name="close" size={9} color={c.bg} stroke={3} /></Pressable> : null}
        </View>
      ) : null}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingBottom: 8 }}>
        {media ? (media.big && !media.uri
          ? <Pressable accessibilityLabel={`Add a ${media.label}`} onPress={media.onPick} style={({ pressed }) => ({ height: 36, paddingHorizontal: 12, marginRight: 4, borderRadius: rad.md, flexDirection: "row", alignItems: "center", gap: 7, backgroundColor: c.pinkTint, opacity: pressed ? 0.7 : 1 })}><Icon name="image" size={16} color={c.roseInk} /><T size={13.5} weight="bold" color={c.roseInk}>add a {media.label}</T></Pressable>
          : <Pressable accessibilityLabel={media.uri ? `Change the ${media.label}` : `Add a ${media.label}`} onPress={media.onPick} style={tool}><Icon name="image" size={17} color={c.roseInk} /></Pressable>) : null}
        {/* with a flyer button too (events): the two picture buttons sit together on the left, the two text ones on the right */}
        {extra ? <>{extra}<View style={{ flex: 1 }} /></> : null}
        <Pressable accessibilityLabel="Bold" onPress={() => richBold(id)} style={tool}><T size={14} weight="semi" color={c.muted2} asis>B</T></Pressable>
        <Pressable accessibilityLabel="Bulleted list" onPress={() => richList(id)} style={tool}><Icon name="list" size={14} color={c.muted2} /></Pressable>
      </View>
    </>
  );
}

/** A row of photos from the phone, added through the picker, each removable. */
export async function pickPhotos(limit: number): Promise<string[]> {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.85, allowsMultipleSelection: true, selectionLimit: limit });
  return r.canceled ? [] : r.assets.map((a) => a.uri);
}

/** Rally's team can post as the Rally account at this school: asking for it (once) puts it in the "post as" list. */
export function useRallyAccount(mine: any[] | undefined) {
  const qc = useQueryClient();
  const teamRole = useQuery({ queryKey: ["myRole"], queryFn: api.myRole, staleTime: 600_000 });
  useEffect(() => {
    if ((teamRole.data !== "admin" && teamRole.data !== "mod") || !mine) return;
    if (mine.some((m) => (m.org?.name ?? "").toLowerCase() === "rally" && m.role !== "member")) return;
    api.rallyOrg().then(() => qc.invalidateQueries({ queryKey: ["myOrgs"] })).catch(() => {});
  }, [teamRole.data, !!mine]);   // eslint-disable-line react-hooks/exhaustive-deps
}

// ---------- event ----------
export const PERKS: [string, string][] = [["food", "free food"], ["drinks", "free drinks"], ["swag", "free swag"], ["raffle", "raffle"]];
/** One extra date in a series post. note/cap/openAt/announceAt are the per-date options. */
export type SeriesDate = { at: Date; t: string; note?: string; cap?: number | null; openAt?: Date | null; announceAt?: Date | null };

/** Three stops on a line (invite only · members · campus); the line fills up to the picked one. Tap or drag. */
export function VisLine({ idx, labels, onPick }: { idx: number; labels: string[]; onPick: (i: number) => void }) {
  const c = useColors();
  const [w, setW] = useState(0);
  const pos = useRef(new Animated.Value(idx)).current;
  useEffect(() => { Animated.spring(pos, { toValue: idx, useNativeDriver: false, speed: 18, bounciness: 9 }).start(); }, [idx, pos]);
  const third = w / 3;
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ flexDirection: "row" }}>
      <View style={{ position: "absolute", top: 8, left: "16.66%", right: "16.66%", height: 2, borderRadius: 1, backgroundColor: c.line }} />
      {w ? <Animated.View style={{ position: "absolute", top: 8, left: third / 2, height: 2, borderRadius: 1, backgroundColor: c.ink, width: Animated.multiply(pos, third) }} /> : null}
      {labels.map((l, i) => {
        const reached = i <= idx;
        return (
          <Pressable key={l} accessibilityState={{ selected: i === idx }} onPress={() => onPick(i)} style={{ flex: 1, alignItems: "center", gap: 9, paddingBottom: 2 }}>
            <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: reached ? c.ink : c.card, borderWidth: reached ? 0 : 2, borderColor: c.edge }} />
            <T size={12} weight={i === idx ? "semi" : "body"} color={reached ? c.ink : c.muted} lines={1}>{l}</T>
          </Pressable>
        );
      })}
      {w ? <Animated.View pointerEvents="none" style={{ position: "absolute", top: -5, left: 0, width: third, alignItems: "center", transform: [{ translateX: Animated.multiply(pos, third) }] }}>
        <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: fx.cream, borderWidth: 7, borderColor: c.ink, shadowColor: fx.shadow, shadowOpacity: 0.25, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } }} />
      </Animated.View> : null}
    </View>
  );
}

// ---------- pin ----------
/** A plain post to campus, with a type that says what it's for. The type also decides where else it shows:
 *  an opportunity is listed on the opportunities page too. */
// ---------- post: one box, and a type the app picks as you type ----------
// The post tab (Dec 10): you write first; the type ("it's a …") is guessed from what you write and only opened to change
// it. Posts (ask, PSA, shoutout) move through the feed; listings (sell, service, wish, place, deal, opening) stay up on
// campus too. Place and deal still go to a mod first.
export const PTYPES: { key: PType; label: string; icon: "ask" | "megaphone" | "heart" | "box" | "tool" | "star" | "pin" | "dollar" | "cap"; ph: string; details: string }[] = [
  { key: "ask", label: "ask", icon: "ask", ph: "ask something", details: "add details" },
  { key: "psa", label: "PSA", icon: "megaphone", ph: "tell everyone something", details: "where, when, anything else (optional)" },
  { key: "shoutout", label: "shoutout", icon: "heart", ph: "thank someone. a first name is plenty", details: "what they did" },
  { key: "sell", label: "sell", icon: "box", ph: "sell something", details: "condition, pickup, anything else (optional)" },
  { key: "service", label: "service", icon: "tool", ph: "offer something, e.g. calc 2 tutoring", details: "what people should know (optional)" },
  { key: "wish", label: "wish", icon: "star", ph: "wish for something on campus", details: "why it matters (optional) · it goes up without your name" },
  { key: "place", label: "place", icon: "pin", ph: "name a place", details: "what it is, and when it's open" },
  { key: "deal", label: "deal", icon: "dollar", ph: "share a deal, e.g. 15% off with a student id", details: "how to get it, and until when" },
  { key: "opening", label: "opening", icon: "cap", ph: "share an opening", details: "who it's for, how to apply, the deadline" },
];
export const SERVICE_GUESS: [RegExp, api.ServiceCategory][] = [[/tutor|calc|chem|physics|essay|class/i, "tutoring"], [/hair|braid|nail|lash|barber/i, "hair"], [/photo|headshot|video/i, "photo"], [/cake|cook|bak(e|ing)|meal|food|empanada|cookie|dozen/i, "food"], [/lift|gym|workout|run(ning)?\b|yoga|train(er|ing)/i, "fitness"], [/fix|laptop|phone|computer|tech/i, "tech"], [/mov(e|ing)|haul/i, "moving"], [/music|guitar|piano|dj/i, "music"]];
