// An event's picture full screen: the whole flyer or photo, never cropped, on black. Pinch to zoom on a phone; tap or
// the x to close. Opened from anywhere with openPhoto(uri).
import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { Modal, Platform, Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon } from "@/components/Icon";

let show: ((uri: string | null) => void) | null = null;
export const openPhoto = (uri: string) => show?.(uri);

export function PhotoViewer() {
  const [uri, setUri] = useState<string | null>(null);
  const { width: W, height: H } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  useEffect(() => { show = setUri; return () => { show = null; }; }, []);
  if (!uri) return null;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => setUri(null)}>
      <View style={{ flex: 1, backgroundColor: "rgba(12,9,7,0.96)" }}>
        <ScrollView maximumZoomScale={4} minimumZoomScale={1} centerContent bouncesZoom showsHorizontalScrollIndicator={false} showsVerticalScrollIndicator={false}
          contentContainerStyle={{ width: W, height: H, alignItems: "center", justifyContent: "center" }}>
          <Pressable accessibilityLabel="Close" onPress={() => setUri(null)} style={{ width: W, height: H }}>
            <Image source={{ uri }} style={{ width: W, height: H }} contentFit="contain" />
          </Pressable>
        </ScrollView>
        <Pressable accessibilityLabel="Close" onPress={() => setUri(null)} hitSlop={10}
          style={{ position: "absolute", right: 14, top: Math.max(insets.top, 12) + 6, width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(255,253,246,0.18)", alignItems: "center", justifyContent: "center", ...(Platform.OS === "web" ? ({ backdropFilter: "blur(12px)" } as object) : null) }}>
          <Icon name="close" size={16} color="#FFFDF6" stroke={2.6} />
        </Pressable>
      </View>
    </Modal>
  );
}
