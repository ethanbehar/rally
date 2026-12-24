// Open tasks as index cards (Dec 13): one task per card, the whole screen. The front is what it is and what it pays;
// tap it and it flips over to the back, ruled like an index card, with the details, who posted it and "claim it".
// Swipe sideways for the next one. It's the index-card way of looking at a to-do list: one thing at a time, instead of
// a long list to scan. Opened from home's "in paid tasks near you" strip.
import { Locked } from "@/components/Unlocks";
import { useUnlocks } from "@/hooks/unlocks";
import { Appear } from "@/components/ui";
import { router } from "expo-router";
import { useRef, useState } from "react";
import { Animated, Easing, Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon } from "@/components/Icon";
import { Avatar, Empty, Row, T } from "@/components/ui";
import { BUSY_LINE, useBusyOnTask, useFeed, useMe } from "@/hooks/data";
import { useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { polished, polishedInk, softGloss } from "@/lib/frost";
import { tap } from "@/lib/haptics";
import { taskPay } from "@/lib/taskFlow";
import { rad, useColors, fx } from "@/lib/theme";

const PAPER = "#FFFDF6", RULE = "rgba(86,106,124,0.18)", RED = "rgba(114,44,71,0.55)";

function Card({ t, w, h }: { t: api.Task & { poster?: { id: string; full_name: string; avatar_path: string | null } }; w: number; h: number }) {
  const c = useColors();
  const flip = useRef(new Animated.Value(0)).current;
  const [back, setBack] = useState(false);
  // a flip: the card narrows to its edge, the other side is put up, and it widens again
  const turn = () => {
    tap();
    Animated.timing(flip, { toValue: 1, duration: 140, easing: Easing.in(Easing.quad), useNativeDriver: false }).start(() => {
      setBack((b) => !b);
      Animated.timing(flip, { toValue: 0, duration: 160, easing: Easing.out(Easing.quad), useNativeDriver: false }).start();
    });
  };
  const when = t.due_at ? new Date(t.due_at).toLocaleString("en", { weekday: "short", hour: "numeric", minute: "2-digit" }).toLowerCase() : "whenever";
  const where = t.from_name && t.to_name ? `${t.from_name} → ${t.to_name}` : t.location_name ?? "on campus";
  const first = t.poster?.full_name?.split(" ")[0] ?? "someone";
  return (
    <View style={{ width: w, height: h, paddingHorizontal: 16, justifyContent: "center" }}>
      <Pressable accessibilityRole="button" accessibilityLabel={back ? "Flip to the front" : "Flip for the details"} onPress={turn} style={{ flex: 1 }}>
        <Animated.View style={{ flex: 1, borderRadius: rad.md, backgroundColor: PAPER, overflow: "hidden", ...softGloss(c), shadowColor: fx.ink, shadowOpacity: 0.14, shadowRadius: 14, shadowOffset: { width: 0, height: 6 },
          transform: [{ scaleX: flip.interpolate({ inputRange: [0, 1], outputRange: [1, 0.02] }) }] }}>
          {back ? (
            // the back: ruled lines, the red one at the top, the details written on them
            <View style={{ flex: 1, paddingHorizontal: 22, paddingTop: 22 }}>
              {Array.from({ length: 30 }, (_, i) => <View key={i} pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 70 + i * 30, height: 1, backgroundColor: i === 0 ? RED : RULE }} />)}
              <T size={13} weight="black" color={c.muted2} style={{ height: 40 }}>the details</T>
              <View style={{ gap: 0, marginTop: 13 }}>
                <T size={16.5} asis style={{ lineHeight: 30 }}>{t.details?.trim() || "no extra notes. the front says it all."}</T>
                {t.est_minutes ? <T size={16.5} asis style={{ lineHeight: 30 }}>takes about {t.est_minutes} min</T> : null}
                <T size={16.5} asis style={{ lineHeight: 30 }}>{where}</T>
              </View>
              <View style={{ flex: 1 }} />
              <Row gap={8} style={{ paddingBottom: 18 }}>
                <Avatar name={t.poster?.full_name ?? "?"} path={t.poster?.avatar_path} id={t.poster?.id} size={30} />
                <T size={14} weight="bold" asis style={{ flex: 1 }}>{first} posted this</T>
              </Row>
            </View>
          ) : (
            // the front: the red line across the top, what it pays, what it is, when and where
            <View style={{ flex: 1, padding: 22, gap: 10 }}>
              <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 70, height: 1.5, backgroundColor: RED }} />
              <T size={13} weight="black" color={c.muted2} style={{ height: 40 }}>{t.pay_cents === 0 ? "a favor" : "paid task"}</T>
              <View style={{ flex: 1, justifyContent: "center", gap: 14 }}>
                <T size={44} weight="display" color={c.denim}>{taskPay(t)}</T>
                <T size={28} weight="display" asis style={{ lineHeight: 34 }}>{t.title}</T>
                <View style={{ gap: 6 }}>
                  <Row gap={8}><Icon name="clock" size={15} color={c.muted2} /><T size={15} weight="semi" color={c.muted2} asis>{when}</T></Row>
                  <Row gap={8}><Icon name="pin" size={15} color={c.muted2} /><T size={15} weight="semi" color={c.muted2} asis lines={1}>{where}</T></Row>
                </View>
              </View>
              <T size={12.5} weight="bold" color={c.muted2} center>tap to flip</T>
            </View>
          )}
        </Animated.View>
      </Pressable>
    </View>
  );
}

