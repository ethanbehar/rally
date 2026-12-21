import { useQuery } from "@tanstack/react-query";
import { View, useWindowDimensions } from "react-native";
import { AlbumTile } from "@/components/AlbumTile";
import { Empty, Loading, Screen } from "@/components/ui";
import { useFriends } from "@/hooks/data";
import * as api from "@/lib/api";

/** Every album on campus you can see: one per event with photos. The ones your friends are in come first. */
export default function Albums() {
  const { width } = useWindowDimensions();
  const q = useQuery({ queryKey: ["campusAlbums"], queryFn: api.campusAlbums });
  const friends = useFriends();
  const fr = new Set((friends.data ?? []).map((f) => f.id));
  const tile = (Math.min(width, 560) - 32 - 12) / 2;
  const known = (a: api.Album) => a.who.filter((w) => fr.has(w.id)).length;
  const list = [...(q.data ?? [])].sort((a, b) => Number(known(b) > 0) - Number(known(a) > 0) || b.starts_at.localeCompare(a.starts_at));
  return (
    <Screen title="photo albums">
      {q.isLoading ? <Loading /> : !list.length ? <Empty title="no albums yet" sub="after an event, anyone who went can add photos" /> : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
        {list.map((a) => <AlbumTile key={a.event_id} album={a} size={tile} showOrg />)}
      </View>
    </Screen>
  );
}
