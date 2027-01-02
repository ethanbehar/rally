// The 3D campus on the campus page: a short loop of it, and one tap into the real thing (app/sim.tsx). The loop is a
// small silent video; the game itself never runs behind the page.
import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router } from "expo-router";
import { Platform, Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { T } from "@/components/ui";
import { LoopClip } from "@/components/Vibe";
import * as api from "@/lib/api";
import { fx, rad, useColors } from "@/lib/theme";

const FILL = { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 } as const;
const at = (f: string) => (Platform.OS === "web" ? `/sim/${f}` : `https://rallyu.app/sim/${f}`);
export const useCampusSim = () => useQuery({ queryKey: ["campusSim"], queryFn: api.campusSim, staleTime: 600_000 }).data ?? null;

export function SimLoop({ small }: { small?: boolean }) {
  return <View style={FILL}><Image source={{ uri: at("rpi.jpg") }} style={FILL} contentFit="cover" />{Platform.OS === "web" ? <View style={FILL}><LoopClip uri={at(small ? "rpi-small.mp4" : "rpi.mp4")} /></View> : null}</View>;
}
/** on the header picture of a computer */
export function SimButton() {
  const sim = useCampusSim(); if (!sim) return null;
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push("/sim" as never)} style={(st) => ({ flexDirection: "row", alignItems: "center", gap: 8, height: 40, paddingHorizontal: 15, borderRadius: rad.md, backgroundColor: st.pressed || (st as { hovered?: boolean }).hovered ? fx.creamWarm : "rgba(255,253,246,0.9)" })}>
      <Icon name="compass" size={16} color={fx.inkDark} /><T size={14.5} weight="bold" asis color={fx.inkDark}>explore campus in 3D</T>{sim.on ? null : <T size={12} weight="bold" color="#6E5A50">mods only</T>}
    </Pressable>);
}
/** on a phone the loop is the page's header, so this is just the way in */
export function SimCard({ tall }: { /** campus on a phone: the picture is the card */ tall?: boolean }) {
  const c = useColors(), sim = useCampusSim(); if (!sim) return null;
  if (tall) return (
    <Pressable accessibilityRole="button" accessibilityLabel="Explore campus in 3D" onPress={() => router.push("/sim" as never)} style={({ pressed }) => ({ height: 150, borderRadius: rad.lg, overflow: "hidden", justifyContent: "flex-end", padding: 16, opacity: pressed ? 0.9 : 1 })}>
      <Image source={{ uri: at("rpi.jpg") }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" />
      <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, ...({ backgroundImage: "linear-gradient(rgba(30,20,15,0.05), rgba(30,20,15,0.72))" } as object) }} />
      <T size={20} weight="bold" asis lines={1} color="#FFFDF6">explore campus in 3D</T><T size={13.5} color="#FFFDF6" asis lines={1}>{sim.on ? "walk, skate and swing" : "mods only for now"} · by u/guic3</T>
    </Pressable>);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Explore campus in 3D" onPress={() => router.push("/sim" as never)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 10, paddingRight: 14, borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: pressed ? c.press : c.card })}>
      <Image source={{ uri: at("rpi.jpg") }} style={{ width: 64, height: 48, borderRadius: rad.sm }} contentFit="cover" />
      <View style={{ flex: 1, minWidth: 0 }}><T size={15.5} weight="bold" asis lines={1}>explore campus in 3D</T><T size={12.5} color={c.muted2} asis lines={1}>{sim.on ? "walk, skate and swing" : "mods only for now"} · by u/guic3</T></View>
      <Icon name="chevron" size={13} color={c.muted2} />
    </Pressable>);
}
