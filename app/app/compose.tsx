// The posting menu: a card that rises from the + button with four tabs (event, task, plan, post).
// Built to the prototype's composer row for row; see src/components/compose for the pieces.
import { usePlanForm } from "@/components/Plans";
import { polished, pol, polishedInk, picked as pk, cardFill } from "@/lib/frost";
import { SuggestSheet } from "@/components/SuggestSheet";
import { rulesOk } from "@/components/RulesCheck";
import { announcePosted } from "@/lib/posted";
import { showDone } from "@/components/DoneOverlay";
import { found } from "@/lib/fold";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import Svg, { Path } from "react-native-svg";
import { lazy, Suspense, useMemo, useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, Platform, Pressable, ScrollView, TextInput, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Clip } from "@/components/Clip";
import { Chip, Choice, FormCard, Hair, SecLabel, IconInput, LineRow, Slide, Stepper, Toggle, Label } from "@/components/compose/kit";
import { MoneySetup } from "@/components/compose/MoneySetup";
import { RichEditor, richBold, richList } from "@/components/compose/RichEditor";
import { DURS, PayAmount } from "@/components/compose/TaskBits";
// how long a task takes: five plain choices
const DUR_OPTS = [["15", "15m"], ["30", "30m"], ["60", "1h"], ["120", "2h"], ["240", "½ day"]] as const;
import { WhenField, dayLabel, timeLabel, type When } from "@/components/compose/When";
import { PlaceMap, type Spot } from "@/components/compose/PlaceMap";
import { WhereField, type WhereVal } from "@/components/compose/Where";
import { DatePick } from "@/components/DatePick";
// the flyer maker is a big tool few people open: it loads when it is opened, not with the composer
const FlyerMaker = lazy(() => import("@/components/FlyerMaker").then((m) => ({ default: m.FlyerMaker })));
import { useDragDown, useSlidePick } from "@/components/gestures";
import { Icon } from "@/components/Icon";
import { MapView, Marker } from "@/components/Map";
import { PinSelector } from "@/components/PinSelector";
import { Avatar, Button, Field, Row, Segmented, Sheet, T, useToast, CloseX, floatGap, floatCorners, Left } from "@/components/ui";
import { useBalance, useFriends, useMe, useMyOrgs, useOrgs, useSchool } from "@/hooks/data";
import * as api from "@/lib/api";
import { setTrackSection } from "@/lib/track";
import { useVisibleArea } from "@/lib/keyboard";
import { nudge, onNudge, scrollToNode } from "@/lib/nudge";
import { currentSpot } from "@/lib/location";
import { paymentsAvailable, useStripe } from "@/lib/pay";
import { DEFAULT_MINUTES, PLACEHOLDER, RIDE_WORDS, type PinKind } from "@/lib/pins";
import { CAMPUS_AT, spotFor } from "@/lib/places";
import { LISTING, guessType, type PType } from "@/lib/postType";
import { registerForPush } from "@/lib/push";
import { friendlyError, publicUrl, supabase, uploadImage, uploadVideo } from "@/lib/supabase";
import { fonts, useColors, rad, fx } from "@/lib/theme";

type Kind = "task" | "event" | "pin" | "post" | "plan" | "list";
type Draft = { id: string; kind: Kind; title: string; body: string; at: number };
const DRAFTS = "rally.drafts";
const loadDrafts = async (): Promise<Draft[]> => { try { const v = await AsyncStorage.getItem(DRAFTS); return v ? JSON.parse(v) : []; } catch { return []; } };
const saveDrafts = (d: Draft[]) => AsyncStorage.setItem(DRAFTS, JSON.stringify(d.slice(0, 12))).catch(() => {});
const close = () => (router.canGoBack() ? router.back() : router.replace("/"));
/** After any post: close the menu first, then send the plane off, so it flies over the feed instead of under a page. */
const afterPost = () => { close(); setTimeout(announcePosted, 280); qcRef.current?.invalidateQueries({ queryKey: ["myOut"] }); };
// set by the compose screen so the shared ending can refresh "what you have out"
const qcRef: { current: ReturnType<typeof useQueryClient> | null } = { current: null };

/** What each form hands the frame: its body, and how the bar at the bottom should read. */
type Bar = { label: string; ready: boolean; busy: boolean; onPost: () => void; onSchedule: () => void; scheduled: boolean; note?: string; /** post pressed before it's ready: take them to what's missing */ onBlocked?: () => void };
type FormProps = { frame: (body: ReactNode, bar: Bar) => ReactNode; report: (t: { title: string; body: string }) => void; restore: Draft | null; setKind?: (k: Kind) => void };

export default function Compose() {
  qcRef.current = useQueryClient();
  const c = useColors();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const { height: H } = useWindowDimensions();
  const params = useLocalSearchParams<{ kind?: Kind; title?: string; body?: string }>();
  const [kind, setKind] = useState<Kind>(params.kind ?? "task");
  // which tab of the post menu taps came from, for the analytics view
  useEffect(() => { setTrackSection(kind); }, [kind]);
  useEffect(() => () => setTrackSection(""), []);
  const text = useRef({ title: "", body: "" });
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [showDrafts, setShowDrafts] = useState(false);
  // "post it again" from a task that came down arrives with its words already filled in
  const [restore, setRestore] = useState<Draft | null>(params.title ? { id: "again", kind: params.kind ?? "task", title: String(params.title), body: String(params.body ?? ""), at: Date.now() } : null);
  useEffect(() => { loadDrafts().then(setDrafts); }, []);
  // closing keeps what you wrote as a draft
  const leave = () => {
    const t = text.current;
    if (t.title.trim() || t.body.trim()) { const next = [{ id: String(Date.now()), kind, title: t.title.trim(), body: t.body.trim(), at: Date.now() }, ...drafts]; saveDrafts(next); }
    close();
  };
  // the card keeps the size it opened at. when the keyboard comes up the window gets shorter; a card sized from the
  // window would squash and jump, so it's measured once (and again only if the screen gets taller, e.g. turned).
  const h0 = useRef(H);
  if (H > h0.current) h0.current = H;
  const H0 = h0.current, cardH = Math.min(Math.round(H0 * 0.86), H0 - insets.top - 70);
  // measured sizes only after the page is up: the first paint (and a page opened straight at this address) has no window size yet
  const [sized, setSized] = useState(false);
  const seen = useVisibleArea();
  useEffect(() => { if (H > 200) setSized(true); }, [H]);
  const drag = useDragDown(leave);
  // three tabs: a pin is a post that sits on the map for a few hours ("right now"), so it lives inside post
  // a plan is a small private event (your friends or a chat, not campus), so it's a tab here too (home keeps its shortcut)
  // "list" puts something on the campus page: a service people book from you, or a place or deal that's missing
  // four tabs (Dec 10): event, task, plan, post. "list" became types inside post (a service, a place, a deal, a wish…)
  const TABS: [Kind, string, "dollar" | "star" | "pin" | "chat" | "people" | "map"][] = [["event", "event", "star"], ["task", "task", "dollar"], ["plan", "plan", "people"], ["post", "post", "chat"]];
  const tabOf = (k: Kind): Kind => (k === "pin" || k === "list" ? "post" : k);
  const slide = useSlidePick(TABS.length, TABS.findIndex((t) => t[0] === tabOf(kind)), (i) => { const k = TABS[i]?.[0]; if (k) { setKind(k); setShowDrafts(false); } });
  const [rowW, setRowW] = useState(0);
  const inTabs = useRef(false);
  const scrim = useRef(new Animated.Value(0)).current;
  const rise = useRef(new Animated.Value(Platform.OS === "web" ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(scrim, { toValue: 1, duration: 400, useNativeDriver: false }).start();
    if (Platform.OS !== "web") Animated.spring(rise, { toValue: 1, useNativeDriver: false, speed: 11, bounciness: 5 }).start();
  }, [scrim, rise]);

  const frame = (body: ReactNode, bar: Bar) => (
    <>
      <View style={{ flex: 1, marginHorizontal: -14 }} {...drag.body}>
        <ScrollView onScroll={drag.onScroll} scrollEventThrottle={16} scrollEnabled={!drag.locked} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 14, paddingTop: 2, paddingBottom: 12, gap: 10 }}>
          {showDrafts ? <DraftList drafts={drafts} kind={kind} onBack={() => setShowDrafts(false)} onPick={(d) => { setKind(d.kind); setRestore(d); setShowDrafts(false); const next = drafts.filter((x) => x.id !== d.id); setDrafts(next); saveDrafts(next); }} onDelete={(d) => { const next = drafts.filter((x) => x.id !== d.id); setDrafts(next); saveDrafts(next); }} /> : body}
        </ScrollView>
      </View>
      {/* what pressing post will do with your money, said right above the button */}
      {bar.note ? <T size={12} weight="body" color={c.muted2} asis center style={{ marginBottom: -4 }}>{bar.note}</T> : null}
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Pressable accessibilityLabel={`Drafts${drafts.length ? `, ${drafts.length}` : ""}`} onPress={() => setShowDrafts(!showDrafts)}
          style={{ width: 52, height: 52, borderRadius: rad.lg, ...pk(c, showDrafts), alignItems: "center", justifyContent: "center" }}>
          <Icon name="folder" size={19} color={showDrafts ? c.bg : c.muted2} />
          {drafts.length ? <View style={{ position: "absolute", top: 5, right: 6, minWidth: 16, height: 16, paddingHorizontal: 4, borderRadius: 8, backgroundColor: c.alert, alignItems: "center", justifyContent: "center" }}><T size={10} weight="semi" color={fx.white} style={{ lineHeight: 12 }}>{drafts.length}</T></View> : null}
        </Pressable>
        {/* the post button: clear rose glass, lit from the top-left corner, with a thin bright rim */}
        <Pressable accessibilityRole="button" disabled={bar.busy || (!bar.ready && !bar.onBlocked)} onPress={bar.ready ? bar.onPost : bar.onBlocked}
          style={({ pressed }) => ({ flex: 1, height: 52, borderRadius: rad.lg, overflow: "hidden", alignItems: "center", justifyContent: "center", paddingHorizontal: 10, flexDirection: "row", gap: 8,
            borderWidth: 1, borderColor: "rgba(255,255,255,0.38)", opacity: bar.ready ? 1 : 0.5, transform: [{ scale: pressed ? 0.96 : 1 }],
            shadowColor: kind === "plan" ? c.denim : c.rose, shadowOpacity: bar.ready ? 0.3 : 0, shadowRadius: 12, shadowOffset: { width: 0, height: 6 },
            ...(Platform.OS === "web" ? ({ backgroundImage: kind === "plan" ? "radial-gradient(120% 140% at 20% 0%, rgba(128,150,172,0.95), rgba(78,98,118,0.96) 60%)" : "radial-gradient(120% 140% at 20% 0%, rgba(222,156,163,0.92), rgba(186,104,114,0.94) 60%)" } as object) : { backgroundColor: kind === "plan" ? c.denim : c.rose }) })}>
          <Icon name="send" size={17} color="#FFF8EC" />
          <T size={15.5} weight="black" color="#FFF8EC" lines={1}>{bar.busy ? "posting…" : bar.label}</T>
        </Pressable>
        <Pressable accessibilityLabel="Schedule post" accessibilityState={{ selected: bar.scheduled }} onPress={bar.onSchedule}
          style={{ width: 52, height: 52, borderRadius: rad.lg, ...pk(c, !!bar.scheduled, c.rose), alignItems: "center", justifyContent: "center" }}>
          <Icon name="clock" size={19} color={bar.scheduled ? fx.cream : c.muted2} />
        </Pressable>
      </View>
    </>
  );
  const props: FormProps = { frame, report: (t) => { text.current = t; }, restore, setKind: (k) => { setKind(k); setShowDrafts(false); } };
  return (
    <View style={{ flex: 1 }}>
      <Animated.View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(40,20,10,0.2)", opacity: scrim }}>
        <Pressable accessibilityLabel="Close" style={{ flex: 1 }} onPress={() => toast("tap × to close · it saves as a draft")} />
      </Animated.View>
      <Animated.View {...(Platform.OS === "web" ? ({ dataSet: { fabin: "1" } } as object) : {})}
        style={{ position: "absolute", left: 8, right: 8, ...(sized ? { top: H0 - cardH - floatGap(insets.bottom), height: cardH } : { bottom: floatGap(insets.bottom), height: "86%" as const }), ...floatCorners(insets.bottom), backgroundColor: c.bg, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 14 + (insets.bottom > 0 ? 8 : 0), gap: 10, overflow: "hidden",
          // keyboard up (phone web): the card fills exactly the part of the screen you can see, the tabs stay at the
          // top, and its bottom runs flat and full width into the keyboard, like a native sheet, instead of floating
          // with rounded corners over a strip of the feed. only the middle scrolls
          ...(seen ? { top: seen.top + insets.top + 4, height: seen.height - insets.top - 4, left: 0, right: 0, borderBottomLeftRadius: 0, borderBottomRightRadius: 0, paddingBottom: 8 } : null),
          shadowColor: fx.shadow, shadowOpacity: 0.28, shadowRadius: 50, shadowOffset: { width: 0, height: 20 },
          opacity: rise, transform: [{ translateY: drag.y }, { translateX: drag.x }, { translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [60, 0] }) }, { scale: rise.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) }] }}>
        <View {...drag.head(() => inTabs.current)} {...({ onTouchStartCapture: () => { inTabs.current = false; } } as object)} style={{ gap: 10 }}>
          <View style={{ marginTop: -10, marginHorizontal: -14, marginBottom: -8, height: 22, alignItems: "center", justifyContent: "center" }}><View style={{ width: 38, height: 5, borderRadius: 3, backgroundColor: c.grey1 }} /></View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 2 }}>
            {/* frosted glass row: the open tab is a brighter pane with its icon and name; the others are an icon with a tiny name */}
            {/* the tabs sit on a polished glass pane on the sheet itself (the pink wave band behind them is gone, Dec 11) */}
            <View style={{ flex: 1, padding: 4, borderRadius: rad.lg, ...(polished(c) as object), backgroundColor: kind === "plan" ? "rgba(227,233,239,0.55)" : "rgba(243,227,234,0.5)" }}>
              <View {...slide.row} onLayout={(e) => { slide.row.onLayout(e); setRowW(e.nativeEvent.layout.width); }} onTouchStart={(e) => { inTabs.current = true; slide.row.onTouchStart(e); }} style={{ flexDirection: "row", gap: 4 }}>
                {TABS.map(([k, label, icon], i) => {
                  const on = tabOf(kind) === k;
                  // everything rides on the slide position, so a tap or a drag glides: the open tab widens, its bright pane
                  // fades in, and its icon-and-name line cross-fades with the small stacked one
                  const near = slide.pos.interpolate({ inputRange: [i - 1, i, i + 1], outputRange: [0, 1, 0], extrapolate: "clamp" });
                  const ink = kind === "plan" ? c.denim : c.roseInk;
                  return (
                    <Animated.View key={k} style={{ flex: near.interpolate({ inputRange: [0, 1], outputRange: [1, 2.2] }) as unknown as number, height: 44 }}>
                      <Pressable accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={label} onPress={() => { setKind(k); setShowDrafts(false); }}
                        style={({ pressed }) => ({ flex: 1, borderRadius: rad.md, alignItems: "center", justifyContent: "center", backgroundColor: pressed && !on ? "rgba(255,255,255,0.4)" : "transparent" })}>
                        <Animated.View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, borderRadius: rad.md, backgroundColor: "rgba(255,255,255,0.92)", borderWidth: 1, borderColor: "rgba(255,255,255,1)", shadowColor: c.rose, shadowOpacity: 0.16, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, opacity: near }} />
                        <Animated.View pointerEvents="none" style={{ position: "absolute", alignItems: "center", gap: 1, opacity: near.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0, 0] }) }}>
                          <Icon name={icon} size={15} color={ink} />
                          <T size={10} weight="bold" color={ink} style={{ lineHeight: 11 }}>{label}</T>
                        </Animated.View>
                        <Animated.View pointerEvents="none" style={{ flexDirection: "row", alignItems: "center", gap: 6, opacity: near.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 0, 1] }) }}>
                          <Icon name={icon} size={16} color={ink} />
                          <T size={14.5} weight="bold" color={ink} lines={1}>{label}</T>
                        </Animated.View>
                      </Pressable>
                    </Animated.View>
                  );
                })}
              </View>
            </View>
            <CloseX onPress={leave} size={32} />
          </View>
        </View>
        {kind === "task" ? <TaskForm key={"t" + (restore?.id ?? "")} {...props} /> : kind === "event" ? <EventForm key={"e" + (restore?.id ?? "")} {...props} /> : kind === "post" ? <PostForm key={"x" + (restore?.id ?? "")} {...props} /> : kind === "plan" ? <PlanTab {...props} /> : kind === "list" ? <PostForm key="list" {...props} /> : <PinForm key={"p" + (restore?.id ?? "")} {...props} />}
      </Animated.View>
    </View>
  );
}

