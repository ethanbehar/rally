import AsyncStorage from "@react-native-async-storage/async-storage";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, Modal, Pressable, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { UNLOCKS, UNLOCK_ORDER, useUnlocks } from "@/hooks/unlocks";
import type * as api from "@/lib/api";
import { POSES } from "@/lib/duck";
import { fonts, rad, useColors } from "@/lib/theme";
import { Icon } from "./Icon";
import { Button, Sheet, T } from "./ui";

/** Each unlock has its own colour from the palette: wheat for the drop (happening now), denim for people, honey for
 *  money, rose for the whole campus. `ink` is what sits on it. */
function useLook(k: api.UnlockKey) {
  const c = useColors();
  return ({
    drop: { bg: c.wheat, ink: "#3A2A1C", soft: "rgba(58,42,28,0.10)", bits: ["#FFF7E8", "#F6E7CC", "#F3E3EA"] },
    people: { bg: "#566A7C", ink: "#FBF6EE", soft: "rgba(251,246,238,0.14)", bits: ["#E3E9EF", "#E5B472", "#F3E3EA"] },
    tasks: { bg: "#E5B472", ink: "#3A2A1C", soft: "rgba(58,42,28,0.10)", bits: ["#FFF7E8", "#566A7C", "#F3E3EA"] },
    campus: { bg: "#C2737B", ink: "#FBF6EE", soft: "rgba(251,246,238,0.16)", bits: ["#F6E7CC", "#FBF6EE", "#566A7C"] },
  } as const)[k];
}

/** Paper bits falling behind the words: squares, circles and strips in the unlock's three colours. Drawn once from a
 *  fixed seed, so it looks the same each time and costs one animation loop. */
function Bits({ colors, w, h }: { colors: readonly string[]; w: number; h: number }) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => { const a = Animated.loop(Animated.timing(t, { toValue: 1, duration: 9000, easing: Easing.linear, useNativeDriver: true })); a.start(); return () => a.stop(); }, [t]);
  const bits = useMemo(() => Array.from({ length: 26 }, (_, i) => {
    const r = (n: number) => { const x = Math.sin((i + 1) * 99.7 * n) * 10000; return x - Math.floor(x); };
    return { x: r(1) * w, size: 7 + r(2) * 9, start: r(3), spin: r(4) > 0.5 ? 1 : -1, shape: i % 3, color: colors[i % colors.length], drift: (r(5) - 0.5) * 60 };
  }), [w, colors]);
  return (
    <View pointerEvents="none" style={{ position: "absolute", left: 0, top: 0, width: w, height: h, overflow: "hidden" }}>
      {bits.map((b, i) => {
        // each bit runs the same loop from its own starting point, so the screen is full from the first frame
        const p = Animated.modulo(Animated.add(t, b.start), 1);
        return (
          <Animated.View key={i} style={{ position: "absolute", left: b.x, top: -20, width: b.shape === 2 ? b.size * 0.45 : b.size, height: b.shape === 2 ? b.size * 1.6 : b.size, borderRadius: b.shape === 1 ? b.size : 2, backgroundColor: b.color, opacity: 0.9,
            transform: [{ translateY: p.interpolate({ inputRange: [0, 1], outputRange: [0, h + 40] }) }, { translateX: p.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, b.drift, 0] }) }, { rotate: p.interpolate({ inputRange: [0, 1], outputRange: ["0deg", `${b.spin * 540}deg`] }) }] }} />
        );
      })}
    </View>
  );
}

/** The full-screen moment itself: the school's name, the unlock's name dropping in big, what it turns on arriving one
 *  line at a time, the duck, and one button. Tap anywhere else to close. Used by the host below and by /unlocked. */
