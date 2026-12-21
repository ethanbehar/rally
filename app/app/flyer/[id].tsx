import { pol } from "@/lib/frost";
import { Appear } from "@/components/ui";
import { shareUrl } from "@/lib/shareUrl";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Icon } from "@/components/Icon";
import { Avatar, Button, Loading, Row, T } from "@/components/ui";
import { useEvent } from "@/hooks/data";
import { clock } from "@/lib/format";
import { publicUrl } from "@/lib/supabase";
import { useColors, rad, fx } from "@/lib/theme";

import { QR } from "@/components/QR";
import { TextInput } from "react-native";
const STYLES: { name: string; wash: [string, string, string]; ink: string }[] = [
  { name: "sage", wash: [fx.washSea, "#AFAFA3", fx.washRose], ink: fx.creamWarm },
  { name: "dusk", wash: [fx.washSlate, fx.washSage, fx.washTan], ink: fx.creamWarm },
  { name: "butter", wash: [fx.butter, "#F7DFA6", "#F2C99A"], ink: fx.ink },
  { name: "ink", wash: [fx.ink, "#5d5049", "#6b5a50"], ink: fx.creamWarm },
  { name: "rose", wash: ["#F6B3BC", "#F3C6B0", "#F8E3A8"], ink: fx.ink },
  { name: "sky", wash: [fx.sky, "#B8C8F0", "#D9B8E8"], ink: fx.ink },
];