function DraftList({ drafts, kind, onBack, onPick, onDelete }: { drafts: Draft[]; kind: Kind; onBack: () => void; onPick: (d: Draft) => void; onDelete: (d: Draft) => void }) {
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

const NO_RING = (Platform.OS === "web" ? { outlineStyle: "none" } : null) as object | null;
/** The little circle on a pickable chip: empty until it's picked, so the chip never changes size. */
function Tick({ on, plus }: { on: boolean; plus?: boolean }) {
  const c = useColors();
  return (
    <View style={{ width: 16, height: 16, borderRadius: 8, borderWidth: 1.5, borderColor: on ? c.ink : c.grey2, backgroundColor: on ? c.ink : "transparent", alignItems: "center", justifyContent: "center" }}>
      {on ? <Icon name="check" size={9} color={c.bg} stroke={3.4} /> : plus ? <Icon name="plus" size={8} color={c.muted2} stroke={3} /> : null}
    </View>
  );
}
// quick picks for an event's highlight tags (free food and the like have their own switches further down)
const HL_IDEAS = ["beginners welcome", "bring a friend", "live music", "prizes", "no experience needed", "outdoors", "snacks", "free merch", "free coffee", "21+", "bring your id", "dress up"];
/** "posting as" you or one of the clubs you run, as a card that opens into a list. */
/** With `fixed` it only says who (a task or a pin is always from you); there is nothing to open. `note` sits under the name. */
function HostMenu({ host = null, setHost, orgs = [], fixed, note }: { host?: string | null; setHost?: (id: string | null) => void; orgs?: { id: string; name: string; logo_path: string | null; color: string }[]; fixed?: boolean; note?: string }) {
  const c = useColors();
  const me = useMe();
  const [open, setOpen] = useState(false);
  const opts = [{ id: null as string | null, name: me.data?.full_name ?? "you", logo_path: me.data?.avatar_path ?? null, color: c.soft }, ...orgs];
  const cur = opts.find((o) => o.id === host) ?? opts[0];
  return (
    <View style={{ borderRadius: rad.md, ...cardFill(c) }}>
      <Pressable accessibilityRole="button" disabled={fixed || opts.length < 2} accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48, paddingLeft: 8, paddingRight: 12 }}>
        <Avatar name={cur.name} path={cur.logo_path} id={cur.id} size={34} square={!!cur.id} bg={cur.id ? cur.color : undefined} />
        <View style={{ flex: 1, minWidth: 0 }}><T size={11} weight="semi" color={c.muted}>posting as</T><T size={14} weight="semi" asis lines={1}>{cur.name}</T>{note ? <T size={11.5} color={c.muted2} lines={2}>{note}</T> : null}</View>
        {fixed || opts.length < 2 ? null : <View style={{ transform: [{ rotate: open ? "-90deg" : "90deg" }] }}><Icon name="chevron" size={12} color={c.muted} stroke={2.6} /></View>}
      </Pressable>
      {open && !fixed ? (
        <View style={{ borderTopWidth: 1, borderTopColor: c.div }}>
          {opts.map((o) => (
            <Pressable key={o.id ?? "me"} accessibilityState={{ selected: o.id === host }} onPress={() => { setHost?.(o.id); setOpen(false); }} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48, paddingLeft: 8, paddingRight: 12 }}>
              <Avatar name={o.name} path={o.logo_path} id={o.id} size={30} square={!!o.id} bg={o.id ? o.color : undefined} />
              <T size={14} weight="body" asis lines={1} style={{ flex: 1 }}>{o.name}</T>
              {o.id === host ? <Icon name="check" size={15} color={c.ink} stroke={2.6} /> : null}
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** The title line and the rich details under it, with bold and bullets (and highlights on events). */
function TitleBox({ title, setTitle, body, setBody, ask, detailsPh, id, extra, lead }: { title: string; setTitle: (v: string) => void; body: string; setBody: (v: string) => void; ask: string; detailsPh: string; id: string; extra?: ReactNode; /** left of the title: the event's photo square */ lead?: ReactNode }) {
  const c = useColors();
  const tool = { width: 32, height: 30, borderRadius: rad.sm, ...polished(c), alignItems: "center" as const, justifyContent: "center" as const };
  const glow = useRef(new Animated.Value(0)).current;
  const input = useRef<TextInput>(null);
  const box = useRef<View>(null);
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
        <TextInput ref={input} maxFontSizeMultiplier={1.3} accessibilityLabel="Title" value={title} onChangeText={(v) => setTitle(v.slice(0, 60))} placeholder={ask} placeholderTextColor={c.ph} returnKeyType="next" autoCapitalize="sentences"
          style={{ flex: 1, minHeight: 52, paddingTop: 4, paddingLeft: 12, paddingRight: 36, fontSize: 18, fontFamily: fonts.bodySemi, color: c.ink }} />
        {!title.trim() ? <T size={18} weight="semi" color={c.roseInk} style={{ position: "absolute", right: 14, top: 18 }}>*</T> : null}
      </Animated.View>
      <Left value={title} max={60} style={{ marginRight: 16, marginTop: -4 }} />
      <View style={{ height: 1, marginTop: 2, marginBottom: 10, marginHorizontal: 16, backgroundColor: c.div }} />
      <RichEditor id={id} value={body} onChange={setBody} placeholder={detailsPh} />
      {body.length > 200 ? <T size={11} weight="semi" color={body.length > 260 ? c.roseInk : c.muted} style={{ alignSelf: "flex-end", marginRight: 16, marginTop: -8 }}>{body.length}/280</T> : null}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 12, paddingBottom: 10 }}>
        <Pressable accessibilityLabel="Bold" onPress={() => richBold(id)} style={tool}><T size={14} weight="semi" color={c.muted2} asis>B</T></Pressable>
        <Pressable accessibilityLabel="Bulleted list" onPress={() => richList(id)} style={tool}><Icon name="list" size={14} color={c.muted2} /></Pressable>
        {extra}
      </View>
    </>
  );
}

/** A row of photos from the phone, added through the picker, each removable. */
async function pickPhotos(limit: number): Promise<string[]> {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.85, allowsMultipleSelection: true, selectionLimit: limit });
  return r.canceled ? [] : r.assets.map((a) => a.uri);
}