export function UnlockScreen({ k, school, goal, kind, onClose }: { k: api.UnlockKey; school?: string | null; goal?: number | null; kind?: string | null; onClose: (go?: string) => void }) {
  const u = UNLOCKS[k];
  const look = useLook(k);
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const a = useRef(new Animated.Value(0)).current;   // 0 → 1 over the whole entrance
  const bob = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(a, { toValue: 1, duration: 1500 + u.items.length * 160, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    const loop = Animated.loop(Animated.sequence([Animated.timing(bob, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true }), Animated.timing(bob, { toValue: 0, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: true })]));
    loop.start();
    return () => loop.stop();
  }, [a, bob, u.items.length]);
  const step = (from: number, to: number) => ({ opacity: a.interpolate({ inputRange: [from, to], outputRange: [0, 1], extrapolate: "clamp" }), transform: [{ translateY: a.interpolate({ inputRange: [from, to], outputRange: [18, 0], extrapolate: "clamp" }) }] });
  const n = u.items.length;
  return (
    <Pressable accessibilityLabel="Close" onPress={() => onClose()} style={{ flex: 1, backgroundColor: look.bg }}>
      <Bits colors={look.bits} w={width} h={height} />
      <View style={{ flex: 1, paddingTop: insets.top + 54, paddingBottom: insets.bottom + 22, paddingHorizontal: 26 }}>
        <Animated.View style={step(0, 0.18)}>
          <T size={15} weight="black" color={look.ink} style={{ opacity: 0.8 }} asis>{goal && kind !== "active" ? `${school ?? "your school"} just hit ${goal} people` : `${school ?? "your school"} just unlocked`}</T>
        </Animated.View>
        {/* the name lands big, a touch oversized, then settles */}
        <Animated.Text maxFontSizeMultiplier={1.1} style={{ marginTop: 6, fontFamily: fonts.displayBold, fontSize: u.title.length > 12 ? 50 : 64, lineHeight: u.title.length > 12 ? 52 : 66, letterSpacing: -1.5, color: look.ink,
          opacity: a.interpolate({ inputRange: [0.08, 0.3], outputRange: [0, 1], extrapolate: "clamp" }),
          transform: [{ scale: a.interpolate({ inputRange: [0.08, 0.3, 0.42], outputRange: [0.86, 1.04, 1], extrapolate: "clamp" }) }, { translateY: a.interpolate({ inputRange: [0.08, 0.3], outputRange: [26, 0], extrapolate: "clamp" }) }] }}>
          {u.title}
        </Animated.Text>
        <Animated.View style={[{ marginTop: 10 }, step(0.26, 0.42)]}><T size={17} weight="semi" color={look.ink} style={{ opacity: 0.85 }}>{u.line}</T></Animated.View>
        <View style={{ marginTop: 28, gap: 10 }}>
          {u.items.map((it, i) => (
            <Animated.View key={it.name} style={[{ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: rad.md, backgroundColor: look.soft }, step(0.4 + (i * 0.4) / n, 0.56 + (i * 0.4) / n)]}>
              <View style={{ width: 40, height: 40, borderRadius: rad.sm, backgroundColor: look.ink, alignItems: "center", justifyContent: "center" }}><Icon name={it.icon} size={19} color={look.bg} /></View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <T size={16} weight="black" color={look.ink} asis>{it.name}</T>
                <T size={13} color={look.ink} style={{ opacity: 0.8 }} asis>{it.sub}</T>
              </View>
            </Animated.View>
          ))}
        </View>
        <View style={{ flex: 1 }} />
        {/* the duck, as unbothered as ever, bobbing by the button */}
        <Animated.View pointerEvents="none" style={{ alignSelf: "flex-end", marginBottom: -14, marginRight: 4, opacity: a.interpolate({ inputRange: [0.7, 0.9], outputRange: [0, 1], extrapolate: "clamp" }), transform: [{ translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [0, -7] }) }, { rotate: bob.interpolate({ inputRange: [0, 1], outputRange: ["-3deg", "3deg"] }) }] }}>
          <Image source={POSES[u.pose]} style={{ width: 104, height: 104 }} contentFit="contain" />
        </Animated.View>
        <Animated.View style={step(0.8, 1)}>
          <Pressable accessibilityRole="button" onPress={() => onClose(u.go)} style={({ pressed }) => ({ height: 54, borderRadius: rad.md, backgroundColor: look.ink, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 8, opacity: pressed ? 0.85 : 1 })}>
            <T size={17} weight="black" color={look.bg}>{u.goLabel}</T><Icon name="arrow" size={15} color={look.bg} stroke={2.6} />
          </Pressable>
          <T size={12.5} weight="semi" color={look.ink} center style={{ opacity: 0.65, marginTop: 10 }}>tap anywhere to close</T>
        </Animated.View>
      </View>
    </Pressable>
  );
}

const seenKey = (school: string | null, k: string) => `rally.unlockSeen.${school ?? "x"}.${k}`;

/** Sits at the root of the tabs. When something unlocked at your school since you joined and you haven't seen it, it
 *  takes over the screen, once, oldest first. Something that unlocked more than two weeks ago is marked seen quietly:
 *  nobody gets an announcement for old news the first time they open this build. */
export function UnlockHost() {
  const u = useUnlocks();
  const [show, setShow] = useState<api.UnlockStep | null>(null);
  const d = u.data;
  useEffect(() => {
    if (!d || d.immune || show) return;
    let off = false;
    (async () => {
      for (const k of UNLOCK_ORDER) {
        const s = d.steps.find((x) => x.key === k);
        if (!s || !s.on || !s.at) continue;
        const key = seenKey(d.school_id, k);
        if (await AsyncStorage.getItem(key).catch(() => "1")) continue;
        const at = new Date(s.at).getTime();
        if ((d.joined_at && at < new Date(d.joined_at).getTime()) || Date.now() - at > 14 * 86400e3) { AsyncStorage.setItem(key, "1").catch(() => {}); continue; }
        if (!off) setShow(s);
        return;
      }
    })();
    return () => { off = true; };
  }, [d, show]);
  if (!show || !d) return null;
  const close = (go?: string) => { AsyncStorage.setItem(seenKey(d.school_id, show.key), "1").catch(() => {}); setShow(null); if (go) router.push(go as never); };
  return (
    <Modal visible animationType="fade" onRequestClose={() => close()} statusBarTranslucent>
      <UnlockScreen k={show.key} school={d.school} goal={show.goal} kind={show.kind} onClose={close} />
    </Modal>
  );
}

