// An org's banner. Until the org picks its own, it's made for it: from the logo if there is one (blown up, softly
// blurred), and otherwise its default picture's colour as a gradient, the same one its event cards get. Taking a banner off just goes back to this.
import { Image } from "expo-image";
import { Platform, View } from "react-native";
import { publicUrl } from "@/lib/supabase";
import { LinearGradient } from "expo-linear-gradient";
import { colorKey, inkOn, pastelFor, useColors } from "@/lib/theme";

const FILL = { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 } as const;
/** a warm beige laid over generated backgrounds (blurred logos, colour washes), so they read beige, not grey */
const WARM = "#B58D68";

/** A picture that's there in the same frame it's drawn when it's already somewhere on screen. expo-image waits a few frames every time, and a
 *  popup opening from a club's header rose with bare colour where the header was (Jan 2). */
const Now = ({ uri, blur, scale }: { uri: string; blur?: number; scale?: number }) => Platform.OS === "web"
  ? <img src={uri} alt="" decoding="sync" draggable={false} style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", objectFit: "cover", filter: blur ? `blur(${blur}px)` : undefined, transform: scale ? `scale(${scale})` : undefined }} />
  : <Image source={{ uri }} style={[FILL, scale ? { transform: [{ scale }] } : null]} contentFit="cover" blurRadius={blur} />;
export function OrgBanner({ org, banner }: { org?: { id?: string | null; name?: string | null; logo_path?: string | null; color?: string | null } | null; banner?: string | null }) {
  const c = useColors();
  if (banner) return <Now uri={publicUrl("media", banner.replace(/#at=.*$/, ""))!} />;
  const logo = org?.logo_path ? publicUrl("avatars", org.logo_path) : null;
  if (logo) return (
    <View style={[FILL, { backgroundColor: org?.color ?? c.soft, overflow: "hidden" }]}>
      <Now uri={logo} blur={22} scale={1.5} />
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
