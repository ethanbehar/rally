// One moment album: everyone's photos, newest first, and adding yours while it's open.
import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, View, useWindowDimensions } from "react-native";
import { ReportSheet } from "@/components/ReportSheet";
import { Button, Empty, Loading, Screen, Sheet, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { friendlyError, publicUrl, uploadImage } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";

export default function MomentPage() {
  const c = useColors();
  const toast = useToast();
  const { width } = useWindowDimensions();
  const { id } = useLocalSearchParams<{ id: string }>();
  const list = useQuery({ queryKey: ["moments"], queryFn: api.momentsList });
  const photos = useQuery({ queryKey: ["momentPhotos", id], queryFn: () => api.momentPhotos(id!), enabled: !!id });
  const role = useQuery({ queryKey: ["myRole"], queryFn: api.myRole });
  const [busy, setBusy] = useState(false);
  const [pick, setPick] = useState<api.MomentPhoto | null>(null);
  const [rep, setRep] = useState<{ id: string; name: string } | null>(null);
  const m = (list.data ?? []).find((x) => x.id === id);
  if (list.isLoading) return <Screen title="moment"><Loading /></Screen>;
  if (!m) return <Screen title="moment"><Empty title="that album isn't here" /></Screen>;
  const W = Math.min(width, 520) - 32, cell = Math.floor((W - 8) / 3);
  const add = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 });
    if (r.canceled) return;
    setBusy(true);
    try { await api.momentAdd(m.id, await uploadImage("media", r.assets[0].uri, "moments")); photos.refetch(); list.refetch(); toast("added"); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  const mod = role.data === "admin" || role.data === "mod";
  return (
    <Screen title={m.title}>
      {m.blurb ? <T size={14} color={c.muted2} asis>{m.blurb}</T> : null}
      {m.open ? <Button label="add a photo" loading={busy} onPress={add} /> : <T size={13} weight="bold" color={c.muted2}>this album is closed. it stays here to look back on</T>}
      {photos.isLoading ? <Loading /> : !(photos.data ?? []).length ? <Empty title="no photos yet" sub={m.open ? "yours can be the first" : undefined} /> : (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4 }}>
          {(photos.data ?? []).map((p) => (
            <Pressable key={p.id} accessibilityLabel={`Photo by ${p.name}`} onPress={() => setPick(p)}>
              <Image source={{ uri: publicUrl("media", p.image_path)! }} style={{ width: cell, height: cell, borderRadius: rad.sm, backgroundColor: c.soft }} contentFit="cover" />
            </Pressable>
          ))}
        </View>
      )}
      <Sheet open={!!pick} onClose={() => setPick(null)} title={pick ? (pick.mine ? "your photo" : `by ${pick.name}`) : ""}>
        {pick ? (
          <>
            <Image source={{ uri: publicUrl("media", pick.image_path)! }} style={{ width: "100%", height: Math.min(W, 380), borderRadius: rad.lg, backgroundColor: c.soft }} contentFit="contain" />
            {pick.caption ? <T size={14} asis center>{pick.caption}</T> : null}
            {pick.mine ? null : <Button kind="soft" label="see their profile" onPress={() => { const u = pick.user_id; setPick(null); router.push(`/u/${u}`); }} />}
            {pick.mine || mod ? <Button kind="outline" label={pick.mine ? "remove my photo" : "take it down"} onPress={async () => { const pid = pick.id; setPick(null); try { await api.momentPhotoRemove(pid); photos.refetch(); list.refetch(); toast("removed"); } catch (e) { toast(friendlyError(e)); } }} /> : null}
            {pick.mine ? null : <T size={13} weight="bold" color={c.muted2} center onPress={() => { const t = { id: pick.user_id, name: pick.name }; setPick(null); setRep(t); }}>report this</T>}
          </>
        ) : null}
      </Sheet>
      <ReportSheet target={rep ? { type: "profile", id: rep.id, name: rep.name } : null} onClose={() => setRep(null)} />
    </Screen>
  );
}
