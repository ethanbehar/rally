// The bell opens this page (sliding in from the right, as it always has): what needs you, what you have out, then
// everything else, on the page's soft wash with today's drop at the top.
import { router } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { Pressable, View } from "react-native";
import { Logo, Screen, T } from "@/components/ui";
import { YouPanel } from "@/components/YouPanel";
import { useColors, rad } from "@/lib/theme";

export default function Notifications() {
  const c = useColors();
  return (
    <Screen title="notifications">
      {/* the soft wash behind the page, and today's drop at the top, as in the prototype */}
      <LinearGradient pointerEvents="none" colors={["rgba(245,184,189,0.34)", "rgba(250,246,238,0)", "rgba(185,240,249,0.22)", "rgba(250,246,238,0)"]} locations={[0, 0.3, 0.55, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: "absolute", top: -70, left: -16, right: -16, height: 760 }} />
      <Pressable onPress={() => router.push("/drop")} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: rad.lg, backgroundColor: pressed ? c.glassBarPress : c.glassBar, borderWidth: 1, borderColor: c.glassLine })}>
        <View style={{ width: 46, height: 46, borderRadius: 23, borderWidth: 2, borderColor: c.pink, alignItems: "center", justifyContent: "center", backgroundColor: c.card }}><Logo height={30} /></View>
        <View style={{ flex: 1 }}>
          <T size={15} weight="bold">today's drop</T>
          <T size={12.5} color={c.muted2} lines={1}>one question for your campus · answer to see your friends'</T>
        </View>
        <T size={12} weight="bold" color={c.muted2}>new</T>
      </Pressable>
      <YouPanel go={(to) => router.push(to as never)} />
    </Screen>
  );
}
