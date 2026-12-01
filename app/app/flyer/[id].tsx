import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, Share, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Icon } from "@/components/Icon";
import { Avatar, Button, Loading, Row, T } from "@/components/ui";
import { useEvent } from "@/hooks/data";
import { clock } from "@/lib/format";
import { publicUrl } from "@/lib/supabase";
import { useColors } from "@/lib/theme";

const STYLES: { name: string; wash: [string, string, string]; ink: string }[] = [
  { name: "sage", wash: ["#93BFB0", "#AFAFA3", "#D2A2A6"], ink: "#FFFBF2" },
  { name: "dusk", wash: ["#8E9AB8", "#8FA89A", "#B9A083"], ink: "#FFFBF2" },
  { name: "butter", wash: ["#FFF0C4", "#F7DFA6", "#F2C99A"], ink: "#4E4440" },
  { name: "ink", wash: ["#4E4440", "#5d5049", "#6b5a50"], ink: "#FFFBF2" },
];

/** Flyer maker: turns an event into a poster in a few styles. Screenshot it, or share the link. */
export default function Flyer() {
  const c = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useEvent(id);
  const [style, setStyle] = useState(0);
  const [photo, setPhoto] = useState(true);
  if (!q.data) return <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}><Loading /></SafeAreaView>;
  const e = q.data;
  const st = STYLES[style];
  const host = e.org?.name ?? e.host?.full_name ?? "rally";
  const d = new Date(e.starts_at);
  const cover = photo ? publicUrl("media", e.cover_path) : null;
  const ink = cover ? "#FFFBF2" : st.ink;
  const link = `${process.env.EXPO_PUBLIC_DOMAIN}/e/${e.id}`;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <Row style={{ padding: 10 }}>
        <Pressable accessibilityLabel="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace(`/event/${e.id}`))} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}><Icon name="back" size={18} color={c.ink} /></Pressable>
        <T size={20} weight="display" style={{ flex: 1 }}>flyer</T>
      </Row>
      <View style={{ flex: 1, paddingHorizontal: 20, justifyContent: "center" }}>
        <View style={{ aspectRatio: 4 / 5, borderRadius: 22, overflow: "hidden", shadowColor: "#28140a", shadowOpacity: 0.18, shadowRadius: 18, shadowOffset: { width: 0, height: 10 } }}>
          <LinearGradient colors={st.wash} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
          {cover ? <Image source={{ uri: cover }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" /> : null}
          {cover ? <LinearGradient colors={["rgba(30,20,15,0.35)", "rgba(30,20,15,0.05)", "rgba(30,20,15,0.8)"]} locations={[0, 0.4, 1]} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} /> : null}
          <View style={{ flex: 1, padding: 22, justifyContent: "space-between" }}>
            <Row><Avatar name={host} path={e.org?.logo_path ?? e.host?.avatar_path} size={34} square={!!e.org} /><T size={15} weight="black" color={ink} asis style={{ flex: 1 }}>{host}</T></Row>
            <View style={{ gap: 8 }}>
              {e.free_note ? <View style={{ alignSelf: "flex-start", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, backgroundColor: "#FFF0C4" }}><T size={13} weight="black" color="#8A5A12">{e.free_note}</T></View> : null}
              <T size={e.title.length > 28 ? 34 : 46} weight="display" color={ink} asis style={{ lineHeight: e.title.length > 28 ? 38 : 50 }}>{e.title}</T>
              <View style={{ height: 3, width: 56, borderRadius: 2, backgroundColor: ink }} />
              <T size={20} weight="display" color={ink}>{d.toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric" })} · {clock(d)}</T>
              {e.location_name ? <T size={17} weight="bold" color={ink} asis>{e.location_name}</T> : null}
              <T size={12.5} weight="bold" color={ink} asis style={{ opacity: 0.9, marginTop: 6 }}>{link}</T>
            </View>
          </View>
        </View>
      </View>
      <View style={{ padding: 16, gap: 12 }}>
        <Row gap={8}>
          {STYLES.map((x, i) => (
            <Pressable key={x.name} accessibilityLabel={`${x.name} style`} accessibilityState={{ selected: style === i }} onPress={() => setStyle(i)} style={{ flex: 1, height: 44, borderRadius: 12, overflow: "hidden", borderWidth: 2.5, borderColor: style === i ? c.ink : "transparent" }}>
              <LinearGradient colors={x.wash} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1 }} />
            </Pressable>
          ))}
          {e.cover_path ? <Pressable accessibilityLabel="Use the event photo" onPress={() => setPhoto(!photo)} style={{ width: 54, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: photo ? c.ink : c.soft }}><Icon name="camera" size={18} color={photo ? c.bg : c.ink} /></Pressable> : null}
        </Row>
        <Button icon="share" label="share the link" onPress={() => Share.share({ message: `${e.title} · https://${link}` }).catch(() => {})} />
        <T size={12} color={c.muted2} center>screenshot the flyer to post or print it</T>
      </View>
    </SafeAreaView>
  );
}
