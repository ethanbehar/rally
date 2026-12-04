// An org's banner. Until the org picks its own, it's made from the logo: blown up, softly blurred and tinted with
// the org's color, so a new org never looks empty and the banner follows the logo when the logo changes.
// Taking a banner off just goes back to this.
import { Image } from "expo-image";
import { View } from "react-native";
import { publicUrl } from "@/lib/supabase";
import { useColors } from "@/lib/theme";

const FILL = { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 } as const;

export function OrgBanner({ org, banner }: { org?: { logo_path?: string | null; color?: string | null } | null; banner?: string | null }) {
  const c = useColors();
  if (banner) return <Image source={{ uri: publicUrl("media", banner)! }} style={FILL} contentFit="cover" transition={150} />;
  const logo = org?.logo_path ? publicUrl("avatars", org.logo_path) : null;
  return (
    <View style={[FILL, { backgroundColor: org?.color ?? c.soft, overflow: "hidden" }]}>
      {logo ? <Image source={{ uri: logo }} style={[FILL, { transform: [{ scale: 1.5 }] }]} contentFit="cover" blurRadius={22} /> : null}
      <View style={[FILL, { backgroundColor: org?.color ?? "#000", opacity: logo ? 0.18 : 0 }]} />
    </View>
  );
}
