// A feed card you hid folds down into a slim "hidden" row in its place (with undo), and opens back up if you undo.
// The row stays until you next open the feed; then the card is simply gone.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { polished } from "@/lib/frost";
import { Animated, Easing, Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { T } from "@/components/ui";
import { rad, useColors } from "@/lib/theme";

const ROW = 46;

export function HideSwap({ hidden, onUndo, children }: { hidden: boolean; onUndo: () => void; children: ReactNode }) {
  const c = useColors();
  const a = useRef(new Animated.Value(hidden ? 1 : 0)).current;
  const [h, setH] = useState(0);
  const [moving, setMoving] = useState(false);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    setMoving(true);
    Animated.timing(a, { toValue: hidden ? 1 : 0, duration: 320, easing: Easing.inOut(Easing.cubic), useNativeDriver: false }).start(() => setMoving(false));
  }, [hidden]);
  // the card's own height only while folding or folded; otherwise it sizes itself (pictures load, text wraps)
  const fixed = (hidden || moving) && h > 0;
  return (
    // it only clips while folding or folded: clipping all the time cut every card's shadow off square at its corners (Dec 11)
    <Animated.View style={{ height: fixed ? a.interpolate({ inputRange: [0, 1], outputRange: [h, ROW] }) : undefined, overflow: fixed ? "hidden" : "visible" }}>
      <Animated.View pointerEvents={hidden ? "none" : "auto"} onLayout={(e) => { if (!hidden && !moving) setH(e.nativeEvent.layout.height); }}
        style={{ opacity: a.interpolate({ inputRange: [0, 0.55], outputRange: [1, 0], extrapolate: "clamp" }), transform: [{ scale: a.interpolate({ inputRange: [0, 1], outputRange: [1, 0.96] }) }] }}>
        {children}
      </Animated.View>
      {hidden || moving ? (
        <Animated.View pointerEvents={hidden ? "auto" : "none"} style={{ position: "absolute", left: 0, right: 0, top: 0, height: ROW, opacity: a.interpolate({ inputRange: [0.45, 1], outputRange: [0, 1], extrapolate: "clamp" }) }}>
          <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 10, paddingLeft: 14, paddingRight: 6, borderRadius: rad.md, borderWidth: 1, borderColor: c.div, borderStyle: "dashed" }}>
            <Icon name="eyeOff" size={15} color={c.muted2} />
            <T size={13} color={c.muted2} lines={1} style={{ flex: 1 }}>hidden · you'll see fewer like this</T>
            <Pressable accessibilityRole="button" accessibilityLabel="Undo, show it again" onPress={onUndo} hitSlop={6}
              style={({ pressed }) => ({ height: 32, paddingHorizontal: 12, borderRadius: rad.sm, justifyContent: "center", ...(pressed ? { backgroundColor: c.press } : polished(c)) })}>
              <T size={12.5} weight="bold">undo</T>
            </Pressable>
          </View>
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}
