// "how was it?" after an event: thumbs up, a shrug, thumbs down. The one you tap fills in and grows a little,
// then the answer goes off. The host only ever sees totals.
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Icon, type IconName } from "./Icon";
import { Row, T } from "./ui";
import { useColors } from "@/lib/theme";

const CHOICES: [1 | 2 | 3, string, IconName, string?][] = [[3, "loved it", "thumb"], [2, "it was ok", "shrug"], [1, "not for me", "thumb", "down"]];

export function RateThumbs({ onRate, labels }: { onRate: (s: 1 | 2 | 3) => void; labels?: boolean }) {
  const c = useColors();
  const [on, setOn] = useState<0 | 1 | 2 | 3>(0);
  return (
    <Row gap={8}>
      {CHOICES.map(([s, label, icon, down]) => {
        const lit = on === s;
        return (
          <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} disabled={!!on} onPress={() => { setOn(s); setTimeout(() => onRate(s), 380); }}
            style={({ pressed }) => ({ flex: 1, height: labels ? 58 : 46, borderRadius: labels ? 16 : 23, borderWidth: 1.5, borderColor: lit ? c.ink : c.line, backgroundColor: lit ? c.ink : pressed ? c.press : "transparent", alignItems: "center", justifyContent: "center", gap: 3, opacity: on && !lit ? 0.45 : 1, transform: [{ scale: pressed ? 0.95 : lit ? 1.04 : 1 }] })}>
            <View style={down ? { transform: [{ rotate: "180deg" }, { scaleX: -1 }] } : undefined}><Icon name={icon} size={19} color={lit ? c.bg : c.ink} /></View>
            {labels ? <T size={11.5} weight="bold" color={lit ? c.bg : c.muted2}>{label}</T> : null}
          </Pressable>
        );
      })}
    </Row>
  );
}
