import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Modal, Pressable, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useMe, useStories } from "@/hooks/data";
import * as api from "@/lib/api";
import { firstName, agoSaid } from "@/lib/format";
import { friendlyError, publicUrl, uploadImage } from "@/lib/supabase";
import { fonts, rad, fx } from "@/lib/theme";
import { useSwipe } from "./gestures";
import { Icon } from "./Icon";
import { Avatar, T, useToast } from "./ui";

const CREAM = fx.creamWarm;

/** The row of story bubbles in the social header: yours first (tap to add), then friends with
 *  something up in the last 24 hours. Tapping opens a full-screen viewer; tap right/left to move. */
export function StoryStrip() {
  const toast = useToast();
  const qc = useQueryClient();
  const insets = useSafeAreaInsets();
  const me = useMe();
  const q = useStories();
  const groups = q.data ?? [];
  const [at, setAt] = useState<{ g: number; i: number } | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
  const [busy, setBusy] = useState(false);
  const refresh = () => qc.invalidateQueries({ queryKey: ["stories"] });
  const mineIdx = groups.findIndex((g) => g.user.id === me.data?.id);
  const others = groups.map((g, idx) => ({ g, idx })).filter((x) => x.idx !== mineIdx);

  const pick = async (camera: boolean) => {
    try {
      if (camera) { const p = await ImagePicker.requestCameraPermissionsAsync(); if (!p.granted) camera = false; }
      const r = await (camera ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync)({ mediaTypes: ["images"], quality: 0.8 });
      if (!r.canceled) { setDraft(r.assets[0].uri); setCaption(""); }
    } catch { const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 }); if (!r.canceled) { setDraft(r.assets[0].uri); setCaption(""); } }
  };
  const post = async () => {
    if (!draft) return;
    setBusy(true);
    try { await api.postStory(await uploadImage("media", draft, "stories"), caption.trim() || undefined); await refresh(); setDraft(null); toast("up for 24 hours · friends can see it"); }
    catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  const storySwipe = useSwipe({ left: () => step(1), right: () => step(-1), down: () => setAt(null) });
  const step = (d: 1 | -1) => {
    if (!at) return;
    const g = groups[at.g];
    if (d === 1) { if (at.i + 1 < g.items.length) setAt({ g: at.g, i: at.i + 1 }); else if (at.g + 1 < groups.length) setAt({ g: at.g + 1, i: 0 }); else setAt(null); }
    else { if (at.i > 0) setAt({ g: at.g, i: at.i - 1 }); else if (at.g > 0) setAt({ g: at.g - 1, i: groups[at.g - 1].items.length - 1 }); }
  };
  const cur = at ? groups[at.g]?.items[at.i] : null;
  const curUser = at ? groups[at.g]?.user : null;
  const bubble = (key: string, name: string, path: string | null | undefined, label: string, ring: boolean, onPress: () => void, plus?: boolean) => (
    <Pressable key={key} accessibilityLabel={label} onPress={onPress} style={{ alignItems: "center", gap: 3, width: 56 }}>
      <View style={{ borderRadius: 26, borderWidth: 2.5, borderColor: ring ? CREAM : "rgba(255,251,242,0.35)", padding: 1.5 }}>
        <Avatar name={name} path={path} size={42} />
        {plus ? <View style={{ position: "absolute", right: -3, bottom: -3, width: 20, height: 20, borderRadius: 10, backgroundColor: fx.ink, borderWidth: 2, borderColor: CREAM, alignItems: "center", justifyContent: "center" }}><Icon name="plus" size={10} color={CREAM} stroke={3} /></View> : null}
      </View>
      <T size={11} weight="bold" color={CREAM} asis lines={1}>{label}</T>
    </Pressable>
  );

  return (
    <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingRight: 8 }} style={{ marginTop: 12, marginHorizontal: -4 }}>
        {me.data ? bubble("me", me.data.full_name, me.data.avatar_path, mineIdx >= 0 ? "you" : "add", mineIdx >= 0, () => (mineIdx >= 0 ? setAt({ g: mineIdx, i: 0 }) : pick(true)), mineIdx < 0) : null}
        {others.map(({ g, idx }) => bubble(g.user.id, g.user.full_name, g.user.avatar_path, firstName(g.user.full_name), true, () => setAt({ g: idx, i: 0 })))}
      </ScrollView>

      <Modal visible={!!cur} animationType="fade" onRequestClose={() => setAt(null)}>
        <View style={{ flex: 1, backgroundColor: fx.night }}>
          {cur ? <Image source={{ uri: publicUrl("media", cur.image_path)! }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="contain" /> : null}
          <View {...storySwipe} style={{ flex: 1, flexDirection: "row" }}>
            <Pressable accessibilityLabel="Previous" style={{ flex: 1 }} onPress={() => step(-1)} />
            <Pressable accessibilityLabel="Next" style={{ flex: 2 }} onPress={() => step(1)} />
          </View>
          <View pointerEvents="box-none" style={{ position: "absolute", top: insets.top + 8, left: 12, right: 12, gap: 10 }}>
            <View style={{ flexDirection: "row", gap: 4 }}>
              {at ? groups[at.g].items.map((s, i) => <View key={s.id} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: i <= at.i ? CREAM : "rgba(255,251,242,0.35)" }} />) : null}
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              {curUser ? <Avatar name={curUser.full_name} path={curUser.avatar_path} id={curUser.id} size={34} /> : null}
              <View style={{ flex: 1 }}>
                <T size={15} weight="black" color={CREAM} asis>{curUser?.full_name}</T>
                {cur ? <T size={12} color={CREAM} asis>{agoSaid(cur.created_at)}{cur.place_name ? " · " + cur.place_name : ""}</T> : null}
              </View>
              {cur && cur.user_id === me.data?.id ? <Pressable accessibilityLabel="Delete this story" hitSlop={10} onPress={async () => { try { await api.deleteStory(cur.id); setAt(null); refresh(); } catch (e) { toast(friendlyError(e)); } }}><Icon name="trash" size={20} color={CREAM} /></Pressable> : null}
              {cur && cur.user_id === me.data?.id ? <Pressable accessibilityLabel="Add another" hitSlop={10} onPress={() => { setAt(null); pick(true); }}><Icon name="plus" size={22} color={CREAM} /></Pressable> : null}
              <Pressable accessibilityLabel="Close" hitSlop={10} onPress={() => setAt(null)}><Icon name="close" size={22} color={CREAM} /></Pressable>
            </View>
          </View>
          {cur?.caption ? <View pointerEvents="none" style={{ position: "absolute", left: 16, right: 16, bottom: insets.bottom + 28 }}><T size={18} weight="black" color={CREAM} center asis style={{ textShadowColor: "rgba(0,0,0,0.6)", textShadowRadius: 8 }}>{cur.caption}</T></View> : null}
        </View>
      </Modal>

      <Modal visible={!!draft} animationType="slide" onRequestClose={() => setDraft(null)}>
        <View style={{ flex: 1, backgroundColor: fx.night }}>
          {draft ? <Image source={{ uri: draft }} style={{ flex: 1 }} contentFit="contain" /> : null}
          <View style={{ position: "absolute", top: insets.top + 8, left: 12 }}><Pressable accessibilityLabel="Discard" hitSlop={10} onPress={() => setDraft(null)}><Icon name="close" size={24} color={CREAM} /></Pressable></View>
          <View style={{ position: "absolute", left: 12, right: 12, bottom: insets.bottom + 16, flexDirection: "row", gap: 8, alignItems: "center" }}>
            <TextInput maxFontSizeMultiplier={1.3} value={caption} onChangeText={setCaption} placeholder="say something · optional" placeholderTextColor="rgba(255,251,242,0.7)" maxLength={120} style={{ flex: 1, height: 48, borderRadius: rad.md, paddingHorizontal: 14, backgroundColor: "rgba(255,251,242,0.18)", color: CREAM, fontSize: 16, fontFamily: fonts.body }} />
            <Pressable accessibilityRole="button" disabled={busy} onPress={post} style={{ height: 44, paddingHorizontal: 18, borderRadius: rad.md, backgroundColor: CREAM, justifyContent: "center", opacity: busy ? 0.6 : 1 }}><T size={15} weight="black" color={fx.ink}>{busy ? "posting" : "share"}</T></Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}
