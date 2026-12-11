import type React from "react";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { Platform, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon } from "./Icon";
import { T } from "./ui";
import { useColors } from "@/lib/theme";

/** The see-through cream of the round buttons over a photo (back, and any button a page puts at the top right). */
export const GLASS = "rgba(255,253,246,0.9)";

/** One of the real photos that ship with the app (public/demo), as an address that works on the web and on a phone. */
export const demoPhoto = (path: string) => (Platform.OS === "web" ? "/demo/" : "https://rallyu.app/demo/") + path;

/** A photo across the top of a page, edge to edge and up under the status bar, with back, the page's title and one
 *  line under it. For pages that would otherwise open on a plain title. */
export function PhotoHero({ photo, title, sub, right, height = 140 }: { photo: string; title: string; sub?: string; right?: React.ReactNode; height?: number }) {
  const insets = useSafeAreaInsets();
  const c = useColors();
  const fill = { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 } as const;
  return (
    <View style={{ height: insets.top + height, overflow: "hidden", backgroundColor: c.soft }}>
      <Image source={{ uri: photo.startsWith("http") || photo.startsWith("/") ? photo : demoPhoto(photo) }} style={fill} contentFit="cover" transition={200} />
      <LinearGradient pointerEvents="none" colors={["rgba(30,20,15,0.3)", "rgba(30,20,15,0.05)", "rgba(30,20,15,0.7)"]} locations={[0, 0.35, 1]} style={fill} />
      <View style={{ flex: 1, paddingTop: insets.top + 6, paddingHorizontal: 14, paddingBottom: 14, justifyContent: "space-between" }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Pressable accessibilityLabel="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} style={({ pressed }) => ({ width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: GLASS, opacity: pressed ? 0.8 : 1 })}>
            <Icon name="back" size={16} color={c.ink} />
          </Pressable>
          <View style={{ flex: 1 }} />
          {right}
        </View>
        <View style={{ gap: 2 }}>
          <T size={28} weight="display" color="#FFFDF6" asis style={{ textShadowColor: "rgba(20,14,10,0.35)", textShadowRadius: 8 }}>{title}</T>
          {sub ? <T size={13.5} weight="semi" color="rgba(255,253,246,0.92)" asis>{sub}</T> : null}
        </View>
      </View>
    </View>
  );
}
