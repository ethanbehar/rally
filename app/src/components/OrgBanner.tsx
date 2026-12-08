// An org's banner. Until the org picks its own, it's made for it: from the logo if there is one (blown up, softly
// blurred), and otherwise in the same soft colour as its default picture, with a few quiet shapes so a new org never
// looks empty (no lettering: the name is already right under it). Taking a banner off just goes back to this.
import { Image } from "expo-image";
import { View } from "react-native";
import { publicUrl } from "@/lib/supabase";
import { colorKey, fx, pastelFor, useColors } from "@/lib/theme";

const FILL = { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 } as const;

export function OrgBanner({ org, banner }: { org?: { id?: string | null; name?: string | null; logo_path?: string | null; color?: string | null } | null; banner?: string | null }) {
  const c = useColors();
  if (banner) return <Image source={{ uri: publicUrl("media", banner)! }} style={FILL} contentFit="cover" />;
  const logo = org?.logo_path ? publicUrl("avatars", org.logo_path) : null;
  if (logo) return (
    <View style={[FILL, { backgroundColor: org?.color ?? c.soft, overflow: "hidden" }]}>
      <Image source={{ uri: logo }} style={[FILL, { transform: [{ scale: 1.5 }] }]} contentFit="cover" blurRadius={22} />
      <View style={[FILL, { backgroundColor: org?.color ?? fx.black, opacity: 0.18 }]} />
    </View>
  );
  // no logo either: the colour its default picture has, so the two always match
  const key = org?.id || org?.name || "org";
  return (
    <View style={[FILL, { backgroundColor: pastelFor(colorKey(org?.name), c), overflow: "hidden" }]}>
      <View style={{ position: "absolute", width: 220, height: 220, borderRadius: 110, right: -50, top: -120, backgroundColor: "rgba(255,253,246,0.34)" }} />
      <View style={{ position: "absolute", width: 150, height: 150, borderRadius: 75, right: 70, bottom: -105, backgroundColor: "rgba(255,253,246,0.22)" }} />
      <View style={{ position: "absolute", width: 90, height: 90, borderRadius: 45, left: -30, top: -40, backgroundColor: "rgba(78,68,64,0.05)" }} />
    </View>
  );
}