/** The path: every unlock in order, what's on and what's next. Opened from the quiet "next" line on the you tab. No
 *  head count and nothing to invite anyone with: only how big the school needs to be. */
export function UnlockPath({ open, onClose }: { open: boolean; onClose: () => void }) {
  const c = useColors();
  const u = useUnlocks();
  const steps = (u.data?.steps ?? []).filter((s) => UNLOCKS[s.key]);
  return (
    <Sheet open={open} onClose={onClose} title={`${u.data?.school ?? "your school"} on rally`} sub="more turns on as more of you join">
      <View>
        {steps.map((s, i) => {
          const x = UNLOCKS[s.key], on = u.on(s.key), isNext = u.next?.key === s.key;
          return (
            <View key={s.key} style={{ flexDirection: "row", gap: 12 }}>
              <View style={{ alignItems: "center", width: 26 }}>
                <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: on ? c.ink : isNext ? c.wheat : c.soft, alignItems: "center", justifyContent: "center" }}>
                  <Icon name={on ? "check" : "lock"} size={12} color={on ? c.bg : isNext ? "#3A2A1C" : c.muted2} stroke={2.6} />
                </View>
                {i < steps.length - 1 ? <View style={{ flex: 1, width: 2, backgroundColor: on ? c.ink : c.div, marginVertical: 3 }} /> : null}
              </View>
              <View style={{ flex: 1, paddingBottom: 18 }}>
                <T size={16} weight="black" color={on || isNext ? c.ink : c.muted2} asis>{x.title}</T>
                <T size={12.5} weight="bold" color={c.muted2} asis>{on ? "on" : s.kind === "active" ? `at ${s.goal} people here in a week` : `at ${s.goal} people`}</T>
                <T size={13.5} color={on || isNext ? c.ink : c.muted2} style={{ marginTop: 4 }} asis>{x.items.map((it) => it.name).join(" · ")}</T>
              </View>
            </View>
          );
        })}
      </View>
    </Sheet>
  );
}

/** The quiet line on the you tab: what's next, and nothing else. Hidden once everything is on. */
export function NextUnlockLine() {
  const c = useColors();
  const u = useUnlocks();
  const [open, setOpen] = useState(false);
  if (!u.next) return null;
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={`Next to unlock: ${UNLOCKS[u.next.key].title}`} onPress={() => setOpen(true)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 40, paddingHorizontal: 16, opacity: pressed ? 0.6 : 1 })}>
        <Icon name="lock" size={13} color={c.muted2} />
        <T size={13.5} color={c.muted2} asis style={{ flex: 1 }}>next: <T size={13.5} weight="bold" color={c.ink} asis>{UNLOCKS[u.next.key].title}</T></T>
        <Icon name="chevron" size={12} color={c.muted} />
      </Pressable>
      <UnlockPath open={open} onClose={() => setOpen(false)} />
    </>
  );
}

/** What a page shows when its feature isn't on here yet (someone followed a link to it). */
export function Locked({ k }: { k: api.UnlockKey }) {
  const c = useColors();
  const u = useUnlocks();
  const s = u.data?.steps.find((x) => x.key === k);
  const [open, setOpen] = useState(false);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, alignItems: "center", justifyContent: "center", padding: 28, gap: 10 }}>
      <Image source={POSES.shrug} style={{ width: 110, height: 110 }} contentFit="contain" />
      <T size={22} weight="display" center>{UNLOCKS[k].title} {k === "tasks" ? "aren't" : "isn't"} on yet</T>
      <T size={14.5} color={c.muted2} center asis>{s ? `it turns on when ${u.data?.school ?? "your school"} has ${s.goal} people${s.kind === "active" ? " here in a week" : ""}` : "it turns on as more people join"}</T>
      <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
        <Button kind="soft" label="what's coming" onPress={() => setOpen(true)} />
        <Button label="go back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} />
      </View>
      <UnlockPath open={open} onClose={() => setOpen(false)} />
    </View>
  );
}

/** Wrap anything that belongs to an unlock: it draws only once that unlock is on here. */
export function Unlocked({ k, children }: { k: api.UnlockKey; children: React.ReactNode }) {
  return useUnlocks().on(k) ? <>{children}</> : null;
}
