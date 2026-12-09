import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Linking, Platform, Pressable, Share, View, useWindowDimensions } from "react-native";
import { PhotoSwiper, SwipeButton } from "@/components/PhotoSwiper";
import { Icon } from "@/components/Icon";
import { EventCover } from "@/components/EventCover";
import { GradTile } from "@/components/GradTile";
import { frost } from "@/lib/frost";
import { ShareSheet, type Shareable } from "@/components/ShareSheet";
import { Avatar, Button, Field, Loading, Row, Screen, Sheet, T, useToast } from "@/components/ui";
import { useEvent, useMe } from "@/hooks/data";
import * as api from "@/lib/api";
import { addPhotosTo } from "@/lib/addPhotos";
import { friendlyError, publicUrl } from "@/lib/supabase";
import { useColors, rad, fx } from "@/lib/theme";

/** An event's album: everyone's photos together, who added them, adding yours, and a full-screen viewer. */
export default function Recap() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const { width } = useWindowDimensions();
  const { id, at: atIn } = useLocalSearchParams<{ id: string; at?: string }>();
  const ev = useEvent(id);
  const q = useQuery({ queryKey: ["recapPhotos", id], queryFn: () => api.recapPhotos(id), enabled: !!id });
  const [at, setAt] = useState<number | null>(null);
  const [sharing, setSharing] = useState<Shareable | null>(null);
  const [busy, setBusy] = useState(false);
  const [linking, setLinking] = useState(false);
  const [link, setLink] = useState("");
  const me = useMe();
  const photos = q.data ?? [];
  useEffect(() => { if (atIn != null && photos.length) setAt(Math.min(Number(atIn) || 0, photos.length - 1)); }, [atIn, photos.length]);
  const e = ev.data as any;
  const title = e?.title ?? "recap";
  // whoever hosts it (the server also lets its org's officers)
  const canLink = !!e && !!me.data && (e.host_user_id === me.data.id || e.created_by === me.data.id);
  const host = e?.org?.name ?? e?.host?.full_name ?? null;
  const who = [...new Map(photos.filter((p) => p.by_id).map((p) => [p.by_id!, { name: p.by ?? "someone", path: p.by_path }])).values()];
  const W = Math.min(width, 560);
  const sq = (W - 32 - 6) / 3;
  const save = async (i: number) => {
    const uri = publicUrl("media", photos[i].path)!;
    if (Platform.OS === "web") { const a = document.createElement("a"); a.href = uri; a.download = "rally-photo.jpg"; a.target = "_blank"; document.body.appendChild(a); a.click(); a.remove(); toast("opened · hold the photo to save it"); }
    else Share.share({ url: uri, message: uri }).catch(() => {});
  };
  const add = async () => {
    setBusy(true);
    try { const n = await addPhotosTo(id, (k) => toast(`adding ${k} photo${k === 1 ? "" : "s"}`)); if (n) { toast("added to the album"); q.refetch(); qc.invalidateQueries({ queryKey: ["orgAlbums"] }); } }
    catch (er) { toast(friendlyError(er)); } finally { setBusy(false); }
  };
  return (
    <Screen title={title} right={<Pressable accessibilityLabel="Share album" hitSlop={8} onPress={() => setSharing({ title: `${title} · photos`, link: `/recap/${id}` })}><Icon name="share" size={19} color={c.ink} /></Pressable>}>
      {/* the new style: the first photo big under a frosted card with when, who put it on, and who added photos */}
      <View style={{ height: photos.length ? 300 : 170, borderRadius: rad.lg, overflow: "hidden", backgroundColor: c.soft }}>
        {photos.length ? (
          <Pressable accessibilityLabel="Open the first photo" onPress={() => setAt(0)} style={{ flex: 1 }}>
            <Image source={{ uri: publicUrl("media", photos[0].path)! }} style={{ flex: 1 }} contentFit="cover" transition={150} />
          </Pressable>
        ) : e ? <EventCover e={e} /> : null}
        <Pressable onPress={() => router.push(`/event/${id}`)} style={[{ position: "absolute", left: 10, right: 10, bottom: 10, borderRadius: rad.md, padding: 12, gap: 6 }, frost(c.card) as any]}>
          <T size={13} color={c.muted2} asis lines={2}>{e?.starts_at ? new Date(e.starts_at).toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric" }).toLowerCase() : ""}{host ? ` · ${host}` : ""}{e?.location_name ? ` · ${e.location_name}` : ""}</T>
          {photos.length ? (
            <Row gap={8}>
              <Row gap={0}>{who.slice(0, 5).map((p, i) => <View key={i} style={{ marginLeft: i ? -8 : 0, borderRadius: rad.md, borderWidth: 2, borderColor: c.card }}><Avatar name={p.name} path={p.path} size={24} /></View>)}</Row>
              <T size={13.5} weight="bold" style={{ flex: 1 }}>{photos.length} photo{photos.length === 1 ? "" : "s"}{who.length ? ` from ${who.length} ${who.length === 1 ? "person" : "people"}` : ""}</T>
              <Icon name="chevron" size={12} color={c.muted} />
            </Row>
          ) : <T size={13.5} weight="bold">no photos yet · anyone who went can add theirs</T>}
        </Pressable>
      </View>
      {e && new Date(e.starts_at).getTime() < Date.now() ? <Pressable accessibilityRole="button" disabled={busy} onPress={add} style={({ pressed }) => ({ height: 46, borderRadius: rad.md, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: pressed ? fx.inkDeep : c.ink, opacity: busy ? 0.6 : 1 })}>
        <Icon name="plus" size={16} color={c.bg} stroke={2.4} /><T size={14.5} weight="bold" color={c.bg}>{busy ? "adding…" : "add your photos"}</T>
      </Pressable> : null}
      {e?.album_link ? (
        <Pressable accessibilityRole="link" onPress={() => Linking.openURL(e.album_link).catch(() => {})} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 10, borderRadius: rad.md, backgroundColor: pressed ? c.press : c.card })}>
          <GradTile hue="blue" size={36} radius={rad.sm} icon="external" iconSize={15} iconColor={c.card} />
          <View style={{ flex: 1 }}><T size={14} weight="bold">more photos on Google Photos</T><T size={12} color={c.muted2}>the group's own album</T></View>
          {canLink ? <T size={12.5} weight="bold" color={c.muted2} onPress={() => setLinking(true)}>change</T> : <Icon name="chevron" size={12} color={c.muted} />}
        </Pressable>
      ) : canLink ? <T size={13} weight="bold" color={c.muted2} onPress={() => setLinking(true)}>already have a Google Photos album? link it here</T> : null}
      {/* the host picks who sees the photos; whoever added one always sees the album */}
      {canLink ? (
        <Row gap={6}>
          <T size={13} weight="bold" color={c.muted2} style={{ flex: 1 }}>who sees these</T>
          {(["everyone", "went"] as const).map((w) => {
            const on = ((e as any)?.album_who ?? "everyone") === w;
            return (
              <Pressable key={w} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={async () => { if (on) return; try { await api.eventAlbumWho(id, w); qc.invalidateQueries({ queryKey: ["event", id] }); toast(w === "went" ? "only people who went see these now" : "everyone can see these now"); } catch (er) { toast(friendlyError(er)); } }}
                style={{ height: 30, paddingHorizontal: 11, borderRadius: rad.sm, justifyContent: "center", backgroundColor: on ? c.ink : c.soft }}>
                <T size={12.5} weight="bold" color={on ? c.bg : c.ink}>{w === "went" ? "people who went" : "everyone"}</T>
              </Pressable>
            );
          })}
        </Row>
      ) : null}
      <Sheet open={linking} onClose={() => setLinking(false)} title="link a Google Photos album" sub="open the album in Google Photos, tap share, and copy its link. everyone here can open it.">
        <Field value={link} onChangeText={setLink} placeholder="https://photos.app.goo.gl/…" autoCapitalize="none" autoCorrect={false} />
        <Button label="save the link" disabled={!/^https:\/\/(photos\.app\.goo\.gl|photos\.google\.com)\//.test(link.trim())} onPress={async () => { try { await api.eventAlbumLink(id, link.trim()); setLinking(false); qc.invalidateQueries({ queryKey: ["event", id] }); toast("linked"); } catch (er) { toast(friendlyError(er)); } }} />
        {e?.album_link ? <Button kind="danger" label="take the link off" onPress={async () => { try { await api.eventAlbumLink(id, null); setLinking(false); qc.invalidateQueries({ queryKey: ["event", id] }); } catch (er) { toast(friendlyError(er)); } }} /> : null}
      </Sheet>
      {q.isLoading ? <Loading /> : photos.length < 2 ? null : (
        // the rest in a tight grid like a camera roll (the first is the big one up top)
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 3, borderRadius: rad.lg, overflow: "hidden" }}>
          {photos.slice(1).map((p, j) => { const i = j + 1; return (
            <Pressable key={p.path + i} accessibilityLabel={`Photo ${i + 1}`} onPress={() => setAt(i)} style={({ pressed }) => ({ width: sq, height: sq, backgroundColor: c.soft, opacity: pressed ? 0.85 : 1 })}>
              <Image source={{ uri: publicUrl("media", p.path)! }} style={{ flex: 1 }} contentFit="cover" transition={150} />
            </Pressable>
          ); })}
        </View>
      )}
      <PhotoSwiper photos={photos.map((p, i) => ({ key: p.path + i, path: p.path, by: p.by, byPath: p.by_path }))} at={at} onAt={setAt} onClose={() => setAt(null)}
        actions={(_, i) => (
          <>
            <SwipeButton label="save" icon="download" onPress={() => save(i)} />
            <SwipeButton label="comments" icon="chat" onPress={() => { const p = photos[i]; setAt(null); router.push(`/post/${p.post_id}`); }} />
            <SwipeButton label="send" icon="share" main onPress={() => { setAt(null); setSharing({ title: `${title} · photos`, link: `/recap/${id}` }); }} />
          </>
        )} />
      <ShareSheet item={sharing} onClose={() => setSharing(null)} />
    </Screen>
  );
}
