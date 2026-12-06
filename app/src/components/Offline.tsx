// A small note at the top when the phone has no connection: what's on screen is what was saved last time.
import { useEffect, useState } from "react";
import { Platform, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { T } from "@/components/ui";

import { rad, fx } from "@/lib/theme";
export function Offline() {
  const insets = useSafeAreaInsets();
  const [off, setOff] = useState(false);
  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return;
    const set = () => setOff(navigator.onLine === false);
    set();
    window.addEventListener("online", set); window.addEventListener("offline", set);
    return () => { window.removeEventListener("online", set); window.removeEventListener("offline", set); };
  }, []);
  if (!off) return null;
  return (
    <View pointerEvents="none" accessibilityLiveRegion="polite" style={{ position: "absolute", top: Math.max(insets.top, 8) + 2, left: 0, right: 0, alignItems: "center", zIndex: 50 }}>
      <View style={{ height: 26, paddingHorizontal: 12, borderRadius: rad.sm, justifyContent: "center", backgroundColor: "rgba(40,30,26,0.88)" }}>
        <T size={12} weight="bold" color={fx.cream}>no connection · showing what you last saw</T>
      </View>
    </View>
  );
}
