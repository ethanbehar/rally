import { Tabs, router } from "expo-router";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, type IconName } from "@/components/Icon";
import { LiveTaskBar } from "@/components/LiveTaskBar";
import { Avatar, T } from "@/components/ui";
import { useMe, useThreads } from "@/hooks/data";
import { useColors } from "@/lib/theme";

const TABS: { name: string; label: string; icon: IconName }[] = [
  { name: "index", label: "home", icon: "home" },
  { name: "social", label: "social", icon: "social" },
  { name: "campus", label: "campus", icon: "compass" },
  { name: "you", label: "you", icon: "people" },
];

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
        tabBar={({ state, navigation }) => (
          <View style={{ position: "absolute", left: 14, right: 14, bottom: Math.max(insets.bottom, 10), flexDirection: "row", padding: 5, borderRadius: 26, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, shadowColor: "#28140a", shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: 6 } }}>
            {TABS.map((t, i) => {
              const on = state.index === i;
              return (
                <Pressable key={t.name} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => navigation.navigate(t.name)} style={{ flex: 1, height: 54, borderRadius: 21, alignItems: "center", justifyContent: "center", gap: 2, backgroundColor: on ? c.bg : "transparent" }}>
                  {t.name === "you" && me.data ? <Avatar name={me.data.full_name} path={me.data.avatar_path} size={24} /> : <Icon name={t.icon} size={21} color={on ? c.roseInk : c.muted} />}
                  <T size={11.5} weight="black" color={on ? c.roseInk : c.muted}>{t.label}</T>
                  {t.name === "social" && unread ? <View style={{ position: "absolute", top: 4, right: "28%", minWidth: 18, height: 18, borderRadius: 9, backgroundColor: "#E11D48", alignItems: "center", justifyContent: "center", paddingHorizontal: 4 }}><T size={10.5} weight="black" color="#fff">{unread}</T></View> : null}
                </Pressable>
              );
            })}
          </View>
        )}
      >
        {TABS.map((t) => <Tabs.Screen key={t.name} name={t.name} />)}
      </Tabs>
      <LiveTaskBar />
      <Pressable accessibilityLabel="Post something" onPress={() => router.push("/compose")}
        style={({ pressed }) => ({ position: "absolute", right: 18, bottom: 176, width: 58, height: 58, borderRadius: 29, backgroundColor: c.rose, alignItems: "center", justifyContent: "center", transform: [{ scale: pressed ? 0.94 : 1 }], shadowColor: "#28140a", shadowOpacity: 0.25, shadowRadius: 10, shadowOffset: { width: 0, height: 6 } })}>
        <Icon name="plus" size={26} color="#fffdf6" stroke={2.6} />
      </Pressable>
    </View>
  );
}
