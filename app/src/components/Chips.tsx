// A row of choices that slides sideways on a phone and wraps onto more lines on a computer, where nothing slides.
import { ScrollView, View } from "react-native";
import { PickWord } from "@/components/ui";
import { useWide } from "@/lib/wide";

export function Chips<K extends string>({ options, value, onChange }: { options: readonly (readonly [K, string])[]; value: K; onChange: (k: K) => void }) {
  const wide = useWide();
  const row = options.map(([k, l]) => <PickWord key={k} label={l} on={value === k} onPress={() => onChange(k)} />);
  if (wide) return <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 2 }}>{row}</View>;
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 2 }}>{row}</ScrollView>;
}