function TaskCardsInner() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width: W, height: H } = useWindowDimensions();
  const feed = useFeed();
  const me = useMe();
  const busyOnTask = useBusyOnTask(), busyToast = useToast();
  const tasks = ((feed.data ?? []) as any[]).filter((i) => i.type === "task" && i.task.status === "open" && i.task.poster_id !== me.data?.id).map((i) => i.task);
  const [at, setAt] = useState(0);
  const cardH = Math.min(620, H - insets.top - insets.bottom - 170);
  const cur = tasks[at];
  const down = useRef(new Animated.Value(0)).current, pull = useRef({ x: 0, y: 0, on: false });
  return (
    <Appear from={12} style={{ flex: 1 }}>{/* every screen arrives with a little movement (Dec 20) */}
    {/* pull it down to leave (Dec 22): sideways swipes turn the cards, so there was no way out but the arrow */}
    <Animated.View onTouchStart={(e) => { const t = e.nativeEvent.touches[0]; pull.current = { x: t.pageX, y: t.pageY, on: false }; }}
      onTouchMove={(e) => { const t = e.nativeEvent.touches[0], dy = t.pageY - pull.current.y, dx = t.pageX - pull.current.x; if (!pull.current.on && dy > 14 && dy > Math.abs(dx) * 1.6) pull.current.on = true; if (pull.current.on) down.setValue(Math.max(0, dy)); }}
      onTouchEnd={(e) => { if (!pull.current.on) return; pull.current.on = false; const dy = e.nativeEvent.changedTouches[0].pageY - pull.current.y;
        if (dy > 120) Animated.timing(down, { toValue: 900, duration: 200, easing: Easing.in(Easing.cubic), useNativeDriver: false }).start(() => (router.canGoBack() ? router.back() : router.replace("/")));
        else Animated.spring(down, { toValue: 0, useNativeDriver: false, speed: 18, bounciness: 4 }).start(); }}
      style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 6, paddingBottom: insets.bottom + 12, transform: [{ translateY: down }], borderTopLeftRadius: 24, borderTopRightRadius: 24 }}>
      <Row gap={8} style={{ paddingHorizontal: 10, height: 44 }}>
        <Pressable accessibilityLabel="Back" hitSlop={8} onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} style={{ width: 34, height: 34, alignItems: "center", justifyContent: "center" }}><Icon name="back" size={18} color={c.ink} /></Pressable>
        <T size={20} weight="display" style={{ flex: 1 }}>open tasks</T>
        {tasks.length ? <T size={13} weight="bold" color={c.muted2}>{at + 1} of {tasks.length}</T> : null}
        {/* the one other task view, named plainly: what you've posted and done */}
        <Pressable accessibilityRole="link" hitSlop={8} onPress={() => router.push("/history" as never)} style={{ paddingHorizontal: 8, height: 34, justifyContent: "center" }}><T size={13} weight="bold" color={c.roseInk}>yours</T></Pressable>
      </Row>
      {!tasks.length ? <Empty title="no open tasks right now" sub="new ones show up here as people post them" /> : (
        <>
          <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginTop: 10 }}
            onMomentumScrollEnd={(e) => setAt(Math.round(e.nativeEvent.contentOffset.x / W))}
            onScroll={(e) => { const i = Math.round(e.nativeEvent.contentOffset.x / W); if (i !== at) setAt(i); }} scrollEventThrottle={32}>
            {tasks.map((t) => <Card key={t.id} t={t} w={W} h={cardH} />)}
          </ScrollView>
          <Row gap={10} style={{ paddingHorizontal: 16, marginTop: 16 }}>
            <Pressable accessibilityRole="button" onPress={() => cur && router.push(`/task/${cur.id}?ask=1` as never)} style={({ pressed }) => ({ flex: 1, height: 44, borderRadius: rad.md, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, ...polished(c), opacity: pressed ? 0.8 : 1 })}>
              <Icon name="chat" size={16} color={c.ink} /><T size={15} weight="bold">ask</T>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityState={{ disabled: busyOnTask }} onPress={() => (busyOnTask ? busyToast(BUSY_LINE) : cur && router.push(`/task/${cur.id}` as never))} style={({ pressed }) => ({ flex: 2, height: 44, borderRadius: rad.md, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, ...polishedInk(c), opacity: busyOnTask ? 0.4 : pressed ? 0.8 : 1 })}>
              <Icon name="hand" size={16} color={c.bg} /><T size={15} weight="bold" color={c.bg}>claim it</T>
            </Pressable>
          </Row>
          <T size={12.5} color={c.muted2} center style={{ marginTop: 10 }}>swipe for the next one</T>
        </>
      )}
    </Animated.View>
    </Appear>
  );
}

/** Not on at this school yet? Say so, instead of the page. */
export default function TaskCards() {
  const u = useUnlocks();
  if (true && u.ready && !u.on("tasks")) return <Locked k="tasks" />;
  return <TaskCardsInner />;
}
