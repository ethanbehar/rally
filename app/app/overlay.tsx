import { Image } from "expo-image";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, TextInput, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon } from "@/components/Icon";
import { OverlayPreview, takeOverlayAsk } from "@/components/ShareOverlay";
import { Button, T, useToast } from "@/components/ui";
import { LOOKS, renderOverlay, saveOverlay, shareOverlay, type OverlayLook } from "@/lib/overlay";
import { pickPhoto } from "@/lib/pickPhoto";
import { friendlyError } from "@/lib/supabase";
import { fonts, rad, useColors } from "@/lib/theme";

const DUCK = require("../assets/duck/plain.png");

/** The share overlay: right after you finish something worth showing (a quest, a tradition, an event you hosted), or
 *  from "share your month". First it offers; once there's a photo you pick a look and save or share it. Nothing is
 *  ever posted for you. */
export default function Overlay() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const toast = useToast();
  const [ask] = useState(takeOverlayAsk);
  const [photo, setPhoto] = useState<string | null>(ask?.photo ?? null);
  const [look, setLook] = useState<OverlayLook>(ask?.look ?? (ask?.n ? "big" : "low"));
  const [kicker, setKicker] = useState(ask?.kicker ?? "");
  const [busy, setBusy] = useState<"save" | "share" | null>(null);
  const close = () => (router.canGoBack() ? router.back() : router.replace("/"));
  // opened from a link or after a refresh: there is nothing to show
  useEffect(() => { if (!ask) close(); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  if (!ask) return null;
  const spec = { ...ask, kicker: kicker.trim() || ask.kicker };
  const pick = async () => { try { const uri = await pickPhoto([9, 16]); if (uri) setPhoto(uri); } catch (e) { toast(friendlyError(e)); } };
  const out = async (how: "save" | "share") => {
    if (!photo || busy) return;
    setBusy(how);
    try {
      const blob = await renderOverlay(photo, look, spec);
      if (!blob) { toast("this works in the rally web app for now"); return; }
      const r = how === "share" ? await shareOverlay(blob) : await saveOverlay(blob);
      if (r === "saved") toast("saved");
      else if (r === "failed" && how === "save") toast("couldn't save that. try again");
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(null); }
  };
  const round = (name: "close" | "back", onPress: () => void) => (
    <Pressable accessibilityRole="button" accessibilityLabel={name === "close" ? "Close" : "Back"} onPress={onPress} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}>
      <View style={name === "back" ? { transform: [{ rotate: "180deg" }] } : undefined}><Icon name={name === "close" ? "close" : "chevron"} size={14} color={c.ink} stroke={2.4} /></View>
    </Pressable>
  );

  if (!photo) {
    // the offer, right after you finish
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 18, paddingBottom: insets.bottom + 22, paddingHorizontal: 20, gap: 18 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <T size={14} weight="bold" color={c.muted2} asis>{ask.context ?? ""}</T>
          {round("close", close)}
        </View>
        <View style={{ gap: 6 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Image source={DUCK} style={{ width: 34, height: 34 }} contentFit="contain" />
            <T size={15} weight="bold" color={c.muted2}>{ask.lead ?? "done. nice."}</T>
          </View>
          <T size={38} weight="display" asis style={{ lineHeight: 41 }}>{ask.n ? `${ask.n} ${ask.kicker} ${ask.title}` : ask.title}</T>
          {ask.sub ? <T size={15} color={c.muted2} asis>{ask.sub}</T> : null}
        </View>
        <View style={{ flexDirection: "row", gap: 14, alignItems: "center", padding: 16, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
          <OverlayPreview look={look} spec={spec} w={96} radius={12} />
          <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
            <T size={20} weight="display" style={{ lineHeight: 23 }}>put it on your story</T>
            <T size={14} color={c.muted2} style={{ lineHeight: 20 }}>your photo, one line, a tiny duck. nothing gets posted unless you post it.</T>
          </View>
        </View>
        <View style={{ flex: 1 }} />
        <View style={{ gap: 6 }}>
          <Button label="pick a photo" onPress={pick} />
          <Pressable accessibilityRole="button" onPress={close} style={{ height: 48, alignItems: "center", justifyContent: "center" }}><T size={15} weight="bold" color={c.muted2}>not now</T></Pressable>
        </View>
      </View>
    );
  }

  // pick a look and share: the preview is as tall as the screen allows
  const pw = Math.min(width - 40, 300, ((height - insets.top - insets.bottom - 330) * 9) / 16);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 14, paddingBottom: insets.bottom + 22, paddingHorizontal: 20, gap: 14 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        {round("back", close)}
        <Pressable accessibilityRole="button" onPress={pick} style={{ height: 44, paddingHorizontal: 14, borderRadius: rad.md, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}><T size={14} weight="bold">change photo</T></Pressable>
      </View>
      <View style={{ alignItems: "center" }}><OverlayPreview photo={photo} look={look} spec={spec} w={Math.max(150, pw)} /></View>
      <View accessibilityRole="radiogroup" style={{ flexDirection: "row", gap: 10 }}>
        {LOOKS.map(([k, label]) => (
          <Pressable key={k} accessibilityRole="radio" accessibilityState={{ selected: look === k }} onPress={() => setLook(k)}
            style={{ flex: 1, height: 52, borderRadius: rad.md, borderWidth: 2, borderColor: look === k ? c.ink : c.div, backgroundColor: c.card, alignItems: "center", justifyContent: "center" }}>
            <T size={14} weight="bold" color={look === k ? c.ink : c.muted2}>{label}</T>
          </Pressable>
        ))}
      </View>
      {/* the small line is yours to reword: "i hiked", "i survived", "we climbed" */}
      <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="The small line" value={kicker} onChangeText={(s) => setKicker(s.toLowerCase())} maxLength={28} placeholder={ask.kicker} placeholderTextColor={c.ph} autoCapitalize="none"
        style={{ height: 46, borderRadius: rad.md, backgroundColor: c.soft, paddingHorizontal: 12, fontSize: 16, fontFamily: fonts.body, color: c.ink }} />
      <View style={{ flex: 1 }} />
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Button kind="soft" label="save" style={{ flex: 1 }} loading={busy === "save"} onPress={() => out("save")} />
        <Button label="share to story" style={{ flex: 2 }} loading={busy === "share"} onPress={() => out("share")} />
      </View>
    </View>
  );
}
