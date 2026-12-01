import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Modal, Platform, Pressable, Share, View } from "react-native";
import { Icon } from "@/components/Icon";
import { ShareSheet, type Shareable } from "@/components/ShareSheet";
import { Button, Empty, Loading, Row, Screen, T, useToast } from "@/components/ui";
import { useEvent } from "@/hooks/data";
import * as api from "@/lib/api";
import { publicUrl } from "@/lib/supabase";
import { useColors } from "@/lib/theme";

/** Every photo from an event's recaps in one album, with a full-screen viewer. */
export default function Recap() {
  const c = useColors();
  const toast = useToast();
  const { id } = useLocalSearchParams<{ id: string }>();
  const ev = useEvent(id);
  const q = useQuery({ queryKey: ["recapPhotos", id], queryFn: () => api.recapPhotos(id), enabled: !!id });
  const [at, setAt] = useState<number | null>(null);
  const [sharing, setSharing] = useState<Shareable | null>(null);
  const photos = q.data ?? [];
  const cur = at === null ? null : photos[at];
  const title = (ev.data as any)?.title ?? "recap";
  const save = async () => {
    const uri = publicUrl("media", cur!.path)!;
    if (Platform.OS === "web") { const a = document.createElement("a"); a.href = uri; a.download = "rally-photo.jpg"; a.target = "_blank"; document.body.appendChild(a); a.click(); a.remove(); toast("opened · hold the photo to save it"); }
    else Share.share({ url: uri, message: uri }).catch(() => {});
  };
  return (
    <Screen title={title}>
      <Row><T size={13} weight="black" color={c.muted2} style={{ flex: 1 }}>{photos.length} photo{photos.length === 1 ? "" : "s"}</T><Pressable accessibilityLabel="Share recap" hitSlop={8} onPress={() => setSharing({ title: `${title} · recap`, link: `/recap/${id}` })}><T size={13} weight="bold" color={c.roseInk}>share recap</T></Pressable></Row>
      {q.isLoading ? <Loading /> : !photos.length ? <Empty title="no photos yet" sub="the host can post a recap from the event page" /> : (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {photos.map((p, i) => (
            <Pressable key={p.path} accessibilityLabel={`Photo ${i + 1}`} onPress={() => setAt(i)} style={{ width: i % 5 === 0 ? "100%" : "49%", flexGrow: 1, height: i % 5 === 0 ? 220 : 150, borderRadius: 14, overflow: "hidden", backgroundColor: c.soft }}>
              <Image source={{ uri: publicUrl("media", p.path)! }} style={{ flex: 1 }} contentFit="cover" />
            </Pressable>
          ))}
        </View>
      )}
      <Button kind="soft" label="back to the event" onPress={() => router.push(`/event/${id}`)} />
      <Modal visible={!!cur} transparent animationType="fade" onRequestClose={() => setAt(null)}>
        <View style={{ flex: 1, backgroundColor: "rgba(20,14,10,0.96)" }}>
          {cur ? <Image source={{ uri: publicUrl("media", cur.path)! }} style={{ flex: 1 }} contentFit="contain" /> : null}
          <Pressable accessibilityLabel="Previous photo" disabled={!at} onPress={() => setAt((at ?? 1) - 1)} style={{ position: "absolute", left: 0, top: 90, bottom: 110, width: "30%" }} />
          <Pressable accessibilityLabel="Next photo" disabled={at === photos.length - 1} onPress={() => setAt((at ?? 0) + 1)} style={{ position: "absolute", right: 0, top: 90, bottom: 110, width: "30%" }} />
          <Pressable accessibilityLabel="Close photo" hitSlop={12} onPress={() => setAt(null)} style={{ position: "absolute", top: 44, right: 16, width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(255,253,246,0.18)", alignItems: "center", justifyContent: "center" }}><Icon name="close" size={18} color="#fffdf6" /></Pressable>
          <View style={{ position: "absolute", left: 16, right: 16, bottom: 34, gap: 10 }}>
            <T size={13} color="#fffdf6" asis center>{(at ?? 0) + 1} of {photos.length}{cur?.by ? ` · from ${cur.by.split(" ")[0]}` : ""}</T>
            <Row gap={8}>
              <Pressable accessibilityLabel="Save photo" onPress={save} style={{ flex: 1, height: 46, borderRadius: 14, backgroundColor: "rgba(255,253,246,0.16)", alignItems: "center", justifyContent: "center" }}><T size={14} weight="bold" color="#fffdf6">save</T></Pressable>
              <Pressable accessibilityLabel="Comments" onPress={() => { const p = cur!; setAt(null); router.push(`/post/${p.post_id}`); }} style={{ flex: 1, height: 46, borderRadius: 14, backgroundColor: "rgba(255,253,246,0.16)", alignItems: "center", justifyContent: "center" }}><T size={14} weight="bold" color="#fffdf6">comments</T></Pressable>
              <Pressable accessibilityLabel="Send to friends" onPress={() => { setAt(null); setSharing({ title: `${title} · recap`, link: `/recap/${id}` }); }} style={{ flex: 1, height: 46, borderRadius: 14, backgroundColor: "#fffdf6", alignItems: "center", justifyContent: "center" }}><T size={14} weight="bold" color="#4E4440">send</T></Pressable>
            </Row>
          </View>
        </View>
      </Modal>
      <ShareSheet item={sharing} onClose={() => setSharing(null)} />
    </Screen>
  );
}
