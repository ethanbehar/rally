import { View } from "react-native";
import { useColors, useIsDark } from "@/lib/theme";
import { Icon } from "./Icon";
import { T } from "./ui";

/** The little drawn map from the prototype's cards: two roads, the river, a few buildings, and pins.
 *  It is a picture of "somewhere on campus", not a real map; where each pin sits comes from the place's name
 *  so the same place always lands in the same spot. */
export function MiniMap({ pins, height = 104, label }: { pins: { text: string; place?: string | null; tint?: "money" | "ink" }[]; height?: number; label?: string }) {
  const c = useColors();
  const dark = useIsDark();
  const bg = dark ? "#271f1a" : "#EFE7DA", road = c.warm;
  const spot = (name: string, n: number) => {
    let h = 7 + n * 31;
    for (let i = 0; i < name.length; i++) h = (h * 33 + name.charCodeAt(i)) % 9973;
    return { left: `${12 + (h % 56)}%` as const, top: 10 + ((h >> 3) % Math.max(10, height - 62)) };
  };
  return (
    <View style={{ height, borderRadius: 12, overflow: "hidden", backgroundColor: bg }}>
      <View style={{ position: "absolute", left: 0, right: 0, top: 34, height: 8, backgroundColor: road }} />
      <View style={{ position: "absolute", top: 0, bottom: 0, left: "54%", width: 8, backgroundColor: road }} />
      <View style={{ position: "absolute", top: 0, bottom: 0, left: "20%", width: 6, backgroundColor: road }} />
      <View style={{ position: "absolute", top: 0, bottom: 0, right: 0, width: 16, backgroundColor: c.blue }} />
      <View style={{ position: "absolute", left: "26%", top: 8, width: 64, height: 20, borderRadius: 7, backgroundColor: c.card }} />
      <View style={{ position: "absolute", left: "60%", top: 50, width: 60, height: 24, borderRadius: 8, backgroundColor: "#cfe8c4", opacity: dark ? 0.35 : 0.85 }} />
      <View style={{ position: "absolute", left: "4%", top: 52, width: 44, height: 22, borderRadius: 7, backgroundColor: c.card }} />
      {pins.map((p, i) => {
        const at = spot(p.place ?? p.text, i);
        return (
          <View key={i} style={{ position: "absolute", left: at.left, top: at.top, flexDirection: "row", alignItems: "center", gap: 4, paddingLeft: 5, paddingRight: 9, height: 24, borderRadius: 12, backgroundColor: p.tint === "ink" ? c.ink : c.card, shadowColor: "#4E4440", shadowOpacity: 0.2, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } }}>
            <Icon name="pin" size={12} color={p.tint === "ink" ? c.bg : c.money} stroke={2.6} />
            <T size={11.5} weight="bold" color={p.tint === "ink" ? c.bg : c.ink} asis lines={1}>{p.text}</T>
          </View>
        );
      })}
      {label ? <View style={{ position: "absolute", left: 8, bottom: 8, maxWidth: "80%", paddingHorizontal: 11, height: 26, borderRadius: 13, justifyContent: "center", backgroundColor: c.card, shadowColor: "#4E4440", shadowOpacity: 0.12, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } }}><T size={12} weight="bold" asis lines={1}>{label}</T></View> : null}
    </View>
  );
}