// ---------- task ----------
function TaskForm({ frame, report, restore }: FormProps) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const { initPaymentSheet, presentPaymentSheet } = useStripe();
  const bal = useBalance();
  const [title, setTitle] = useState(restore?.kind === "task" ? restore.title : "");
  const [body, setBody] = useState(restore?.kind === "task" ? restore.body : "");
  const [when, setWhen] = useState<When>({ at: null });
  const [where, setWhere] = useState<WhereVal>({ place: "", dir: "" });
  const [dur, setDur] = useState<number | null>(30);
  const [pay, setPay] = useState(10);
  const [drop, setDrop] = useState<string | null>(null);   // null = not a pickup
  const [remote, setRemote] = useState(false);              // nothing to meet up for: no place, no map
  const [pinAt, setPinAt] = useState<Spot | null>(null);    // where the map's pin was left, once it's been moved
  const [hereAt, setHereAt] = useState<Spot | null>(null);
  useEffect(() => { currentSpot({ quiet: true }).then((s) => s && setHereAt(s)).catch(() => {}); }, []);
  useEffect(() => { setPinAt(null); }, [where.place]);      // a new place name re-centres the map
  const [other, setOther] = useState(false);
  const [reward, setReward] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [src, setSrc] = useState<"card" | "balance">("card");
  const [mapOpen, setMapOpen] = useState(false);
  const [mapStart, setMapStart] = useState<Spot | null>(null);   // where the popup map opens (fixed while you drag)
  const [pinMoved, setPinMoved] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  // the card they used last time is kept, so posting holds the money on it in one tap with no card form
  const saved = useQuery({ queryKey: ["savedCard"], queryFn: api.savedCard, staleTime: 60_000, enabled: paymentsAvailable });
  const [otherCard, setOtherCard] = useState(false);
  const quick = src === "card" && !otherCard ? saved.data ?? null : null;
  const [busy, setBusy] = useState(false);
  useEffect(() => { report({ title, body }); }, [title, body, report]);
  const placed = remote || where.place.trim().length >= 2;   // a task says where it is, or that it can be done from anywhere
  const ready = title.trim().length >= 3 && placed && (!other || reward.trim().length >= 2);
  const balance = (bal.data ?? 0) / 100;

  // one post per tap: the checks before posting take a moment, and a second tap in that moment would post twice
  const going = useRef(false);
  const post = async () => { if (going.current) return; going.current = true; try { await postNow(); } finally { going.current = false; } };
  const postNow = async () => {
    if (!(await rulesOk())) return;   // the first time only: what a mod checks for, and go back or post
    if (RIDE_WORDS.test(title + " " + body)) { toast("ride posts aren't allowed on rally"); return; }
    if (!other && src === "card" && !paymentsAvailable) { toast("paid tasks aren't switched on yet · try paying from your rally balance"); return; }
    const bad = await api.textProblem(title, body).catch(() => null);
    if (bad) { toast(bad); return; }
    setBusy(true);
    let created: api.Task | null = null;
    try {
      const here = await Promise.race([currentSpot({ quiet: true }).catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), 2500))]);
      const photo_paths = await Promise.all(photos.map((p) => uploadImage("media", p, "tasks")));
      created = await api.postTask({
        title: title.trim(), details: body.trim() || undefined, kind: !remote && drop?.trim() ? "pickup" : "service", ...(!remote && drop?.trim() ? { from_name: where.place.trim() || undefined, to_name: drop.trim() } : {}), pay_cents: other ? 0 : pay * 100, reward_text: other ? reward.trim() : null,
        est_minutes: dur, long_term: false, due_at: when.at ? when.at.toISOString() : undefined, when_hint: when.at ? null : when.hint ?? null,
        ...(remote ? {} : { lat: here?.lat, lng: here?.lng, ...(spotFor(where.place) ?? {}), ...(pinAt ?? {}) }),
        location_name: remote ? undefined : where.place.trim() || undefined, directions: where.dir.trim() || null, photo_paths, anywhere: remote,
      });
      if (!other) {
        if (src === "balance") await api.holdTaskFromBalance(created.id);
        else {
          // hold the money on the card now; it's charged only when they confirm
          const hold = await api.holdTaskPayment(created.id, quick?.id);
          if (!hold.held) {
          const init = await initPaymentSheet({ merchantDisplayName: "rally", paymentIntentClientSecret: hold.client_secret, customerId: hold.customer, customerEphemeralKeySecret: hold.ephemeral_key, applePay: { merchantCountryCode: "US" }, returnURL: "rally://stripe", ...({ customerSessionClientSecret: hold.customer_session } as object) });
          if (init.error) { await api.cancelTask(created.id).catch(() => {}); toast(init.error.message); return; }
          const res = await presentPaymentSheet();
          if (res.error) { await api.cancelTask(created.id).catch(() => {}); toast(res.error.code === "Canceled" ? "not posted" : res.error.message); return; }
          qc.invalidateQueries({ queryKey: ["savedCard"] });
          }
        }
      }
      registerForPush().catch(() => {});
      for (const k of ["activeTasks", "feed", "myWeek", "balance", "ledger"]) qc.invalidateQueries({ queryKey: [k] });
      report({ title: "", body: "" });
      showDone({ title: "your task is up", sub: other ? `for ${reward.trim()} · people nearby can claim it` : `$${pay} is held till it's done · people nearby can claim it`, action: { label: "see it", onPress: () => router.push(`/task/${created!.id}`) } });
      afterPost();
    } catch (e) {
      if (created) await api.cancelTask(created.id).catch(() => {});
      toast(friendlyError(e));
    } finally { setBusy(false); }
  };

  const [payOther, setPayOther] = useState(false);   // "other": the + / − amount instead of the quick picks
  const [durOpen, setDurOpen] = useState(false);
  const PAYS = [5, 10, 20, 40];
  const addPhotos = async () => { const got = await pickPhotos(6 - photos.length); if (got.length) setPhotos([...photos, ...got].slice(0, 6)); };
  const body_ = (
    <>
    {/* a task is always from you */}
    <HostMenu fixed />
    <FormCard>
      <TitleBox id="rl-task-details" title={title} setTitle={setTitle} body={body} setBody={setBody} ask="what do you need done?" detailsPh="add details · what to bring, anything tricky" />
    </FormCard>
    {/* what it's worth: the usual amounts as one-tap picks, "other" for anything else, or a trade */}
    <SecLabel right={<Pressable accessibilityRole="button" hitSlop={8} onPress={() => setOther(!other)}><T size={12.5} weight="bold" color={c.roseInk}>{other ? "pay instead" : "or trade"}</T></Pressable>}>{other ? "you'll give" : "you'll pay"}</SecLabel>
    {other ? (
      <FormCard>
        <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="What you'll give" value={reward} onChangeText={(v) => setReward(v.slice(0, 18))} placeholder="pizza, a coffee, a ride…" placeholderTextColor={c.ph} autoFocus
          style={[{ height: 50, paddingHorizontal: 16, fontSize: 16, fontFamily: fonts.bodySemi, color: c.ink }, NO_RING]} />
      </FormCard>
    ) : (
      <View style={{ gap: 8 }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {PAYS.map((v) => <Choice key={v} label={`$${v}`} on={!payOther && pay === v} onPress={() => { setPayOther(false); setPay(v); }} grow />)}
          <Choice label={payOther ? `$${pay}` : "other"} dashed on={payOther} onPress={() => setPayOther(true)} grow />
        </View>
        {payOther ? <FormCard style={{ flexDirection: "row", alignItems: "center", paddingLeft: 16, paddingRight: 10, minHeight: 56 }}><T size={15} color={c.muted2} style={{ flex: 1 }}>how much?</T><PayAmount dollars={pay} onDollars={setPay} /></FormCard> : null}
      </View>
    )}
    <SecLabel>when and where</SecLabel>
    <FormCard>
      <WhenField value={when} onChange={setWhen} rough />
      <Hair />
      {remote ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52, paddingLeft: 16, paddingRight: 12 }}>
          <Icon name="globe" size={16} color={c.muted2} /><T size={15} weight="body" style={{ flex: 1 }}>from anywhere · no place needed</T>
          <Pressable accessibilityLabel="Add a place" hitSlop={10} onPress={() => setRemote(false)}><T size={13} weight="bold" color={c.roseInk}>add a place</T></Pressable>
        </View>
      ) : (
          <WhereField value={where} onChange={setWhere} hint="where · the building or area" dirLabel="+ room or exact spot (private)" dirHint="room 214, side door · only whoever takes it sees this" note="everyone sees the building. the room and the pin are only for whoever takes it" />
      )}
      {pinMoved && !remote ? (
        <Pressable accessibilityRole="button" onPress={() => { setMapStart(pinAt ?? spotFor(where.place) ?? hereAt ?? CAMPUS_AT); setMapOpen(true); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44, paddingHorizontal: 16, opacity: pressed ? 0.8 : 1 })}>
          <Icon name="map" size={16} color={c.muted2} /><T size={14.5} style={{ flex: 1 }}>pin dropped · change it</T><Icon name="chevron" size={12} color={c.muted} />
        </Pressable>
      ) : null}
      {/* a pickup has two ends: where to get it (above) and where it goes */}
      {remote || drop === null ? null : (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52, paddingLeft: 16, paddingRight: 12 }}>
          <Icon name="send" size={15} color={c.muted2} />
          <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="Drop off at" value={drop} onChangeText={(t) => setDrop(t.slice(0, 48))} placeholder="drop off at · e.g. Barton Hall" placeholderTextColor={c.ph} autoFocus
            style={{ flex: 1, minWidth: 0, minHeight: 44, fontSize: 16, fontFamily: fonts.body, color: c.ink }} />
          <Pressable accessibilityLabel="Remove the drop-off" hitSlop={10} onPress={() => setDrop(null)}><Icon name="close" size={13} color={c.muted} /></Pressable>
        </View>
      )}
      <Hair />
      {/* how long: one line; "change" opens the choices */}
      <Pressable accessibilityRole="button" onPress={() => setDurOpen(!durOpen)} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52, paddingLeft: 16, paddingRight: 14 }}>
        <Icon name="clock" size={16} color={c.muted2} />
        <T size={15.5} weight="semi" style={{ flex: 1 }}>about {DUR_OPTS.find(([k]) => Number(k) === dur)?.[1] ?? `${dur} min`}</T>
        <T size={13.5} weight="bold" color={c.roseInk}>{durOpen ? "done" : "change"}</T>
      </Pressable>
      {durOpen ? <View style={{ paddingHorizontal: 16, paddingBottom: 14 }}><Slide height={36} options={DUR_OPTS} value={String(DUR_OPTS.some(([k]) => Number(k) === dur) ? dur : 60) as string} onChange={(k) => setDur(Number(k))} /></View> : null}
    </FormCard>
    <Sheet open={mapOpen} onClose={() => setMapOpen(false)} title="the exact spot" sub="drag the map under the pin · only whoever takes it sees this">
              <PlaceMap start={mapStart ?? CAMPUS_AT} onMove={(p) => { setPinAt(p); }} color="#f6dcae" label={where.place.trim() || (hereAt ? "where you are now" : undefined)} height={320} />
              <Button label="done" onPress={() => { setPinMoved(true); setMapOpen(false); }} />
    </Sheet>
    <SecLabel>add if you need it</SecLabel>
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
      <Choice icon="camera" label={photos.length ? `${photos.length} photo${photos.length > 1 ? "s" : ""} · add more` : "a photo"} onPress={addPhotos} />
      {!remote && drop === null ? <Choice icon="send" label="a drop-off" onPress={() => setDrop("")} /> : null}
      {!remote && !pinMoved ? <Choice icon="map" label="pin on the map" onPress={() => { setMapStart(pinAt ?? spotFor(where.place) ?? hereAt ?? CAMPUS_AT); setMapOpen(true); }} /> : null}
      {!remote ? <Choice icon="globe" label="from anywhere" onPress={() => { setRemote(true); setDrop(null); }} /> : null}
    </View>
          {photos.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingHorizontal: 2, paddingBottom: 2 }}>
              {photos.map((p, i) => (
                <Pressable key={p} accessibilityLabel="Remove photo" onPress={() => setPhotos(photos.filter((_, k) => k !== i))}>
                  <Image source={{ uri: p }} style={{ width: 56, height: 56, borderRadius: rad.md }} contentFit="cover" />
                  <View style={{ position: "absolute", right: -4, top: -4, width: 18, height: 18, borderRadius: 9, backgroundColor: c.ink, alignItems: "center", justifyContent: "center" }}><Icon name="close" size={9} color={c.bg} stroke={3} /></View>
                </Pressable>
              ))}
            </ScrollView>
          ) : null}
    {other ? null : (
      <FormCard>
          {/* how you pay: the one thing that used to hide behind "more options", so it's just here */}
          {other ? null : (
            <Pressable accessibilityRole="button" onPress={() => setPayOpen(true)}
              style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, marginHorizontal: 16 }}>
              <View style={{ flex: 1, gap: 1 }}><Label icon="bank">how you pay</Label><T size={11} weight="body" color={c.muted} style={{ marginLeft: 26 }}>held until it's done</T></View>
              <T size={13} weight="semi" asis>{src === "balance" ? `rally balance · $${balance.toFixed(0)}` : quick ? api.cardName(quick) : saved.data ? "a different card" : "card or apple pay"}</T>
              <Icon name="chevron" size={12} color={c.muted} />
            </Pressable>
          )}
      </FormCard>
    )}
          {other ? null : (
            <Sheet open={payOpen} onClose={() => setPayOpen(false)} title="how you pay" sub={`$${pay} is held now and only charged once it's done`}>
              {[
                ...(saved.data ? [{ k: "saved", label: api.cardName(saved.data), sub: "your saved card", icon: "idcard" as const, on: src === "card" && !otherCard, go: () => { setSrc("card"); setOtherCard(false); } }] : []),
                { k: "card", label: saved.data ? "a different card" : "card or apple pay", sub: "you'll enter it when you post", icon: "idcard" as const, on: src === "card" && (otherCard || !saved.data), go: () => { setSrc("card"); setOtherCard(!!saved.data); } },
                { k: "balance", label: "rally balance", sub: balance >= pay ? `$${balance.toFixed(2)} available` : `$${balance.toFixed(2)} · not enough for $${pay}`, icon: "bank" as const, on: src === "balance", off: balance < pay, go: () => setSrc("balance") },
              ].map((o) => (
                <Pressable key={o.k} accessibilityRole="radio" accessibilityState={{ checked: o.on, disabled: !!o.off }} disabled={!!o.off} onPress={() => { o.go(); setPayOpen(false); }}
                  style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 60, paddingHorizontal: 14, borderRadius: rad.md, ...pk(c, !!o.on), opacity: o.off ? 0.45 : pressed ? 0.85 : 1 })}>
                  <Icon name={o.icon} size={18} color={o.on ? c.bg : c.ink} />
                  <View style={{ flex: 1 }}><T size={15} weight="semi" color={o.on ? c.bg : c.ink} asis>{o.label}</T><T size={12.5} color={o.on ? c.bg : c.muted2} style={o.on ? { opacity: 0.8 } : undefined}>{o.sub}</T></View>
                  {o.on ? <Icon name="check" size={16} color={c.bg} stroke={2.6} /> : null}
                </Pressable>
              ))}
            </Sheet>
          )}
    </>
  );
  return <>{frame(body_, { onBlocked: () => (title.trim().length < 3 ? nudge("title") : !placed ? nudge("where") : other ? toast("say what you'll give") : undefined), label: title.trim().length >= 3 && !placed ? "add where it is" : !ready ? "post" : other ? `post · for ${reward.trim()}` : `post · $${pay}`, ready, busy, note: title.trim().length >= 3 && !placed ? "type the building, or tap from anywhere" : ready && !other ? (src === "balance" ? `$${pay} from your rally balance · held until it's done` : quick ? `holds $${pay} on ${api.cardName(quick)} · charged only when it's done` : undefined) : undefined, onPost: post, scheduled: !!when.at, onSchedule: () => setWhen(when.at ? { at: null } : { at: new Date(Math.ceil((Date.now() + 36e5) / 9e5) * 9e5) }) })}</>;
}

/** Rally's team can post as the Rally account at this school: asking for it (once) puts it in the "post as" list. */
function useRallyAccount(mine: any[] | undefined) {
  const qc = useQueryClient();
  const teamRole = useQuery({ queryKey: ["myRole"], queryFn: api.myRole, staleTime: 600_000 });
  useEffect(() => {
    if ((teamRole.data !== "admin" && teamRole.data !== "mod") || !mine) return;
    if (mine.some((m) => (m.org?.name ?? "").toLowerCase() === "rally" && m.role !== "member")) return;
    api.rallyOrg().then(() => qc.invalidateQueries({ queryKey: ["myOrgs"] })).catch(() => {});
  }, [teamRole.data, !!mine]);   // eslint-disable-line react-hooks/exhaustive-deps
}

// ---------- event ----------
const PERKS: [string, string][] = [["food", "free food"], ["drinks", "free drinks"], ["swag", "free swag"], ["raffle", "raffle"]];
/** One extra date in a series post. note/cap/openAt/announceAt are the per-date options. */
type SeriesDate = { at: Date; t: string; note?: string; cap?: number | null; openAt?: Date | null; announceAt?: Date | null };

/** The dates of a series post, right under "when": the first date is the event itself (its time is set above), then
 *  every other date with its own name. Each row opens for its options: a note, a seat limit, when sign-ups open and
 *  when it gets announced. Ski club opens sign-ups before each trip and announces each one; this is where. (Dec 11) */
function SeriesDates({ title, first, firstOpt, setFirstOpt, dates, setDates, onOff }: { title: string; first: Date | null; firstOpt: Omit<SeriesDate, "at" | "t">; setFirstOpt: (o: Omit<SeriesDate, "at" | "t">) => void; dates: SeriesDate[]; setDates: (d: SeriesDate[]) => void; onOff: () => void }) {
  const c = useColors();
  const toast = useToast();
  const [open, setOpen] = useState<number | null>(null);   // which row's options are showing (-1 = the first date)
  const [pick, setPick] = useState<string | null>(null);    // which date picker is open: "at:2", "open:-1", "ann:0"…
  const upd = (i: number, x: Partial<SeriesDate>) => (i < 0 ? setFirstOpt({ ...firstOpt, ...x }) : setDates(dates.map((d, k) => (k === i ? { ...d, ...x } : d))));
  const opts = (i: number) => (i < 0 ? firstOpt : dates[i]);
  const when = (d: Date) => `${dayLabel(d).replace(",", "")} · ${timeLabel(d)}`;
  // called as a function, not as <Options />, so the note box keeps focus while you type
  const options = (i: number) => {
    const o = opts(i);
    return (
      <View style={{ gap: 10, paddingLeft: 44, paddingRight: 4, paddingBottom: 12 }}>
        <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="Note" value={o.note ?? ""} onChangeText={(v) => upd(i, { note: v.slice(0, 60) })} placeholder="a short note · e.g. beginner night, ikon pass" placeholderTextColor={c.ph}
          style={{ height: 40, borderRadius: rad.sm, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, paddingHorizontal: 12, fontSize: 15, fontFamily: fonts.body, color: c.ink }} />
        <Row gap={8}>
          <T size={13} weight="semi" style={{ flex: 1 }}>spots</T>
          <Stepper label="spots" width={64} value={o.cap ? String(o.cap) : "no limit"} onMinus={() => upd(i, { cap: o.cap && o.cap > 5 ? o.cap - 5 : null })} onPlus={() => upd(i, { cap: (o.cap ?? 0) + 5 })} minusOff={!o.cap} />
        </Row>
        {(["open", "ann"] as const).map((k) => {
          const v = k === "open" ? o.openAt : o.announceAt, key = `${k}:${i}`;
          return (
            <View key={k} style={{ gap: 6 }}>
              <Row gap={6} style={{ flexWrap: "wrap" }}>
                <T size={13} weight="semi" style={{ width: 118 }}>{k === "open" ? "sign-ups open" : "announce it"}</T>
                <Choice label="now" on={!v} onPress={() => { upd(i, k === "open" ? { openAt: null } : { announceAt: null }); setPick(null); }} />
                <Choice icon="clock" label={v ? when(v) : "pick a time"} on={!!v} onPress={() => { if (!v) upd(i, k === "open" ? { openAt: new Date(Math.max(Date.now() + 864e5, (i < 0 ? first : dates[i].at)?.getTime() ?? 0) - 7 * 864e5) } : { announceAt: new Date(Math.max(Date.now() + 864e5, ((i < 0 ? first : dates[i].at)?.getTime() ?? 0) - 14 * 864e5)) }); setPick(pick === key ? null : key); }} />
              </Row>
              {pick === key && v ? <DatePick value={v} onChange={(d) => upd(i, k === "open" ? { openAt: d } : { announceAt: d })} onClose={() => setPick(null)} /> : null}
            </View>
          );
        })}
        <T size={11.5} color={c.muted}>{"until it's announced, people see the day and \"details soon\". you can switch any of this later from the event page"}</T>
      </View>
    );
  };
  const Num = ({ n }: { n: number }) => <View style={{ width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: c.tanTint }}><T size={12} weight="black">{n}</T></View>;
  const Gear = ({ i }: { i: number }) => {
    const o = opts(i), set = !!(o.note || o.cap || o.openAt || o.announceAt);
    return (
      <Pressable accessibilityLabel="Options for this date" hitSlop={6} onPress={() => setOpen(open === i ? null : i)} style={({ pressed }) => ({ height: 30, paddingHorizontal: 9, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 4, ...(open === i ? polishedInk(c) : polished(c)), ...(pressed ? { opacity: 0.8 } : null) })}>
        <Icon name="tune" size={12} color={open === i ? c.bg : c.ink} /><T size={12} weight="bold" color={open === i ? c.bg : c.ink}>{set ? "options ·" : "options"}{set ? " set" : ""}</T>
      </Pressable>
    );
  };
  return (
    <View style={{ paddingHorizontal: 16, paddingBottom: 12, gap: 4 }}>
      <Row gap={8} style={{ paddingTop: 2, paddingBottom: 4 }}>
        <T size={13} weight="black" style={{ flex: 1 }}>{dates.length + 1} dates in this post</T>
        <Pressable hitSlop={8} onPress={onOff}><T size={12.5} weight="bold" color={c.muted2}>just one date</T></Pressable>
      </Row>
      {/* the first date is the event itself */}
      <View style={{ borderTopWidth: 1, borderTopColor: c.div }}>
        <Row gap={10} style={{ minHeight: 50 }}>
          <Num n={1} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <T size={15} weight="semi" asis lines={1}>{title.trim() || "the first date"}</T>
            <T size={12} color={c.muted2}>{first ? when(first) : "pick a time above"}</T>
          </View>
          <Gear i={-1} />
        </Row>
        {open === -1 ? options(-1) : null}
      </View>
      {dates.map((d, i) => (
        <View key={i} style={{ borderTopWidth: 1, borderTopColor: c.div }}>
          <Row gap={10} style={{ minHeight: 54 }}>
            <Num n={i + 2} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel={`Name of date ${i + 2}`} value={d.t} onChangeText={(v) => upd(i, { t: v.slice(0, 60) })} placeholder={`name it · e.g. ${["Killington", "week 2", "rehearsal"][i % 3]}`} placeholderTextColor={c.ph}
                style={{ height: 30, padding: 0, fontSize: 15, fontFamily: fonts.bodySemi, color: c.ink }} />
              <Pressable hitSlop={4} onPress={() => setPick(pick === `at:${i}` ? null : `at:${i}`)}><T size={12} weight="semi" color={c.roseInk}>{when(d.at)} · change</T></Pressable>
            </View>
            <Gear i={i} />
            <Pressable accessibilityLabel="Remove this date" hitSlop={6} onPress={() => { setDates(dates.filter((_, k) => k !== i)); setOpen(null); if (dates.length === 1) onOff(); }} style={{ width: 28, height: 28, alignItems: "center", justifyContent: "center" }}><Icon name="close" size={14} color={c.muted2} /></Pressable>
          </Row>
          {pick === `at:${i}` ? <DatePick value={d.at} onChange={(v) => upd(i, { at: v })} onClose={() => setPick(null)} /> : null}
          {open === i ? options(i) : null}
        </View>
      ))}
      <Row gap={6} style={{ flexWrap: "wrap", paddingTop: 8, borderTopWidth: 1, borderTopColor: c.div }}>
        <Choice icon="plus" label="add a date" dashed onPress={() => { const last = dates.length ? dates[dates.length - 1].at : first ?? new Date(); setDates([...dates, { at: new Date(last.getTime() + 7 * 864e5), t: "" }]); }} />
        {/* the weekly meeting in one tap: the same day and time, every week */}
        {([[4, "weekly × 4"], [8, "weekly × 8"], [0, "weekly all semester"]] as const).map(([n, label]) => (
          <Choice key={label} label={label} onPress={() => {
            const f = first ?? new Date();
            const y = f.getFullYear(), ends = [new Date(y, 4, 8), new Date(y, 11, 14), new Date(y + 1, 4, 8)].find((d) => d.getTime() > f.getTime() + 7 * 864e5)!;
            const count = n || Math.min(16, Math.floor((ends.getTime() - f.getTime()) / (7 * 864e5)));
            setDates(Array.from({ length: count }, (_, k) => ({ at: new Date(f.getTime() + (k + 1) * 7 * 864e5), t: title.trim() || "weekly meeting" })));
            toast(`added ${count} weekly dates · rename or remove any`);
          }} />
        ))}
      </Row>
    </View>
  );
}

