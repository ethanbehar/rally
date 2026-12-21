// One album as a rounded-square tile: its photos fill it, the name sits on a strip at the bottom, and the people who
// added to it are along the top, friends first, because who's in it is why you open it. (after PhotoCircle, Dec 20)
import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { AlbumCover } from "@/components/Albums";
import { useFriends } from "@/hooks/data";
import { frost } from "@/lib/frost";
import { firstName } from "@/lib/format";
import type { Album } from "@/lib/api";
import { rad, useColors } from "@/lib/theme";
import { Avatar, T } from "./ui";

export function AlbumTile({ album: a, size, showOrg }: { album: Album; size: number; showOrg?: boolean }) {
  const c = useColors();
  const friends = useFriends();
  const fr = new Set((friends.data ?? []).map((f) => f.id));
  const who = [...a.who].sort((x, y) => Number(fr.has(y.id)) - Number(fr.has(x.id)));
  const known = who.filter((w) => fr.has(w.id));
  const date = new Date(a.starts_at).toLocaleDateString("en", { month: "short", day: "numeric", year: new Date(a.starts_at).getFullYear() === new Date().getFullYear() ? undefined : "numeric" }).toLowerCase();
  // "maya + 3" when a friend is in it, otherwise just how many people
  const line = known.length ? `${firstName(known[0].full_name)}${who.length > 1 ? ` + ${who.length - 1}` : ""}` : `${who.length} ${who.length === 1 ? "person" : "people"}`;
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={`${a.title}, ${a.photos.length} photos, ${line}`} onPress={() => router.push(`/recap/${a.event_id}`)} style={({ pressed }) => ({ width: size, height: size * 1.2, transform: [{ scale: pressed ? 0.985 : 1 }] })}>
      <AlbumCover photos={a.photos} size={size} height={size * 1.2} radius={22} />
      {who.length ? (
        <View style={[{ position: "absolute", left: 8, top: 8, flexDirection: "row", alignItems: "center", height: 30, paddingLeft: 3, paddingRight: 9, borderRadius: 15, gap: 5 }, frost(c.card)]}>
          <View style={{ flexDirection: "row" }}>
            {who.slice(0, 3).map((w, i) => <View key={w.id} style={{ marginLeft: i ? -8 : 0, borderRadius: 13, borderWidth: 1.5, borderColor: c.card }}><Avatar name={w.full_name} path={w.avatar_path} id={w.id} size={22} /></View>)}
          </View>
          <T size={11.5} weight="bold" asis lines={1}>{line}</T>
        </View>
      ) : null}
      <View style={[{ position: "absolute", left: 6, right: 6, bottom: 6, borderRadius: rad.md, paddingVertical: 8, paddingHorizontal: 10, gap: 1 }, frost(c.card)]}>
        <T size={14} weight="bold" asis lines={1}>{a.title}</T>
        <T size={12} color={c.muted2} asis lines={1}>{showOrg && a.org ? `${a.org.name} · ` : ""}{date} · {a.photos.length} photo{a.photos.length === 1 ? "" : "s"}</T>
      </View>
    </Pressable>
  );
}
