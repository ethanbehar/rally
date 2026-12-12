import { pol, polished, polishedInk, cardFill } from "@/lib/frost";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Alert, Pressable, TextInput, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Avatar, Button, Empty, Field, Loading, Row, Screen, Sheet, T, useToast, SEARCH_BOX } from "@/components/ui";
import { useDeals, useSchool } from "@/hooks/data";
import * as api from "@/lib/api";
import { ago } from "@/lib/format";
import { friendlyError, publicUrl, uploadImage } from "@/lib/supabase";
import { fonts, useColors, rad } from "@/lib/theme";

const CATS = [["all", "all"], ["food", "food"], ["coffee", "coffee"], ["outdoors", "outdoors"], ["shops", "shops"], ["night", "night out"], ["other", "other"]] as const;

/** Around town: the places students actually go, with photos from their visits, plus deals nearby. */
export default function Town() {
  const c = useColors();
  const toast = useToast();
  const [liked, setLiked] = useState<Record<string, boolean>>({});   // a like shows the moment you tap it
  const school = useSchool();
  const deals = useDeals();
  const q = useQuery({ queryKey: ["visits"], queryFn: api.visits });
  const [cat, setCat] = useState<string>("all");
  const params = useLocalSearchParams<{ find?: string }>();
  const [find, setFind] = useState(params.find ?? "");
  const qc = useQueryClient();
  const pl = useQuery({ queryKey: ["places"], queryFn: api.places });
  const [allPlaces, setAllPlaces] = useState(false);
  // a thumbs up shows at once and the server catches up; it flips back only if that fails
  const thumb = (p: api.Place) => {
    const on = !p.liked;
    const before = qc.getQueryData(["places"]);
    qc.setQueryData(["places"], (old: api.Place[] | undefined) => (old ?? []).map((x) => x.id === p.id ? { ...x, liked: on, likes: Math.max(0, x.likes + (on ? 1 : -1)) } : x));
    api.likePlace(p.id, on).then(() => ["localPlaces", "myList", "bucket", "passport"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }))).catch((e) => { qc.setQueryData(["places"], before); toast(friendlyError(e)); });
  };
  const [saved, setSaved] = useState<Record<string, boolean>>({});
  const [savedOnly, setSavedOnly] = useState(false);
  const [add, setAdd] = useState(false);
  const [f, setF] = useState({ place: "", category: "food", caption: "" });
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { AsyncStorage.getItem("rally.places.saved").then((v) => v && setSaved(JSON.parse(v))).catch(() => {}); }, []);
  const save = (place: string) => { const k = place.toLowerCase(); const n = { ...saved, [k]: !saved[k] }; setSaved(n); AsyncStorage.setItem("rally.places.saved", JSON.stringify(n)).catch(() => {}); };
  const town = (school.data?.city ?? "town").split(",")[0].toLowerCase();
  const rows = (q.data ?? []).filter((v) => (cat === "all" || v.category === cat) && (!find.trim() || `${v.place} ${v.caption ?? ""}`.toLowerCase().includes(find.trim().toLowerCase())) && (!savedOnly || saved[v.place.toLowerCase()]));
  // the places with the most visits, for the strip at the top
  const counts = new Map<string, number>();
  for (const v of q.data ?? []) counts.set(v.place, (counts.get(v.place) ?? 0) + 1);
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  const term = find.trim().toLowerCase();
  const spots = (pl.data ?? []).filter((p) => (cat === "all" || p.category === cat) && (!term || `${p.name} ${p.blurb ?? ""} ${p.area ?? ""}`.toLowerCase().includes(term)) && (!savedOnly || p.liked))
    .sort((a, b) => b.friend_count - a.friend_count || b.likes - a.likes || a.name.localeCompare(b.name));
  const shown = allPlaces || term || cat !== "all" || savedOnly ? spots : spots.slice(0, 8);
  const proof = (p: api.Place) => {
    const others = p.likes - p.friends.length - (p.liked && !p.friends.length ? 0 : 0);
    if (p.friends.length) return `${p.friends.slice(0, 2).join(", ")}${p.likes - Math.min(2, p.friends.length) > 0 ? ` + ${p.likes - Math.min(2, p.friends.length)}` : ""} like it`;
    return others > 0 ? `${others} ${others === 1 ? "student likes" : "students like"} it` : "";
  };
  const post = async () => {
    setBusy(true);
    try {
      const image_path = photo ? await uploadImage("media", photo, "visits") : null;
      await api.postVisit({ ...f, image_path });
      setAdd(false); setF({ place: "", category: "food", caption: "" }); setPhoto(null); q.refetch(); toast("posted · thanks for the tip");
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  const chip = (on: boolean) => ({ height: 34, paddingHorizontal: 13, borderRadius: rad.sm, justifyContent: "center" as const, ...(on ? polishedInk(c) : polished(c)) });
  return (
    <Screen title={town}>
      <View style={[SEARCH_BOX, { backgroundColor: c.glassBar }]}>
        <Icon name="search" size={18} color={c.muted2} />
        <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel={`Search ${town}`} value={find} onChangeText={setFind} placeholder={`search ${town}`} placeholderTextColor={c.ph} style={{ flex: 1, fontSize: 16, color: c.ink, fontFamily: fonts.body }} />
        {find ? <Pressable accessibilityLabel="Clear search" hitSlop={8} onPress={() => setFind("")}><Icon name="close" size={15} color={c.muted2} /></Pressable> : null}
      </View>
      <View accessibilityLabel="Categories" style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {CATS.map(([k, label]) => <Pressable key={k} accessibilityState={{ selected: cat === k }} onPress={() => setCat(k)} style={chip(cat === k)}><T size={13} weight="bold" color={cat === k ? c.bg : c.ink}>{label}</T></Pressable>)}
        <Pressable accessibilityLabel="Places I like or saved" accessibilityState={{ selected: savedOnly }} onPress={() => setSavedOnly(!savedOnly)} style={chip(savedOnly)}><T size={13} weight="bold" color={savedOnly ? c.bg : c.ink}>mine</T></Pressable>
      </View>
      {shown.length ? (
        <View style={{ gap: 6 }}>
          <T size={13} weight="black" color={c.muted2}>places</T>
          <View style={{ borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, overflow: "hidden" }}>
            {shown.map((p, i) => (
              <Row key={p.id} gap={10} style={{ minHeight: 58, paddingLeft: 13, paddingRight: 8, paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: c.div }}>
                <View style={{ flex: 1, gap: 1 }}>
                  <T size={15.5} weight="display" asis lines={1}>{p.name}</T>
                  <T size={12.5} color={c.muted2} asis lines={1}>{[p.area, p.blurb].filter(Boolean).join(" · ")}</T>
                  {proof(p) ? <T size={12} weight="bold" color={c.roseInk} asis lines={1}>{proof(p)}{p.recs ? ` · on ${p.recs} ${p.recs === 1 ? "profile" : "profiles"}` : ""}</T> : null}
                </View>
                <Pressable accessibilityLabel={p.liked ? "Take back thumbs up" : "Thumbs up"} accessibilityState={{ selected: p.liked }} hitSlop={6} onPress={() => thumb(p)} style={({ pressed }) => ({ height: 36, minWidth: 52, paddingHorizontal: 10, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5, ...pol(c, p.liked ? c.pink : pressed ? c.press : c.soft)})}>
                  <Icon name="thumb" size={15} color={p.liked ? c.roseInk : c.ink} fill={p.liked ? c.roseInk : undefined} />{p.likes ? <T size={13} weight="bold" color={p.liked ? c.roseInk : c.ink}>{p.likes}</T> : null}
                </Pressable>
              </Row>
            ))}
          </View>
          {shown.length < spots.length ? <Pressable hitSlop={8} onPress={() => setAllPlaces(true)} style={{ alignSelf: "center", paddingVertical: 4 }}><T size={13} weight="bold" color={c.muted2}>show all {spots.length}</T></Pressable> : null}
        </View>
      ) : null}
      {top.length && cat === "all" && !find && !savedOnly ? (
        <View style={{ gap: 6 }}>
          <T size={13} weight="black" color={c.muted2}>where people go</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {top.map(([place, n]) => <Pressable key={place} onPress={() => setFind(place)} style={{ paddingHorizontal: 12, height: 40, borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, flexDirection: "row", alignItems: "center", gap: 8 }}><T size={14} weight="bold" asis>{place}</T><T size={12} color={c.muted2}>{n}</T></Pressable>)}
          </View>
        </View>
      ) : null}
      {(deals.data ?? []).length && cat === "all" && !find && !savedOnly ? (
        <Pressable onPress={() => router.push("/deals")} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: rad.lg, ...cardFill(c), opacity: pressed ? 0.8 : 1 })}>
          <View style={{ flex: 1 }}><T size={15} weight="black">{(deals.data ?? []).length} student deals nearby</T><T size={12.5} color={c.muted2}>bring your student id</T></View><Icon name="chevron" size={15} color={c.ink} />
        </Pressable>
      ) : null}
      <Row style={{ justifyContent: "space-between", marginTop: 4 }}><T size={13} weight="black" color={c.muted2}>visits</T><Pressable hitSlop={10} onPress={() => setAdd(true)}><Row gap={5}><Icon name="camera" size={14} color={c.ink} /><T size={13} weight="bold">post a visit</T></Row></Pressable></Row>
      {q.isLoading ? <Loading /> : !rows.length ? shown.length ? <T size={13} color={c.muted2}>no visits here yet. been somewhere good? post it.</T> : <Empty title={savedOnly ? "nothing here yet" : "no visits yet"} sub="been somewhere good? post it so the next student finds it" /> : rows.map((v) => (
        <View key={v.id} style={{ borderRadius: rad.xl, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, overflow: "hidden" }}>
          {v.image_path ? <Image source={{ uri: publicUrl("media", v.image_path)! }} style={{ height: 190, ...pol(c, c.soft)}} contentFit="cover" /> : null}
          <View style={{ padding: 12, gap: 6 }}>
            <Row>
              <View style={{ flex: 1 }}><T size={17} weight="display" asis>{v.place}</T><T size={12} weight="bold" color={c.roseInk}>{CATS.find((x) => x[0] === v.category)?.[1] ?? v.category}</T></View>
              <Pressable accessibilityLabel={saved[v.place.toLowerCase()] ? "Remove from saved" : "Save this place"} hitSlop={10} onPress={() => save(v.place)}><Icon name="save" size={19} color={saved[v.place.toLowerCase()] ? c.roseInk : c.muted} fill={saved[v.place.toLowerCase()] ? c.rose : "none"} /></Pressable>
            </Row>
            {v.caption ? <T size={14.5} asis>{v.caption}</T> : null}
            <Row gap={8}>
              <Pressable onPress={() => router.push(`/u/${v.author_id}`)} style={{ flexDirection: "row", alignItems: "center", gap: 6, flex: 1 }}><Avatar name={v.author?.full_name ?? "?"} path={v.author?.avatar_path} id={v.author?.id} size={22} /><T size={12} color={c.muted2} asis lines={1}>{v.author?.full_name} · {ago(v.created_at)}</T></Pressable>
              {v.own ? <Pressable accessibilityLabel="Delete visit" hitSlop={10} onPress={() => Alert.alert("delete this visit?", undefined, [{ text: "cancel", style: "cancel" }, { text: "delete", style: "destructive", onPress: async () => { try { await api.deleteVisit(v.id); q.refetch(); } catch (e) { toast(friendlyError(e)); } } }])}><Icon name="trash" size={16} color={c.muted} /></Pressable> : null}
              <Pressable accessibilityLabel="Like" accessibilityState={{ selected: v.liked }} hitSlop={10} onPress={async () => { const was = liked[v.id] ?? !!v.liked; setLiked((m) => ({ ...m, [v.id]: !was })); try { await api.likeVisit(v.id, !was); q.refetch(); } catch (e) { setLiked((m) => ({ ...m, [v.id]: was })); toast(friendlyError(e)); } }} style={{ flexDirection: "row", alignItems: "center", gap: 5 }}><Icon name="heart" size={17} color={(liked[v.id] ?? v.liked) ? c.rose : c.muted} fill={(liked[v.id] ?? v.liked) ? c.rose : "none"} />{v.likeCount ? <T size={12.5} weight="bold" color={c.muted2}>{v.likeCount}</T> : null}</Pressable>
            </Row>
          </View>
        </View>
      ))}
      <Sheet open={add} onClose={() => setAdd(false)} title="post a visit">
        <Pressable accessibilityLabel="Photo" onPress={async () => { const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.85 }); if (!r.canceled) setPhoto(r.assets[0].uri); }} style={{ height: 130, borderRadius: rad.lg, overflow: "hidden", ...pol(c, c.soft), alignItems: "center", justifyContent: "center", borderWidth: photo ? 0 : 1.5, borderStyle: "dashed", borderColor: c.line }}>
          {photo ? <Image source={{ uri: photo }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" /> : <><Icon name="camera" size={22} color={c.muted2} /><T size={13} color={c.muted2}>add a photo · optional</T></>}
        </Pressable>
        <Field value={f.place} onChangeText={(v) => setF({ ...f, place: v })} placeholder="where? · e.g. Dinosaur Bar-B-Que" maxLength={60} autoCapitalize="words" />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {CATS.slice(1).map(([k, label]) => <Pressable key={k} onPress={() => setF({ ...f, category: k })} style={chip(f.category === k)}><T size={13} weight="bold" color={f.category === k ? c.bg : c.ink}>{label}</T></Pressable>)}
        </View>
        <Field value={f.caption} onChangeText={(v) => setF({ ...f, caption: v })} placeholder="what should people know? · optional" maxLength={200} multiline />
        <Button label="post" loading={busy} disabled={f.place.trim().length < 2} onPress={post} />
      </Sheet>
    </Screen>
  );
}
