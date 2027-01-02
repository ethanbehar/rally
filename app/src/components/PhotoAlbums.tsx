// A club's albums, in its photos channel: the ones people made there, and one for each event that has photos. Along the top
// on a phone; down the right side on a computer, where the people usually are.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Image } from "expo-image";
import { Pressable, ScrollView, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Button, Field, Row, Sheet, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { friendlyError, signedUrl } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";

type One = { id: string; title: string; n: number; pic: string | null; go: () => void };
export const useRoomAlbums = (threadId: string) => useQuery({ queryKey: ["chatAlbums", threadId], queryFn: () => api.chatAlbums(threadId), enabled: !!threadId, staleTime: 30_000 });
function Pic({ path }: { path: string | null }) {
  const c = useColors(), [uri, setUri] = useState<string | null>(null);
  useEffect(() => { let on = true; if (!path) setUri(null); else if (/^https?:/.test(path)) setUri(path); else void signedUrl(path).then((u) => { if (on) setUri(u); }); return () => { on = false; }; }, [path]);
  return uri ? <Image source={{ uri }} style={{ width: "100%", height: "100%" }} contentFit="cover" transition={150} /> : <View style={{ flex: 1, width: "100%", alignItems: "center", justifyContent: "center" }}><Icon name="image" size={20} color={c.muted} /></View>;
}
/** makes one: a name, and it's there for everyone in the club */
export function NewAlbum({ threadId, open, onClose, onMade }: { threadId: string; open: boolean; onClose: () => void; onMade?: (id: string, title: string) => void }) {
  const qc = useQueryClient(), toast = useToast(), [name, setName] = useState(""), [busy, setBusy] = useState(false);
  return (
    <Sheet open={open} onClose={onClose} title="new album" sub="everyone here can add to it">
      <Field value={name} onChangeText={setName} placeholder="name it, e.g. gunks trip" maxLength={60} autoFocus />
      <Button label="make it" loading={busy} disabled={name.trim().length < 2} onPress={async () => { setBusy(true); try { const id = await api.createChatAlbum(threadId, name); await qc.invalidateQueries({ queryKey: ["chatAlbums"] }); onMade?.(id, name.trim()); setName(""); onClose(); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); } }} />
    </Sheet>);
}
export function PhotoAlbums({ threadId, orgId, side }: { threadId: string; orgId: string; /** down the right side of a computer */ side?: boolean }) {
  const c = useColors(), [making, setMaking] = useState(false);
  const made = useRoomAlbums(threadId), events = useQuery({ queryKey: ["orgAlbums", orgId], queryFn: () => api.orgAlbums(orgId), staleTime: 60_000 });
  const first = (events.data ?? []).slice(0, 12).map((a) => a.photos[0] as unknown as { image_path?: string; path?: string } | string | undefined), paths = first.map((p) => (typeof p === "string" ? p : p?.image_path ?? p?.path ?? ""));
  const urls = useQuery({ queryKey: ["albumFronts", paths.join()], queryFn: () => api.albumUrls(paths.filter(Boolean)), enabled: paths.some(Boolean), staleTime: 1800_000 });
  const list: One[] = [...(made.data ?? []).map((a) => ({ id: a.id, title: a.title, n: a.count, pic: a.cover[0] ?? null, go: () => router.push(`/album/${a.id}` as never) })),
    ...(events.data ?? []).slice(0, 12).map((a, i) => ({ id: a.event_id, title: a.title, n: a.photos.length, pic: urls.data?.[paths[i]] ?? null, go: () => router.push(`/recap/${a.event_id}` as never) }))];
  const size = side ? "47%" : 76;
  const tile = (key: string, label: string, sub: string, pic: React.ReactNode, go: () => void) => (
    <Pressable key={key} accessibilityRole="button" accessibilityLabel={`${label}${sub ? `, ${sub}` : ""}`} onPress={go} style={({ pressed }) => ({ width: size as number, gap: 4, opacity: pressed ? 0.8 : 1 })}>
      <View style={{ aspectRatio: 1, borderRadius: rad.md, overflow: "hidden", backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}>{pic}</View>
      <T size={12.5} weight="bold" asis lines={1}>{label}</T>{side && sub ? <T size={12} color={c.muted2} style={{ marginTop: -3 }}>{sub}</T> : null}
    </Pressable>);
  const all = [tile("new", "new album", "", <Icon name="plus" size={20} color={c.ink} stroke={2.4} />, () => setMaking(true)), ...list.map((a) => tile(a.id, a.title, `${a.n} ${a.n === 1 ? "photo" : "photos"}`, <Pic path={a.pic} />, a.go))];
  return (
    <>
      {side ? <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 30, gap: 12 }}>
        <Row><T size={14} weight="bold" color={c.muted2} style={{ flex: 1 }}>albums</T></Row>
        <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 14 }}>{all}</View>
      </ScrollView> : <View style={{ borderBottomWidth: 1, borderBottomColor: c.div }}><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingHorizontal: 14, paddingVertical: 10 }}>{all}</ScrollView></View>}
      <NewAlbum threadId={threadId} open={making} onClose={() => setMaking(false)} onMade={(id) => router.push(`/album/${id}` as never)} />
    </>);
}
