// A row of choices that slides sideways on a phone and wraps onto more lines on a computer, where nothing slides.
import { Pressable, ScrollView, View } from "react-native";
import { T } from "@/components/ui";
import { rad, useColors } from "@/lib/theme";
import { useWide } from "@/lib/wide";

export function Chips<K extends string>({ options, value, onChange }: { options: readonly (readonly [K, string])[]; value: K; onChange: (k: K) => void }) {
  const c = useColors();
  const wide = useWide();
  const row = options.map(([k, l]) => (
    <Pressable key={k} accessibilityRole="radio" accessibilityState={{ checked: value === k }} onPress={() => onChange(k)} style={{ height: 34, paddingHorizontal: 12, borderRadius: rad.sm, justifyContent: "center", backgroundColor: value === k ? c.ink : c.soft }}>
      <T size={13.5} weight="bold" color={value === k ? c.bg : c.ink} asis>{l}</T>
    </Pressable>
  ));
  if (wide) return <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{row}</View>;
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 6 }}>{row}</ScrollView>;
}