function EventForm({ frame, report, restore }: FormProps) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const myOrgs = useMyOrgs();
  const allOrgs = useOrgs();
  const friends = useFriends();
  const me = useMe();
  useRallyAccount(myOrgs.data as any[] | undefined);
  const officerOrgs = ((myOrgs.data ?? []) as any[]).filter((m) => m.role !== "member").map((m) => m.org as api.Org);
  // from your club by default when you run one (you can still switch to yourself)
  const picked = useRef(false);
  const firstOrg = officerOrgs[0]?.id as string | undefined;
  useEffect(() => { if (firstOrg && !picked.current) { picked.current = true; setHost(firstOrg); } }, [firstOrg]);
  const left = useQuery({ queryKey: ["personalEventsLeft"], queryFn: async () => ((await supabase.rpc("personal_events_left")).data ?? 2) as number });
  const ep = useLocalSearchParams<{ org?: string; rush?: string; tip?: string }>();   // "+ add a rush event" from the rush dashboard
  const [host, setHost] = useState<string | null>(ep.org ?? null);
  // opened from an org's board: that org hosts
  const orgParam = useLocalSearchParams<{ org?: string }>().org;
  useEffect(() => { if (officerOrgs[0] && host === null && !restore) setHost(officerOrgs.find((o) => o.id === orgParam)?.id ?? officerOrgs[0].id); }, [officerOrgs.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const hostOrg = officerOrgs.find((o) => o.id === host) ?? null;
  const [title, setTitle] = useState(restore?.kind === "event" ? restore.title : "");
  const [body, setBody] = useState(restore?.kind === "event" ? restore.body : "");
  const [hl, setHl] = useState<string[]>([]);
  const [hlDraft, setHlDraft] = useState("");
  const [hlMore, setHlMore] = useState(false);
  const school = useSchool();
  const [pinOpen, setPinOpen] = useState(false);
  const [pinSpot, setPinSpot] = useState<{ lat: number; lng: number } | null>(null);   // an exact spot picked on the map
  const [meet, setMeet] = useState<string | null>(null);   // where people gather first, when that isn't where it happens
  const [when, setWhen] = useState<When>({ at: null, end: null });
  // "same time as last time": the org's last event's weekday and time, on its next one
  const lastEv = useQuery({ queryKey: ["orgLastEvent", host], queryFn: () => api.orgLastEvent(host!), enabled: !!host });
  const sameAsLast = useMemo(() => {
    const l = lastEv.data; if (!l) return undefined;
    const st = new Date(l.starts_at), now = new Date();
    const next = new Date(now); next.setHours(st.getHours(), st.getMinutes(), 0, 0);
    let add = (st.getDay() - now.getDay() + 7) % 7; if (add === 0 && next <= now) add = 7;
    next.setDate(next.getDate() + add);
    const end = l.ends_at ? new Date(next.getTime() + (new Date(l.ends_at).getTime() - st.getTime())) : null;
    return [{ label: `same as last time · ${dayLabel(next).split(",")[0]} ${timeLabel(next)}`, at: next, end }];
  }, [lastEv.data]);
  // who has a class then (numbers only)
  const clash = useQuery({ queryKey: ["orgBusy", host, when.at?.getTime(), when.end?.getTime()], queryFn: () => api.orgBusyAt(host!, when.at!, when.end), enabled: !!host && !!when.at, staleTime: 60_000 });
  const busyNote = (() => {
    const b = clash.data; if (!b) return null;
    if (b.officers_busy) return `${b.officers_busy} of ${b.officers} officers ${b.officers_busy === 1 ? "has" : "have"} class then`;
    if (b.members >= 5 && b.members_busy / b.members >= 0.25) return `${b.members_busy} of ${b.members} members have class then`;
    return null;
  })();
  const [where, setWhere] = useState<WhereVal>({ place: "", dir: "" });
  const online = /^(online|zoom|virtual|remote)\b/i.test(where.place.trim());
  const [link, setLink] = useState("");
  const [virt, setVirt] = useState<string | null>(null);
  const [rain, setRain] = useState<string | null>(null);
  const [tix, setTix] = useState(false);
  const [tixPrice, setTixPrice] = useState(5);
  const [tixLink, setTixLink] = useState("");
  const [tixWays, setTixWays] = useState<string[] | null>(null);   // which of the club's ways this event takes (null: all of them)
  const [money, setMoney] = useState(false);
  const [moneyOpen, setMoneyOpen] = useState(false);
  const [su, setSu] = useState(false);
  const [suCap, setSuCap] = useState(50);
  const [suMode, setSuMode] = useState<"first" | "pick">("first");
  const [sees, setSees] = useState<"invite" | "org" | "campus">("campus");
  const [rush, setRush] = useState(ep.rush === "1");   // a chapter's rush event: on the rush calendar, and check-ins land on the rush list
  const [invQ, setInvQ] = useState("");
  const [inv, setInv] = useState<string[]>([]);
  const [invMembers, setInvMembers] = useState(false);
  const [spots, setSpots] = useState<number | null>(null);
  // "add if you need it": extras stay hidden until you add them (Dec 10)
  const [adds, setAdds] = useState<{ hl?: boolean; tix?: boolean; spots?: boolean }>({});
  const [cover, setCover] = useState<string | null>(null);
  const [coverIsFlyer, setCoverIsFlyer] = useState(false);
  const [clip, setClip] = useState<{ uri: string; mime?: string | null } | null>(null);
  const [flyOpen, setFlyOpen] = useState(false);
  // the flyer's QR code opens this event: the code is picked now, before the event exists, and saved with it
  const [flyCode] = useState(() => Array.from({ length: 8 }, () => "abcdefghjkmnpqrstuvwxyz23456789"[Math.floor(Math.random() * 31)]).join(""));
  const [more, setMore] = useState(false);
  const [closeOn, setCloseOn] = useState(false);
  const [closeAt, setCloseAt] = useState(() => new Date(Date.now() + 2 * 86400e3));
  const [series, setSeries] = useState(false);
  const [dates, setDates] = useState<SeriesDate[]>([]);
  const [firstOpt, setFirstOpt] = useState<Omit<SeriesDate, "at" | "t">>({});
  const [editDate, setEditDate] = useState<number | null>(null);
  const [guests, setGuests] = useState(0);
  const [form, setForm] = useState("");
  const [perks, setPerks] = useState<Record<string, boolean>>({});
  const [food, setFood] = useState("");
  const [swagN, setSwagN] = useState(50);
  const [prizes, setPrizes] = useState<{ n: string; c: number }[]>([{ n: "", c: 1 }]);
  const [coQ, setCoQ] = useState("");
  const [co, setCo] = useState<string[]>([]);
  const [comments, setComments] = useState<"on" | "off">("on");
  const [later, setLater] = useState<Date | null>(null);
  const [laterOpen, setLaterOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { report({ title, body }); }, [title, body, report]);
  const moneyReady = !!hostOrg && (hostOrg.money_on || money);
  // an event needs a when: without one it would show as starting the moment it was posted
  const ready = title.trim().length >= 2 && !!when.at;
  const addHl = () => { const v = hlDraft.trim().toLowerCase(); if (v && !hl.includes(v) && hl.length < 3) setHl([...hl, v]); setHlDraft(""); };

  // one post per tap: the checks before posting take a moment, and a second tap in that moment would post twice
  const going = useRef(false);
  const post = async () => { if (going.current) return; going.current = true; try { await postNow(); } finally { going.current = false; } };
  const postNow = async () => {
    if (!(await rulesOk())) return;   // the first time only: what a mod checks for, and go back or post
    { const bad = await api.textProblem(title, body).catch(() => null); if (bad) { toast(bad); return; } }
    setBusy(true);
    try {
      if (!when.at) { toast("pick when it is"); setBusy(false); return; }
      const start = when.at;
      const cover_path = cover ? await uploadImage("media", cover, "events") : null;
      const video_path = clip ? await uploadVideo(clip.uri, "events", clip.mime) : null;
      const e = await api.createEvent({
        title: title.trim(), description: body.trim() || null, starts_at: start.toISOString(), ends_at: when.end ? when.end.toISOString() : null,
        location_name: online ? "online" : where.place.trim() || null, meet_at: !online && meet?.trim() ? meet.trim() : null, is_online: online, link: online ? link.trim() || null : null, directions: where.dir.trim() || null,
        virtual_link: virt?.trim() || null, rain_location: rain?.trim() || null, ...((online ? null : pinSpot) ?? spotFor(where.place) ?? {}),
        cover_path, ...(video_path ? { video_path } : {}), org_id: host, highlights: hl,
        signup_required: su, signup_mode: suMode, capacity: su ? suCap : spots, signups_close_at: su && closeOn ? closeAt.toISOString() : null,
        ticket_cents: tix && moneyReady ? tixPrice * 100 : 0, pay_methods: tix && moneyReady && tixWays ? tixWays : null, ticket_link: tixLink.trim() || null, guests_max: guests, signup_form: form.trim() || null,
        free_note: [perks.food || perks.drinks ? food.trim() || [perks.food ? "free food" : "", perks.drinks ? "free drinks" : ""].filter(Boolean).join(" & ") : "", perks.swag ? `free swag for the first ${swagN}` : ""].filter(Boolean).join(" · ") || null,
        perks: { ...perks, food_note: food.trim() || undefined, swag_first: perks.swag ? swagN : undefined, prizes: perks.raffle ? prizes.filter((p) => p.n.trim()) : undefined },
        ...(coverIsFlyer ? { flyer_code: flyCode } : {}), cohost_org_ids: co, comments_on: comments === "on", ...(rush && (hostOrg as any)?.kind === "greek" ? { rush: true } : {}), visibility: sees === "org" && !host ? "campus" : sees, publish_at: later ? later.toISOString() : null,
      } as any);
      const id = (e as any).id as string;
      const more_ = series ? dates.filter((d) => d.t.trim()) : [];
      const extra = (o: Omit<SeriesDate, "at" | "t">) => ({ note: o.note?.trim() || null, capacity: o.cap ?? null, signups_open_at: o.openAt?.toISOString() ?? null, announce_at: o.announceAt?.toISOString() ?? null });
      if (more_.length) await api.setEventDates(id, [{ starts_at: start.toISOString(), title: title.trim(), cover_path, ...extra(firstOpt) }, ...more_.map((d) => ({ starts_at: d.at.toISOString(), title: d.t.trim(), ...extra(d) }))]);
      if (sees === "invite") {
        let ids = [...inv];
        if (invMembers && host) { const o = await api.org(host); ids = [...ids, ...((o as any).members ?? []).map((m: any) => m.user.id)]; }
        if (ids.length) await api.inviteToEvent(id, [...new Set(ids)]);
      }
      qc.invalidateQueries({ queryKey: ["feed"] });
      report({ title: "", body: "" });
      showDone(later ? { title: "scheduled", sub: `it goes up ${dayLabel(later)} at ${timeLabel(later)} · it's in your calendar`, action: { label: "see it", onPress: () => router.push(`/event/${id}`) } } : { title: "your event is up", sub: "it's on home and in your calendar", action: { label: "see it", onPress: () => router.push(`/event/${id}`) } });
      // written up from a tip: say who spotted it
      if (ep.tip) api.tipClose(String(ep.tip), id).catch(() => {});
      afterPost();
    } catch (er) { toast(friendlyError(er)); } finally { setBusy(false); }
  };

  const pickMedia = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images", "videos"], quality: 0.85 });
    if (r.canceled) return;
    const a = r.assets[0];
    if (a.type === "video") { if ((a.duration ?? 0) > 61_000) { toast("keep the video under a minute"); return; } setClip({ uri: a.uri, mime: a.mimeType }); }
    else { setCover(a.uri); setCoverIsFlyer(false); }
  };
  const fq = invQ.trim().toLowerCase();
  const people = ((friends.data ?? []) as any[]).map((f: any) => f.friend ?? f).filter((p: any) => p?.id && (!fq || String(p.full_name).toLowerCase().includes(fq))).slice(0, fq ? 8 : 5);
  const coRes = coQ.trim().length > 1 ? (allOrgs.data ?? []).filter((o) => o.id !== host && !co.includes(o.id) && found(o.name, coQ)).slice(0, 5) : [];
  const visIdx = ["invite", "org", "campus"].indexOf(sees);

  // someone else's event? you don't have to post it: tell us (the same "tell us" box as on campus, for events, deals,
  // places) and rally's team puts it up, saying you spotted it
  const [tipOpen, setTipOpen] = useState(false);
  const body_ = (
    <>
      <SuggestSheet open={tipOpen} onClose={() => setTipOpen(false)} start="event" only={["event"]} />
      {/* an event is from a club by default when you run one; as yourself it's for small things, with a weekly limit on campus-wide ones */}
      <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-start" }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <HostMenu host={host} setHost={(id) => { picked.current = true; setHost(id); setTix(false); }} orgs={officerOrgs}
            note={host ? undefined : sees === "campus" ? (left.data === 0 ? "you've used your 2 campus-wide posts this week · make it invite only" : `as yourself · ${left.data ?? 2} of 2 campus-wide posts left this week`) : "as yourself · only the people you invite see it"} />
        </View>
        {/* got a flyer? add a photo of it: we find the event, or post it for you */}
        <Pressable accessibilityRole="button" accessibilityLabel="Got a flyer? Add a photo of it" onPress={() => setTipOpen(true)}
          style={({ pressed }) => ({ height: 52, paddingHorizontal: 14, borderRadius: rad.lg, flexDirection: "row", alignItems: "center", gap: 7, ...polished(c), opacity: pressed ? 0.8 : 1 })}>
          <Icon name="camera" size={16} color={c.roseInk} /><T size={14} weight="bold" color={c.roseInk}>flyer</T>
        </Pressable>
      </View>
      <FormCard>
        <TitleBox id="rl-event-details" title={title} setTitle={setTitle} body={body} setBody={setBody} ask="what's happening?" detailsPh="add details · what to expect, who it's for"
          lead={
            // the photo comes first on an event: it's what people see in the feed and on the map
            <Pressable accessibilityRole="button" accessibilityLabel={cover ? "Change the cover photo" : "Add a cover photo"} onPress={pickMedia}
              style={({ pressed }) => ({ width: 64, height: 64, borderRadius: rad.md, overflow: "hidden", alignItems: "center", justifyContent: "center", gap: 2, ...polished(c), opacity: pressed ? 0.8 : 1 })}>
              {cover ? <Image source={{ uri: cover }} style={{ width: 64, height: 64 }} contentFit="cover" /> : <><Icon name="camera" size={18} color={c.muted} /><T size={11} weight="bold" color={c.muted}>cover</T></>}
            </Pressable>
          } />
        {adds.hl || hl.length ? (<>
        {/* highlights: the little coloured tags on the poster. tap the usual ones, or write your own */}
        <View style={{ paddingLeft: 16, paddingRight: 12, paddingBottom: 12, gap: 8, marginTop: -4 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}><Label icon="star">highlights</Label><T size={12} color={c.muted2}>tags on the post · up to 3</T></View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {/* the list keeps its order when you tap one (nothing jumps to the front); ones you wrote yourself go on the end */}
            {[...HL_IDEAS.slice(0, hlMore ? 20 : 6), ...hl.filter((h) => !HL_IDEAS.slice(0, hlMore ? 20 : 6).includes(h))].map((h) => {
              const on = hl.includes(h);
              return (
                <Pressable key={h} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => (on ? setHl(hl.filter((x) => x !== h)) : hl.length < 3 ? setHl([...hl, h]) : toast("three is plenty · take one off first"))}
                  style={{ height: 30, paddingLeft: 7, paddingRight: 10, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 6, ...pk(c, on)}}>
                  <Tick on={on} />
                  <T size={13} weight="semi" color={on ? c.bg : c.ink}>{h}</T>
                </Pressable>
              );
            })}
            {/* your own: the same chip, you just type in it */}
            {(
              <View style={{ opacity: hl.length < 3 ? 1 : 0.45, height: 30, paddingLeft: 7, paddingRight: 6, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 6, ...polished(c) }}>
                <Tick on={false} plus />
                <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="Your own highlight" value={hlDraft} onChangeText={(v) => setHlDraft(v.slice(0, 16).toLowerCase())} onSubmitEditing={addHl} onBlur={addHl} returnKeyType="done" editable={hl.length < 3} placeholder="your own" placeholderTextColor={c.muted2}
                  style={[{ height: 28, width: Math.max(64, hlDraft.length * 8 + 14), padding: 0, fontSize: 12.5, fontFamily: fonts.bodySemi, color: c.ink }, Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : null]} />
              </View>
            )}
            <Pressable accessibilityRole="button" onPress={() => setHlMore(!hlMore)} style={{ height: 30, paddingHorizontal: 8, justifyContent: "center" }}><T size={13} weight="semi" color={c.muted2}>{hlMore ? "fewer" : "more"}</T></Pressable>
          </View>
        </View>
        </>) : null}
      </FormCard>
      <SecLabel>when and where</SecLabel>
      <FormCard>
        <WhenField value={when} onChange={setWhen} event suggest={sameAsLast} note={busyNote} />
        {/* more than one date in one post (a ski season, weekly meetings): the dates are right here, under "when" */}
        {series ? <SeriesDates title={title} first={when.at ?? null} firstOpt={firstOpt} setFirstOpt={setFirstOpt} dates={dates} setDates={setDates} onOff={() => { setSeries(false); setDates([]); }} /> : (
          <Pressable accessibilityRole="button" onPress={() => { setSeries(true); if (!dates.length) setDates([{ at: new Date((when.at ?? new Date()).getTime() + 7 * 86400e3), t: "" }]); }}
            style={({ pressed }) => ({ marginHorizontal: 16, marginBottom: 12, paddingVertical: 10, paddingHorizontal: 12, borderRadius: rad.md, flexDirection: "row", alignItems: "center", gap: 10, ...polished(c), opacity: pressed ? 0.8 : 1 })}>
            <Icon name="plus" size={15} color={c.roseInk} />
            <View style={{ flex: 1 }}>
              <T size={13.5} weight="bold" color={c.roseInk}>add more dates</T>
              <T size={11.5} color={c.muted2}>one post for a trip series or weekly meetings · each date gets its own sign-ups</T>
            </View>
          </Pressable>
        )}
        <Hair />
        <WhereField value={where} onChange={setWhere} online={online} onOnlineX={() => { setWhere({ place: "", dir: "" }); setLink(""); }} link={link} onLink={setLink}
          note={online ? "the link only goes to people who rsvp" : null} />
        {/* somewhere without a room number (a field, a trailhead, a spot on the quad): put a pin on the map so
            people can find it. it's what the event's pin on the map uses, and "directions" opens to it */}
        {!online ? (
          <View style={{ paddingHorizontal: 16, paddingBottom: 10, gap: 8, marginTop: -4 }}>
            {pinOpen ? (
              <>
                <PlaceMap start={pinSpot ?? spotFor(where.place) ?? { lat: (school.data as any)?.lat ?? 42.7302, lng: (school.data as any)?.lng ?? -73.6788 }} onMove={setPinSpot} color={c.pink} label={where.place.trim() || "the exact spot"} height={170} />
                <View style={{ flexDirection: "row", alignItems: "center" }}>
                  <T size={12.5} color={c.muted2} style={{ flex: 1 }}>{pinSpot ? "pin set · this is where it shows on the map" : "tap \"move the pin\", then drag the map to the spot"}</T>
                  <Pressable hitSlop={8} onPress={() => { setPinSpot(null); setPinOpen(false); }}><T size={12.5} weight="semi" color={c.muted2}>remove</T></Pressable>
                </View>
              </>
            ) : (
              <Pressable accessibilityRole="button" onPress={() => setPinOpen(true)} style={{ flexDirection: "row", alignItems: "center", gap: 7, alignSelf: "flex-start", height: 30 }}>
                <Icon name="pin" size={14} color={c.muted2} /><T size={13} weight="semi" color={c.muted2}>drop a pin on the map (optional)</T>
              </Pressable>
            )}
          </View>
        ) : null}
        {/* gathering somewhere first (a trip, a hike)? that's a different place from where it happens */}
        {!online && where.place.trim() ? (
          meet === null ? (
            <View style={{ flexDirection: "row", paddingLeft: 16, paddingRight: 12, paddingBottom: 10 }}>
              <Pressable accessibilityRole="button" onPress={() => setMeet("")} style={({ pressed }) => ({ height: 32, paddingHorizontal: 11, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 6, ...polished(c), ...(pressed ? { backgroundColor: c.press } : null) })}>
                <Icon name="plus" size={12} color={c.ink} stroke={2.8} /><T size={13} weight="semi">add a meet-up spot</T>
              </Pressable>
            </View>
          ) : (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 50, paddingLeft: 16, paddingRight: 12 }}>
              <Icon name="walk" size={16} color={c.muted2} />
              <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="Meet at" value={meet} onChangeText={(t) => setMeet(t.slice(0, 60))} placeholder="meet at · e.g. Union front steps, 8 am" placeholderTextColor={c.ph} autoFocus
                style={{ flex: 1, minWidth: 0, minHeight: 44, fontSize: 16, fontFamily: fonts.body, color: c.ink }} />
              <Pressable accessibilityLabel="Remove the meet-up spot" hitSlop={10} onPress={() => setMeet(null)}><Icon name="close" size={13} color={c.muted} /></Pressable>
            </View>
          )
        ) : null}
        {!online && where.place.trim() ? (
          <View style={{ paddingLeft: 16, paddingRight: 12, gap: 8, marginTop: -2, marginBottom: 12 }}>
            {virt !== null ? <IconInput soft icon="eye" label="virtual option" value={virt} onChangeText={setVirt} placeholder="zoom link for people at home" onX={() => setVirt(null)} maxLength={200} /> : null}
            {rain !== null ? <IconInput soft icon="home" label="rain location" value={rain} onChangeText={setRain} placeholder="if it rains, where?" onX={() => setRain(null)} maxLength={40} /> : null}
            {virt !== null ? <T size={11} weight="body" color={c.muted} style={{ marginLeft: 27 }}>the link only goes to people who rsvp</T> : null}
            {virt === null || rain === null ? (
              <View style={{ flexDirection: "row", gap: 8 }}>
                {virt === null ? <Pressable onPress={() => setVirt("")} style={{ flex: 1, height: 40, borderRadius: rad.md, ...polished(c), flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 }}><Icon name="plus" size={13} color={c.ink} stroke={2.4} /><T size={13} weight="semi">virtual option</T></Pressable> : null}
                {rain === null ? <Pressable onPress={() => setRain("")} style={{ flex: 1, height: 40, borderRadius: rad.md, ...polished(c), flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 }}><Icon name="plus" size={13} color={c.ink} stroke={2.4} /><T size={13} weight="semi">rain location</T></Pressable> : null}
              </View>
            ) : null}
          </View>
        ) : null}
      </FormCard>
      {/* add if you need it: everything optional is one tap away, and stays out of the way until then */}
      <SecLabel>add if you need it</SecLabel>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {hostOrg && !(adds.tix || tix) ? <Choice icon="dollar" label="tickets" onPress={() => setAdds({ ...adds, tix: true })} /> : null}
        {!su ? <Choice icon="list" label="sign-ups" onPress={() => setSu(true)} /> : null}
        {!su && !(adds.spots || spots) ? <Choice icon="people" label="spot limit" onPress={() => { setAdds({ ...adds, spots: true }); setSpots(spots ?? 25); }} /> : null}
        {!(adds.hl || hl.length) ? <Choice icon="star" label="highlights" onPress={() => setAdds({ ...adds, hl: true })} /> : null}
        {!clip ? <Choice icon="camera" label="a video" onPress={pickMedia} /> : null}
        <Choice icon="megaphone" label="make a flyer" onPress={() => setFlyOpen(true)} />
        <Choice icon="heart" label="free food & perks" on={!!(perks.food || perks.drinks || perks.swag || perks.raffle)} onPress={() => setMore(true)} />
        <Choice icon="people" label="co-hosts" on={co.length > 0} onPress={() => setMore(true)} />
      </View>
      <FormCard>
        {hostOrg && (adds.tix || tix) ? (
          <>
            <Hair />
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52, paddingLeft: 16, paddingRight: 12 }}>
              <Icon name="dollar" size={15} color={c.muted2} />
              <T size={14} weight="body" color={moneyReady ? c.ink : c.muted} style={{ flex: 1 }}>{moneyReady ? (tix ? "sell tickets" : "free · tap to sell tickets") : "sell tickets"}</T>
              {moneyReady ? (
                <>
                  {tix ? (
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <Pressable hitSlop={8} accessibilityLabel="Less" onPress={() => setTixPrice(Math.max(1, tixPrice - 1))} style={{ width: 28, height: 28, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", ...polished(c) }}><T size={14} weight="semi">−</T></Pressable>
                      <T size={16} weight="semi" color={c.money} center style={{ minWidth: 36 }}>${tixPrice}</T>
                      <Pressable hitSlop={8} accessibilityLabel="More" onPress={() => setTixPrice(Math.min(200, tixPrice + 1))} style={{ width: 28, height: 28, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", ...polished(c) }}><T size={14} weight="semi">+</T></Pressable>
                    </View>
                  ) : null}
                  <Toggle on={tix} onPress={() => setTix(!tix)} label="Sell tickets" />
                </>
              ) : <Pressable accessibilityRole="button" onPress={() => setMoneyOpen(true)} style={({ pressed }) => ({ height: 32, paddingHorizontal: 11, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 6, ...polished(c), ...(pressed ? { backgroundColor: c.press } : null) })}><Icon name="dollar" size={13} color={c.ink} /><T size={13} weight="semi">set up money</T></Pressable>}
            </View>
            {/* this event can take fewer ways than the club usually does: cash at the door only, say */}
            {tix && moneyReady && ((hostOrg as any).pay_methods ?? []).length > 1 ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6, paddingLeft: 43, paddingRight: 12, paddingBottom: 8, marginTop: -4 }}>
                <T size={12.5} weight="semi" color={c.muted2}>people pay by</T>
                {(((hostOrg as any).pay_methods ?? []) as string[]).map((m) => {
                  const cur = tixWays ?? ((hostOrg as any).pay_methods as string[]);
                  const on = cur.includes(m);
                  return (
                    <Pressable key={m} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => { const next = on ? cur.filter((x) => x !== m) : [...cur, m]; if (next.length) setTixWays(next); }}
                      style={{ height: 30, paddingHorizontal: 10, borderRadius: rad.sm, ...(on ? polishedInk(c) : polished(c)), justifyContent: "center" }}>
                      <T size={12.5} weight="semi" color={on ? c.bg : c.muted2}>{m === "account" ? "student account" : m === "link" ? "school site" : m === "cash" ? "cash at the door" : "venmo"}</T>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
            {tix && moneyReady ? <View style={{ paddingLeft: 16, paddingRight: 12, marginTop: -6 }}><IconInput icon="send" label="Ticket link" value={tixLink} onChangeText={setTixLink} placeholder="selling somewhere else? paste the link" maxLength={200} /></View> : null}
          </>
        ) : null}
        {su ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52, paddingLeft: 16, paddingRight: 12, borderTopWidth: 1, borderTopColor: c.div }}>
          <Label icon="list" style={{ flex: 1 }}>sign-ups</Label>
          <Toggle on={su} onPress={() => setSu(!su)} label="Take sign-ups" />
        </View>
        ) : null}
        {su ? (
          <View style={{ gap: 8, paddingLeft: 43, paddingRight: 16, paddingBottom: 12 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <T size={13} weight="semi">{suCap} spots</T>
              <Stepper label="spots" value="" width={0} onMinus={() => setSuCap(Math.max(5, suCap - 5))} onPlus={() => setSuCap(Math.min(200, suCap + 5))} minusOff={suCap <= 5} plusOff={suCap >= 200} />
            </View>
            <View style={{ flexDirection: "row", gap: 6 }}>
              {([["first", "first come"], ["pick", "you pick"]] as const).map(([k, l]) => (
                <Pressable key={k} onPress={() => setSuMode(k)} style={{ flex: 1, height: 34, borderRadius: rad.sm, ...pk(c, suMode === k), alignItems: "center", justifyContent: "center" }}>
                  <T size={12} weight="semi" color={suMode === k ? c.bg : c.ink}>{l}</T>
                </Pressable>
              ))}
            </View>
            <T size={12} color={c.muted}>{suMode === "first" ? `the first ${suCap} get in, the rest go on a waitlist · you can still swap people before you publish` : "everyone signs up, you choose who gets in from the sheet, then publish"}</T>
          </View>
        ) : null}
        {(hostOrg as any)?.kind === "greek" ? (
          <View style={{ marginHorizontal: 16, paddingVertical: 6, borderTopWidth: 1, borderTopColor: c.div }}>
            <LineRow label="rush event" sub={rush ? "on the rush calendar for everyone rushing · whoever checks in lands on your rush list" : "put it on the rush calendar, and add whoever checks in to your rush list"}
              right={<Toggle on={rush} onPress={() => { const n = !rush; setRush(n); if (n) setSees("campus"); }} label="Rush event" />} />
          </View>
        ) : null}
        <View style={{ gap: 10, marginHorizontal: 16, paddingVertical: 14, borderTopWidth: 1, borderTopColor: c.div }}>
          <Label icon="eye">who sees it</Label>
          <VisLine idx={visIdx} labels={["invite only", "members", "campus"]} onPick={(i) => { const k = (["invite", "org", "campus"] as const)[i]; if (k === "org" && !host) { toast("post as an org to limit it to members"); return; } setSees(k); }} />
          {sees === "campus" ? <T size={12} weight="body" color={c.muted} center>{rush ? "on the campus feed and the rush calendar, so people who aren't members can find it and rsvp" : "reaches followers first, then everyone as it picks up"}</T> : null}
          {rush && sees !== "campus" ? <T size={12} weight="semi" color={c.roseInk} center>people rushing won't see it unless it's campus</T> : null}
          {sees === "org" ? <T size={12} weight="body" color={c.muted} center>only {hostOrg?.name ?? "your org"}'s members see it</T> : null}
          {sees === "invite" ? (
            <View style={{ gap: 8 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 2 }}><T size={14} weight="body">who's invited</T><T size={12} weight="semi" color={c.roseInk}>{inv.length || invMembers ? `${inv.length + (invMembers ? 1 : 0)} picked` : "nobody yet"}</T></View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44, borderBottomWidth: 1, borderBottomColor: c.div }}>
                <Icon name="search" size={15} color={c.muted} />
                <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="Search friends" value={invQ} onChangeText={setInvQ} placeholder="search people and groups" placeholderTextColor={c.ph} style={{ flex: 1, minHeight: 38, fontSize: 16, fontFamily: fonts.body, color: c.ink }} />
              </View>
              {hostOrg ? (
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                  <Pressable onPress={() => setInvMembers(!invMembers)} style={{ minHeight: 34, paddingLeft: 4, paddingRight: 12, borderRadius: rad.sm, ...pk(c, invMembers), flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <View style={{ width: 26, height: 26, borderRadius: rad.sm, ...polished(c), alignItems: "center", justifyContent: "center" }}><T size={9} weight="semi">ALL</T></View>
                    <T size={12} weight="semi" color={invMembers ? c.bg : c.ink} asis>all members of {hostOrg.name}</T>
                  </Pressable>
                </View>
              ) : null}
              {people.map((p: any, i: number) => {
                const on = inv.includes(p.id);
                return (
                  <Pressable key={p.id} onPress={() => setInv(on ? inv.filter((x) => x !== p.id) : [...inv, p.id])} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 46, borderTopWidth: i ? 1 : 0, borderTopColor: c.div }}>
                    <Avatar name={p.full_name} path={p.avatar_path} id={p.id} size={32} />
                    <T size={14} weight="body" asis lines={1} style={{ flex: 1 }}>{p.full_name}</T>
                    <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: on ? c.rose : c.line, backgroundColor: on ? c.rose : "transparent", alignItems: "center", justifyContent: "center" }}>{on ? <Icon name="check" size={11} color={fx.cream} stroke={3} /> : null}</View>
                  </Pressable>
                );
              })}
              {!people.length ? <T size={12.5} color={c.muted}>{fq ? "no friends called that" : "add friends to invite them here"}</T> : null}
            </View>
          ) : null}
        </View>
        {!more ? (
          <View style={{ gap: 12, marginHorizontal: 16, paddingVertical: 14, borderTopWidth: 1, borderTopColor: c.div }}>
            {!su && (adds.spots || spots) ? (
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginHorizontal: -4 }}>
                <Label icon="people">spots</Label>
                <Stepper label="spots" value={spots ? String(spots) : "any"} onMinus={() => setSpots(spots && spots > 5 ? spots - 5 : null)} onPlus={() => setSpots(Math.min(2000, (spots ?? 0) + 5))} minusOff={!spots} />
              </View>
            ) : null}
            {cover || clip ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 10 }}>
                {cover ? (
                  <Pressable accessibilityLabel="Remove photo" onPress={() => { setCover(null); setCoverIsFlyer(false); }}>
                    <Image source={{ uri: cover }} style={{ width: 40, height: 40, borderRadius: rad.sm }} contentFit="cover" />
                    <View style={{ position: "absolute", right: -5, top: -5, width: 18, height: 18, borderRadius: 9, backgroundColor: c.ink, alignItems: "center", justifyContent: "center" }}><Icon name="close" size={9} color={c.bg} stroke={3} /></View>
                  </Pressable>
                ) : null}
                <View><Label icon="camera">{cover ? (coverIsFlyer ? "flyer" : "photo") : clip ? "video" : "add media"}</Label><T size={11} weight="body" color={c.muted} style={{ marginLeft: 26 }}>{cover || clip ? (coverIsFlyer ? "tap flyer to edit it" : clip ? "plays on the event, in the feed too" : "shows on the event") : "a short video gets the most looks · under a minute"}</T></View>
              </View>
              <Pressable onPress={() => setFlyOpen(true)} style={{ height: 44, paddingHorizontal: 12, borderRadius: rad.md, flexDirection: "row", alignItems: "center", gap: 7, ...polished(c) }}><Icon name="folder" size={14} color={c.ink} /><T size={13} weight="semi">flyer</T></Pressable>
              <Pressable onPress={pickMedia} style={{ height: 44, paddingHorizontal: 12, borderRadius: rad.md, flexDirection: "row", alignItems: "center", gap: 7, ...polished(c) }}><Icon name="camera" size={14} color={c.ink} /><T size={13} weight="semi">photo/video</T></Pressable>
            </View>
            ) : null}
            {clip ? <View style={{ gap: 6 }}><Clip uri={clip.uri} /><T size={13} weight="semi" color={c.muted2} onPress={() => setClip(null)}>remove video</T></View> : null}
            <Pressable onPress={() => setMore(true)} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52, borderTopWidth: 1, borderTopColor: c.div, marginHorizontal: -2 }}>
              <View style={{ flex: 1 }}><Label icon="more">more options</Label><T size={12} color={c.muted} lines={1} style={{ marginLeft: 26 }}>more dates, guests, perks, co-hosts</T></View>
              <Icon name="chevron" size={13} color={c.muted} />
            </Pressable>
          </View>
        ) : (
          <View style={{ marginHorizontal: 16, paddingVertical: 14, borderTopWidth: 1, borderTopColor: c.div, gap: 4 }}>
            <Pressable onPress={() => setMore(false)} style={{ alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 4, height: 34, marginLeft: -4, paddingRight: 10 }}><Icon name="back" size={12} color={c.muted2} /><T size={13} weight="semi" color={c.muted2}>fewer options</T></Pressable>
            <View style={{ marginHorizontal: -16 }}>
              {su ? (
                <>
                  <LineRow label="sign-ups close" sub="stop sign-ups at a set time" right={<Toggle on={closeOn} onPress={() => setCloseOn(!closeOn)} label="Sign-ups close" />} />
                  {closeOn ? <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}><DatePick value={closeAt} onChange={setCloseAt} onClose={() => {}} /></View> : null}
                </>
              ) : null}
              <Hair />
              <LineRow label="guests" sub="people can bring a +1 · we check if they're on rally" right={<Stepper label="guests" width={58} value={guests ? `up to ${guests}` : "none"} onMinus={() => setGuests(Math.max(0, guests - 1))} onPlus={() => setGuests(Math.min(10, guests + 1))} minusOff={!guests} />} />
              <View style={{ paddingHorizontal: 16, paddingTop: 6, gap: 6 }}>
                <Label icon="list">sign-up form</Label>
                <T size={11} weight="body" color={c.muted}>already using a google form or calendly? paste it and people can open it from the event</T>
                <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="Sign-up form link" value={form} onChangeText={setForm} placeholder="optional · forms.gle/…" placeholderTextColor={c.ph} autoCapitalize="none" autoCorrect={false} keyboardType="url"
                  style={{ height: 40, borderRadius: rad.sm, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, paddingHorizontal: 12, fontSize: 16, fontFamily: fonts.body, color: c.ink }} />
              </View>
              <View style={{ gap: 8, paddingHorizontal: 16, paddingVertical: 12 }}>
                <View><Label icon="heart">perks at the door</Label><T size={11} weight="body" color={c.muted}>optional · the #1 reason people actually show up</T></View>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{PERKS.map(([k, l]) => <Chip key={k} label={l} on={!!perks[k]} onPress={() => setPerks({ ...perks, [k]: !perks[k] })} />)}</View>
                {perks.food || perks.drinks ? <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="What food or drinks" value={food} onChangeText={(v) => setFood(v.slice(0, 50))} placeholder="what? · e.g. pizza, boba, dinosaur bbq" placeholderTextColor={c.ph} style={{ height: 44, borderRadius: rad.sm, borderWidth: 1, borderColor: c.edge, paddingHorizontal: 12, fontSize: 16, fontFamily: fonts.body, color: c.ink }} /> : null}
                {perks.swag ? (
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44, paddingLeft: 12, paddingRight: 6, borderRadius: rad.sm, borderWidth: 1, borderColor: c.edge }}>
                    <T size={14} style={{ flex: 1 }}>first people through the door</T>
                    <Stepper label="people" value={String(swagN)} onMinus={() => setSwagN(Math.max(5, swagN - 5))} onPlus={() => setSwagN(Math.min(500, swagN + 5))} />
                  </View>
                ) : null}
                {perks.raffle ? (
                  <View style={{ gap: 8 }}>
                    {prizes.map((p, i) => (
                      <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 48, paddingLeft: 12, paddingRight: 6, borderRadius: rad.sm, borderWidth: 1, borderColor: c.edge }}>
                        <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="Prize" value={p.n} onChangeText={(v) => setPrizes(prizes.map((x, k) => (k === i ? { ...x, n: v.slice(0, 40) } : x)))} placeholder="prize · e.g. airpods, a club hoodie" placeholderTextColor={c.ph} style={{ flex: 1, minWidth: 0, height: 40, fontSize: 16, fontFamily: fonts.body, color: c.ink }} />
                        <Stepper label="winners" width={22} value={String(p.c)} onMinus={() => setPrizes(prizes.map((x, k) => (k === i ? { ...x, c: Math.max(1, x.c - 1) } : x)))} onPlus={() => setPrizes(prizes.map((x, k) => (k === i ? { ...x, c: Math.min(20, x.c + 1) } : x)))} />
                      </View>
                    ))}
                    <Pressable onPress={() => setPrizes([...prizes, { n: "", c: 1 }])} style={{ alignSelf: "flex-start", height: 34, paddingHorizontal: 12, borderRadius: rad.sm, ...polished(c), flexDirection: "row", alignItems: "center", gap: 6 }}><Icon name="plus" size={13} color={c.ink} stroke={2.4} /><T size={13} weight="semi">add a prize</T></Pressable>
                    <T size={12} color={c.muted2}>anyone can enter for free from your post. you draw winners at the event, and only people who checked in at the door can win. prizes come from you or your sponsors.</T>
                  </View>
                ) : null}
              </View>
            </View>
            <View style={{ gap: 8 }}>
              <T size={14} weight="body" style={{ marginTop: 4 }}>co-host with <T size={14} color={c.muted}>· optional</T></T>
              {co.map((id) => { const o = (allOrgs.data ?? []).find((x) => x.id === id); return o ? (
                <View key={id} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 }}>
                  <Avatar name={o.name} path={o.logo_path} id={o.id} size={32} square bg={o.color} />
                  <T size={14} weight="body" asis lines={1} style={{ flex: 1 }}>{o.name}</T>
                  <Pressable accessibilityLabel={`Remove ${o.name}`} onPress={() => setCo(co.filter((x) => x !== id))} style={{ width: 32, height: 32, borderRadius: rad.sm, ...pol(c, c.soft), alignItems: "center", justifyContent: "center" }}><Icon name="close" size={11} color={c.muted2} stroke={2.6} /></Pressable>
                </View>
              ) : null; })}
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44, borderBottomWidth: 1, borderBottomColor: c.div }}>
                <Icon name="search" size={15} color={c.muted} />
                <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="Search for a co-host" value={coQ} onChangeText={setCoQ} placeholder="search orgs" placeholderTextColor={c.ph} style={{ flex: 1, height: 40, fontSize: 16, fontFamily: fonts.body, color: c.ink }} />
              </View>
              {coRes.map((o) => (
                <Pressable key={o.id} onPress={() => { if (co.length >= 4) { toast("up to 4 co-hosts per event"); return; } setCo([...co, o.id]); setCoQ(""); }} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48, borderBottomWidth: 1, borderBottomColor: c.div }}>
                  <Avatar name={o.name} path={o.logo_path} id={o.id} size={32} square bg={o.color} />
                  <T size={14} weight="body" asis lines={1} style={{ flex: 1 }}>{o.name}</T>
                  <View style={{ width: 30, height: 30, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", ...polished(c) }}><Icon name="plus" size={13} color={c.ink} /></View>
                </Pressable>
              ))}
              {coQ.trim().length > 1 && !coRes.length ? <T size={13} color={c.muted} style={{ paddingVertical: 10 }}>nothing called that yet. co-hosts need to be on rally.</T> : null}
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 12 }}>
              <T size={13} weight="semi" color={c.muted}>comments</T>
              <View style={{ flex: 1 }}><Slide options={[["on", "on"], ["off", "off"]] as const} value={comments} onChange={setComments} /></View>
            </View>
          </View>
        )}
      </FormCard>
      {flyOpen ? <Suspense fallback={null}><FlyerMaker open={flyOpen} onClose={() => setFlyOpen(false)} org={hostOrg ? { name: hostOrg.name, category: hostOrg.category ?? hostOrg.kind, logo: hostOrg.logo_path ? publicUrl("media", hostOrg.logo_path) : null } : null}
        ctx={{ title: title.trim(), when: (when.at ?? new Date()).toLocaleString("en", { weekday: "short", hour: "numeric", minute: (when.at ?? new Date()).getMinutes() ? "2-digit" : undefined }).toLowerCase().replace(",", ""), place: where.place.trim(), free: food.trim() || hl.join(" · "), host: (me.data?.full_name ?? "").split(" ")[0].toLowerCase(), details: body, dates: [], link: `https://${process.env.EXPO_PUBLIC_DOMAIN ?? "rallyu.app"}/f/${flyCode}` }}
        onTitle={(t) => { if (!title.trim()) setTitle(t); }} onUse={(url) => { setCover(url); setCoverIsFlyer(true); }} /></Suspense> : null}
      <MoneySetup org={hostOrg} open={moneyOpen} onClose={() => setMoneyOpen(false)} onDone={() => { setMoneyOpen(false); setMoney(true); setTix(true); qc.invalidateQueries({ queryKey: ["myOrgs"] }); }} />
      <Sheet open={laterOpen} onClose={() => setLaterOpen(false)} title="post it later" sub="only you and your officers see it until then">
        <DatePick value={later ?? new Date(Date.now() + 86400e3)} onChange={setLater} onClose={() => setLaterOpen(false)} />
        <View style={{ flexDirection: "row", gap: 8 }}>
          {later ? <Pressable onPress={() => { setLater(null); setLaterOpen(false); }} style={{ height: 48, paddingHorizontal: 18, borderRadius: rad.md, ...pol(c, c.soft), justifyContent: "center" }}><T size={14} weight="semi">post now instead</T></Pressable> : null}
          <Pressable onPress={() => { if (!later) setLater(new Date(Date.now() + 86400e3)); setLaterOpen(false); }} style={{ flex: 1, height: 48, borderRadius: rad.md, ...pol(c, c.ink), alignItems: "center", justifyContent: "center" }}><T size={14} weight="semi" color={c.bg}>done</T></Pressable>
        </View>
      </Sheet>
    </>
  );
  return <>{frame(body_, { onBlocked: () => (title.trim().length < 2 ? nudge("title") : !when.at ? toast("pick a time") : undefined), label: later ? `schedule · ${dayLabel(later)}` : title.trim().length >= 2 && !when.at ? "pick a time" : series && dates.length ? `post ${dates.length + 1} events` : "post", ready, busy, onPost: post, scheduled: !!later, onSchedule: () => setLaterOpen(true) })}</>;
}

