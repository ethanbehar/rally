import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, Linking, Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { daysWord } from "@/components/DayRange";
import { linkHome, NewAlbum } from "@/components/PhotoAlbums";
import { PhotoPicks } from "@/components/PhotoPicks";
import { Button, Empty, Loading, Row, Screen, T, useToast } from "@/components/ui";
import { pickPhotos } from "@/components/compose/shared";
import { useMe } from "@/hooks/data";
import { onAlbumPhoto, queueAlbumPhotos, useAlbumQueue } from "@/lib/albumQueue";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors } from "@/lib/theme";

/** One album that belongs to a chat: everyone in the chat sees it and can add to it. */
export default function ChatAlbumPage() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const me = useMe();
  const { id } = useLocalSearchParams<{ id: string }>();
  const album = useQuery({ queryKey: ["chatAlbum", id], queryFn: () => api.chatAlbum(String(id)), enabled: !!id });
  const photos = useQuery({ queryKey: ["chatAlbumPhotos", id], queryFn: () => api.chatAlbumPhotos(String(id)), enabled: !!id });
  const paths = (photos.data ?? []).map((p) => p.path);
  const urls = useQuery({ queryKey: ["albumUrls", id, paths.length, paths[0] ?? ""], queryFn: () => api.albumUrls(paths), enabled: paths.length > 0, staleTime: 30 * 60_000 });
  const queue = useAlbumQueue();
  // each photo that lands shows up without a reload
  useEffect(() => { onAlbumPhoto((a) => { if (a === id) { qc.invalidateQueries({ queryKey: ["chatAlbumPhotos", id] }); qc.invalidateQueries({ queryKey: ["chatAlbums"] }); } }); return () => onAlbumPhoto(null); }, [id, qc]);
  const a = album.data, keeps = useQuery({ queryKey: ["keepsAlbum", id], queryFn: () => api.keepsAlbum(String(id)), enabled: !!id }).data, [edit, setEdit] = useState(false);
  const again = () => Promise.all([qc.invalidateQueries({ queryKey: ["chatAlbumPhotos", id] }), qc.invalidateQueries({ queryKey: ["chatAlbums"] })]);
  const add = async () => {
    if (!a) return;
    const room = 500 - paths.length;
    if (room <= 0) { toast("this album is full (500 photos)"); return; }
    const got = await pickPhotos(Math.min(50, room));
    if (got.length) queueAlbumPhotos(a.id, a.thread_id, got);
  };
  const list = (photos.data ?? []).filter((p) => urls.data?.[p.path]);
  const mineUp = queue.albumId === id && queue.total > 0;
  if (album.isLoading) return <Screen title="album"><Loading /></Screen>;
  if (!a) return <Screen title="album"><Empty title="can't open this album" sub="it's only for the people in its chat" /></Screen>;
  const when = daysWord(a.starts_on, a.ends_on);
  return (
    <Screen width={980} titleNode={<View style={{ flex: 1, minWidth: 0 }}><T size={22} weight="display" asis lines={1}>{a.title}</T>{when ? <T size={13} color={c.muted2}>{when}</T> : null}</View>} right={<Row gap={2}>
      <Pressable accessibilityLabel="Open the chat" hitSlop={4} onPress={() => router.push(`/chat/${a.thread_id}` as never)} style={{ width: 40, height: 40, alignItems: "center", justifyContent: "center" }}><Icon name="chat" size={19} color={c.ink} /></Pressable>
      {keeps ? <><Pressable accessibilityLabel="Edit album" hitSlop={4} onPress={() => setEdit(true)} style={{ width: 40, height: 40, alignItems: "center", justifyContent: "center" }}><Icon name="edit" size={18} color={c.ink} /></Pressable>
        <Pressable accessibilityLabel="Delete album" hitSlop={4} onPress={() => Alert.alert("delete this album?", a.link && !paths.length ? "the photos stay where they are, only the link goes" : "the photos go with it, for everyone", [{ text: "keep it", style: "cancel" }, { text: "delete", style: "destructive", onPress: async () => { try { await api.deleteChatAlbum(a.id); qc.invalidateQueries({ queryKey: ["chatAlbums"] }); router.back(); } catch (e) { toast(friendlyError(e)); } } }])} style={{ width: 40, height: 40, alignItems: "center", justifyContent: "center" }}><Icon name="trash" size={18} color={c.ink} /></Pressable></> : null}
    </Row>}>
      <Row gap={8} style={{ flexWrap: "wrap" }}>
        {a.link ? <Button icon="external" label={`open in ${linkHome(a.link)}`} onPress={() => { Linking.openURL(a.link!).catch(() => {}); }} style={{ flexGrow: 1 }} /> : null}
        <Button icon="camera" kind={a.link ? "soft" : "ink"} label="add photos" onPress={add} style={{ flexGrow: 1 }} />
      </Row>
      {mineUp ? (
        <View style={{ gap: 5 }}>
          <T size={12.5} weight="bold" color={c.muted2}>{queue.running ? `adding ${Math.min(queue.done + 1, queue.total)} of ${queue.total}` : `added ${queue.done}`}{queue.failed ? ` · ${queue.failed} didn't go up` : ""} · you can leave this page</T>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: c.soft, overflow: "hidden" }}><View style={{ height: 6, borderRadius: 3, width: `${Math.round(((queue.done + queue.failed) / Math.max(1, queue.total)) * 100)}%`, backgroundColor: c.roseFill }} /></View>
        </View>
      ) : null}
      {photos.isLoading ? <Loading /> : !paths.length && !a.link ? <Empty title="no photos yet" /> : null}
      <PhotoPicks title={a.title} list={list.map((p) => ({ id: p.id, url: urls.data![p.path], folder: p.folder, mine: !!keeps || p.added_by === me.data?.id }))}
        onRemove={async (ids) => { await api.deleteAlbumPhotos(ids); await again(); }} onFolder={keeps ? async (ids, f) => { await api.albumFolder(ids, f); await again(); } : undefined} />
      <NewAlbum threadId={a.thread_id} edit={a} open={edit} onClose={() => setEdit(false)} />
    </Screen>
  );
}
