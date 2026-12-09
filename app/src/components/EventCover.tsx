// What fills the top of an event when it has no photo, the same in the feed, the press-and-hold preview and the event
// page. An org's event: the org's logo blown up and blurred with a little of its colour over it (OrgBanner, as the feed
// always drew it; never the org's banner). Someone's own event: their picture, done the same way. No picture: the
// colour their default picture has (orgs already worked this way).
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useState } from "react";
import { View } from "react-native";
import { OrgBanner } from "@/components/OrgBanner";
import { LoopVideo } from "@/components/LoopVideo";
import { washFor } from "@/components/FeedCards";
import { publicUrl } from "@/lib/supabase";
import { colorKey, fx, inkOn, pastelFor, useColors } from "@/lib/theme";

const FILL = { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 } as const;
/** a warm beige laid over generated backgrounds (blurred logos, colour washes), so they read beige, not grey */
const WARM = "#B58D68";

type Ev = { id: string; cover_path?: string | null; video_path?: string | null; org?: { id?: string | null; name?: string | null; logo_path?: string | null; color?: string | null } | null; host?: { full_name?: string | null; avatar_path?: string | null } | null };

/** No picture at all: their default picture's colour, washed from its light tile shade into its darker ink shade, so it
 *  reads like that little square blown up and blurred, the way a real picture is. */
function NameWash({ name }: { name: string }) {
  const c = useColors();
  const bg = pastelFor(colorKey(name), c), ink = inkOn(bg, c);
  return (
    <View style={[FILL, { overflow: "hidden", backgroundColor: bg }]}>
      <LinearGradient colors={[bg, ink]} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={[FILL, { opacity: 0.42 }]} />
      <View style={[FILL, { backgroundColor: WARM, opacity: 0.26 }]} />
      <LinearGradient colors={["rgba(255,253,246,0.35)", "rgba(255,253,246,0)"]} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 0.6 }} style={FILL} />
    </View>
  );
}

/** `shade`: the same darkening the feed card lays over it, for a small copy that has to look like the card (the
 *  press-and-hold preview). The feed card and the event page add their own. */
export function EventCover({ e, shade }: { e: Ev; shade?: boolean }) {
  if (!shade) return <Cover e={e} />;
  return (
    <View style={FILL}>
      <Cover e={e} />
      {e.cover_path || e.video_path ? null : <LinearGradient colors={["rgba(84,56,34,0.1)", "rgba(84,56,34,0.14)", "rgba(84,56,34,0.3)", "rgba(84,56,34,0.5)"]} locations={[0, 0.22, 0.5, 1]} style={FILL} />}
    </View>
  );
}

/** Every picture fills the space edge to edge. A tall one (a flyer) is lined up from its top so its headline
 *  shows; "full picture" on the event page opens the whole thing. */
function Photo({ uri }: { uri: string }) {
  const [tall, setTall] = useState(false);
  return (
    <View style={[FILL, { overflow: "hidden" }]}>
      <Image source={{ uri }} style={FILL} contentFit="cover" contentPosition={tall ? "top" : "center"} transition={200}
        onLoad={(ev) => { const { width, height } = ev.source; if (width && height && height / width > 1.15) setTall(true); }} />
    </View>
  );
}

function Cover({ e }: { e: Ev }) {
  // a video moves where the picture would be (the picture, if there is one, shows while it loads)
  if (e.video_path) return <LoopVideo uri={publicUrl("media", e.video_path)!} poster={publicUrl("media", e.cover_path)} />;
  if (e.cover_path) return <Photo uri={publicUrl("media", e.cover_path)!} />;
  if (e.org) return e.org.logo_path ? <View style={FILL}><OrgBanner org={e.org} /></View> : <NameWash name={e.org.name ?? "org"} />;
  const pic = e.host?.avatar_path ? publicUrl("avatars", e.host.avatar_path) : null;
  if (pic) return (
    <View style={[FILL, { overflow: "hidden", backgroundColor: fx.black }]}>
      <Image source={{ uri: pic }} style={[FILL, { transform: [{ scale: 1.5 }] }]} contentFit="cover" blurRadius={22} />
      <View style={[FILL, { backgroundColor: WARM, opacity: 0.34 }]} />
    </View>
  );
  // no picture: the colour their default picture has (the same rule as an org with no logo), so the two match
  if (e.host?.full_name) return <NameWash name={e.host.full_name} />;
  return <LinearGradient colors={washFor(e.id)} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 1 }} style={FILL} />;
}
