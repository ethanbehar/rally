// A page that slides in from the right over the one it came from, like a chat: drag it right to put it away, and
// the page underneath shows as it goes. The header is the chat's: a back arrow, the page's own name, a faint line.
import { router } from "expo-router";
import { useEffect, type ReactNode } from "react";
import { Animated, Dimensions, Easing, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon } from "@/components/Icon";
import { Overlay } from "@/components/Overlay";
import { Row, T } from "@/components/ui";
import { useSideSwipe } from "@/components/gestures";
import { useColors } from "@/lib/theme";

export function SidePage({ title, sub, right, children, pad = true }: { title: string; sub?: string; right?: ReactNode; children: ReactNode; pad?: boolean }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const close = () => (router.canGoBack() ? router.back() : router.replace("/"));
  const side = useSideSwipe(null, close, false, undefined, true);
  useEffect(() => { side.x.setValue(Dimensions.get("window").width); Animated.timing(side.x, { toValue: 0, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Overlay onClose={close}>
      <Animated.View {...side.handlers} style={{ flex: 1, paddingTop: insets.top, backgroundColor: c.bg, shadowColor: "#28140a", shadowOpacity: 0.16, shadowRadius: 18, shadowOffset: { width: -6, height: 0 }, transform: [{ translateX: side.x }] }}>
        <Row gap={6} style={{ paddingLeft: 2, paddingRight: 8, height: 56, borderBottomWidth: 1, borderBottomColor: c.div }}>
          <Pressable accessibilityLabel="Back" hitSlop={6} onPress={close} style={({ pressed }) => ({ height: 44, paddingHorizontal: 8, flexDirection: "row", alignItems: "center", borderRadius: 12, backgroundColor: pressed ? c.press : "transparent" })}>
            <Icon name="back" size={21} color={c.ink} stroke={2.2} />
          </Pressable>
          <View style={{ flex: 1, minWidth: 0, paddingHorizontal: 4 }}>
            <T size={17} weight="black" lines={1}>{title}</T>
            {sub ? <T size={12} color={c.muted2} lines={1}>{sub}</T> : null}
          </View>
          {right}
        </Row>
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: pad ? 16 : 0, gap: 14, paddingBottom: 56 + insets.bottom }}>{children}</ScrollView>
      </Animated.View>
    </Overlay>
  );
}
