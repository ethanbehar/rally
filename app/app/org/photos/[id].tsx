// The photos channel is a chat: opening it goes there (beside the list on a computer, its own page on a phone). With ?all=1
// this is the grid behind its "all" button: an org's photos, all in one place: every picture shared in its channels, newest first and grouped by who sent them,
// with its event albums along the top. Anyone in the org can add some; they land in the org's own photos channel.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import ChatPage from "../../chat/[id]";
import { PeekCtx, usePeek } from "@/lib/peek";
import { useMemo, useState, type ReactNode } from "react";
import { Alert, Pressable, ScrollView, View } from "react-native";
import { AlbumTile } from "@/components/AlbumTile";
import { pickPhotos } from "@/components/compose/shared";
import { openPhoto } from "@/components/PhotoViewer";
import { Icon } from "@/components/Icon";
import { Avatar, Button, Empty, Loading, Row, Screen, T, useToast } from "@/components/ui";
import { useMe, useOrg } from "@/hooks/data";
import * as api from "@/lib/api";
import { when } from "@/lib/format";
import { friendlyError, publicUrl, uploadImage } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";

type Batch = { key: string; who: api.OrgPhoto["sender"]; at: string; from: string | null; photos: api.OrgPhoto[] };
/** pictures the same person sent within an hour of each other, in the same channel, are one set */
const sets = (list: api.OrgPhoto[]) => {
  const out: Batch[] = [];
  for (const p of list) {
    const b = out[out.length - 1];
    if (b && b.photos[0].sender_id === p.sender_id && b.photos[0].thread_id === p.thread_id && Math.abs(new Date(b.photos[b.photos.length - 1].created_at).getTime() - new Date(p.created_at).getTime()) < 36e5) b.photos.push(p);
    else out.push({ key: p.id, who: p.sender, at: p.created_at, from: p.thread.photos ? null : p.thread.name, photos: [p] });
  }
  return out;
};

