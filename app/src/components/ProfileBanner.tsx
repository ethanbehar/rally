// A person's banner. Their own photo, one of the duck scenes they picked (saved as "scene:snow"), or, until they pick
// anything, a soft colour of its own from their name with a few quiet shapes, the way an org's default banner is.
import { Image } from "expo-image";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { GOOSE_SCENES } from "./ui";
import { publicUrl } from "@/lib/supabase";
import { colorKey, pastelFor, useColors } from "@/lib/theme";

export type SceneKey = keyof typeof GOOSE_SCENES;
/** The duck scenes you can pick for a banner, in the order the picker shows them. */
export const BANNER_SCENES: [SceneKey, string][] = [["snow", "snow"], ["beach", "beach"], ["city", "city"], ["parachute", "parachute"], ["fireworks", "fireworks"]];
export const sceneOf = (path?: string | null): SceneKey | null => { const k = path?.match(/^scene:([a-z]+)$/)?.[1]; return k && k in GOOSE_SCENES ? (k as SceneKey) : null; };
/** What a banner path shows: a scene, a photo, or nothing (the colour). */
export function bannerSource(path?: string | null): number | { uri: string } | null {
  const k = sceneOf(path);
  if (k) return GOOSE_SCENES[k];
  const u = path ? publicUrl("media", path) : null;
  return u ? { uri: u } : null;
}

const FILL = { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 } as const;
export function ProfileBanner({ path, name, style }: { path?: string | null; name?: string | null; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  const src = bannerSource(path);
  if (src) return <Image source={src} style={[FILL, style as object]} contentFit="cover" />;
  return (
    <View style={[FILL, { backgroundColor: pastelFor(colorKey(name), c), overflow: "hidden" }, style]}>
      <View style={{ position: "absolute", width: 260, height: 260, borderRadius: 130, right: -60, top: -150, backgroundColor: "rgba(255,253,246,0.34)" }} />
      <View style={{ position: "absolute", width: 170, height: 170, borderRadius: 85, right: 90, bottom: -120, backgroundColor: "rgba(255,253,246,0.22)" }} />
      <View style={{ position: "absolute", width: 110, height: 110, borderRadius: 55, left: -40, top: -50, backgroundColor: "rgba(78,68,64,0.05)" }} />
    </View>
  );
}
