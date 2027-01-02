// The team's side of the top of home: the school's own banner photos (one shows each day until there's a photo of
// the week), which ride the goose takes along them, and (rally's team only) swapping any built-in goose scene.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { GooseRide, RIDES, RIDE_LABEL, seasonRide, type Ride } from "@/components/GooseRide";
import { useHomeLook } from "@/components/HomeExtras";
import { Icon } from "@/components/Icon";
import { ActionList, Sheet, Button, Field, GOOSE_SCENES, Loading, Row, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { friendlyError, publicUrl, uploadImage } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";

const SCENE_USE: Record<keyof typeof GOOSE_SCENES, string> = { snow: "home banner, december to february", parachute: "home banner, march to may", beach: "home banner, june to august", city: "home banner, september to november", fireworks: "milestones" };
const choose = async (wide: boolean) => { const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.85, allowsEditing: wide, aspect: [4, 3] }); return r.canceled ? null : r.assets[0].uri; };

export function LookPanel({ isAdmin }: { isAdmin: boolean }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const look = useHomeLook();
  const list = useQuery({ queryKey: ["bannersList"], queryFn: api.bannersList });
  const [busy, setBusy] = useState("");
  const [credit, setCredit] = useState("");
  const again = () => { list.refetch(); qc.invalidateQueries({ queryKey: ["homeLook"] }); };
  const run = async (key: string, fn: () => Promise<unknown>, said: string) => { setBusy(key); try { await fn(); again(); toast(said); } catch (e) { toast(friendlyError(e)); } finally { setBusy(""); } };
  const [ask, setAsk] = useState<string | null>(null), add = async () => { const uri = await choose(true); if (uri) setAsk(uri); };
  const ride = look.data?.ride ?? null;
  const rows = list.data ?? [];
  const [pick, setPick] = useState<(typeof rows)[number] | null>(null), [scenes, setScenes] = useState(false), at = pick ? rows.findIndex((r) => r.id === pick.id) : -1;
  const head = (t: string) => <T size={14} weight="bold">{t}</T>, tile = { width: 168, height: 104, borderRadius: rad.md, overflow: "hidden", backgroundColor: c.soft } as const;
  return (
    <View style={{ gap: 12 }}>
      {head("photos on home, a different one each day")}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Add a banner photo" onPress={add} style={[tile, { alignItems: "center", justifyContent: "center", gap: 6 }]}><Icon name={busy === "add" ? "clock" : "plus"} size={20} color={c.ink} stroke={2.4} /><T size={13} weight="bold">{busy === "add" ? "adding…" : "add a wide photo"}</T></Pressable>
        {rows.map((b) => <Pressable key={b.id} accessibilityRole="button" accessibilityLabel={`Banner photo${b.credit ? ` by ${b.credit}` : ""}${b.active ? "" : ", hidden"}`} onPress={() => setPick(b)} style={tile}><Image source={{ uri: publicUrl("media", b.path)! }} style={{ width: "100%", height: "100%", opacity: b.active ? 1 : 0.35 }} contentFit="cover" />{b.active ? null : <View style={{ position: "absolute", left: 6, bottom: 6, paddingHorizontal: 7, height: 22, borderRadius: 6, justifyContent: "center", backgroundColor: c.ink }}><T size={11.5} weight="bold" color={c.bg}>hidden</T></View>}</Pressable>)}
      </View>
      {list.isLoading ? <Loading /> : null}
      <View style={{ height: 4 }} />
      {head("how the duck arrives")}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {([null, ...RIDES, "none"] as (Ride | "none" | null)[]).map((r) => { const on = ride === r; return (
          <Pressable key={r ?? "season"} accessibilityState={{ selected: on }} onPress={() => run("ride", () => api.schoolGoose(r), r === "none" ? "no duck on the banner" : "that's its ride now")} style={{ width: 92, height: 76, borderRadius: rad.md, alignItems: "center", justifyContent: "flex-end", paddingBottom: 6, gap: 2, backgroundColor: on ? c.edge : c.card, borderWidth: 1, borderColor: on ? c.edge : c.div }}>
            {r === "none" ? null : <View style={{ height: 40, justifyContent: "flex-end" }}><GooseRide ride={r ?? seasonRide()} height={34} play={false} /></View>}<T size={12} weight="bold">{RIDE_LABEL[r ?? "season"]}</T>
          </Pressable>); })}
      </View>
      {isAdmin ? <>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: scenes }} onPress={() => setScenes(!scenes)} style={{ flexDirection: "row", alignItems: "center", gap: 8, height: 40 }}>{head("the duck's drawings, at every school")}<View style={{ transform: [{ rotate: scenes ? "-90deg" : "90deg" }] }}><Icon name="chevron" size={11} color={c.muted2} stroke={2.4} /></View></Pressable>
        {scenes ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>{(Object.keys(GOOSE_SCENES) as (keyof typeof GOOSE_SCENES)[]).map((k) => { const swapped = look.data?.art?.[k]; return (
          <View key={k} style={{ width: 168, gap: 5 }}>
            <Image source={swapped ? { uri: publicUrl("media", swapped)! } : GOOSE_SCENES[k]} style={tile} contentFit="cover" />
            <T size={13} weight="bold">{k}</T><T size={12} color={c.muted2} lines={1} style={{ marginTop: -4 }}>{SCENE_USE[k].replace("home banner, ", "")}</T>
            <Row gap={6}><Button small kind="soft" label={busy === "art" + k ? "uploading" : "replace"} onPress={async () => { const uri = await choose(true); if (!uri) return; await run("art" + k, async () => { await api.artSet(k, await uploadImage("media", uri, "art")); }, "replaced everywhere"); }} />{swapped ? <Button small kind="outline" label="undo" onPress={() => run("art" + k, () => api.artSet(k, null), "back to the original")} /> : null}</Row>
          </View>); })}</View> : null}
      </> : null}
      <Sheet open={!!pick} onClose={() => setPick(null)} title="banner photo" sub={pick?.credit ?? undefined}>
        {pick ? <><Image source={{ uri: publicUrl("media", pick.path)! }} style={{ width: "100%", aspectRatio: 16 / 9, borderRadius: rad.md, backgroundColor: c.soft }} contentFit="cover" />
          <ActionList items={[{ label: pick.active ? "hide it" : "show it", icon: pick.active ? "eyeoff" : "eye", onPress: () => { const b = pick; setPick(null); void run(b.id, () => api.bannerSet(b.id, { active: !b.active }), b.active ? "hidden" : "showing again"); } },
            ...(at > 0 ? [{ label: "move it earlier", icon: "up" as const, onPress: () => { const b = pick, p = rows[at - 1]; setPick(null); void run(b.id, async () => { await api.bannerSet(b.id, { position: p.position }); await api.bannerSet(p.id, { position: b.position === p.position ? b.position + 1 : b.position }); }, "moved"); } }] : []),
            { label: "remove it", icon: "trash", danger: true, onPress: () => { const b = pick; setPick(null); void run(b.id, () => api.bannerDelete(b.id), "removed"); } }]} /></> : null}
      </Sheet>
      <Sheet open={!!ask} onClose={() => setAsk(null)} title="who took it?" sub="only photos you took, or were told you can use">
        {ask ? <Image source={{ uri: ask }} style={{ width: "100%", aspectRatio: 16 / 9, borderRadius: rad.md }} contentFit="cover" /> : null}
        <Field value={credit} onChangeText={setCredit} placeholder="photo by cristina (optional)" maxLength={60} autoFocus />
        <Button label="add it" loading={busy === "add"} onPress={() => { const uri = ask!; setAsk(null); void run("add", async () => { const path = await uploadImage("media", uri, "banners"); await api.bannerAdd(path, credit.trim() || null); setCredit(""); }, "added"); }} />
      </Sheet>
    </View>
  );
}
