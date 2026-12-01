import { Tabs, router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Platform, Pressable, View } from "react-native";
import { Image } from "expo-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, type IconName } from "@/components/Icon";
import { LiveTaskBar } from "@/components/LiveTaskBar";
import { Appear, Avatar, Bounce, Pop, T } from "@/components/ui";
import { useActiveTasks, useMe, useThreads } from "@/hooks/data";
import { ease, fonts, shadow, useColors } from "@/lib/theme";

const TABS: { name: string; label: string; icon: IconName }[] = [
  { name: "index", label: "home", icon: "home" },
  { name: "social", label: "social", icon: "social" },
  { name: "campus", label: "campus", icon: "compass" },
  { name: "you", label: "you", icon: "people" },
];

function Bar({ index, go, unread, me, bottom }: { index: number; go: (name: string) => void; unread: number; me?: { full_name: string; avatar_path: string | null } | null; bottom: number }) {
  const c = useColors();
  const [w, setW] = useState(0);
  const x = useRef(new Animated.Value(index)).current;
  // the white pill glides to the chosen tab on the prototype's curve
  useEffect(() => { Animated.timing(x, { toValue: index, duration: 340, easing: Easing.bezier(...ease.slide), useNativeDriver: Platform.OS !== "web" }).start(); }, [index, x]);
  const cell = w ? (w - 14) / TABS.length : 0;
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ position: "absolute", left: 14, right: 14, bottom, flexDirection: "row", padding: 6, borderRadius: 28, backgroundColor: c.glass, borderWidth: 1, borderColor: c.glassLine, ...shadow.bar, ...(Platform.OS === "web" ? ({ backdropFilter: "blur(18px) saturate(1.5)", WebkitBackdropFilter: "blur(18px) saturate(1.5)" } as object) : {}) }}>
      {cell ? <Animated.View style={{ position: "absolute", left: 6, top: 6, width: cell, height: 52, borderRadius: 22, backgroundColor: c.card, ...shadow.pill, transform: [{ translateX: x.interpolate({ inputRange: [0, TABS.length - 1], outputRange: [0, cell * (TABS.length - 1)] }) }] }} /> : null}
      {TABS.map((t, i) => {
        const on = index === i;
        return (
          <Pressable key={t.name} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => go(t.name)} style={({ pressed }) => ({ flex: 1, height: 52, borderRadius: 22, alignItems: "center", justifyContent: "center", gap: 3, opacity: pressed ? 0.8 : 1 })}>
            <View style={{ height: 22, justifyContent: "center" }}>
              {t.name === "you" && me ? <View style={{ borderRadius: 13, borderWidth: on ? 1.5 : 0, borderColor: c.roseInk, padding: on ? 1 : 0 }}><Avatar name={me.full_name} path={me.avatar_path} size={on ? 19 : 22} /></View> : <Icon name={t.icon} size={22} color={on ? c.roseInk : c.muted} />}
            </View>
            <T size={12} weight="bold" color={on ? c.roseInk : c.muted} style={{ fontFamily: fonts.displayBold, lineHeight: 14 }}>{t.label}</T>
            {t.name === "social" && unread ? <Pop style={{ position: "absolute", top: 3, right: "24%" }}><View style={{ minWidth: 17, height: 17, borderRadius: 9, backgroundColor: c.rose, borderWidth: 1.5, borderColor: c.card, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 }}><T size={10} weight="black" color="#fffdf6" style={{ lineHeight: 12 }}>{unread > 9 ? "9+" : unread}</T></View></Pop> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

// what the + offers (tap it again to go straight to a task, as in the prototype)
const QUICK: { label: string; icon: IconName; tint: "butter" | "soft" | "tan" | "pink"; to: string }[] = [
  { label: "drop a pin", icon: "pin", tint: "butter", to: "/compose?kind=pin" },
  { label: "post a task", icon: "plus", tint: "soft", to: "/compose?kind=task" },
  { label: "post an event", icon: "cal", tint: "tan", to: "/compose?kind=event" },
];

function PostButton({ bottom }: { bottom: number }) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const turn = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(turn, { toValue: open ? 1 : 0, duration: 500, easing: Easing.bezier(...ease.settle), useNativeDriver: Platform.OS !== "web" }).start();
    Animated.timing(fade, { toValue: open ? 1 : 0, duration: 200, useNativeDriver: Platform.OS !== "web" }).start();
  }, [open, turn, fade]);
  const pick = (to: string) => { setOpen(false); router.push(to as never); };
  return (
    <>
      <Animated.View pointerEvents={open ? "auto" : "none"} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: c.scrimSoft, opacity: fade }}>
        <Pressable accessibilityLabel="Close" onPress={() => setOpen(false)} style={{ flex: 1 }} />
      </Animated.View>
      {open ? (
        <View style={{ position: "absolute", right: 18, bottom: bottom + 70, alignItems: "flex-end", gap: 8 }}>
          {QUICK.map((q, i) => (
            <Pop key={q.label} delay={(QUICK.length - 1 - i) * 35}>
              <Bounce onPress={() => pick(q.to)} scale={0.96} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 46, paddingLeft: 10, paddingRight: 16, borderRadius: 999, backgroundColor: c.card, ...shadow.lift }}>
                <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: c[q.tint], alignItems: "center", justifyContent: "center" }}><Icon name={q.icon} size={15} color={c.ink} stroke={2.2} /></View>
                <T size={14} weight="bold">{q.label}</T>
              </Bounce>
            </Pop>
          ))}
          <Appear delay={150} from={6}><View style={{ marginTop: 2, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: c.glass }}><T size={11} weight="bold" color={c.muted2}>tap + again to post a task</T></View></Appear>
        </View>
      ) : null}
      <View style={{ position: "absolute", right: 18, bottom }}>
        <Animated.View pointerEvents="none" style={{ position: "absolute", left: -10, top: -20, zIndex: 0, opacity: fade.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }), transform: [{ rotate: "-12deg" }] }}>
          <Image source={require("../../assets/goose.png")} style={{ width: 35, height: 34 }} contentFit="contain" />
        </Animated.View>
        <Bounce label="Post something" scale={0.9} onPress={() => (open ? pick("/compose?kind=task") : setOpen(true))} onLongPress={() => pick("/compose?kind=task")} style={{ width: 58, height: 58, borderRadius: 29, backgroundColor: c.rose, alignItems: "center", justifyContent: "center", ...shadow.fab }}>
          <Animated.View style={{ transform: [{ rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "135deg"] }) }] }}><Icon name="plus" size={24} color="#fffdf6" stroke={2.8} /></Animated.View>
        </Bounce>
      </View>
    </>
  );
}

