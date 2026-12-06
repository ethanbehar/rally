import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Modal, Platform, Pressable, Share, View, useWindowDimensions } from "react-native";
import { Icon } from "@/components/Icon";
import { ShareSheet, type Shareable } from "@/components/ShareSheet";
import { Avatar, Empty, Loading, Row, Screen, T, useToast } from "@/components/ui";
import { useEvent } from "@/hooks/data";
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
  const photos = q.data ?? [];
  useEffect(() => { if (atIn != null && photos.length) setAt(Math.min(Number(atIn) || 0, photos.length - 1)); }, [atIn, photos.length]);
  const cur = at === null ? null : photos[at];
  const e = ev.data as any;
  const title = e?.title ?? "recap";
  const host = e?.org?.name ?? e?.host?.full_name ?? null;
  const who = [...new Map(photos.filter((p) => p.by_id).map((p) => [p.by_id!, { name: p.by ?? "someone", path: p.by_path }])).values()];
  const W = Math.min(width, 560);
  const sq = (W - 32 - 6) / 3;
  const save = async () => {
    const uri = publicUrl("media", cur!.path)!;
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
      {/* who it was, when, and everyone who added photos */}
      <Pressable onPress={() => router.push(`/event/${id}`)} style={{ gap: 4 }}>
        <T size={13} color={c.muted2} asis>{e?.starts_at ? new Date(e.starts_at).toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric" }).toLowerCase() : ""}{host ? ` · ${host}` : ""}{e?.location_name ? ` · ${e.location_name}` : ""}</T>
      </Pressable>
      {photos.length ? (
        <Row gap={8}>
          <Row gap={0}>{who.slice(0, 5).map((p, i) => <View key={i} style={{ marginLeft: i ? -8 : 0, borderRadius: rad.md, borderWidth: 2, borderColor: c.bg }}><Avatar name={p.name} path={p.path} size={24} /></View>)}</Row>
          <T size={13} weight="bold" style={{ flex: 1 }}>{photos.length} photo{photos.length === 1 ? "" : "s"}{who.length ? ` from ${who.length} ${who.length === 1 ? "person" : "people"}` : ""}</T>
        </Row>
      ) : null}
      {e && new Date(e.starts_at).getTime() < Date.now() ? <Pressable accessibilityRole="button" disabled={busy} onPress={add} style={({ pressed }) => ({ height: 46, borderRadius: rad.md, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: pressed ? fx.inkDeep : c.ink, opacity: busy ? 0.6 : 1 })}>
        <Icon name="plus" size={16} color={c.bg} stroke={2.4} /><T size={14.5} weight="bold" color={c.bg}>{busy ? "adding…" : "add your photos"}</T>
      </Pressable> : null}
      {q.isLoading ? <Loading /> : !photos.length ? <Empty title="no photos yet" sub="anyone who went can add theirs" /> : (
        // the first photo big, then a tight grid like a camera roll
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 3, borderRadius: rad.lg, overflow: "hidden" }}>
          {photos.map((p, i) => (
            <Pressable key={p.path + i} accessibilityLabel={`Photo ${i + 1}`} onPress={() => setAt(i)} style={({ pressed }) => ({ width: i === 0 ? W - 32 : sq, height: i === 0 ? Math.round((W - 32) * 0.75) : sq, backgroundColor: c.soft, opacity: pressed ? 0.85 : 1 })}>
              <Image source={{ uri: publicUrl("media", p.path)! }} style={{ flex: 1 }} contentFit="cover" transition={150} />
            </Pressable>
          ))}
        </View>
      )}
      <Modal visible={!!cur} transparent animationType="fade" onRequestClose={() => setAt(null)}>
        <View style={{ flex: 1, backgroundColor: "rgba(20,14,10,0.97)" }}>
          {cur ? <Image source={{ uri: publicUrl("media", cur.path)! }} style={{ flex: 1 }} contentFit="contain" transition={120} /> : null}
          <Pressable accessibilityLabel="Previous photo" disabled={!at} onPress={() => setAt((at ?? 1) - 1)} style={{ position: "absolute", left: 0, top: 90, bottom: 110, width: "30%" }} />
          <Pressable accessibilityLabel="Next photo" disabled={at === photos.length - 1} onPress={() => setAt((at ?? 0) + 1)} style={{ position: "absolute", right: 0, top: 90, bottom: 110, width: "30%" }} />
          <Row style={{ position: "absolute", top: 44, left: 16, right: 16 }}>
            {cur?.by ? <Row gap={8} style={{ flex: 1 }}><Avatar name={cur.by} path={cur.by_path} size={28} /><T size={13.5} weight="bold" color={fx.cream} asis>{cur.by.split(" ")[0]}</T><T size={12.5} color="rgba(255,253,246,0.6)">{(at ?? 0) + 1} of {photos.length}</T></Row> : <View style={{ flex: 1 }} />}
            <Pressable accessibilityLabel="Close photo" hitSlop={12} onPress={() => setAt(null)} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(255,253,246,0.18)", alignItems: "center", justifyContent: "center" }}><Icon name="close" size={18} color={fx.cream} /></Pressable>
          </Row>
          <Row gap={8} style={{ position: "absolute", left: 16, right: 16, bottom: 34 }}>
            <Pressable accessibilityLabel="Save photo" onPress={save} style={{ flex: 1, height: 46, borderRadius: rad.md, backgroundColor: "rgba(255,253,246,0.16)", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 }}><Icon name="download" size={15} color={fx.cream} /><T size={14} weight="bold" color={fx.cream}>save</T></Pressable>
            <Pressable accessibilityLabel="Comments" onPress={() => { const p = cur!; setAt(null); router.push(`/post/${p.post_id}`); }} style={{ flex: 1, height: 46, borderRadius: rad.md, backgroundColor: "rgba(255,253,246,0.16)", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 }}><Icon name="chat" size={15} color={fx.cream} /><T size={14} weight="bold" color={fx.cream}>comments</T></Pressable>
            <Pressable accessibilityLabel="Send to friends" onPress={() => { setAt(null); setSharing({ title: `${title} · photos`, link: `/recap/${id}` }); }} style={{ flex: 1, height: 46, borderRadius: rad.md, backgroundColor: fx.cream, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 }}><Icon name="send" size={14} color={fx.ink} /><T size={14} weight="bold" color={fx.ink}>send</T></Pressable>
          </Row>
        </View>
      </Modal>
      <ShareSheet item={sharing} onClose={() => setSharing(null)} />
    </Screen>
  );
}
