// The task form's own controls: the "how long" wheel and the "you pay" amount you can type, step, or pull.
import { Pressable, TextInput, View } from "react-native";
import { T } from "@/components/ui";
import { useColors } from "@/lib/theme";


/** − $15 +: step it, or tap the number and type one. */
export function PayAmount({ dollars, onDollars, min = 5, max = 500 }: { dollars: number; onDollars: (n: number) => void; min?: number; max?: number }) {
  const c = useColors();
  const txt = String(dollars);
  const step = (d: number) => onDollars(Math.max(min, Math.min(max, (dollars < min ? min : dollars) + d)));
  const b = { width: 32, height: 32, borderRadius: 16, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" } as const;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <Pressable accessibilityLabel="Pay less" onPress={() => step(dollars > 20 ? -5 : -1)} style={[b, { opacity: dollars <= min ? 0.35 : 1 }]}><T size={18} weight="semi">−</T></Pressable>
      <View style={{ flexDirection: "row", alignItems: "baseline", minWidth: 48, justifyContent: "center" }}>
        <T size={24} weight="display" color={c.money}>$</T>
        <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="Amount in dollars" value={txt} keyboardType="number-pad" selectTextOnFocus maxLength={3}
          onChangeText={(v) => { const n = Number(v.replace(/\D/g, "")); onDollars(Math.min(max, n || 0)); }}
          onBlur={() => { if (dollars < min) onDollars(min); }}
          style={{ width: Math.max(1, txt.length) * 15 + 4, fontSize: 24, fontFamily: "Outfit_700Bold", color: c.money, padding: 0 }} />
      </View>
      <Pressable accessibilityLabel="Pay more" onPress={() => step(dollars >= 20 ? 5 : 1)} style={[b, { opacity: dollars >= max ? 0.35 : 1 }]}><T size={18} weight="semi">+</T></Pressable>
    </View>
  );
}
