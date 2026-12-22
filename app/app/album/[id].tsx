import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect } from "react";
import { Alert, Pressable, View, useWindowDimensions } from "react-native";
import { Icon } from "@/components/Icon";
import { openPhoto } from "@/components/PhotoViewer";
import { Button, Empty, Loading, Row, Screen, T, useToast } from "@/components/ui";
import { pickPhotos } from "@/components/compose/shared";
import { useMe } from "@/hooks/data";
import { onAlbumPhoto, queueAlbumPhotos, useAlbumQueue } from "@/lib/albumQueue";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";

/** One album that belongs to a chat: everyone in the chat sees it and can add to it. */
export default function ChatAlbumPage() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const me = useMe();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { width } = useWindowDimensions();
  const album = useQuery({ queryKey: ["chatAlbum", id], queryFn: () => api.chatAlbum(String(id)), enabled: !!id });
  const photos = useQuery({ queryKey: ["chatAlbumPhotos", id], queryFn: () => api.chatAlbumPhotos(String(id)), enabled: !!id });
  const paths = (photos.data ?? []).map((p) => p.path);
  const urls = useQuery({ queryKey: ["albumUrls", id, paths.length, paths[0] ?? ""], queryFn: () => api.albumUrls(paths), enabled: paths.length > 0, staleTime: 30 * 60_000 });
  const queue = useAlbumQueue();
  // each photo that lands shows up without a reload
  useEffect(() => { onAlbumPhoto((a) => { if (a === id) { qc.invalidateQueries({ queryKey: ["chatAlbumPhotos", id] }); qc.invalidateQueries({ queryKey: ["chatAlbums"] }); } }); return () => onAlbumPhoto(null); }, [id, qc]);
  const a = album.data;
  const cell = (Math.min(width, 560) - 32 - 6) / 3;
  const add = async () => {
    if (!a) return;
    const room = 500 - paths.length;
    if (room <= 0) { toast("this album is full (500 photos)"); return; }
    const got = await pickPhotos(Math.min(50, room));
    if (got.length) queueAlbumPhotos(a.id, a.thread_id, got);
  };
  const mine = !!a && a.created_by === me.data?.id;
  const list = (photos.data ?? []).filter((p) => urls.data?.[p.path]);
  const mineUp = queue.albumId === id && queue.total > 0;
  if (album.isLoading) return <Screen title="album"><Loading /></Screen>;
  if (!a) return <Screen title="album"><Empty title="can't open this album" sub="it's only for the people in its chat" /></Screen>;
  return (
    <Screen title={a.title} right={mine ? (
      <Pressable accessibilityLabel="Delete album" hitSlop={8} onPress={() => Alert.alert("delete this album?", "the photos go with it, for everyone", [{ text: "keep it", style: "cancel" }, { text: "delete", style: "destructive", onPress: async () => { try { await api.deleteChatAlbum(a.id); qc.invalidateQueries({ queryKey: ["chatAlbums"] }); router.back(); } catch (e) { toast(friendlyError(e)); } } }])}>
        <Icon name="trash" size={19} color={c.muted2} />
      </Pressable>
    ) : undefined}>
      <Row gap={8}>
        <Button icon="camera" label="add photos" onPress={add} style={{ flex: 1 }} />
        <Button kind="soft" icon="chat" label="open the chat" onPress={() => router.push(`/chat/${a.thread_id}` as never)} />
      </Row>
      {mineUp ? (
        <View style={{ gap: 5 }}>
          <T size={12.5} weight="bold" color={c.muted2}>{queue.running ? `adding ${Math.min(queue.done + 1, queue.total)} of ${queue.total}` : `added ${queue.done}`}{queue.failed ? ` · ${queue.failed} didn't go up` : ""} · you can leave this page</T>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: c.soft, overflow: "hidden" }}><View style={{ height: 6, borderRadius: 3, width: `${Math.round(((queue.done + queue.failed) / Math.max(1, queue.total)) * 100)}%`, backgroundColor: c.roseFill }} /></View>
        </View>
      ) : null}
      {photos.isLoading ? <Loading /> : !paths.length ? <Empty title="no photos yet" sub="everyone in the chat can add to it" /> : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 3, borderRadius: rad.md, overflow: "hidden" }}>
        {list.map((p, i) => (
          <Pressable key={p.id} accessibilityLabel={`Photo ${i + 1}`} onPress={() => openPhoto(list.map((x) => urls.data![x.path]), i)}
            onLongPress={p.added_by === me.data?.id || mine ? () => Alert.alert("remove this photo?", undefined, [{ text: "keep it", style: "cancel" }, { text: "remove", style: "destructive", onPress: async () => { try { await api.deleteChatAlbumPhoto(p.id); photos.refetch(); qc.invalidateQueries({ queryKey: ["chatAlbums"] }); } catch (e) { toast(friendlyError(e)); } } }]) : undefined} delayLongPress={200}>
            <Image source={{ uri: urls.data![p.path] }} style={{ width: cell, height: cell, backgroundColor: c.soft }} contentFit="cover" />
          </Pressable>
        ))}
      </View>
      {paths.length ? <T size={12} color={c.muted2} center>{paths.length} of 500 photos · hold one of yours to remove it</T> : null}
    </Screen>
  );
}
