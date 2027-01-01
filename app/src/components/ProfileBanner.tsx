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
  matcha: require("../../assets/banners/matcha.jpg") as number,
  vinyl: require("../../assets/banners/vinyl.jpg") as number,
  film: require("../../assets/banners/film.jpg") as number,
  gingham: require("../../assets/banners/gingham.jpg") as number,
  books: require("../../assets/banners/books.jpg") as number,
  plants: require("../../assets/banners/plants.jpg") as number,
  mushrooms: require("../../assets/banners/mushrooms.jpg") as number,
  disco: require("../../assets/banners/disco.jpg") as number,
  moon: require("../../assets/banners/moon.jpg") as number,
  planets: require("../../assets/banners/planets.jpg") as number,
  mountains: require("../../assets/banners/mountains.jpg") as number,
  waves: require("../../assets/banners/waves.jpg") as number,
  concert: require("../../assets/banners/concert.jpg") as number,
  study: require("../../assets/banners/study.jpg") as number,
  butterflies: require("../../assets/banners/butterflies.jpg") as number,
  bows: require("../../assets/banners/bows.jpg") as number,
  lava: require("../../assets/banners/lava.jpg") as number,
  rainy: require("../../assets/banners/rainy.jpg") as number,
  gaming: require("../../assets/banners/gaming.jpg") as number,
  pizza: require("../../assets/banners/pizza.jpg") as number,
  hoops: require("../../assets/banners/hoops.jpg") as number,
  fall: require("../../assets/banners/fall.jpg") as number,
};
/** Old pattern banners people may still have picked, pointed at the duck scene closest to them. */
const RETIRED: Record<string, keyof typeof BANNER_ART> = { checker: "gingham", cherries: "bows", smiley: "concert", daisies: "butterflies", sunset: "waves", cow: "gingham", sparkles: "disco" };
const ALL = { ...GOOSE_SCENES, ...BANNER_ART };
export type SceneKey = keyof typeof ALL;
/** Every banner you can pick, in the order the picker shows them: the original duck scenes, then the newer ones. */
export const BANNER_SCENES: [SceneKey, string][] = [["snow", "snow"], ["beach", "beach"], ["city", "city"], ["parachute", "parachute"], ["fireworks", "fireworks"],
  ["matcha", "matcha café"],
  ["books", "bookworm"],
  ["study", "late-night grind"],
  ["vinyl", "record collector"],
  ["film", "film photographer"],
  ["gingham", "picnic day"],
  ["plants", "plant parent"],
  ["mushrooms", "fairycore"],
  ["butterflies", "cottagecore"],
  ["bows", "coquette"],
  ["lava", "dorm vibes"],
  ["rainy", "rainy day"],
  ["moon", "stargazer"],
  ["disco", "life of the party"],
  ["concert", "concert girlie"],
  ["gaming", "gamer"],
  ["pizza", "movie night"],
  ["hoops", "hooper"],
  ["mountains", "outdoorsy"],
  ["waves", "beach person"],
  ["planets", "space cadet"],
  ["fall", "pumpkin spice"],
];
export const sceneOf = (path?: string | null): SceneKey | null => { const m = path?.match(/^scene:([a-z]+)$/)?.[1]; const k = m && (RETIRED[m] ?? m); return k && k in ALL ? (k as SceneKey) : null; };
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
  // a wide, short banner keeps the top of the picture (the faces, the sky) and lets the bottom go, where the page covers it anyway.
  // the drawn scenes have empty sky up there, so they sit a little lower
  if (src) return <Image source={src} style={[FILL, style as object]} contentFit="cover" contentPosition={sceneOf(path) ? { top: "32%", left: "50%" } : "top"} />;
  return (
    <View style={[FILL, { backgroundColor: pastelFor(colorKey(name), c), overflow: "hidden" }, style]}>
      <View style={{ position: "absolute", width: 260, height: 260, borderRadius: 130, right: -60, top: -150, backgroundColor: "rgba(255,253,246,0.34)" }} />
      <View style={{ position: "absolute", width: 170, height: 170, borderRadius: 85, right: 90, bottom: -120, backgroundColor: "rgba(255,253,246,0.22)" }} />
      <View style={{ position: "absolute", width: 110, height: 110, borderRadius: 55, left: -40, top: -50, backgroundColor: "rgba(78,68,64,0.05)" }} />
    </View>
  );
}
