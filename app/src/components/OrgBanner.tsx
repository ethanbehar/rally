// An org's banner. Until the org picks its own, it's made for it: from the logo if there is one (blown up, softly
// blurred), and otherwise its default picture's colour as a gradient, the same one its event cards get. Taking a banner off just goes back to this.
import { Image } from "expo-image";
import { View } from "react-native";
import { publicUrl } from "@/lib/supabase";
import { LinearGradient } from "expo-linear-gradient";
import { colorKey, fx, inkOn, pastelFor, useColors } from "@/lib/theme";

const FILL = { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 } as const;
/** a warm beige laid over generated backgrounds (blurred logos, colour washes), so they read beige, not grey */
const WARM = "#B58D68";

export function OrgBanner({ org, banner }: { org?: { id?: string | null; name?: string | null; logo_path?: string | null; color?: string | null } | null; banner?: string | null }) {
  const c = useColors();
  if (banner) return <Image source={{ uri: publicUrl("media", banner)! }} style={FILL} contentFit="cover" />;
  const logo = org?.logo_path ? publicUrl("avatars", org.logo_path) : null;
  if (logo) return (
    <View style={[FILL, { backgroundColor: org?.color ?? c.soft, overflow: "hidden" }]}>
      <Image source={{ uri: logo }} style={[FILL, { transform: [{ scale: 1.5 }] }]} contentFit="cover" blurRadius={22} />
      <View style={[FILL, { backgroundColor: WARM, opacity: 0.34 }]} />
    </View>
  );
  // no logo either: the colour its default picture has, washed from its light shade into its darker ink shade, the
  // same gradient an event card of theirs gets (EventCover's NameWash), so the club and its events match
  const bg = pastelFor(colorKey(org?.name), c), ink = inkOn(bg, c);
  return (
    <View style={[FILL, { overflow: "hidden", backgroundColor: bg }]}>
      <LinearGradient colors={[bg, ink]} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={[FILL, { opacity: 0.42 }]} />
      <View style={[FILL, { backgroundColor: WARM, opacity: 0.26 }]} />
      <LinearGradient colors={["rgba(255,253,246,0.35)", "rgba(255,253,246,0)"]} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 0.6 }} style={FILL} />
    </View>
  );
}
