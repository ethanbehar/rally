import { POP_PAGE, useWide } from "@/lib/wide";
// The posting menu: a card that rises from the + button with four tabs (event, task, plan, post).
// Built to the prototype's composer row for row; see src/components/compose for the pieces.
import { useAccess } from "@/hooks/access";
import { useUnlocks } from "@/hooks/unlocks";
import { picked as pk, matte } from "@/lib/frost";
import { useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, Modal, Platform, Pressable, ScrollView, View, useWindowDimensions, Easing } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useDragDown, useSlidePick } from "@/components/gestures";
import { Icon } from "@/components/Icon";
import { T, useToast, CloseX, floatGap, floatCorners, POP_LOOK, Button, Sheet } from "@/components/ui";
import { setTrackSection } from "@/lib/track";
import { useVisibleArea } from "@/lib/keyboard";
import { useColors, rad, fx } from "@/lib/theme";
import { EventForm } from "@/components/compose/EventForm";
import { PinForm, PlanTab } from "@/components/compose/PinForm";
import { PostForm } from "@/components/compose/PostForm";
import { TaskForm } from "@/components/compose/TaskForm";
import { DraftList, close, closer, loadDrafts, qcRef, saveDrafts } from "@/components/compose/shared";
import type { Bar, Draft, FormProps, Kind } from "@/components/compose/shared";