/** Flyer maker: turns an event into a poster in a few styles. Screenshot it, or share the link. */
export default function Flyer() {
  const c = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useEvent(id);
  const [style, setStyle] = useState(0);
  const [photo, setPhoto] = useState(true);
  const [font, setFont] = useState(0);
  const [bump, setBump] = useState(0);
  const [align, setAlign] = useState<"left" | "center" | "right">("left");
  const [tagline, setTagline] = useState("");
  const [qr, setQr] = useState(false);
  const [dark, setDark] = useState<boolean | null>(null);
  if (!q.data) return <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}><Loading /></SafeAreaView>;
  const e = q.data;
  const st = STYLES[style];
  const host = e.org?.name ?? e.host?.full_name ?? "rally";
  const d = new Date(e.starts_at);
  const cover = photo ? publicUrl("media", e.cover_path) : null;
  const ink = dark === null ? (cover ? fx.creamWarm : st.ink) : dark ? fx.ink : fx.creamWarm;
  const FONTS = [["bold", "Outfit_700Bold"], ["clean", "Figtree_700Bold"], ["hand", "Caveat_700Bold"]] as const;
  const face = FONTS[font][1];
  const base = (e.title.length > 28 ? 34 : 46) + bump * 4 + (font === 2 ? 8 : 0);
  const side = align === "left" ? "flex-start" : align === "center" ? "center" : "flex-end";
  const link = `${process.env.EXPO_PUBLIC_DOMAIN}/e/${(e).share_code ?? e.id}`;
  return (
    <Appear from={12} style={{ flex: 1 }}>
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <Row style={{ padding: 10 }}>
        <Pressable accessibilityLabel="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace(`/event/${e.id}`))} style={{ width: 40, height: 40, borderRadius: 20, ...pol(c, c.soft), alignItems: "center", justifyContent: "center" }}><Icon name="back" size={18} color={c.ink} /></Pressable>
        <T size={20} weight="display" style={{ flex: 1 }}>flyer</T>
      </Row>
      <View style={{ flex: 1, paddingHorizontal: 20, justifyContent: "center" }}>
        <View style={{ aspectRatio: 4 / 5, borderRadius: rad.xl, overflow: "hidden", shadowColor: fx.shadow, shadowOpacity: 0.18, shadowRadius: 18, shadowOffset: { width: 0, height: 10 } }}>
          <LinearGradient colors={st.wash} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
          {cover ? <Image source={{ uri: cover }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" /> : null}
          {cover ? <LinearGradient colors={["rgba(30,20,15,0.35)", "rgba(30,20,15,0.05)", "rgba(30,20,15,0.8)"]} locations={[0, 0.4, 1]} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} /> : null}
          <View style={{ flex: 1, padding: 22, justifyContent: "space-between" }}>
            <Row><Avatar name={host} path={e.org?.logo_path ?? e.host?.avatar_path} size={34} square={!!e.org} /><T size={15} weight="black" color={ink} asis style={{ flex: 1 }}>{host}</T></Row>
            <View style={{ gap: 8 }}>
              {e.free_note ? <View style={{ alignSelf: "flex-start", paddingHorizontal: 10, paddingVertical: 4, borderRadius: rad.sm, backgroundColor: fx.butter }}><T size={13} weight="black" color={fx.butterInk}>{e.free_note}</T></View> : null}
              <T size={base} weight="display" color={ink} asis style={{ lineHeight: base + 4, fontFamily: face, textAlign: align }}>{e.title}</T>
              {tagline.trim() ? <T size={17} weight="bold" color={ink} asis style={{ textAlign: align }}>{tagline.trim()}</T> : null}
              <View style={{ height: 3, width: 56, borderRadius: 2, backgroundColor: ink, alignSelf: side }} />
              <T size={20} weight="display" color={ink} style={{ textAlign: align, fontFamily: face }}>{d.toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric" })} · {clock(d)}</T>
              {e.location_name ? <T size={17} weight="bold" color={ink} asis style={{ textAlign: align }}>{e.location_name}</T> : null}
              {qr ? <View style={{ alignSelf: side, marginTop: 6 }}><QR value={`https://${link}`} size={84} /></View> : <T size={12.5} weight="bold" color={ink} asis style={{ opacity: 0.9, marginTop: 6, textAlign: align }}>{link}</T>}
            </View>
          </View>
        </View>
      </View>
      <View style={{ padding: 16, gap: 12 }}>
        <Row gap={8}>
          {STYLES.map((x, i) => (
            <Pressable key={x.name} accessibilityLabel={`${x.name} style`} accessibilityState={{ selected: style === i }} onPress={() => setStyle(i)} style={{ flex: 1, height: 44, borderRadius: rad.md, overflow: "hidden", borderWidth: 2.5, borderColor: style === i ? c.ink : "transparent" }}>
              <LinearGradient colors={x.wash} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1 }} />
            </Pressable>
          ))}
          {e.cover_path ? <Pressable accessibilityLabel="Use the event photo" onPress={() => setPhoto(!photo)} style={{ width: 54, height: 44, borderRadius: rad.md, alignItems: "center", justifyContent: "center", ...pol(c, photo ? c.ink : c.soft)}}><Icon name="camera" size={18} color={photo ? c.bg : c.ink} /></Pressable> : null}
        </Row>
        <Row gap={6}>
          {FONTS.map(([name], i) => <Pressable key={name} accessibilityLabel={`Font ${name}`} accessibilityState={{ selected: font === i }} onPress={() => setFont(i)} style={{ flex: 1, height: 36, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", ...pol(c, font === i ? c.ink : c.soft)}}><T size={13} weight="bold" color={font === i ? c.bg : c.ink} style={{ fontFamily: FONTS[i][1] }}>{name}</T></Pressable>)}
          <Pressable accessibilityLabel="Smaller" onPress={() => setBump(Math.max(-3, bump - 1))} style={{ width: 36, height: 36, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", ...pol(c, c.soft)}}><T size={12} weight="bold">A</T></Pressable>
          <Pressable accessibilityLabel="Bigger" onPress={() => setBump(Math.min(4, bump + 1))} style={{ width: 36, height: 36, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", ...pol(c, c.soft)}}><T size={17} weight="bold">A</T></Pressable>
        </Row>
        <Row gap={6}>
          {(["left", "center", "right"] as const).map((a) => <Pressable key={a} accessibilityLabel={`Align ${a}`} accessibilityState={{ selected: align === a }} onPress={() => setAlign(a)} style={{ flex: 1, height: 36, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", ...pol(c, align === a ? c.ink : c.soft)}}><T size={12.5} weight="bold" color={align === a ? c.bg : c.ink}>{a}</T></Pressable>)}
          <Pressable accessibilityLabel="Main text color" onPress={() => setDark(dark === null ? !(ink === fx.ink) : !dark)} style={{ flex: 1, height: 36, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", ...pol(c, c.soft)}}><T size={12.5} weight="bold">{ink === fx.ink ? "dark text" : "light text"}</T></Pressable>
          <Pressable accessibilityLabel="QR code" accessibilityState={{ selected: qr }} onPress={() => setQr(!qr)} style={{ flex: 1, height: 36, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", ...pol(c, qr ? c.ink : c.soft)}}><T size={12.5} weight="bold" color={qr ? c.bg : c.ink}>qr code</T></Pressable>
        </Row>
        <View style={{ height: 44, borderRadius: rad.md, ...pol(c, c.soft), justifyContent: "center", paddingHorizontal: 12 }}>
          <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="Tagline" value={tagline} onChangeText={setTagline} placeholder="add a line · e.g. free pizza, bring a friend" placeholderTextColor={c.ph} maxLength={50} style={{ fontSize: 16, color: c.ink }} />
        </View>
        <Button icon="share" label="share the link" onPress={() => shareUrl(`https://${link}`).catch(() => {})} />
        <T size={12} color={c.muted2} center>screenshot the flyer to post or print it</T>
      </View>
    </SafeAreaView>
    </Appear>
  );
}