/** Three stops on a line (invite only · members · campus); the line fills up to the picked one. Tap or drag. */
function VisLine({ idx, labels, onPick }: { idx: number; labels: string[]; onPick: (i: number) => void }) {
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
const PTYPES: { key: PType; label: string; icon: "ask" | "megaphone" | "heart" | "box" | "tool" | "star" | "pin" | "dollar" | "cap"; ph: string; details: string }[] = [
  { key: "ask", label: "ask", icon: "ask", ph: "what do you want to know?", details: "add details (optional)" },
  { key: "psa", label: "PSA", icon: "megaphone", ph: "what should people know?", details: "where, when, anything else (optional)" },
  { key: "shoutout", label: "shoutout", icon: "heart", ph: "who are you thanking? a first name is plenty", details: "what they did" },
  { key: "sell", label: "sell", icon: "box", ph: "what are you selling?", details: "condition, pickup, anything else (optional)" },
  { key: "service", label: "service", icon: "tool", ph: "what do you offer? e.g. calc 2 tutoring", details: "what people should know (optional)" },
  { key: "wish", label: "wish", icon: "star", ph: "what should change on campus?", details: "why it matters (optional) · it goes up without your name" },
  { key: "place", label: "place", icon: "pin", ph: "what's the place?", details: "what it is, and when it's open" },
  { key: "deal", label: "deal", icon: "dollar", ph: "what's the deal? e.g. 15% off with a student id", details: "how to get it, and until when" },
  { key: "opening", label: "opening", icon: "cap", ph: "what's the opening?", details: "who it's for, how to apply, the deadline" },
];
const SERVICE_GUESS: [RegExp, api.ServiceCategory][] = [[/tutor|calc|chem|physics|essay|class/i, "tutoring"], [/hair|braid|nail|lash|barber/i, "hair"], [/photo|headshot|video/i, "photo"], [/fix|laptop|phone|computer|tech/i, "tech"], [/mov(e|ing)|haul/i, "moving"], [/music|guitar|piano|dj/i, "music"]];

function PostForm({ frame, report, restore, setKind }: FormProps) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const school = useSchool();
  const me = useMe();
  const lp = useLocalSearchParams<{ what?: string; name?: string }>();
  const start: PType | null = lp.what === "service" || lp.what === "place" || lp.what === "deal" || lp.what === "sell" ? lp.what : lp.what === "idea" ? "wish" : null;
  const [type, setType] = useState<PType>(start ?? "ask");
  const [chosen, setChosen] = useState(!!start);   // picked by hand: stop guessing
  const [picking, setPicking] = useState(false);
  const [title, setTitle] = useState(restore?.kind === "post" ? restore.title : lp.name ? String(lp.name).slice(0, 80) : "");
  const [body, setBody] = useState(restore?.kind === "post" ? restore.body : "");
  const [where, setWhere] = useState("");
  const [price, setPrice] = useState("");
  const [minutes, setMinutes] = useState("");
  const [trade, setTrade] = useState<string | null>(null);   // sell: what you would take in trade, instead of (or as well as) money
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [interest, setInterest] = useState<string | null>(null);
  const [whereOpen, setWhereOpen] = useState(false);
  const mineInt = ((me.data as any)?.interests ?? []) as string[];
  useEffect(() => { report({ title, body }); }, [title, body, report]);
  // as you type, the type follows your words until you pick one yourself
  useEffect(() => { if (chosen) return; const g = guessType(`${title} ${body}`); if (g) setType(g); }, [title, body, chosen]);
  // "$15" in the words fills the price, until you type one yourself
  const priceTyped = useRef(false);
  useEffect(() => { if (priceTyped.current) return; const m = /\$\s?(\d+(?:\.\d{1,2})?)/.exec(`${title} ${body}`); if (m) setPrice(m[1]); }, [title, body]);
  const T_ = PTYPES.find((x) => x.key === type)!;
  const listing = LISTING.includes(type);
  const schoolName = (school.data as any)?.short_name ?? "your school";
  const shout = type === "shoutout";
  const free = /\bfree\b/i.test(`${title} ${body}`);
  const ready = shout ? title.trim().length >= 2 && body.trim().length >= 4 : type === "place" || type === "deal" ? title.trim().length >= 2 && body.trim().length >= 3 : type === "sell" ? title.trim().length >= 3 && (price.trim() !== "" || !!trade?.trim()) : title.trim().length >= 3;
  const done = (msg: string, link?: string) => { report({ title: "", body: "" }); const [t1, ...rest] = msg.split(" · "); showDone({ title: t1 === "posted" ? "posted" : t1, sub: rest.join(" · ") || "it's on home", action: link ? { label: "see it", onPress: () => router.push(link as never) } : undefined }); afterPost(); };
  // one post per tap: the checks before posting take a moment, and a second tap in that moment would post twice
  const going = useRef(false);
  const post = async () => { if (going.current) return; going.current = true; try { await postNow(); } finally { going.current = false; } };
  const postNow = async () => {
    if (!(await rulesOk())) return;   // the first time only: what a mod checks for, and go back or post
    if (RIDE_WORDS.test(title + " " + body)) { toast("ride posts aren't allowed on rally"); return; }
    setBusy(true);
    try {
      if (shout) {
        await api.shoutoutPost(title.trim(), where.trim() || null, body.trim());
        qc.invalidateQueries({ queryKey: ["shoutouts"] });
        done("posted · it's on home", "/shoutouts");
      } else if (type === "sell") {
        const photo_paths = photo ? [await uploadImage("media", photo, "listings")] : [];
        await api.createListing({ kind: "item", title: title.trim(), price_cents: Math.round(Number(price || 0) * 100), trade_for: trade?.trim() || null, category: "other", description: body.trim() || undefined, location_name: where.trim() || undefined, photo_paths });
        qc.invalidateQueries({ queryKey: ["listings"] });
        done("listed · it's on the market", "/market");
      } else if (type === "service") {
        const cat = SERVICE_GUESS.find(([re]) => re.test(`${title} ${body}`))?.[1] ?? "other";
        const id = await api.createService({ title: title.trim(), description: body.trim() || undefined, category: cat, price_cents: Math.round(Number(price || 0) * 100), duration_min: Math.min(480, Math.max(10, Number(minutes || 30))), location_name: where.trim() || undefined });
        qc.invalidateQueries({ queryKey: ["services"] });
        done("listed · people can book you from campus", `/service/${id}`);
      } else if (type === "wish") {
        const id = await api.wishPost(title.trim().slice(0, 100), body.trim(), "other", true);
        qc.invalidateQueries({ queryKey: ["wishes"] });
        done("it's on the campus wishlist · people can upvote it now", `/wish/${id}`);
      } else if (type === "place" || type === "deal") {
        await api.suggestCampus(type, `${title.trim()}${where.trim() ? ` · ${where.trim()}` : ""}\n${body.trim()}`);
        done("added · a moderator approves it, usually within a day or two. we'll let you know when it's up");
      } else {
        const tag: api.PostTag = type === "psa" ? "headsup" : type === "opening" ? "opportunity" : "ask";
        const path = photo ? await uploadImage("media", photo, "posts") : null;
        const made = await api.postToCampus(tag, title, body, path, interest);
        qc.invalidateQueries({ queryKey: ["feed"] }); qc.invalidateQueries({ queryKey: ["taggedPosts"] }); qc.invalidateQueries({ queryKey: ["pageCounts"] });
        done(type === "opening" ? "posted · it's on opportunities too" : "posted", `/post/${made.id}`);
      }
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  const dest = type === "sell" ? "the market" : type === "service" ? "campus · services" : type === "wish" ? "the campus wishlist" : type === "place" ? "campus · places" : type === "deal" ? "campus · deals" : interest ? interest.toLowerCase() : `everyone at ${schoolName}`;
  const label = type === "sell" || type === "service" ? "list it" : type === "wish" ? "add to the wishlist" : type === "place" || type === "deal" ? "add to campus" : "post";
  const box = { borderRadius: rad.lg, ...cardFill(c) } as const;
  const input = (h: number) => [{ minHeight: h, paddingHorizontal: 16, fontSize: 15.5, fontFamily: fonts.body, color: c.ink }, NO_RING];
  const body_ = (
    <>
      {/* where it goes (and who it's from), first */}
      <Pressable accessibilityRole="button" accessibilityLabel="Where it goes" disabled={listing || type === "opening" ? false : false} onPress={() => setWhereOpen(true)}
        style={({ pressed }) => ({ ...box, flexDirection: "row", alignItems: "center", gap: 10, padding: 10, backgroundColor: pressed ? c.press : c.card })}>
        <Avatar name={(me.data as any)?.full_name ?? "you"} path={(me.data as any)?.avatar_path} id={(me.data as any)?.id} size={34} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <T size={11.5} color={c.muted2} lines={1} asis>{((me.data as any)?.full_name ?? "you").split(" ")[0]} · {listing && type !== "opening" ? "listing on" : "posting to"}</T>
          <T size={15} weight="bold" lines={1} asis>{dest}{type === "opening" ? <T size={13} weight="semi" color={c.muted2}> + stays on opportunities</T> : null}</T>
        </View>
        <Icon name="chevron" size={13} color={c.muted2} />
      </Pressable>
      {/* the words */}
      <View style={{ ...box, overflow: "hidden" }}>
        <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel={shout ? "Who you're thanking" : "Headline"} value={title} onChangeText={(v) => setTitle(v.slice(0, shout ? 60 : 100))} placeholder={chosen || title || body ? T_.ph : "what's up?"} placeholderTextColor={c.ph}
          style={[{ minHeight: 52, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 4, fontSize: 19, fontFamily: fonts.bodySemi, color: c.ink }, NO_RING]} />
        {shout || type === "place" || type === "deal" || type === "sell" || type === "service" ? (
          <>
            <Hair />
            <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="Where" value={where} onChangeText={(v) => setWhere(v.slice(0, 80))} placeholderTextColor={c.ph}
              placeholder={shout ? "where they work or how you know them (optional)" : type === "place" || type === "deal" ? "where · an address or a building" : type === "sell" ? "pickup spot (optional)" : "where · e.g. Folsom Library (optional)"} style={input(46)} />
          </>
        ) : null}
        {type === "sell" || type === "service" ? (
          <>
            <Hair />
            <View style={{ flexDirection: "row" }}>
              <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="Price in dollars" value={price} onChangeText={(v) => { priceTyped.current = true; setPrice(v.replace(/[^0-9.]/g, "").slice(0, 7)); }} keyboardType="decimal-pad" placeholder={type === "sell" ? "price $ (0 if free)" : "price $"} placeholderTextColor={c.ph} style={[...input(46), { flex: 1 }]} />
              {type === "sell" ? (
                <Pressable accessibilityRole="switch" accessibilityState={{ checked: trade !== null }} onPress={() => setTrade(trade === null ? "" : null)} style={{ paddingHorizontal: 16, justifyContent: "center", borderLeftWidth: 1, borderLeftColor: c.div }}>
                  <T size={13.5} weight="bold" color={c.roseInk}>{trade === null ? "or trade" : "no trade"}</T>
                </Pressable>
              ) : null}
              {type === "service" ? <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="Minutes" value={minutes} onChangeText={(v) => setMinutes(v.replace(/\D/g, "").slice(0, 3))} keyboardType="number-pad" placeholder="how long · minutes" placeholderTextColor={c.ph} style={[...input(46), { flex: 1, borderLeftWidth: 1, borderLeftColor: c.div }]} /> : null}
            </View>
            {type === "sell" && trade !== null ? (
              <>
                <Hair />
                <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="What you would trade for" value={trade} onChangeText={(v) => setTrade(v.slice(0, 80))} placeholder="what would you take? e.g. a desk lamp" placeholderTextColor={c.ph} style={input(46)} />
              </>
            ) : null}
          </>
        ) : null}
        <Hair />
        <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel={shout ? "What they did" : "Details"} value={body} onChangeText={(v) => setBody(v.slice(0, shout ? 280 : 1000))} placeholder={chosen || title || body ? T_.details : "a question, news, a thank-you, something you're selling or offering"} placeholderTextColor={c.ph} multiline
          style={[{ minHeight: 80, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 10, fontSize: 15.5, fontFamily: fonts.body, color: c.ink, textAlignVertical: "top" }, NO_RING]} />
      </View>
      {/* what it is: one line with the type it picked; "change" opens all nine */}
      {picking ? (
        <View style={{ gap: 8 }}>
          <Row gap={8} style={{ paddingHorizontal: 2 }}>
            <T size={12.5} weight="black" color={c.muted} style={{ flex: 1 }}>what is it?</T>
            <Pressable hitSlop={8} onPress={() => setPicking(false)}><T size={13} weight="black" color={c.roseInk}>done</T></Pressable>
          </Row>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {PTYPES.map((x) => {
              const on = x.key === type;
              return (
                <Pressable key={x.key} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={x.label} onPress={() => { setType(x.key); setChosen(true); setPicking(false); }}
                  style={({ pressed }) => ({ width: "32%", flexGrow: 1, height: 58, borderRadius: rad.md, alignItems: "center", justifyContent: "center", gap: 4, ...pk(c, on), opacity: pressed ? 0.8 : 1 })}>
                  <Icon name={x.icon} size={17} color={on ? c.bg : c.muted} />
                  <T size={12.5} weight="semi" color={on ? c.bg : c.ink} asis>{x.label}</T>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : (
        <Pressable accessibilityRole="button" accessibilityLabel={`It's a ${T_.label}. Change`} onPress={() => setPicking(true)} style={({ pressed }) => ({ ...box, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8, paddingHorizontal: 12, backgroundColor: pressed ? c.press : c.card })}>
          <T size={13} weight="semi" color={c.muted2}>it's a</T>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, height: 32, paddingHorizontal: 12, borderRadius: rad.sm, backgroundColor: c.ink }}>
            <Icon name={T_.icon} size={15} color={c.bg} /><T size={14} weight="bold" color={c.bg} asis>{T_.label}</T>
          </View>
          {!chosen && !(title || body) ? <T size={12} color={c.muted2}>picks itself as you type</T> : null}
          <View style={{ flex: 1 }} />
          <T size={13.5} weight="bold" color={c.roseInk}>change</T>
        </Pressable>
      )}
      {/* a PSA about something happening right now (free food, lost and found) can sit on the map for a few hours, and
          free stuff on the map shows up in "free right now" on home */}
      {type === "psa" ? (
        <Pressable accessibilityRole="button" onPress={() => setKind?.("pin")} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderRadius: rad.md, ...cardFill(c), opacity: pressed ? 0.8 : 1 })}>
          <Icon name="pin" size={16} color={c.butterInk} />
          <View style={{ flex: 1 }}><T size={14} weight="black" color={c.butterInk}>{free ? "free right now?" : "happening right now?"}</T><T size={12.5} color={c.butterInk}>{free ? "drop it on the map · it shows in free right now on home, and ends on its own" : "put it on the map for a few hours instead"}</T></View>
          <Icon name="chevron" size={12} color={c.butterInk} />
        </Pressable>
      ) : null}
      {shout || type === "wish" || type === "place" || type === "deal" ? null : (
        <View style={{ gap: 6 }}>
          <T size={12.5} weight="black" color={c.muted} style={{ paddingHorizontal: 2 }}>add if you need it</T>
          <Row gap={6}>
            {photo ? (
              <View>
                <Image source={{ uri: photo }} style={{ width: 64, height: 64, borderRadius: rad.md }} />
                <Pressable hitSlop={8} accessibilityLabel="Remove photo" onPress={() => setPhoto(null)} style={{ position: "absolute", right: -6, top: -6, width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: c.card, ...pol(c, c.ink), alignItems: "center", justifyContent: "center" }}><Icon name="close" size={9} color={c.bg} stroke={3} /></Pressable>
              </View>
            ) : <Chip label="a photo" on={false} onPress={async () => { const got = await pickPhotos(1); if (got[0]) setPhoto(got[0]); }} />}
          </Row>
        </View>
      )}
      <Sheet open={whereOpen} onClose={() => setWhereOpen(false)} title={listing ? "where it goes" : "where should it go?"} sub={listing ? "listings stay up on the campus page" : undefined}>
        <View style={{ gap: 8 }}>
          {listing ? (
            <T size={14} color={c.muted2}>{type === "sell" ? "it goes on the market, where people message you about it." : type === "service" ? "it goes under services on campus, where people book a time with you." : type === "wish" ? "it goes on the campus wishlist without your name, for everyone to upvote." : type === "opening" ? "it goes in the feed and on opportunities." : "a moderator checks it, usually within a day or two, then it's on the campus page."}</T>
          ) : (
            <>
              {[null, ...mineInt].map((n) => {
                const on = interest === n;
                return (
                  <Pressable key={n ?? "all"} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => { setInterest(n); setWhereOpen(false); }}
                    style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: rad.md, ...polished(c), opacity: pressed ? 0.8 : 1 })}>
                    <View style={{ flex: 1 }}>
                      <T size={15} weight="bold" asis>{n ? n.toLowerCase() : `everyone at ${schoolName}`}</T>
                      <T size={12.5} color={c.muted2}>{n ? "in the feed, and on its interest page" : "the campus feed"}</T>
                    </View>
                    <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: on ? 0 : 1.5, borderColor: c.grey1, backgroundColor: on ? c.ink : "transparent", alignItems: "center", justifyContent: "center" }}>{on ? <Icon name="check" size={12} color={c.bg} stroke={3} /> : null}</View>
                  </Pressable>
                );
              })}
              {!mineInt.length ? <T size={12.5} color={c.muted2}>pick interests on your profile to post to their pages too</T> : null}
            </>
          )}
        </View>
      </Sheet>
    </>
  );
  return <>{frame(body_, { onBlocked: () => toast(type === "sell" && title.trim().length >= 3 ? "add a price (0 if it's free), or what you'd trade for" : shout ? "say who, and what they did" : "say a bit more first"), label, ready, busy, onPost: post, scheduled: false, onSchedule: () => toast("posts go up right away") })}</>;
}

