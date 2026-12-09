// What fills the top of an event when it has no photo, the same in the feed, the press-and-hold preview and the event
// page. An org's event: the org's logo blown up and blurred with a little of its colour over it (OrgBanner, as the feed
// always drew it; never the org's banner). Someone's own event: their picture, done the same way. No picture: the
// colour their default picture has (orgs already worked this way).
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { View } from "react-native";
import { OrgBanner } from "@/components/OrgBanner";
import { washFor } from "@/components/FeedCards";
import { publicUrl } from "@/lib/supabase";
import { fx } from "@/lib/theme";

const FILL = { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 } as const;

type Ev = { id: string; cover_path?: string | null; org?: { id?: string | null; name?: string | null; logo_path?: string | null; color?: string | null } | null; host?: { full_name?: string | null; avatar_path?: string | null } | null };

export function EventCover({ e }: { e: Ev }) {
  if (e.cover_path) return <Image source={{ uri: publicUrl("media", e.cover_path)! }} style={FILL} contentFit="cover" transition={200} />;
  if (e.org) return <View style={FILL}><OrgBanner org={e.org} /></View>;
  const pic = e.host?.avatar_path ? publicUrl("avatars", e.host.avatar_path) : null;
  if (pic) return (
    <View style={[FILL, { overflow: "hidden", backgroundColor: fx.black }]}>
      <Image source={{ uri: pic }} style={[FILL, { transform: [{ scale: 1.5 }] }]} contentFit="cover" blurRadius={22} />
      <View style={[FILL, { backgroundColor: fx.black, opacity: 0.18 }]} />
    </View>
  );
  // no picture: the colour their default picture has (the same rule as an org with no logo), so the two match
  if (e.host?.full_name) return <View style={FILL}><OrgBanner org={{ name: e.host.full_name }} /></View>;
  return <LinearGradient colors={washFor(e.id)} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 1 }} style={FILL} />;
}