export default function Compose() {
  qcRef.current = useQueryClient();
  const c = useColors();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const wide = useWide();
  const { height: H } = useWindowDimensions();
  const params = useLocalSearchParams<{ kind?: Kind; title?: string; body?: string }>();
  const [kind, setKind] = useState<Kind>(params.kind ?? "post");
  const opened = useRef(new Set<Kind>());
  opened.current.add(kind);
  // which tab of the post menu taps came from, for the analytics view
  useEffect(() => { setTrackSection(kind); }, [kind]);
  useEffect(() => () => setTrackSection(""), []);
  const text = useRef({ title: "", body: "" });
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [showDrafts, setShowDrafts] = useState(false);
  // "post it again" from a task that came down arrives with its words already filled in
  const [restore, setRestore] = useState<Draft | null>(params.title ? { id: "again", kind: params.kind ?? "task", title: String(params.title), body: String(params.body ?? ""), at: Date.now() } : null);
  useEffect(() => { loadDrafts().then(setDrafts); }, []);
  // the x, a click outside and a pull down all leave. with something written, it asks what to do with it first
  const [asking, setAsking] = useState(false);
  const leave = () => { const t = text.current; if (t.title.trim() || t.body.trim()) { setAsking(true); return; } out(); };
  const keep = () => { const t = text.current; saveDrafts([{ id: String(Date.now()), kind, title: t.title.trim(), body: t.body.trim(), at: Date.now() }, ...drafts]); setAsking(false); toast("saved as a draft"); out(); };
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
  const gone = useRef(false);
  const out = () => { if (gone.current) return; gone.current = true; Animated.timing(rise, { toValue: 0, duration: 210, easing: Easing.in(Easing.quad), useNativeDriver: false }).start(() => close()); };
  // posting closes the same way (the forms call afterPost, which asks whoever is open to close itself)
  useEffect(() => { closer.current = out; return () => { closer.current = null; }; }); // eslint-disable-line react-hooks/exhaustive-deps
  // three tabs: a pin is a post that sits on the map for a few hours ("right now"), so it lives inside post
  // a plan is a small private event (your friends or a chat, not campus), so it's a tab here too (home keeps its shortcut)
  // "list" puts something on the campus page: a service people book from you, or a place or deal that's missing
  // four tabs (Dec 10): event, task, plan, post. "list" became types inside post (a service, a place, a deal, a wish…)
  const tasksOn = useUnlocks().on("tasks");
  const limited = useAccess().limited;   // an early club officer: only an event for their club
  useEffect(() => { if (limited && kind !== "event") setKind("event"); }, [limited, kind]);
  type TABS_T = [Kind, string, "dollar" | "star" | "cal" | "pin" | "chat" | "people" | "map" | "rocket"][];
  const TABS: [Kind, string, "dollar" | "star" | "cal" | "pin" | "chat" | "people" | "map" | "rocket"][] = [["post", "post", "chat"], ["event", "event", "cal"], ["task", "task", "dollar"], ["plan", "plan", "rocket"]].filter((t) => t[0] !== "task" || tasksOn).filter((t) => !limited || t[0] === "event") as TABS_T;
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
          contentContainerStyle={{ paddingHorizontal: 14, paddingTop: 2, paddingBottom: 96, gap: 10 }}>
          {showDrafts ? <DraftList drafts={drafts} kind={kind} onBack={() => setShowDrafts(false)} onPick={(d) => { setKind(d.kind); setRestore(d); setShowDrafts(false); const next = drafts.filter((x) => x.id !== d.id); setDrafts(next); saveDrafts(next); }} onDelete={(d) => { const next = drafts.filter((x) => x.id !== d.id); setDrafts(next); saveDrafts(next); }} /> : body}
        </ScrollView>
      </View>
      {/* what pressing post will do with your money, said right above the button */}
      {bar.note ? <T size={12} weight="body" color={c.muted2} asis center style={{ marginBottom: -4 }}>{bar.note}</T> : null}
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Pressable accessibilityLabel={`Drafts${drafts.length ? `, ${drafts.length}` : ""}`} onPress={() => setShowDrafts(!showDrafts)}
          style={{ width: 48, height: 48, borderRadius: rad.lg, ...pk(c, showDrafts), alignItems: "center", justifyContent: "center" }}>
          <Icon name="folder" size={19} color={showDrafts ? c.bg : c.muted2} />
          {drafts.length ? <View style={{ position: "absolute", top: 5, right: 6, minWidth: 16, height: 16, paddingHorizontal: 4, borderRadius: 8, backgroundColor: c.alert, alignItems: "center", justifyContent: "center" }}><T size={10} weight="semi" color={fx.white} style={{ lineHeight: 12 }}>{drafts.length}</T></View> : null}
        </Pressable>
        {/* drafts at the left; the clock and the post button together at the right. the post button is as wide as its
            words need, not the whole row (Dec 21) */}
        <View style={{ flex: 1 }} />
        <Pressable accessibilityLabel="Schedule post" accessibilityState={{ selected: bar.scheduled }} onPress={bar.onSchedule}
          style={{ width: 48, height: 48, borderRadius: rad.lg, ...pk(c, !!bar.scheduled, c.roseFill), alignItems: "center", justifyContent: "center" }}>
          <Icon name="clock" size={19} color={bar.scheduled ? fx.cream : c.muted2} />
        </Pressable>
        {/* the post button: a flat fill (rose for making, denim for plans) and one small shadow. no glass, no rim (Dec 20) */}
        <Pressable accessibilityRole="button" disabled={bar.busy || (!bar.ready && !bar.onBlocked)} onPress={bar.ready ? bar.onPost : bar.onBlocked}
          style={({ pressed }) => ({ minWidth: 132, height: 48, borderRadius: rad.lg, alignItems: "center", justifyContent: "center", paddingHorizontal: 22, flexDirection: "row", gap: 8,
            backgroundColor: c.rose, ...matte, opacity: bar.ready ? (pressed ? 0.85 : 1) : 0.5, transform: [{ scale: pressed ? 0.98 : 1 }] })}>
          <Icon name="send" size={17} color="#FFF8EC" />
          <T size={15.5} weight="black" color="#FFF8EC" lines={1}>{bar.busy ? "posting…" : bar.label}</T>
        </Pressable>
      </View>
    </>
  );
  // opened from a side page (my gigs, services, deals): on the web those pages sit in a layer above everything, so the
  // menu used to open underneath and it looked like nothing happened. there it goes in a layer of its own, on top (Dec 31)
  const [over] = useState(() => Platform.OS === "web" && typeof document !== "undefined" && !!document.querySelector('[aria-modal="true"]'));
  const props: FormProps = { frame, report: (t) => { text.current = t; }, restore, setKind: (k) => { setKind(k); setShowDrafts(false); } };
  const sheet = (
    <View style={{ flex: 1 }}>
      <Animated.View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(40,20,10,0.2)", opacity: scrim }}>
        <Pressable accessibilityLabel="Close" style={{ flex: 1 }} onPress={leave} />
      </Animated.View>
      {/* keyboard up: iOS draws a see-through bar (the arrows and tick) between the page and the keys, and the feed showed
          through it as a gap under the sheet. this fills that strip with the sheet's own colour (Dec 20) */}
      {seen ? <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: seen.top + seen.height - 6, height: 220, backgroundColor: c.bg }} /> : null}
      <Animated.View {...(Platform.OS === "web" ? ({ dataSet: { fabin: "1" } } as object) : {})}
        style={{ position: "absolute", left: 8, right: 8, ...(wide ? { maxWidth: POP_PAGE, width: "100%", marginHorizontal: "auto" as const } : null), ...(sized ? { top: wide ? Math.round((H0 - cardH) / 2) : H0 - cardH - floatGap(insets.bottom), height: cardH } : { bottom: floatGap(insets.bottom), height: "86%" as const }), ...(wide ? POP_LOOK : floatCorners(insets.bottom)), backgroundColor: c.bg, paddingHorizontal: wide ? 20 : 14, paddingTop: 10, paddingBottom: 14 + (insets.bottom > 0 ? 8 : 0), gap: 10, overflow: "hidden",
          // keyboard up (phone web): the card fills exactly the part of the screen you can see, the tabs stay at the
          // top, and its bottom runs flat and full width into the keyboard, like a native sheet, instead of floating
          // with rounded corners over a strip of the feed. only the middle scrolls
          ...(seen ? { top: seen.top + insets.top + 4, height: seen.height - insets.top - 4 + 40, left: 0, right: 0, borderBottomLeftRadius: 0, borderBottomRightRadius: 0, paddingBottom: 40 + 6 } : null),
          ...(Platform.OS === "web" ? ({ transitionProperty: "left, right, top, height, border-radius", transitionDuration: "240ms", transitionTimingFunction: "cubic-bezier(.2,.8,.2,1)" } as object) : null),
          shadowColor: fx.shadow, shadowOpacity: 0.28, shadowRadius: 50, shadowOffset: { width: 0, height: 20 },
          opacity: rise, transform: [{ translateY: drag.y }, { translateX: drag.x }, { translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [wide ? 14 : 60, 0] }) }, { scale: rise.interpolate({ inputRange: [0, 1], outputRange: [wide ? 1 : 0.92, 1] }) }] }}>
        <View {...drag.head(() => inTabs.current)} {...({ onTouchStartCapture: () => { inTabs.current = false; } } as object)} style={{ gap: 10 }}>
          <View style={{ marginTop: -10, marginHorizontal: -14, marginBottom: -8, height: 22, alignItems: "center", justifyContent: "center" }}><View style={{ width: 38, height: 5, borderRadius: 3, backgroundColor: c.grey1, opacity: wide ? 0 : 1 }} /></View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 2 }}>
            {/* the tabs, the way an iPhone's segmented control looks: a flat soft track and a plain card-coloured thumb with
                one small shadow. the open tab shows its icon and name; the others an icon with a tiny name. (matte, Dec 20) */}
            <View style={{ flex: 1, padding: 3, borderRadius: rad.lg }}>
              <View {...slide.row} onLayout={(e) => { slide.row.onLayout(e); setRowW(e.nativeEvent.layout.width); }} onTouchStart={(e) => { inTabs.current = true; slide.row.onTouchStart(e); }} style={{ flexDirection: "row", gap: 4 }}>
                {TABS.map(([k, label, icon], i) => {
                  const on = tabOf(kind) === k;
                  // everything rides on the slide position, so a tap or a drag glides: the open tab widens, its bright pane
                  // fades in, and its icon-and-name line cross-fades with the small stacked one
                  const near = slide.pos.interpolate({ inputRange: [i - 1, i, i + 1], outputRange: [0, 1, 0], extrapolate: "clamp" });
                  const ink = c.roseInk;   // one colour for every kind (plan used to turn the sheet blue)
                  return (
                    // every tab reads the same way, open or not: icon then name on one line, the same size. the open one
                    // gets the soft pane and a heavier name, and is only a little wider, so nothing jumps (Dec 24)
                    <Animated.View key={k} style={{ flex: near.interpolate({ inputRange: [0, 1], outputRange: [1, 1.3] }) as unknown as number, height: 42 }}>
                      <Pressable accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={label} onPress={() => { setKind(k); setShowDrafts(false); }}
                        style={({ pressed }) => ({ flex: 1, borderRadius: rad.md, alignItems: "center", justifyContent: "center", backgroundColor: pressed && !on ? "rgba(255,255,255,0.4)" : "transparent" })}>
                        <Animated.View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, borderRadius: rad.md + 1, backgroundColor: "rgba(140,110,85,0.12)", opacity: near }} />
                        <View pointerEvents="none" style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                          <Icon name={icon} size={15} color={ink} />
                          <T size={13.5} weight={on ? "black" : "semi"} color={ink} lines={1}>{label}</T>
                        </View>
                      </Pressable>
                    </Animated.View>
                  );
                })}
              </View>
            </View>
            <CloseX onPress={leave} size={32} />
          </View>
        </View>
        {/* a tab you've opened stays put when you switch away (Dec 22): what you typed is still there and nothing
            loads again when you come back. the hidden ones just aren't drawn */}
        {/* the pages live inside one wrapper: the menu's opening fade applies to its direct children, and a page that
            was a direct child faded in again every time you switched to it (Dec 24). now switching is instant */}
        <View style={{ flex: 1 }}>
        {(["post", "event", "task", "plan", "list", "pin"] as Kind[]).filter((k) => k === kind || opened.current.has(k)).map((k) => (
          <View key={k} style={{ flex: 1, display: k === kind ? "flex" : "none" }}>
            {k === "task" ? <TaskForm key={"t" + (restore?.id ?? "")} {...props} /> : k === "event" ? <EventForm key={"e" + (restore?.id ?? "")} {...props} /> : k === "post" ? <PostForm key={"x" + (restore?.id ?? "")} {...props} /> : k === "plan" ? <PlanTab {...props} /> : k === "list" ? <PostForm key="list" {...props} /> : <PinForm key={"p" + (restore?.id ?? "")} {...props} />}
          </View>
        ))}
        </View>
      </Animated.View>
      <Sheet open={asking} onClose={() => setAsking(false)} title="leave this post?">
        <View style={{ gap: 8 }}>
          <Button icon="folder" label="save as a draft" onPress={keep} />
          <Button kind="soft" label="keep editing" onPress={() => setAsking(false)} />
          <Button kind="danger" label="delete it" onPress={() => { setAsking(false); out(); }} />
        </View>
      </Sheet>
    </View>
  );
  return over ? <Modal visible transparent animationType="none" onRequestClose={leave}>{sheet}</Modal> : sheet;
}