export default function TabsLayout() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const me = useMe();
  const threads = useThreads();
  const unread = (threads.data ?? []).filter((t) => t.unread).length;
  // the + rides above the live task bar when one is showing
  const active = useActiveTasks();
  const liveBar = !!me.data && (active.data ?? []).some((x) => x.status !== "open");
  return (
    <View style={{ flex: 1 }}>
      {me.data?.suspended_at ? (
        <View style={{ paddingTop: insets.top + 6, paddingBottom: 8, paddingHorizontal: 16, backgroundColor: c.pink }}>
          <T size={13} weight="black" color={c.pinkInk} center>your account is paused · you can look around but not post</T>
          <T size={12} color={c.pinkInk} center onPress={() => router.push("/support")}>contact support</T>
        </View>
      ) : null}
      <Tabs
        screenOptions={{ headerShown: false }}
        tabBar={({ state, navigation }) => <Bar index={state.index} go={(n) => navigation.navigate(n)} unread={unread} me={me.data} bottom={Math.max(insets.bottom, 18)} />}
      >
        {TABS.map((t) => <Tabs.Screen key={t.name} name={t.name} />)}
      </Tabs>
      <LiveTaskBar />
      <PostButton bottom={Math.max(insets.bottom, 18) + (liveBar ? 158 : 86)} />
    </View>
  );
}
