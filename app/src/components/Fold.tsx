// A list of things about you that each open where they are: what it is on the left, what it says now on the right, and its controls
// only while you're changing it. One open at a time, so a long form is a short list. What you've typed stays when it closes.
import { useEffect, useRef, type ReactNode } from "react";
import { Animated, Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { T } from "@/components/ui";
import { rad, useColors } from "@/lib/theme";

export function Folds({ children }: { children: ReactNode }) {
  const c = useColors();
  return <View style={{ borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, overflow: "hidden" }}>{children}</View>;
}
export function Fold({ id, title, now, none = "add", first, open, onOpen, children }: { id: string; title: string; /** what it says now */ now?: string | null; none?: string; first?: boolean; /** the one that's open */ open: string | null; onOpen: (id: string | null) => void; children: ReactNode }) {
  const c = useColors(), on = open === id, been = useRef(on), turn = useRef(new Animated.Value(on ? 1 : 0)).current; if (on) been.current = true;
  useEffect(() => { Animated.timing(turn, { toValue: on ? 1 : 0, duration: 170, useNativeDriver: false }).start(); }, [on, turn]);
  return (
    <View nativeID={id} style={{ borderTopWidth: first ? 0 : 1, borderTopColor: c.div }}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: on }} onPress={() => onOpen(on ? null : id)} style={(st) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48, paddingHorizontal: 14, backgroundColor: st.pressed || (!on && (st as { hovered?: boolean }).hovered) ? c.press : "transparent" })}>
        <T size={15} weight="bold">{title}</T>
        <T size={14} asis lines={1} color={now ? c.muted2 : c.muted} style={{ flex: 1, textAlign: "right", opacity: on ? 0 : 1 }}>{now || none}</T>
        <Animated.View style={{ transform: [{ rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "90deg"] }) }] }}><Icon name="chevron" size={12} color={c.muted} /></Animated.View>
      </Pressable>
      {been.current ? <View {...({ dataSet: on ? { rise: "1" } : {} } as object)} style={{ display: on ? "flex" : "none", paddingHorizontal: 14, paddingTop: 2, paddingBottom: 16, gap: 10 }}>{children}</View> : null}
    </View>);
}
