// Every album people at your school have on their profiles: a way to find music through people you know of.
// Each plays in place; tap the name to see who.
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { Song } from "@/components/Song";
import { Avatar, Empty, Loading, Row, Screen, T } from "@/components/ui";
import * as api from "@/lib/api";
import { useColors } from "@/lib/theme";

export default function Albums() {
  const c = useColors();
  const q = useQuery({ queryKey: ["schoolAlbums"], queryFn: api.schoolAlbums });
  return (
    <Screen title="albums here">
      <T size={13.5} color={c.muted2} style={{ marginTop: -6 }}>what people at your school have on repeat, and albums they made (those first). add yours from your profile.</T>
      {q.isLoading ? <Loading /> : !(q.data ?? []).length ? <Empty title="no albums yet" sub="put the album you have on repeat on your profile and it shows up here" action="add mine" onAction={() => router.push("/account" as never)} /> : (q.data ?? []).map((a) => (
        <View key={a.id} style={{ gap: 6 }}>
          <Pressable onPress={() => router.push(`/u/${a.id}` as never)}>
            <Row gap={8}><Avatar name={a.full_name} path={a.avatar_path} id={a.id} size={26} /><T size={13.5} weight="black" asis>{a.full_name}</T>{a.class_year ? <T size={12} color={c.muted2}>'{String(a.class_year).slice(2)}</T> : null}
              {a.album_mine ? <View style={{ height: 22, paddingHorizontal: 8, borderRadius: 6, justifyContent: "center", backgroundColor: c.pink }}><T size={11.5} weight="black" color={c.pinkInk}>made it</T></View> : null}</Row>
          </Pressable>
          <Song url={a.album_url} />
        </View>
      ))}
    </Screen>
  );
}