export default function OrgPhotos() {
  const c = useColors(), toast = useToast(), qc = useQueryClient(), me = useMe();
  const here = useLocalSearchParams<{ id: string; all?: string }>(), peek = usePeek(), id = (peek?.params?.id ?? here.id) as string;   // beside the channels on a computer, or its own page
  const org = useOrg(id), o = org.data?.org;
  const mine = ((org.data?.members ?? []) as { user?: { id: string } }[]).some((m) => m.user?.id === me.data?.id);
  const q = useQuery({ queryKey: ["orgPhotos", id], queryFn: async () => { const list = await api.orgPhotos(id); const urls = await api.albumUrls(list.map((p) => p.image_path)); return list.filter((p) => urls[p.image_path]).map((p) => ({ ...p, url: urls[p.image_path] })); }, enabled: !!id, staleTime: 60_000 });
  const albums = useQuery({ queryKey: ["orgAlbums", id], queryFn: () => api.orgAlbums(id), enabled: !!id });
  const gallery = ((o?.page as api.OrgPage | undefined)?.gallery ?? []) as string[];
  const [sent, setSent] = useState<[number, number] | null>(null);
  const [w, setW] = useState(0);
  const add = async () => {
    const got = await pickPhotos(20); if (!got.length) return;
    setSent([0, got.length]);
    let failed = "";
    try {
      const t = await api.orgPhotosChannel(id);
      for (let i = 0; i < got.length; i++) { try { await api.sendMessage(t, "", await uploadImage("chat", got[i], t)); } catch (e) { failed = friendlyError(e); } setSent([i + 1, got.length]); }
    } catch (e) { failed = friendlyError(e); }
    setSent(null); qc.invalidateQueries({ queryKey: ["orgPhotos", id] }); qc.invalidateQueries({ queryKey: ["threads"] });
    toast(failed ? `some didn't go up: ${failed}` : got.length === 1 ? "added" : `${got.length} added`);
  };
  const talk = async () => { try { router.push(`/chat/${await api.orgPhotosChannel(id)}` as never); } catch (e) { toast(friendlyError(e)); } };
  const grid = !peek?.docked && here.all === "1";
  const room = useQuery({ queryKey: ["orgPhotosRoom", id], queryFn: () => api.orgPhotosChannel(id), enabled: !!id && mine && !grid, staleTime: Infinity });
  const inChat = useMemo(() => ({ docked: true, params: { id: room.data ?? "", via: "swipe" } }), [room.data]);
  if (!grid && mine && room.data) return peek ? <PeekCtx.Provider value={inChat}><ChatPage /></PeekCtx.Provider> : <Redirect href={`/chat/${room.data}` as never} />;
  // on its way to the chat: nothing to look at yet, rather than the grid for a moment
  if (!grid && !room.isError && (!org.data || !me.data || mine)) return <Frame docked={!!peek?.docked} title="photos"><Loading /></Frame>;
  const list = q.data ?? [], urls = list.map((p) => p.url), nothing = q.isSuccess && !list.length && !(albums.data ?? []).length && !gallery.length;
  const GAP = 4, third = (w - GAP * 2) / 3, half = (w - GAP) / 2;
  return (
    <Frame docked={!!peek?.docked} title={grid ? "all photos" : "photos"} right={o ? <T size={14} color={c.muted2} asis lines={1} style={{ maxWidth: 170 }}>{o.name}</T> : undefined}>
      {mine ? (
        <Row gap={8}>
          <Button icon="camera" label={sent ? `adding ${Math.min(sent[0] + 1, sent[1])} of ${sent[1]}` : "add photos"} disabled={!!sent} onPress={add} style={{ flex: 1 }} />
          <Button kind="soft" icon="chat" label="chat" onPress={talk} />
        </Row>
      ) : null}
      {(albums.data ?? []).length ? (
        <View style={{ gap: 8 }}>
          <Row><T size={13} weight="black" color={c.muted2} style={{ flex: 1 }}>from events</T><T size={13} weight="bold" color={c.muted2} onPress={() => router.push(`/org/albums/${id}` as never)}>all albums</T></Row>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>{(albums.data ?? []).slice(0, 10).map((a) => <AlbumTile key={a.event_id} album={a} size={140} />)}</ScrollView>
        </View>
      ) : null}
      {q.isLoading ? <Loading /> : nothing ? <Empty title="no photos yet" sub={mine ? "add the ones on your phone. anything sent in a channel shows up here too" : "the people in it can add some"} /> : null}
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ gap: 22 }}>
        {w ? sets(list).map((b) => { const n = b.photos.length; return (
          <View key={b.key} style={{ gap: 8 }}>
            <Pressable accessibilityRole="link" onPress={() => b.who && router.push(`/u/${b.who.id}` as never)} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Avatar name={b.who?.full_name ?? "?"} path={b.who?.avatar_path} id={b.who?.id} size={26} />
              <T size={14} weight="bold" asis>{b.who?.full_name ?? "someone"}</T><T size={12.5} color={c.muted2} asis lines={1} style={{ flexShrink: 1 }}>{when(b.at)}{b.from ? ` · in ${b.from}` : ""}</T>
            </Pressable>
            {/* one is big, two sit side by side, more make a grid */}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: GAP, borderRadius: rad.md, overflow: "hidden" }}>
              {b.photos.map((p, i) => { const size = n === 1 ? Math.min(w, 460) : n === 2 || n === 4 ? half : third; return (
                <Pressable key={p.id} accessibilityLabel={`Photo ${i + 1} from ${b.who?.full_name ?? "someone"}`} onPress={() => openPhoto(urls, list.indexOf(p as never))} delayLongPress={250}
                  onLongPress={p.sender_id === me.data?.id ? () => Alert.alert("take this photo down?", "it goes from the channel too", [{ text: "keep it", style: "cancel" }, { text: "take it down", style: "destructive", onPress: async () => { try { await api.unsendMessage(p.id); qc.invalidateQueries({ queryKey: ["orgPhotos", id] }); } catch (e) { toast(friendlyError(e)); } } }]) : undefined}>
                  <Image source={{ uri: (p as typeof list[number]).url }} style={{ width: size, height: n === 1 ? size * 0.75 : size, backgroundColor: c.soft }} contentFit="cover" />
                </Pressable>); })}
            </View>
          </View>); }) : null}
        {w && gallery.length ? <View style={{ gap: 8 }}><T size={13} weight="black" color={c.muted2}>on the page</T><View style={{ flexDirection: "row", flexWrap: "wrap", gap: GAP, borderRadius: rad.md, overflow: "hidden" }}>{gallery.map((g, i) => <Pressable key={g} onPress={() => openPhoto(gallery.map((x) => publicUrl("media", x)!), i)}><Image source={{ uri: publicUrl("media", g)! }} style={{ width: third, height: third, backgroundColor: c.soft }} contentFit="cover" /></Pressable>)}</View></View> : null}
      </View>
    </Frame>
  );
}
/** like any channel when it opens beside the list: a title row, and the pictures scrolling under it */
function Frame({ docked, title, right, children }: { docked: boolean; title: string; right?: ReactNode; children: ReactNode }) {
  const c = useColors();
  if (!docked) return <Screen title={title} right={right}>{children}</Screen>;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Row gap={10} style={{ height: 68, paddingHorizontal: 20, borderBottomWidth: 1, borderBottomColor: c.div }}><Icon name="camera" size={20} color={c.ink} /><T size={19} weight="display" style={{ flex: 1 }}>{title}</T></Row>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: 20, paddingBottom: 60, gap: 16, width: "100%", maxWidth: 760 }}>{children}</ScrollView>
    </View>);
}
