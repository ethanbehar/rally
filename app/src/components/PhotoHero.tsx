import type React from "react";
import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon } from "./Icon";
import { T } from "./ui";
import { useGutter, useWide } from "@/lib/wide";
import { useColors } from "@/lib/theme";

/** The see-through cream of the round buttons over a photo (back, and any button a page puts at the top right). */
export const GLASS = "rgba(255,253,246,0.9)";

/** The top of a page: back, the page's title, one line under it, and an optional button on the right. (Dec 11: this
 *  used to put a stock photo behind the title; Ethan didn't like it, so it's plain now. `photo` is ignored.) */
export function PhotoHero({ title, sub, right }: { photo?: string; title: string; sub?: string; right?: React.ReactNode; height?: number }) {
  const insets = useSafeAreaInsets();
  const c = useColors();
  // a computer: the title sits at the far left like every other page's, not at the edge of the column
  const wide = useWide(), side = useGutter();
  return (
    <View style={{ paddingTop: insets.top + (wide ? 12 : 6), paddingHorizontal: wide ? 18 : 8, marginHorizontal: wide ? -side : 0, paddingBottom: wide ? 12 : 6, gap: 2 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Pressable accessibilityLabel="Back" hitSlop={8} onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} style={({ pressed }) => ({ width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.8 : 1 })}>
          <Icon name="back" size={18} color={c.ink} />
        </Pressable>
        <T size={22} weight="display" asis lines={1} style={{ flex: 1 }}>{title}</T>
        {right}
      </View>
      {sub ? <T size={13.5} color={c.muted2} asis style={{ paddingLeft: 42 }}>{sub}</T> : null}
    </View>
  );
}
