// A person's banner. Their own photo, one of the duck scenes they picked (saved as "scene:snow"), or, until they pick
// anything, a soft colour of its own from their name with a few quiet shapes, the way an org's default banner is.
import { Image } from "expo-image";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { GOOSE_SCENES } from "./ui";
import { publicUrl } from "@/lib/supabase";
import { colorKey, pastelFor, useColors } from "@/lib/theme";

/** Drawn banners to pick from (Dec 11), in the same doodle style as the duck scenes: patterns and little scenes
 *  students like (checkered, cherries, matcha, vinyl, mushrooms…). Drawn by tools/banners.py. */
const BANNER_ART = {
  checker: require("../../assets/banners/checker.jpg") as number,
  cherries: require("../../assets/banners/cherries.jpg") as number,
  smiley: require("../../assets/banners/smiley.jpg") as number,
  daisies: require("../../assets/banners/daisies.jpg") as number,
  sunset: require("../../assets/banners/sunset.jpg") as number,
  matcha: require("../../assets/banners/matcha.jpg") as number,
  vinyl: require("../../assets/banners/vinyl.jpg") as number,
  film: require("../../assets/banners/film.jpg") as number,
  sparkles: require("../../assets/banners/sparkles.jpg") as number,
  moon: require("../../assets/banners/moon.jpg") as number,
  butterflies: require("../../assets/banners/butterflies.jpg") as number,
  mushrooms: require("../../assets/banners/mushrooms.jpg") as number,
  waves: require("../../assets/banners/waves.jpg") as number,
  mountains: require("../../assets/banners/mountains.jpg") as number,
  lava: require("../../assets/banners/lava.jpg") as number,
  disco: require("../../assets/banners/disco.jpg") as number,
  cow: require("../../assets/banners/cow.jpg") as number,
  bows: require("../../assets/banners/bows.jpg") as number,
  gingham: require("../../assets/banners/gingham.jpg") as number,
  books: require("../../assets/banners/books.jpg") as number,
  plants: require("../../assets/banners/plants.jpg") as number,
  planets: require("../../assets/banners/planets.jpg") as number,
};
const ALL = { ...GOOSE_SCENES, ...BANNER_ART };
export type SceneKey = keyof typeof ALL;
/** Every banner you can pick, in the order the picker shows them: the duck scenes, then the drawn ones. */
export const BANNER_SCENES: [SceneKey, string][] = [["snow", "snow"], ["beach", "beach"], ["city", "city"], ["parachute", "parachute"], ["fireworks", "fireworks"],
  ["checker", "checkered"],
  ["cherries", "cherries"],
  ["smiley", "smileys"],
  ["daisies", "daisies"],
  ["sunset", "retro sunset"],
  ["matcha", "matcha & boba"],
  ["vinyl", "vinyl"],
  ["film", "film strip"],
  ["sparkles", "sparkles"],
  ["moon", "moon"],
  ["butterflies", "butterflies"],
  ["mushrooms", "mushrooms"],
  ["waves", "waves"],
  ["mountains", "mountains"],
  ["lava", "lava lamp"],
  ["disco", "disco"],
  ["cow", "cow print"],
  ["bows", "bows"],
  ["gingham", "picnic"],
  ["books", "bookshelf"],
  ["plants", "plants"],
  ["planets", "planets"]];
export const sceneOf = (path?: string | null): SceneKey | null => { const k = path?.match(/^scene:([a-z]+)$/)?.[1]; return k && k in ALL ? (k as SceneKey) : null; };
/** What a banner path shows: a scene, a photo, or nothing (the colour). */
export function bannerSource(path?: string | null): number | { uri: string } | null {
  const k = sceneOf(path);
  if (k) return ALL[k];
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