/** The plan tab: the same form as home's "make a plan", in the post menu's frame. Plans go out right away. */
function PlanTab({ frame }: FormProps) {
  const toast = useToast();
  const f = usePlanForm({ open: true, onDone: close });
  return <>{frame(<>
    {f.body}
  </>, { label: f.label, ready: f.ready, busy: f.busy, onPost: f.send, scheduled: false, onSchedule: () => toast("plans go out right away") })}</>;
}

function PostOrPin({ value, setKind }: { value: "post" | "pin"; setKind?: (k: Kind) => void }) {
  const c = useColors();
  return (
    <View style={{ gap: 4 }}>
      <Slide options={[["post", "say something"], ["pin", "right now, on the map"]] as const} value={value} onChange={(v) => setKind?.(v)} />
      <T size={12} color={c.muted2} style={{ paddingHorizontal: 4 }}>{value === "pin" ? "free food, a pickup game, something lost or found · sits on the map for a few hours" : "a question, a heads up, looking for someone, a shoutout · stays in the feed"}</T>
    </View>
  );
}

function PinForm({ frame, report, restore, setKind }: FormProps) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const [stop, setStop] = useState<"food" | "hang" | "need" | "alert" | "lf">("food");
  const [lf, setLf] = useState<"lost" | "found">("lost");
  const [body, setBody] = useState(restore?.kind === "pin" ? restore.title : "");
  const [place, setPlace] = useState("");
  const [mins, setMins] = useState<number | null>(60);
  const [photo, setPhoto] = useState<string | null>(null);
  const [spot, setSpot] = useState<{ lat: number; lng: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const pk: PinKind = stop === "lf" ? lf : stop;
  const school = useSchool();
  const [guess, setGuess] = useState(false);   // couldn't find you: the map opened on campus
  const [start, setStart] = useState<{ lat: number; lng: number } | null>(null);   // where the map opens; `spot` is where the pin ends up
  // where you are if the phone will say; if it won't (or takes more than a few seconds) the map opens on campus and you move the pin yourself
  useEffect(() => {
    let done = false;
    const campus = { lat: (school.data as any)?.lat ?? 42.7302, lng: (school.data as any)?.lng ?? -73.6788 };
    const use = (s: { lat: number; lng: number } | null, real: boolean) => { if (done && !real) return; if (!s) { if (!done) { done = true; setStart(campus); setSpot(campus); setGuess(true); } return; } done = true; setStart(s); setSpot(s); setGuess(!real); };
    const t = setTimeout(() => use(null, false), 4000);
    currentSpot({ quiet: true }).then((s) => use(s, !!s)).catch(() => use(null, false));
    return () => clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setMins(DEFAULT_MINUTES[pk]); }, [pk]);
  useEffect(() => { report({ title: body, body: "" }); }, [body, report]);
  const COL: Record<string, string> = { food: c.butter, hang: c.blue, need: c.pinkLight, alert: "#ffd8b8", lf: c.tan };
  // one post per tap: the checks before posting take a moment, and a second tap in that moment would post twice
  const going = useRef(false);
  const post = async () => { if (going.current) return; going.current = true; try { await postNow(); } finally { going.current = false; } };
  const postNow = async () => {
    if (!(await rulesOk())) return;   // the first time only: what a mod checks for, and go back or post
    if (!spot) { toast("turn on location to drop a pin"); return; }
    if (RIDE_WORDS.test(body)) { toast("ride posts aren't allowed on rally"); return; }
    setBusy(true);
    try {
      const path = photo ? await uploadImage("media", photo, "pins") : null;
      await api.dropPin(pk, body.trim(), spot.lat, spot.lng, place.trim() || undefined, mins, path);
      qc.invalidateQueries({ queryKey: ["pins"] });
      report({ title: "", body: "" });
      showDone({ title: "posted", sub: mins ? `it's on the map for ${mins < 60 ? mins + " min" : mins / 60 + (mins === 60 ? " hour" : " hours")}` : "it's on the map until it's resolved", action: { label: "see it", onPress: () => router.push("/map" as never) } });
      afterPost();
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  const body_ = (
    <>
      {/* a pin is always from you */}
      <HostMenu fixed />
      <Pressable accessibilityRole="button" onPress={() => setKind?.("post")} style={{ flexDirection: "row", alignItems: "center", gap: 8, alignSelf: "flex-start" }}>
        <Icon name="back" size={13} color={c.muted2} /><T size={13} weight="bold" color={c.muted2}>heads up · on the map, right now</T>
      </Pressable>
      {start ? <PlaceMap start={start} onMove={setSpot} color={COL[stop]} label={place.trim() || (guess ? "drag the map to the spot" : "where you are now")} />
        : <View style={{ height: 150, borderRadius: rad.lg, backgroundColor: c.map, alignItems: "center", justifyContent: "center" }}><T size={13} color={fx.cream}>finding you…</T></View>}
      <PinSelector value={stop} onChange={setStop} />
      {stop === "lf" ? <Slide options={[["lost", "i lost something"], ["found", "i found something"]] as const} value={lf} onChange={setLf} /> : null}
      <View style={{ borderRadius: rad.lg, ...cardFill(c) }}>
        <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="What's happening" value={body} onChangeText={(v) => setBody(v.slice(0, 80))} placeholder={PLACEHOLDER[pk]} placeholderTextColor={c.ph} multiline
          style={{ minHeight: 64, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 6, fontSize: 17, fontFamily: fonts.bodySemi, color: c.ink, textAlignVertical: "top" }} />
        <Left value={body} max={80} style={{ marginRight: 14, marginBottom: 4 }} />
        {photo ? (
          <View style={{ alignSelf: "flex-start", marginLeft: 16, marginTop: 2, marginBottom: 8 }}>
            <Image source={{ uri: photo }} style={{ width: 84, height: 84, borderRadius: rad.md }} />
            <Pressable hitSlop={8} accessibilityLabel="Remove photo" onPress={() => setPhoto(null)} style={{ position: "absolute", right: -6, top: -6, width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: c.card, ...pol(c, c.ink), alignItems: "center", justifyContent: "center" }}><Icon name="close" size={9} color={c.bg} stroke={3} /></Pressable>
          </View>
        ) : null}
        <Hair />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52, paddingLeft: 16, paddingRight: 12 }}>
          <Icon name="pin" size={16} color={c.muted2} />
          <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="Where" value={place} onChangeText={(v) => setPlace(v.slice(0, 40))} placeholder="your location · or name the spot" placeholderTextColor={c.ph} style={{ flex: 1, minWidth: 0, minHeight: 44, fontSize: 16, fontFamily: fonts.body, color: c.ink }} />
          <Pressable accessibilityLabel="Add a photo" onPress={async () => { const got = await pickPhotos(1); if (got[0]) setPhoto(got[0]); }} style={{ width: 34, height: 34, marginRight: -6, borderRadius: rad.sm, alignItems: "center", justifyContent: "center" }}><Icon name="camera" size={17} color={c.muted2} /></Pressable>
        </View>
      </View>
      {pk !== "lost" && pk !== "found" ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Label icon="clock">up for</Label>
          <View style={{ flex: 1 }}><Slide options={[["30", "30 min"], ["60", "1 hr"], ["120", "2 hrs"], ["180", "3 hrs"]] as const} value={String(mins) as "30"} onChange={(v) => setMins(Number(v))} height={32} /></View>
        </View>
      ) : null}
      <T size={12} color={c.muted2} style={{ paddingHorizontal: 4 }}>{pk === "lost" ? "stays up until it's found" : pk === "found" ? "stays up until it's claimed" : "people within a 10 min walk see it"}</T>
    </>
  );
  return <>{frame(body_, { label: "post", ready: body.trim().length >= 2, busy, onPost: post, scheduled: false, onSchedule: () => toast("pins go up right away · they're for what's happening now") })}</>;
}
