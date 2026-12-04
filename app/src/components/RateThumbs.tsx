// "how was it?" after an event: two thumbs (loved it), a thumb (good), a fist on its side (meh). No thumbs down:
// nobody taps it on a friend's event, and the sideways thumb says the same thing kindly. The one you tap fills in and grows a
// little, then the answer goes off. The host only ever sees totals.
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Icon } from "./Icon";
import { Row } from "./ui";
import { useColors } from "@/lib/theme";

// low to high, left to right, like any scale: the best answer sits under the right thumb
const CHOICES: [1 | 2 | 3, string][] = [[1, "meh"], [2, "good"], [3, "loved it"]];

/** Two thumbs, the front one knocking out the lines of the one behind it. */
function TwoThumbs({ color, bg }: { color: string; bg: string }) {
  return (
    <View style={{ width: 25, height: 20, transform: [{ scale: 0.92 }] }}>
      <View style={{ position: "absolute", left: 0, top: 0 }}><Icon name="thumb" size={17} color={color} stroke={2.1} /></View>
      <View style={{ position: "absolute", left: 7, top: 3 }}><Icon name="thumb" size={18} color={bg} stroke={4.2} solid /></View>
      <View style={{ position: "absolute", left: 7, top: 3 }}><Icon name="thumb" size={18} color={color} stroke={2.2} /></View>
    </View>
  );
}

export function RateThumbs({ onRate }: { onRate: (s: 1 | 2 | 3) => void }) {
  const c = useColors();
  const [on, setOn] = useState<0 | 1 | 2 | 3>(0);
  return (
    <Row gap={8}>
      {CHOICES.map(([s, label]) => {
        const lit = on === s;
        const ink = lit ? c.bg : c.ink;
        return (
          <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} disabled={!!on} onPress={() => { setOn(s); setTimeout(() => onRate(s), 380); }}
            style={({ pressed }) => ({ flex: 1, height: 36, borderRadius: 10, borderWidth: 1, borderColor: lit ? c.tanInk : c.line, backgroundColor: lit ? c.tanInk : pressed ? c.press : c.card, alignItems: "center", justifyContent: "center", opacity: on && !lit ? 0.45 : 1, transform: [{ scale: pressed ? 0.95 : lit ? 1.04 : 1 }] })}>
            {s === 3 ? <TwoThumbs color={ink} bg={lit ? c.tanInk : c.card} /> : <Icon name={s === 2 ? "thumb" : "fist"} size={19} color={ink} />}
          </Pressable>
        );
      })}
    </Row>
  );
}
