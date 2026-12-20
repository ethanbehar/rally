import { fx } from "@/lib/theme";
// The small coloured tiles with an icon (a hosted event with no photo, the move-out swap button): the app's own
// pastels, running from the light shade into a deeper one corner to corner, with the icon in that colour's ink.
import { LinearGradient } from "expo-linear-gradient";
import { View } from "react-native";
import { Icon, type IconName } from "@/components/Icon";

export type Hue = "pink" | "blue" | "butter" | "tan";
// light → deeper, and the ink the icon is drawn in (all from the palette: no green, the soft faded blue)
export const HUES: Record<Hue, { grad: [string, string]; ink: string }> = {
  pink: { grad: [fx.pink, "#EDB3BC"], ink: fx.oxblood },
  blue: { grad: ["#DCE8EC", "#AFC7D0"], ink: fx.denim },
  butter: { grad: ["#F8E7C9", "#EDCB98"], ink: "#7E5210" },
  tan: { grad: ["#F0E0D0", "#D9BC9E"], ink: "#80522F" },
};
const ORDER: Hue[] = ["blue", "pink", "butter", "tan"];
/** The same hue every time for the same thing (an event's id). */
export const hueFor = (seed: string): Hue => { let h = 0; for (let k = 0; k < seed.length; k++) h = (h * 31 + seed.charCodeAt(k)) >>> 0; return ORDER[h % ORDER.length]; };

export function GradTile({ hue, size, radius, icon, iconSize, iconColor }: { hue: Hue; size: number; radius: number; icon: IconName; iconSize?: number; /** defaults to the hue's own deep ink (Ethan, Dec 9: not the background colour) */ iconColor?: string }) {
  const h = HUES[hue];
  return (
    <View style={{ width: size, height: size, borderRadius: radius, overflow: "hidden" }}>
      <LinearGradient colors={h.grad} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <Icon name={icon} size={iconSize ?? Math.round(size * 0.46)} color={iconColor ?? h.ink} />
      </LinearGradient>
    </View>
  );
}
