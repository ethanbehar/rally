import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, TextInput, View, useWindowDimensions } from "react-native";
import { AlbumTile } from "@/components/AlbumTile";
import { Icon } from "@/components/Icon";
import { Avatar, Button, Empty, Loading, Row, Screen, Sheet, T, useToast } from "@/components/ui";
import { useFriends, useMe, useThreads } from "@/hooks/data";
import * as api from "@/lib/api";
import { frost } from "@/lib/frost";
import { firstName } from "@/lib/format";
import { friendlyError } from "@/lib/supabase";
import { fonts, rad, useColors } from "@/lib/theme";

/** Photo albums: the ones you share with your chats first, then every event album on campus you can see. */
export default function Albums() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const me = useMe();
  const { chat } = useLocalSearchParams<{ chat?: string }>();
  const { width } = useWindowDimensions();
  const q = useQuery({ queryKey: ["campusAlbums"], queryFn: api.campusAlbums, enabled: !chat });
  const yours = useQuery({ queryKey: ["chatAlbums", chat ?? "all"], queryFn: () => api.chatAlbums(chat) });
  const covers = (yours.data ?? []).flatMap((a) => a.cover.slice(0, 1));
  const urls = useQuery({ queryKey: ["albumUrls", "covers", covers.join()], queryFn: () => api.albumUrls(covers), enabled: covers.length > 0, staleTime: 30 * 60_000 });
  const threads = useThreads();
  const friends = useFriends();
  const fr = new Set((friends.data ?? []).map((f) => f.id));
  const tile = (Math.min(width, 560) - 32 - 12) / 2;
  const known = (a: api.Album) => a.who.filter((w) => fr.has(w.id)).length;
  const list = [...(q.data ?? [])].sort((a, b) => Number(known(b) > 0) - Number(known(a) > 0) || b.starts_at.localeCompare(a.starts_at));
  const titleOf = (t: api.ThreadRow) => t.name || t.members.filter((m) => m.user.id !== me.data?.id).map((m) => firstName(m.user.full_name)).join(", ") || "you";
  const chats = (threads.data ?? []).filter((t) => (t.kind === "dm" || t.kind === "group") && !t.org_id && !t.home_id).sort((a, b) => b.last_message_at.localeCompare(a.last_message_at)).slice(0, 14);
  const chatName = (id: string) => { const t = (threads.data ?? []).find((x) => x.id === id); return t ? titleOf(t) : "a chat"; };
  const [making, setMaking] = useState(false);
  const [name, setName] = useState("");
  const [into, setInto] = useState<string | null>(chat ?? null);
  const [busy, setBusy] = useState(false);
  const make = async () => {
    if (!into || name.trim().length < 1) return;
    setBusy(true);
    try { const id = await api.createChatAlbum(into, name); qc.invalidateQueries({ queryKey: ["chatAlbums"] }); setMaking(false); setName(""); router.push(`/album/${id}` as never); }
    catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  return (
    <Screen title={chat ? `${chatName(chat)} · albums` : "photo albums"}>
      <Row>
        <T size={15} weight="black" style={{ flex: 1 }}>{chat ? "in this chat" : "yours"}</T>
        <Pressable accessibilityRole="button" accessibilityLabel="New album" onPress={() => { setInto(chat ?? into); setMaking(true); }} hitSlop={8} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 5, height: 34, paddingHorizontal: 12, borderRadius: 17, backgroundColor: pressed ? c.press : c.soft })}>
          <Icon name="plus" size={13} color={c.ink} /><T size={13.5} weight="bold">new album</T>
        </Pressable>
      </Row>
      {yours.isLoading ? <Loading /> : !(yours.data ?? []).length ? <T size={13.5} color={c.muted2}>make one with a friend or a group chat. everyone in the chat can add photos.</T> : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
        {(yours.data ?? []).map((a) => {
          const cover = a.cover[0] ? urls.data?.[a.cover[0]] : null;
          return (
            <Pressable key={a.id} accessibilityRole="link" accessibilityLabel={`${a.title}, ${a.count} photos`} onPress={() => router.push(`/album/${a.id}` as never)} style={({ pressed }) => ({ width: tile, height: tile * 1.2, borderRadius: 22, overflow: "hidden", backgroundColor: c.soft, transform: [{ scale: pressed ? 0.985 : 1 }] })}>
              {cover ? <Image source={{ uri: cover }} style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0 }} contentFit="cover" /> : <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}><Icon name="camera" size={26} color={c.muted} /></View>}
              {a.who.length ? (
                <View style={[{ position: "absolute", left: 8, top: 8, flexDirection: "row", height: 30, paddingHorizontal: 3, borderRadius: 15, alignItems: "center" }, frost(c.card)]}>
                  {a.who.slice(0, 4).map((w, i) => <View key={w.id} style={{ marginLeft: i ? -8 : 0, borderRadius: 13, borderWidth: 1.5, borderColor: c.card }}><Avatar name={w.full_name} path={w.avatar_path} id={w.id} size={22} /></View>)}
                </View>
              ) : null}
              <View style={[{ position: "absolute", left: 6, right: 6, bottom: 6, borderRadius: rad.md, paddingVertical: 8, paddingHorizontal: 10, gap: 1 }, frost(c.card)]}>
                <T size={14} weight="bold" asis lines={1}>{a.title}</T>
                <T size={12} color={c.muted2} asis lines={1}>{chat ? "" : `${chatName(a.thread_id)} · `}{a.count} photo{a.count === 1 ? "" : "s"}</T>
              </View>
            </Pressable>
          );
        })}
      </View>
      {chat ? null : (
        <>
          <T size={15} weight="black" style={{ marginTop: 6 }}>on campus</T>
          {q.isLoading ? <Loading /> : !list.length ? <Empty title="no albums yet" sub="after an event, anyone who went can add photos" /> : null}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
            {list.map((a) => <AlbumTile key={a.event_id} album={a} size={tile} showOrg />)}
          </View>
        </>
      )}
      <Sheet open={making} onClose={() => setMaking(false)} title="new album">
        <View style={{ borderRadius: rad.md, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, paddingHorizontal: 12 }}>
          <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="Album name" value={name} onChangeText={(v) => setName(v.slice(0, 60))} placeholder="what's it called? e.g. spring break" placeholderTextColor={c.ph} autoFocus style={{ height: 48, fontSize: 16, color: c.ink, fontFamily: fonts.body }} />
        </View>
        {chat ? null : (
          <>
            <T size={12.5} weight="black" color={c.muted2}>who's in it · pick a chat</T>
            <View style={{ maxHeight: 250, borderRadius: rad.md, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, overflow: "scroll" as never }}>
              {chats.length ? chats.map((t, i) => {
                const on = into === t.id;
                return (
                  <Pressable key={t.id} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => setInto(t.id)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 46, paddingHorizontal: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.div, backgroundColor: pressed ? c.press : "transparent" })}>
                    <T size={14.5} weight="bold" asis lines={1} style={{ flex: 1 }}>{titleOf(t)}</T>
                    <View style={{ width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: on ? c.ink : "transparent", borderWidth: on ? 0 : 1.5, borderColor: c.grey1 }}>{on ? <Icon name="check" size={12} color={c.bg} stroke={3} /> : null}</View>
                  </Pressable>
                );
              }) : <T size={13.5} color={c.muted2} center style={{ padding: 14 }}>message a friend first, then make an album with them</T>}
            </View>
          </>
        )}
        <Button label="make the album" loading={busy} disabled={!into || !name.trim()} onPress={make} />
      </Sheet>
    </Screen>
  );
}
