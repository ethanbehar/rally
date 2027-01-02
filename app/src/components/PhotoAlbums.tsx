// A club's albums, in its photos channel: the ones people made there, and one for each event that has photos. Along the top
// on a phone; down the right side on a computer, where the people usually are.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Pressable, ScrollView, View } from "react-native";
import { DayButton, DayRange, daysWord, type Days } from "@/components/DayRange";
import { Icon } from "@/components/Icon";
import { Button, Field, Row, Sheet, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { friendlyError, signedUrl } from "@/lib/supabase";
import { fx, rad, useColors } from "@/lib/theme";

type One = { id: string; title: string; n: number; when?: string; link?: string | null; pic: string | null; go: () => void };
export const useRoomAlbums = (threadId: string) => useQuery({ queryKey: ["chatAlbums", threadId], queryFn: () => api.chatAlbums(threadId), enabled: !!threadId, staleTime: 30_000 });
export function AlbumPic({ path }: { path: string | null }) {
  const c = useColors(), [uri, setUri] = useState<string | null>(null);
  useEffect(() => { let on = true; if (!path) setUri(null); else if (/^https?:/.test(path)) setUri(path); else void signedUrl(path).then((u) => { if (on) setUri(u); }); return () => { on = false; }; }, [path]);
  return uri ? <Image source={{ uri }} style={{ width: "100%", height: "100%" }} contentFit="cover" transition={150} /> : <View style={{ flex: 1, width: "100%", alignItems: "center", justifyContent: "center" }}><Icon name="image" size={20} color={c.muted} /></View>;
}
const HOSTS: [RegExp, string][] = [[/photos\.app\.goo\.gl|photos\.google\.com/, "google photos"], [/icloud\.com/, "icloud"], [/drive\.google\.com/, "google drive"], [/dropbox\.com/, "dropbox"]];
/** where a linked album lives, in a word or two */
export const linkHome = (l: string) => HOSTS.find(([r]) => r.test(l))?.[1] ?? l.replace(/^https:\/\/(www\.)?/, "").split("/")[0];
/** makes one, or changes one: when it's from and its name on one line, and a link if the photos already live somewhere else */
export function NewAlbum({ threadId, edit, open, onClose, onMade }: { threadId: string; edit?: { id: string } & api.AlbumInfo; open: boolean; onClose: () => void; onMade?: (id: string, title: string) => void }) {
  const qc = useQueryClient(), toast = useToast(), [name, setName] = useState(""), [days, setDays] = useState<Days>({ from: null, to: null }), [cal, setCal] = useState(false), [link, setLink] = useState(""), [busy, setBusy] = useState(false);
  useEffect(() => { if (!open) return; setName(edit?.title ?? ""); setDays({ from: edit?.starts_on ?? null, to: edit?.ends_on ?? null }); setLink(edit?.link ?? ""); setCal(false); }, [open]);   // eslint-disable-line react-hooks/exhaustive-deps
  const url = link.trim() ? (/^https?:\/\//.test(link.trim()) ? link.trim().replace(/^http:/, "https:") : `https://${link.trim()}`) : null, odd = !!url && !/^https:\/\/[^\s/]+\.[^\s/]+\/\S+/.test(url);
  const save = async () => { setBusy(true); try { const info = { title: name, starts_on: days.from, ends_on: days.to, link: url }; const id = edit ? (await api.saveChatAlbum(edit.id, info), edit.id) : await api.createChatAlbum(threadId, info); await Promise.all([qc.invalidateQueries({ queryKey: ["chatAlbums"] }), qc.invalidateQueries({ queryKey: ["chatAlbum", id] })]); onMade?.(id, name.trim()); onClose(); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); } };
  return (
    <Sheet open={open} onClose={onClose} title={edit ? "edit album" : "new album"}>
      <Row gap={8}><DayButton value={days} open={cal} onPress={() => setCal(!cal)} /><View style={{ flex: 1 }}><Field value={name} onChangeText={setName} placeholder="gunks trip" maxLength={60} autoFocus={!edit} accessibilityLabel="Its name" /></View></Row>
      {cal ? <DayRange value={days} onChange={setDays} /> : null}
      <Field value={link} onChangeText={setLink} placeholder="google photos link, if it's already there" autoCapitalize="none" autoCorrect={false} keyboardType="url" maxLength={500} accessibilityLabel="A link to the album somewhere else" />
      <Button label={edit ? "save" : "make it"} loading={busy} disabled={name.trim().length < 2 || odd} onPress={save} />
    </Sheet>);
}
export function PhotoAlbums({ threadId, orgId, side }: { threadId: string; orgId: string; /** down the right side of a computer */ side?: boolean }) {
  const c = useColors(), [making, setMaking] = useState(false);
  const made = useRoomAlbums(threadId), events = useQuery({ queryKey: ["orgAlbums", orgId], queryFn: () => api.orgAlbums(orgId), staleTime: 60_000 });
  const first = (events.data ?? []).slice(0, 12).map((a) => a.photos[0] as unknown as { image_path?: string; path?: string } | string | undefined), paths = first.map((p) => (typeof p === "string" ? p : p?.image_path ?? p?.path ?? ""));
  const urls = useQuery({ queryKey: ["albumFronts", paths.join()], queryFn: () => api.albumUrls(paths.filter(Boolean)), enabled: paths.some(Boolean), staleTime: 1800_000 });
  const list: One[] = [...(made.data ?? []).map((a) => ({ id: a.id, title: a.title, n: a.count, when: daysWord(a.starts_on, a.ends_on), link: a.link, pic: a.cover[0] ?? null, go: () => router.push(`/album/${a.id}` as never) })),
    ...(events.data ?? []).slice(0, 12).map((a, i) => ({ id: a.event_id, title: a.title, n: a.photos.length, pic: urls.data?.[paths[i]] ?? null, go: () => router.push(`/recap/${a.event_id}` as never) }))];
  // each one is its picture, with its name on it. one with nothing in it yet is a soft color and a camera
  const tile = (key: string, label: string, sub: string, pic: string | null, go: () => void, add?: boolean) => (
    <Pressable key={key} accessibilityRole="button" accessibilityLabel={`${label}${sub ? `, ${sub}` : ""}`} onPress={go} style={({ pressed }) => ({ width: side ? ("47.5%" as unknown as number) : add ? 92 : 148, height: side ? 112 : 96, borderRadius: rad.md, overflow: "hidden", backgroundColor: c.soft, opacity: pressed ? 0.85 : 1 })}>
      {add ? <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 7 }}><Icon name="plus" size={17} color={c.ink} stroke={2.4} /><T size={12.5} weight="bold">{label}</T></View> : <>
        {pic ? <AlbumPic path={pic} /> : <LinearGradient colors={[fx.washSlate, fx.washSage, fx.washTan]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1, alignItems: "center", justifyContent: "center", paddingBottom: 16 }}><Icon name="camera" size={20} color="rgba(255,253,246,0.85)" /></LinearGradient>}
        <LinearGradient pointerEvents="none" colors={["rgba(20,14,10,0)", "rgba(20,14,10,0.72)"]} locations={[0.35, 1]} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
        <View pointerEvents="none" style={{ position: "absolute", left: 10, right: 10, bottom: 8 }}><T size={13.5} weight="black" asis lines={1} color={fx.cream}>{label}</T><T size={11.5} weight="semi" color="rgba(255,253,246,0.85)">{sub}</T></View>
      </>}
    </Pressable>);
  const all = [tile("new", "new album", "", null, () => setMaking(true), true), ...list.map((a) => tile(a.id, a.title, [a.when, a.n ? `${a.n} ${a.n === 1 ? "photo" : "photos"}` : a.link ? linkHome(a.link) : "empty"].filter(Boolean).join(" · "), a.pic, a.go))];
  return (
    <>
      {side ? <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 30, gap: 12 }}>
        <Row><T size={14} weight="bold" color={c.muted2} style={{ flex: 1 }}>albums</T></Row>
        <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 12 }}>{all}</View>
      </ScrollView> : <View style={{ borderBottomWidth: 1, borderBottomColor: c.div }}><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingHorizontal: 14, paddingVertical: 10 }}>{all}</ScrollView></View>}
      <NewAlbum threadId={threadId} open={making} onClose={() => setMaking(false)} onMade={(id) => router.push(`/album/${id}` as never)} />
    </>);
}
