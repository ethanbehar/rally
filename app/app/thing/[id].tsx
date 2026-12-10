// One thing to do ("skiing"): what people posted doing it, the places around here where you can, who's done it,
// and challenges that count it. "I did this" posts a photo (at a place, or anywhere for things that need none).
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Linking, Platform, Pressable, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon } from "@/components/Icon";
import { catIcon } from "@/components/Things";
import { Avatar, Button, Empty, Field, Loading, Row, Screen, Sheet, T, useCanModerate, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { ago } from "@/lib/format";
import { currentSpot } from "@/lib/location";
import { friendlyError, publicUrl, uploadImage } from "@/lib/supabase";
import { fx, rad, useColors } from "@/lib/theme";

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

export default function ThingScreen() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const canMod = useCanModerate();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery({ queryKey: ["thing", id], queryFn: () => api.thingPage(id) });
  const [doing, setDoing] = useState(false);
  const t = q.data;
  if (q.isLoading) return <Screen title=""><Loading /></Screen>;
  if (!t) return <Screen title="things to do"><Empty title="that isn't here" /></Screen>;
  const hero = publicUrl("media", t.photos[0]?.image_path) ?? publicUrl("media", t.places.find((p) => p.image_path)?.image_path);
  const refresh = () => { qc.invalidateQueries({ queryKey: ["thing", id] }); qc.invalidateQueries({ queryKey: ["things"] }); qc.invalidateQueries({ queryKey: ["challenges"] }); };
  const run = async (f: () => Promise<unknown>, ok?: string) => { try { await f(); refresh(); if (ok) toast(ok); } catch (e) { toast(friendlyError(e)); } };
  const tile = (Math.min(width, 640) - 32 - 8) / 3;
  return (
    <Screen hero={
      <View style={{ height: insets.top + 230, backgroundColor: "#6F8E9A" }}>
        {hero ? <Image source={{ uri: hero }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" transition={250} /> : <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center" }}><Icon name={catIcon(t.category)} size={44} color="rgba(255,253,246,0.7)" /></View>}
        <LinearGradient colors={["rgba(20,14,10,0.35)", "rgba(20,14,10,0)", "rgba(20,14,10,0.7)"]} locations={[0, 0.35, 1]} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
        <View style={{ flex: 1, paddingTop: insets.top + 8, paddingHorizontal: 16, paddingBottom: 16, justifyContent: "space-between" }}>
          <Pressable accessibilityLabel="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/campus?seg=places&town=things" as never))} style={{ width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,253,246,0.9)" }}><Icon name="back" size={16} color={c.ink} /></Pressable>
          <View style={{ gap: 4 }}>
            <T size={34} weight="display" color={fx.cream} asis>{t.name}</T>
            <T size={13.5} weight="semi" color="rgba(255,253,246,0.92)">{[t.people ? `${t.people} ${t.people === 1 ? "person has" : "people have"} done it` : "nobody's posted it yet", t.places.length ? `${t.places.length} ${t.places.length === 1 ? "place" : "places"} nearby` : t.anywhere ? "anywhere" : null, t.months ? `best in ${t.months.map((m) => MONTHS[m - 1]).join(", ")}` : null].filter(Boolean).join(" · ")}</T>
          </View>
        </View>
      </View>
    }>
      {t.blurb ? <T size={15} asis style={{ lineHeight: 21 }}>{t.blurb}</T> : null}
      <Row gap={8}>
        <View style={{ flex: 1.3 }}><Button icon="camera" label={t.done ? "did it again" : "i did this"} onPress={() => setDoing(true)} /></View>
        <View style={{ flex: 1 }}><Button kind={t.saved ? "soft" : "outline"} icon="save" label={t.saved ? "saved" : "save it"} onPress={() => run(() => api.thingSave(t.id, !t.saved), t.saved ? undefined : "on your list")} /></View>
        <Pressable accessibilityLabel={t.voted ? "Remove your upvote" : "Upvote"} onPress={() => run(() => api.thingVote(t.id, !t.voted))} style={{ height: 44, paddingHorizontal: 12, borderRadius: rad.md, flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: t.voted ? c.pink : c.soft }}>
          <Icon name="heart" size={15} color={t.voted ? c.pinkInk : c.ink} solid={t.voted} /><T size={14} weight="black" color={t.voted ? c.pinkInk : c.ink}>{t.up}</T>
        </Pressable>
      </Row>

      {t.challenges.length ? t.challenges.map((ch) => (
        <Pressable key={ch.id} onPress={() => router.push(`/challenge/${ch.id}` as never)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: rad.md, backgroundColor: pressed ? c.press : c.butter })}>
          <Icon name="chart" size={16} color={c.butterInk} /><T size={14} weight="bold" color={c.butterInk} style={{ flex: 1 }}>challenge: {ch.title}</T><Icon name="chevron" size={12} color={c.butterInk} />
        </Pressable>
      )) : null}

      {/* where around here */}
      {t.places.length ? (
        <View style={{ gap: 8 }}>
          <T size={18} weight="display">where to do it</T>
          {t.places.map((p) => {
            const pic = publicUrl("media", p.cover?.path ?? p.image_path);
            return (
              <Pressable key={p.id} accessibilityHint="Opens directions" onPress={() => p.lat != null && p.lng != null ? Linking.openURL(Platform.OS === "ios" ? `https://maps.apple.com/?daddr=${p.lat},${p.lng}&q=${encodeURIComponent(p.name)}` : `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`).catch(() => {}) : toast(`${p.name}${p.area ? ` · ${p.area}` : ""}`)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 8, borderRadius: rad.lg, backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: c.div })}>
                <View style={{ width: 64, height: 64, borderRadius: rad.md, overflow: "hidden", backgroundColor: c.soft }}>{pic ? <Image source={{ uri: pic }} style={{ width: 64, height: 64 }} contentFit="cover" /> : null}</View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T size={15} weight="black" asis lines={1}>{p.name}</T>
                  <T size={12.5} color={c.muted2} asis lines={1}>{[p.area, p.went ? `${p.went} went` : null, p.when_text].filter(Boolean).join(" · ")}</T>
                </View>
                {p.lat != null ? <Icon name="map" size={15} color={c.muted2} /> : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {/* what people posted */}
      <T size={18} weight="display">photos</T>
      {t.photos.length ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4 }}>
          {t.photos.map((ph) => (
            <Pressable key={ph.id} onPress={() => router.push(`/u/${ph.by.id}` as never)} style={{ width: tile, height: tile * 1.25, borderRadius: rad.sm, overflow: "hidden", backgroundColor: c.soft }}>
              <Image source={{ uri: publicUrl("media", ph.image_path)! }} style={{ width: "100%", height: "100%" }} contentFit="cover" transition={150} />
              <LinearGradient colors={["rgba(20,14,10,0)", "rgba(20,14,10,0.6)"]} locations={[0.6, 1]} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
              <View style={{ position: "absolute", left: 6, right: 6, bottom: 5 }}>
                <T size={11} weight="black" color={fx.cream} asis lines={1}>{ph.by.full_name.split(" ")[0]} · {ago(ph.at)}</T>
                {ph.place ? <T size={10.5} color="rgba(255,253,246,0.85)" asis lines={1}>{ph.place}</T> : null}
              </View>
            </Pressable>
          ))}
        </View>
      ) : <T size={14} color={c.muted2}>no photos yet. post the first one and it's the cover.</T>}
      {canMod ? <Pressable hitSlop={6} onPress={() => run(async () => { await api.thingHide(t.id); router.back(); }, "hidden")}><T size={12.5} weight="bold" color={c.roseInk}>hide this from the catalog · mods only</T></Pressable> : null}
      {doing ? <DidIt t={t} onClose={() => setDoing(false)} onDone={refresh} /> : null}
    </Screen>
  );
}

/** Post that you did it: a photo, which place (or none), a line. */
function DidIt({ t, onClose, onDone }: { t: api.ThingPage; onClose: () => void; onDone: () => void }) {
  const c = useColors();
  const toast = useToast();
  const [place, setPlace] = useState<string | null>(t.places[0]?.id ?? null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [cap, setCap] = useState("");
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      const spot = place ? await currentSpot().catch(() => null) : null;
      const image_path = photo ? await uploadImage("media", photo, "visits") : null;
      await api.thingDo(t.id, { place_id: place, image_path, caption: cap, lat: spot?.lat, lng: spot?.lng });
      toast(photo ? "posted · it counts toward your challenges" : "counted · add a photo next time and it shows here");
      onDone(); onClose();
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  return (
    <Sheet open onClose={onClose} title={`you did ${t.name}`}>
      <View style={{ gap: 12 }}>
        <Pressable accessibilityLabel="Add a photo" onPress={async () => { const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.85 }); if (!r.canceled) setPhoto(r.assets[0].uri); }}
          style={{ height: 170, borderRadius: rad.lg, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: c.soft }}>
          {photo ? <Image source={{ uri: photo }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" /> : <><Icon name="camera" size={22} color={c.muted2} /><T size={14} weight="bold" color={c.muted2}>add a photo</T></>}
        </Pressable>
        {t.places.length ? (
          <View style={{ gap: 6 }}>
            <T size={13} weight="bold" color={c.muted2}>where</T>
            <Row gap={6} style={{ flexWrap: "wrap" }}>
              {t.places.slice(0, 6).map((p) => <Pressable key={p.id} onPress={() => setPlace(p.id)} style={{ height: 32, paddingHorizontal: 12, borderRadius: 16, justifyContent: "center", backgroundColor: place === p.id ? c.ink : c.soft }}><T size={13} weight="bold" color={place === p.id ? c.bg : c.ink} asis>{p.name}</T></Pressable>)}
              <Pressable onPress={() => setPlace(null)} style={{ height: 32, paddingHorizontal: 12, borderRadius: 16, justifyContent: "center", backgroundColor: !place ? c.ink : c.soft }}><T size={13} weight="bold" color={!place ? c.bg : c.ink}>somewhere else</T></Pressable>
            </Row>
          </View>
        ) : null}
        <Field value={cap} onChangeText={setCap} maxLength={200} placeholder="a line about it · optional" />
        <Button label="post it" loading={busy} onPress={go} />
      </View>
    </Sheet>
  );
}
