import { pol } from "@/lib/frost";
// One moment album: everyone's photos in a tight grid like a camera roll, swipe through them full screen, and add
// several of yours at once while it's open (30 each; it takes photos for two weeks).
import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, View, useWindowDimensions } from "react-native";
import { ReportSheet } from "@/components/ReportSheet";
import { PhotoSwiper, SwipeButton } from "@/components/PhotoSwiper";
import { Button, Empty, Loading, Screen, T, useToast, useCanModerate } from "@/components/ui";
import * as api from "@/lib/api";
import { friendlyError, publicUrl, uploadImage } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";

export default function MomentPage() {
  const canMod = useCanModerate();   // a mod removes (marked) instead of reporting to themselves
  const c = useColors();
  const toast = useToast();
  const { width } = useWindowDimensions();
  const { id } = useLocalSearchParams<{ id: string }>();
  const list = useQuery({ queryKey: ["moments"], queryFn: api.momentsList });
  const photos = useQuery({ queryKey: ["momentPhotos", id], queryFn: () => api.momentPhotos(id!), enabled: !!id });
  const role = useQuery({ queryKey: ["myRole"], queryFn: api.myRole });
  const [busy, setBusy] = useState(false);
  const [at, setAt] = useState<number | null>(null);
  const [going, setGoing] = useState(0);
  const [rep, setRep] = useState<{ id: string; name: string } | null>(null);
  const m = (list.data ?? []).find((x) => x.id === id);
  if (list.isLoading) return <Screen title="moment"><Loading /></Screen>;
  if (!m) return <Screen title="moment"><Empty title="that album isn't here" /></Screen>;
  const W = Math.min(width, 520) - 32, cell = Math.floor((W - 4) / 3);
  const left = m.left ?? 30;
  const all = photos.data ?? [];
  const add = async () => {
    if (!left) { toast("that's your 30 for this album"); return; }
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8, allowsMultipleSelection: true, selectionLimit: left });
    if (r.canceled || !r.assets.length) return;
    const picked = r.assets.slice(0, left);
    setBusy(true); setGoing(picked.length);
    let n = 0;
    try {
      for (const a of picked) { await api.momentAdd(m.id, await uploadImage("media", a.uri, "moments")); n++; setGoing(picked.length - n); }
      toast(n === 1 ? "added" : `added ${n} photos`);
    } catch (e) { toast(n ? `added ${n} · ${friendlyError(e)}` : friendlyError(e)); }
    finally { setBusy(false); setGoing(0); photos.refetch(); list.refetch(); }
  };
  const mod = role.data === "admin" || role.data === "mod";
  return (
    <Screen title={m.title}>
      {m.blurb ? <T size={14} color={c.muted2} asis>{m.blurb}</T> : null}
      <T size={13} color={c.muted2}>{all.length} photo{all.length === 1 ? "" : "s"}{m.open ? ` · ${left ? `you can add ${left} more` : "you've added your 30"}` : " · closed, here to look back on"}</T>
      {m.open ? <Button icon="camera" label={going ? `adding · ${going} to go` : "add photos"} loading={busy && !going} disabled={!left} onPress={add} /> : null}
      {photos.isLoading ? <Loading /> : !all.length ? <Empty title="no photos yet" sub={m.open ? "yours can be the first" : undefined} /> : (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 2, borderRadius: rad.md, overflow: "hidden" }}>
          {all.map((p, i) => (
            <Pressable key={p.id} accessibilityLabel={`Photo by ${p.name}`} onPress={() => setAt(i)} style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}>
              <Image source={{ uri: publicUrl("media", p.image_path)! }} style={{ width: cell, height: cell, ...pol(c, c.soft)}} contentFit="cover" transition={120} recyclingKey={p.id} />
            </Pressable>
          ))}
        </View>
      )}
      <PhotoSwiper photos={all.map((p) => ({ key: p.id, path: p.image_path, by: p.mine ? "you" : p.name, caption: p.caption }))} at={at} onAt={setAt} onClose={() => setAt(null)}
        actions={(_, i) => { const p = all[i]; if (!p) return null; return (
          <>
            {p.mine ? null : <SwipeButton label="profile" icon="people" onPress={() => { setAt(null); router.push(`/u/${p.user_id}`); }} />}
            {p.mine || mod ? <SwipeButton label={p.mine ? "remove" : "take down"} icon="trash" onPress={async () => { setAt(null); try { await api.momentPhotoRemove(p.id); photos.refetch(); list.refetch(); toast("removed"); } catch (e) { toast(friendlyError(e)); } }} /> : null}
            {p.mine ? null : <SwipeButton label={canMod ? "remove" : "report"} icon={canMod ? "trash" : "flag"} onPress={() => { setAt(null); setRep({ id: p.id, name: p.name }); }} />}
          </>
        ); }} />
      <ReportSheet target={rep ? { type: "album_photo", id: rep.id, name: rep.name } : null} onClose={() => setRep(null)} />
    </Screen>
  );
}
