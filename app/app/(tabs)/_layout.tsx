import { Tabs, router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Animated, Platform, Pressable, View, useColorScheme } from "react-native";
import { Image } from "expo-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, type IconName } from "@/components/Icon";
import { LiveTaskBar } from "@/components/LiveTaskBar";
import { Avatar, Bounce, T } from "@/components/ui";
import { useMe, useThreads } from "@/hooks/data";
import { useColors } from "@/lib/theme";

const TABS: { name: string; label: string; icon: IconName }[] = [
  { name: "index", label: "home", icon: "home" },
  { name: "social", label: "social", icon: "social" },
  { name: "campus", label: "campus", icon: "compass" },
  { name: "you", label: "you", icon: "people" },
];

function Bar({ index, go, unread, me, bottom }: { index: number; go: (name: string) => void; unread: number; me?: { full_name: string; avatar_path: string | null } | null; bottom: number }) {
  const c = useColors();
  const scheme = useColorScheme();
  const [w, setW] = useState(0);
  const x = useRef(new Animated.Value(index)).current;
  useEffect(() => { Animated.spring(x, { toValue: index, useNativeDriver: Platform.OS !== "web", speed: 18, bounciness: 7 }).start(); }, [index, x]);
  const cell = w ? (w - 10) / TABS.length : 0;
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ position: "absolute", left: 14, right: 14, bottom, flexDirection: "row", padding: 5, borderRadius: 26, backgroundColor: scheme === "dark" ? "rgba(48,39,31,0.78)" : "rgba(244,238,228,0.78)", borderWidth: 1, borderColor: "rgba(255,253,246,0.7)", shadowColor: "#28140a", shadowOpacity: 0.14, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, ...(Platform.OS === "web" ? ({ backdropFilter: "blur(18px) saturate(1.3)", WebkitBackdropFilter: "blur(18px) saturate(1.3)" } as object) : {}) }}>
      {cell ? <Animated.View style={{ position: "absolute", left: 5, top: 5, width: cell, height: 54, borderRadius: 21, backgroundColor: c.card, shadowColor: "#28140a", shadowOpacity: 0.1, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, transform: [{ translateX: x.interpolate({ inputRange: [0, TABS.length - 1], outputRange: [0, cell * (TABS.length - 1)] }) }] }} /> : null}
      {TABS.map((t, i) => {
        const on = index === i;
        return (
          <Pressable key={t.name} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => go(t.name)} style={{ flex: 1, height: 54, borderRadius: 21, alignItems: "center", justifyContent: "center", gap: 2 }}>
            {t.name === "you" && me ? <Avatar name={me.full_name} path={me.avatar_path} size={24} /> : <Icon name={t.icon} size={21} color={on ? c.roseInk : c.muted} />}
            <T size={11.5} weight="black" color={on ? c.roseInk : c.muted}>{t.label}</T>
            {t.name === "social" && unread ? <View style={{ position: "absolute", top: 4, right: "28%", minWidth: 18, height: 18, borderRadius: 9, backgroundColor: "#E11D48", alignItems: "center", justifyContent: "center", paddingHorizontal: 4 }}><T size={10.5} weight="black" color="#fff">{unread}</T></View> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

export default function TabsLayout() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const me = useMe();
  const threads = useThreads();
  const unread = (threads.data ?? []).filter((t) => t.unread).length;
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
        tabBar={({ state, navigation }) => <Bar index={state.index} go={(n) => navigation.navigate(n)} unread={unread} me={me.data} bottom={Math.max(insets.bottom, 10)} />}
      >
        {TABS.map((t) => <Tabs.Screen key={t.name} name={t.name} />)}
      </Tabs>
      <LiveTaskBar />
      <View style={{ position: "absolute", right: 18, bottom: 176 }}>
        <Image pointerEvents="none" source={require("../../assets/goose.png")} style={{ position: "absolute", left: -4, top: -30, width: 40, height: 39, zIndex: 0 }} contentFit="contain" />
        <Bounce label="Post something" scale={0.88} onPress={() => router.push("/compose")} style={{ width: 58, height: 58, borderRadius: 29, backgroundColor: c.rose, alignItems: "center", justifyContent: "center", shadowColor: "#28140a", shadowOpacity: 0.25, shadowRadius: 10, shadowOffset: { width: 0, height: 6 } }}>
          <Icon name="plus" size={26} color="#fffdf6" stroke={2.6} />
        </Bounce>
      </View>
    </View>
  );
}
