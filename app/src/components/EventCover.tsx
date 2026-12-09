// What fills the top of an event when it has no photo, the same in the feed, the press-and-hold preview and the event
// page: the host's own picture (the org's logo, or the person's), blown up and blurred, with a soft colour wash over it.
// No picture at all: just the wash. The org's banner stays on the org's page; it isn't put on every event they post.
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { View } from "react-native";
import { publicUrl } from "@/lib/supabase";
import { fx } from "@/lib/theme";

const FILL = { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 } as const;

type Ev = { id: string; cover_path?: string | null; org?: { logo_path?: string | null } | null; host?: { avatar_path?: string | null } | null };

export function EventCover({ e }: { e: Ev }) {
  if (e.cover_path) return <Image source={{ uri: publicUrl("media", e.cover_path)! }} style={FILL} contentFit="cover" transition={200} />;
  // the event page's blue-green wash, everywhere
  const wash = [fx.washSlate, fx.washSage, fx.washTan] as const;
  const pic = e.org ? e.org.logo_path : e.host?.avatar_path;
  const uri = pic ? publicUrl("avatars", pic) : null;
  return (
    <View style={[FILL, { overflow: "hidden", backgroundColor: wash[1] }]}>
      {uri ? <Image source={{ uri }} style={[FILL, { transform: [{ scale: 1.6 }] }]} contentFit="cover" blurRadius={26} /> : null}
      <LinearGradient colors={wash} start={{ x: 0, y: 0 }} end={{ x: 0.7, y: 1 }} style={[FILL, { opacity: uri ? 0.55 : 1 }]} />
    </View>
  );
}
