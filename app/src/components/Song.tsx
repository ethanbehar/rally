// A song, playing in place through the service's own player. Falls back to a tap-to-open row for links its player
// can't show (spotify's short links).
import { useState } from "react";
import { polished } from "@/lib/frost";
import { Linking, Pressable, View } from "react-native";
import { Icon } from "./Icon";
import { Player } from "./Player";
import { T } from "./ui";
import { musicFor } from "@/lib/music";
import { rad, useColors } from "@/lib/theme";

export function Song({ url }: { url: string }) {
  const c = useColors();
  const [w, setW] = useState(0);
  const m = musicFor(url);
  if (!m) return (
    <Pressable accessibilityRole="link" onPress={() => Linking.openURL(url).catch(() => {})} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 8, height: 44, paddingHorizontal: 12, borderRadius: rad.md, ...(pressed ? { backgroundColor: c.press } : polished(c)) })}>
      <Icon name="external" size={15} color={c.ink} /><T size={13.5} weight="bold" style={{ flex: 1 }} lines={1}>open the song</T>
    </Pressable>
  );
  const h = m.height || Math.round((w * 9) / 16);
  return (
    <View onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))} style={{ borderRadius: rad.md, overflow: "hidden", backgroundColor: c.soft, minHeight: m.height || 120 }}>
      {w ? <Player src={m.src} width={w} height={h} /> : null}
    </View>
  );
}
