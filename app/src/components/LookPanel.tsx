import { pol } from "@/lib/frost";
// The team's side of the top of home: the school's own banner photos (one shows each day until there's a photo of
// the week), which ride the goose takes along them, and (rally's team only) swapping any built-in goose scene.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { GooseRide, RIDES, RIDE_LABEL, seasonRide, type Ride } from "@/components/GooseRide";
import { useHomeLook } from "@/components/HomeExtras";
import { Button, Field, GOOSE_SCENES, Loading, Row, T, useToast } from "@/components/ui";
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
  const add = async () => { const uri = await choose(true); if (!uri) return; await run("add", async () => { const path = await uploadImage("media", uri, "banners"); await api.bannerAdd(path, credit.trim() || null); setCredit(""); }, "added · it joins the rotation"); };
  const ride = look.data?.ride ?? null;
  const rows = list.data ?? [];
  return (
    <View style={{ gap: 14 }}>
      <T size={13} color={c.muted2}>what the top of home shows, in order: a drawing week's picture while it's up, the photo of the week, one of these photos (a different one each day), and last the duck in the season's scene.</T>

      <T size={13} weight="black" color={c.muted2}>this school's banner photos{rows.length ? ` · ${rows.filter((r) => r.active).length} showing` : ""}</T>
      {list.isLoading ? <Loading /> : rows.length ? rows.map((b, i) => (
        <Row key={b.id} gap={10} style={{ padding: 8, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.edge, opacity: b.active ? 1 : 0.55 }}>
          <Image source={{ uri: publicUrl("media", b.path)! }} style={{ width: 84, height: 63, borderRadius: rad.md, backgroundColor: c.soft }} contentFit="cover" />
          <View style={{ flex: 1, gap: 4 }}>
            <T size={13} weight="bold" asis lines={1}>{b.credit ?? "no credit"}</T>
            <Row gap={6}>
              <Pressable hitSlop={4} onPress={() => run(b.id, () => api.bannerSet(b.id, { active: !b.active }), b.active ? "hidden" : "showing again")} style={{ height: 28, paddingHorizontal: 9, borderRadius: rad.sm, justifyContent: "center", ...pol(c, c.soft)}}><T size={12} weight="bold">{b.active ? "hide" : "show"}</T></Pressable>
              {i > 0 ? <Pressable hitSlop={4} onPress={() => run(b.id, async () => { await api.bannerSet(b.id, { position: rows[i - 1].position }); await api.bannerSet(rows[i - 1].id, { position: b.position === rows[i - 1].position ? b.position + 1 : b.position }); }, "moved up")} style={{ height: 28, paddingHorizontal: 9, borderRadius: rad.sm, justifyContent: "center", ...pol(c, c.soft)}}><T size={12} weight="bold">move up</T></Pressable> : null}
              <Pressable hitSlop={4} onPress={() => run(b.id, () => api.bannerDelete(b.id), "removed")} style={{ height: 28, paddingHorizontal: 9, borderRadius: rad.sm, justifyContent: "center", borderWidth: 1, borderColor: c.edge }}><T size={12} weight="bold" color={c.danger}>remove</T></Pressable>
            </Row>
          </View>
        </Row>
      )) : <T size={14} color={c.muted2}>none yet. add a few of your own photos of campus and home stops looking like every other school's.</T>}
      <View style={{ gap: 8, padding: 12, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.edge }}>
        <Field value={credit} onChangeText={setCredit} placeholder="credit, like: photo by cristina (optional)" maxLength={60} />
        <Button label="add a photo" loading={busy === "add"} onPress={add} />
        <T size={12} color={c.muted2}>wide photos work best. the top third sits behind the rally logo, and the bottom third is covered by the page. only use photos you took or have permission for.</T>
      </View>

      <T size={13} weight="black" color={c.muted2}>the duck's ride</T>
      <T size={13} color={c.muted2}>a small duck rides in along the bottom of a banner photo each time rally opens.</T>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {([null, ...RIDES, "none"] as (Ride | "none" | null)[]).map((r) => {
          const on = ride === r;
          return (
            <Pressable key={r ?? "season"} accessibilityState={{ selected: on }} onPress={() => run("ride", () => api.schoolGoose(r), r === "none" ? "no duck on the banner" : "that's its ride now")}
              style={{ width: 104, height: 92, borderRadius: rad.lg, alignItems: "center", justifyContent: "flex-end", paddingBottom: 6, gap: 2, backgroundColor: c.card, borderWidth: on ? 2 : 1, borderColor: on ? c.ink : c.edge }}>
              {r === "none" ? null : <View style={{ height: 50, justifyContent: "flex-end" }}><GooseRide ride={r ?? seasonRide()} height={44} play={false} /></View>}
              <T size={12} weight="bold">{RIDE_LABEL[r ?? "season"]}</T>
            </Pressable>
          );
        })}
      </View>

      {isAdmin ? (
        <>
          <T size={13} weight="black" color={c.muted2}>the duck scenes (every school)</T>
          <T size={13} color={c.muted2}>these are the drawn scenes built into rally. upload a new picture to replace one everywhere; "use the original" puts the built-in one back.</T>
          {(Object.keys(GOOSE_SCENES) as (keyof typeof GOOSE_SCENES)[]).map((k) => {
            const swapped = look.data?.art?.[k];
            return (
              <Row key={k} gap={10} style={{ padding: 8, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.edge }}>
                <Image source={swapped ? { uri: publicUrl("media", swapped)! } : GOOSE_SCENES[k]} style={{ width: 84, height: 63, borderRadius: rad.md, backgroundColor: c.soft }} contentFit="cover" />
                <View style={{ flex: 1, gap: 4 }}>
                  <T size={14} weight="bold">{k}{swapped ? " · replaced" : ""}</T>
                  <T size={12} color={c.muted2}>{SCENE_USE[k]}</T>
                  <Row gap={6}>
                    <Pressable hitSlop={4} onPress={async () => { const uri = await choose(true); if (!uri) return; await run("art" + k, async () => { await api.artSet(k, await uploadImage("media", uri, "art")); }, "replaced everywhere"); }} style={{ height: 28, paddingHorizontal: 9, borderRadius: rad.sm, justifyContent: "center", ...pol(c, c.soft)}}><T size={12} weight="bold">{busy === "art" + k ? "uploading" : "replace"}</T></Pressable>
                    {swapped ? <Pressable hitSlop={4} onPress={() => run("art" + k, () => api.artSet(k, null), "back to the original")} style={{ height: 28, paddingHorizontal: 9, borderRadius: rad.sm, justifyContent: "center", borderWidth: 1, borderColor: c.edge }}><T size={12} weight="bold">use the original</T></Pressable> : null}
                  </Row>
                </View>
              </Row>
            );
          })}
        </>
      ) : null}
    </View>
  );
}
