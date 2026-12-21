import { Tag } from "@/components/Tag";
import { pol, polished, polishedInk } from "@/lib/frost";
// The local side of Rally (the town around your school): the feed of visits and regulars on home, the explore page
// of places with things to do, the "i went" check-in, and "post to <town>".
import { PersonRide } from "@/components/GooseRide";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, TextInput, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Avatar, Bounce, Button, Faces, Field, Loading, Row, Sheet, T, useToast, SEARCH_BOX } from "@/components/ui";
import { useSchool } from "@/hooks/data";
import * as api from "@/lib/api";
import { ago } from "@/lib/format";
import { currentSpot } from "@/lib/location";
import { onCheckIn, onTownPost, openCheckIn } from "@/lib/scope";
import { friendlyError, publicUrl, uploadImage } from "@/lib/supabase";
import { fonts, useColors, rad, fx } from "@/lib/theme";
import { WentHost, coverOf, useWent } from "@/components/Activities";

export const TOWN_INK = "#B26A1F", TOWN_FILL = "#E9B978", TOWN = "#DD9645";
export const useTown = () => (useSchool().data?.city ?? "town").split(",")[0];
const CATS: [string, string, string, string][] = [
  ["outdoors", "outdoors", "M12 20v-8M12 12C12 8 9 5 5 5c0 4 3 7 7 7zM12 12c0-3 2-6 6-6 0 3-2 6-6 6z", "parks, trails, waterfalls and sunset spots"],
  ["farm", "farms", "M12 7c-3-2-7 0-7 4 0 5 3 9 5 9 1 0 1.5-.5 2-.5s1 .5 2 .5c2 0 5-4 5-9 0-4-4-6-7-4zM12 7c0-2 1-3 3-4", "u-pick orchards, corn mazes and farm stands"],
  ["active", "get active", "M13 4a1.5 1.5 0 1 0 0 .01M7 21l3-6 3 2v4M10 15l1-5 4 2 3-1M8 11l3-1", "trails to run, courts, bike paths"],
  ["gym", "gyms", "M6 7v10M3 9v6M18 7v10M21 9v6M6 12h12", "climbing, lifting, boxing and classes around town"],
  ["food", "food & shops", "M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M16 3c-2 1.5-3 4-3 7h3v11", "local restaurants, classics and independent shops"],
  ["cafe", "cafés", "M4 8h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 9h1.5a2.5 2.5 0 0 1 0 5H17M8 3v2M12 3v2", "coffee, bakeries and places to study off campus"],
  ["fun", "entertainment", "M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4zM15 6v12", "venues and nights out"],
  ["explore", "explore", "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM15.5 8.5l-2 5-5 2 2-5z", "history, hidden spots and walks worth taking"],
  ["date", "date ideas", "M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z", "cheap, cute and actually fun"],
  ["rain", "rainy day", "M3 12a9 9 0 0 1 18 0zM12 12v7a2 2 0 0 0 4 0", "indoors, cozy, and worth leaving your room for"],
  ["weekly", "every week", "M17 2l3 3-3 3M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3M20 13v2a4 4 0 0 1-4 4H4", "the regulars · always on"],
];
/** "Maya got the buffalo flat · Leo and 2 more went" */
function friendLine(fs: NonNullable<api.LocalPlace["friends"]>) {
  const first = (n: string) => n.split(" ")[0];
  const lead = fs[0];
  const head = lead.activity ? `${first(lead.full_name)} · ${lead.activity}` : `${first(lead.full_name)} went`;
  if (fs.length === 1) return head;
  const rest = fs.slice(1);
  return `${head} · ${rest.length === 1 ? first(rest[0].full_name) + " went too" : `${first(rest[0].full_name)} and ${rest.length - 1} more went`}`;
}
const pic = (p?: string | null) => (p ? publicUrl("media", p) : null);
const usePlaces = () => useQuery({ queryKey: ["localPlaces"], queryFn: api.localPlaces });

/** Saving a place and voting a thing-to-do both show at once; the server catches up behind. */
function useLocalActions() {
  const qc = useQueryClient();
  const toast = useToast();
  const patch = (id: string, f: (p: api.LocalPlace) => api.LocalPlace) => { const before = qc.getQueryData(["localPlaces"]); qc.setQueryData(["localPlaces"], (old: api.LocalPlace[] | undefined) => (old ?? []).map((p) => (p.id === id ? f(p) : p))); return before; };
  const fail = (before: unknown) => (e: unknown) => { qc.setQueryData(["localPlaces"], before); toast(friendlyError(e)); };
  return {
    save: (p: api.LocalPlace) => { const on = !p.liked; const b = patch(p.id, (x) => ({ ...x, liked: on, likes: Math.max(0, x.likes + (on ? 1 : -1)) })); api.likePlace(p.id, on).then(() => ["places", "myList", "bucket", "passport"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }))).catch(fail(b)); },
    vote: (p: api.LocalPlace, a: api.LocalPlace["acts"][number]) => { const on = !a.mine; const b = patch(p.id, (x) => ({ ...x, acts: x.acts.map((y) => (y.id === a.id ? { ...y, mine: on, up: Math.max(0, y.up + (on ? 1 : -1)) } : y)) })); api.voteAct(a.id, on).catch(fail(b)); },
    refresh: () => qc.invalidateQueries({ queryKey: ["localPlaces"] }),
  };
}

/** One place as a card: picture with "i went", what it is, and the things people do there. */
function PlaceCard({ p, width, onWent }: { p: api.LocalPlace; width?: number; onWent: (p: api.LocalPlace) => void }) {
  const c = useColors();
  const act = useLocalActions();
  const w = useWent();
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const photo = coverOf(p);
  const [text, setText] = useState("");
  const chip = { height: 34, paddingHorizontal: 11, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1 } as const;
  return (
    <View style={{ width, borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, overflow: "hidden" }}>
      <View style={{ height: 118, backgroundColor: TOWN_FILL }}>
        {photo ? <Image source={{ uri: photo }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" /> : null}
        {p.cover ? <Tag bg={"rgba(20,14,10,0.5)"} fg={fx.cream} style={{ position: "absolute", left: 8, top: 8 }}>photo by {p.cover.by}</Tag> : null}
        {p.when_text ? <View style={{ position: "absolute", right: 8, top: 8, paddingHorizontal: 9, height: 24, borderRadius: rad.sm, justifyContent: "center", backgroundColor: "rgba(255,253,246,0.92)" }}><T size={11.5} weight="bold" color={fx.ink}>{p.when_text.split(" · ")[0]}</T></View> : null}
        {p.liked || p.been ? (
          <Pressable hitSlop={8} accessibilityLabel={p.liked && !p.been ? `Cross ${p.name} off your list` : `Been to ${p.name}`} disabled={!(p.liked && !p.been)} onPress={() => w.went(p)} onLongPress={() => onWent(p)} style={({ pressed }) => ({ position: "absolute", right: 8, bottom: 8, height: 28, paddingHorizontal: 10, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: pressed ? fx.cream : "rgba(255,253,246,0.92)" })}>
            <Icon name="check" size={12} color={fx.ink} stroke={2.6} /><T size={12} weight="bold" color={fx.ink}>{p.liked && !p.been ? "cross it off" : "been"}</T>
          </Pressable>
        ) : null}
      </View>
      <View style={{ padding: 12, gap: 3 }}>
        <Row gap={8} style={{ alignItems: "flex-start" }}>
          <T size={16.5} weight="display" asis style={{ flex: 1, lineHeight: 20 }}>{p.name}</T>
          <Pressable accessibilityLabel={p.liked ? "On your list. Take it off" : "Add to your list"} hitSlop={8} onPress={() => act.save(p)}><Icon name="save" size={17} color={p.liked ? TOWN_INK : c.muted} fill={p.liked ? TOWN_INK : undefined} /></Pressable>
        </Row>
        <T size={12.5} color={TOWN_INK} asis lines={1}>{[p.kind, p.area].filter(Boolean).join(" · ")}</T>
        {p.blurb ? <T size={13.5} color={c.muted2} asis lines={2} style={{ minHeight: width ? 36 : undefined }}>{p.blurb}</T> : null}
        {p.friends?.length ? (
          <Row gap={7} style={{ marginTop: 4 }}>
            <Faces names={p.friends.slice(0, 3).map((f) => f.full_name)} paths={p.friends.slice(0, 3).map((f) => f.avatar_path)} size={20} />
            <T size={12.5} color={c.ink} asis lines={2} style={{ flex: 1 }}>{friendLine(p.friends)}</T>
          </Row>
        ) : null}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
          {p.acts.slice(0, 4).map((a) => (
            <Pressable key={a.id} accessibilityLabel={`${a.label}, ${a.up} votes`} accessibilityState={{ selected: a.mine }} onPress={() => act.vote(p, a)} style={[chip, { borderColor: a.mine ? TOWN : c.line, backgroundColor: a.mine ? "rgba(221,150,69,0.14)" : "transparent" }]}>
              <T size={13} weight="semi" asis>{a.label}</T><View style={{ transform: [{ rotate: "-90deg" }] }}><Icon name="chevron" size={10} color={a.mine ? TOWN_INK : c.muted2} stroke={2.6} /></View><T size={12.5} weight="bold" color={a.mine ? TOWN_INK : c.muted2}>{a.up}</T>
            </Pressable>
          ))}
          {adding ? (
            <TextInput maxFontSizeMultiplier={1.3} autoFocus value={text} onChangeText={setText} maxLength={24} placeholder="what to do here" placeholderTextColor={c.ph} returnKeyType="done"
              onBlur={() => { if (!text.trim()) setAdding(false); }}
              onSubmitEditing={async () => { const l = text.trim(); setAdding(false); setText(""); if (l.length < 2) return; try { await api.addAct(p.id, l); act.refresh(); } catch (e) { toast(friendlyError(e)); } }}
              style={{ height: 34, minWidth: 130, paddingHorizontal: 10, borderRadius: rad.sm, borderWidth: 1, borderColor: TOWN, fontFamily: fonts.body, fontSize: 14, color: c.ink }} />
          ) : p.acts.length < 8 ? (
            <Pressable accessibilityLabel="Add something to do here" onPress={() => setAdding(true)} style={[chip, { borderStyle: "dashed", borderColor: c.line }]}><T size={13} weight="semi" color={c.muted2}>+ add</T></Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

/** "i went": say what you did, add a photo if you like, and check your location to mark it verified. */
export function CheckInSheet({ place, onClose }: { place: api.LocalPlace | null; onClose: () => void }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const [did, setDid] = useState<string | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [cap, setCap] = useState("");
  const [spot, setSpot] = useState<{ lat: number; lng: number } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setDid(null); setPhoto(null); setCap(""); setSpot(null); }, [place?.id]);
  if (!place) return null;
  const go = async () => {
    setBusy(true);
    try {
      const image_path = photo ? await uploadImage("media", photo, "visits") : null;
      await api.placeCheckIn({ place_id: place.id, activity: did, image_path, caption: cap, lat: spot?.lat, lng: spot?.lng });
      qc.invalidateQueries({ queryKey: ["localPlaces"] }); qc.invalidateQueries({ queryKey: ["visits"] });
      qc.invalidateQueries({ queryKey: ["passport"] }); qc.invalidateQueries({ queryKey: ["passportBoard"] });
      toast(`stamped · ${place.name} is on your passport`); onClose();
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  const chip = (on: boolean) => ({ height: 38, paddingHorizontal: 14, borderRadius: rad.md, justifyContent: "center" as const, ...(on ? polishedInk(c) : polished(c)) });
  return (
    <Sheet open onClose={onClose}>
      <View><T size={13} weight="bold" color={TOWN_INK}>you went to</T><T size={24} weight="display" asis>{place.name}</T></View>
      {place.lat && place.lng ? (
        <Pressable onPress={async () => { const s = await currentSpot().catch(() => null); if (s) { setSpot(s); toast("got your location"); } else toast("couldn't get your location"); }} style={[chip(false), { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 7, borderColor: spot ? TOWN : c.line }]}>
          {spot ? <Icon name="check" size={14} color={TOWN_INK} stroke={2.6} /> : null}<T size={13.5} weight="bold" color={spot ? TOWN_INK : c.ink}>{spot ? "location added" : "use my location to verify"}</T>
        </Pressable>
      ) : null}
      {place.acts.length ? (
        <>
          <T size={14} weight="bold" color={c.muted2}>what did you do?</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {place.acts.slice(0, 6).map((a) => <Pressable key={a.id} accessibilityState={{ selected: did === a.label }} onPress={() => setDid(did === a.label ? null : a.label)} style={chip(did === a.label)}><T size={14} weight="bold" color={did === a.label ? c.bg : c.ink} asis>{a.label}</T></Pressable>)}
          </View>
        </>
      ) : null}
      <Pressable accessibilityLabel="Add a photo" onPress={async () => { const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.85 }); if (!r.canceled) setPhoto(r.assets[0].uri); }} style={{ height: photo ? 160 : 56, borderRadius: rad.md, borderWidth: 1, borderStyle: photo ? "solid" : "dashed", borderColor: c.line, overflow: "hidden", alignItems: "center", justifyContent: "center" }}>
        {photo ? <Image source={{ uri: photo }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" /> : <T size={14} weight="bold" color={c.muted2}>add a photo</T>}
      </Pressable>
      <Field value={cap} onChangeText={setCap} placeholder="a note for your passport · optional" maxLength={200} />
      <Button label="save it to your passport" loading={busy} onPress={go} />
    </Sheet>
  );
}

/** "post to <town>": a visit, something happening, or a place that's missing. Opened by the + button. */
export function TownPostHost() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const town = useTown();
  const [step, setStep] = useState<null | "menu" | "pick" | "place">(null);
  const [find, setFind] = useState("");
  const [went, setWent] = useState<api.LocalPlace | null>(null);
  const [name, setName] = useState("");
  const [cat, setCat] = useState("food");
  const places = usePlaces();
  useEffect(() => { onTownPost(() => { setFind(""); setStep("menu"); }); onCheckIn(() => { setFind(""); setStep("pick"); }); return () => { onTownPost(null); onCheckIn(null); }; }, []);
  const hits = (places.data ?? []).filter((p) => !find.trim() || p.name.toLowerCase().includes(find.trim().toLowerCase())).slice(0, 9);
  const rows: [string, string, Parameters<typeof Icon>[0]["name"], string, () => void][] = [
    ["post a visit", "a photo + a line about somewhere you went", "camera", TOWN_FILL, () => setStep("pick")],
    ["share something happening", "saw a flyer downtown? post it for everyone", "cal", c.blue, () => { setStep(null); router.push("/compose?kind=event"); }],
    ["add a place", "a spot we're missing", "pin", c.pink, () => { setName(""); setStep("place"); }],
  ];
  return (
    <>
      <Sheet open={step === "menu"} onClose={() => setStep(null)} title={`post to ${town.toLowerCase()}`} sub={`seen by students who follow ${town.toLowerCase()}`}>
        {rows.map(([title, sub, icon, tint, go], i) => (
          <Bounce key={title} onPress={go} style={{ flexDirection: "row", alignItems: "center", gap: 14, padding: 14, borderRadius: rad.lg, borderWidth: i ? 1 : 1.5, borderColor: i ? c.div : c.ink, backgroundColor: c.card }}>
            <View style={{ width: i ? 42 : 52, height: i ? 42 : 52, borderRadius: rad.md, alignItems: "center", justifyContent: "center", backgroundColor: tint }}><Icon name={icon} size={i ? 18 : 22} color={fx.ink} /></View>
            <View style={{ flex: 1 }}><T size={i ? 15.5 : 18} weight="display">{title}</T><T size={13} color={c.muted2}>{sub}</T></View>
            {i ? null : <Icon name="chevron" size={15} color={c.ink} />}
          </Bounce>
        ))}
      </Sheet>
      <Sheet open={step === "pick"} onClose={() => setStep(null)} title="where'd you go?" sub="it goes on your passport">
        <Field value={find} onChangeText={setFind} placeholder="search places" autoCapitalize="words" />
        {hits.map((p, i) => (
          <Pressable key={p.id} onPress={() => { setStep(null); setWent(p); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: c.div, opacity: pressed ? 0.8 : 1 })}>
            <View style={{ width: 44, height: 44, borderRadius: rad.sm, overflow: "hidden", backgroundColor: TOWN_FILL }}>{pic(p.image_path) ? <Image source={{ uri: pic(p.image_path)! }} style={{ flex: 1 }} contentFit="cover" /> : null}</View>
            <View style={{ flex: 1 }}><T size={15} weight="bold" asis lines={1}>{p.name}</T><T size={12.5} color={c.muted2} asis lines={1}>{[p.kind, p.area].filter(Boolean).join(" · ")}</T></View>
          </Pressable>
        ))}
        {find.trim().length >= 2 && !hits.some((p) => p.name.toLowerCase() === find.trim().toLowerCase()) ? (
          <Button kind="soft" label={`not listed · add "${find.trim()}"`} onPress={async () => { try { const id = await api.addPlace(find.trim(), "other"); const all = await places.refetch(); const p = (all.data ?? []).find((x) => x.id === id); setStep(null); if (p) setWent(p); } catch (e) { toast(friendlyError(e)); } }} />
        ) : <T size={12.5} color={c.muted2} center>not listed? type its name and add it</T>}
      </Sheet>
      <Sheet open={step === "place"} onClose={() => setStep(null)} title="add a place" sub="it shows up for everyone right away. mods can hide anything that isn't real.">
        <Field value={name} onChangeText={setName} placeholder="its name" maxLength={60} autoCapitalize="words" />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {(["food", "coffee", "outdoors", "fitness", "shops", "night", "other"] as const).map((k) => <Pressable key={k} onPress={() => setCat(k)} style={{ height: 34, paddingHorizontal: 13, borderRadius: rad.sm, justifyContent: "center", ...pol(c, cat === k ? c.ink : "transparent"), borderWidth: 1, borderColor: cat === k ? c.ink : c.line }}><T size={13} weight="bold" color={cat === k ? c.bg : c.ink}>{k === "night" ? "night out" : k}</T></Pressable>)}
        </View>
        <Button label="add it" disabled={name.trim().length < 2} onPress={async () => { try { await api.addPlace(name.trim(), cat); qc.invalidateQueries({ queryKey: ["localPlaces"] }); qc.invalidateQueries({ queryKey: ["places"] }); setStep(null); toast("added · thanks"); } catch (e) { toast(friendlyError(e)); } }} />
      </Sheet>
      <CheckInSheet place={went} onClose={() => setWent(null)} />
    </>
  );
}

/** Home on the town side: the regulars and what students have been up to around town. */
export function TownFeed() {
  const c = useColors();
  const toast = useToast();
  const [liked, setLiked] = useState<Record<string, boolean>>({});   // a like shows the moment you tap it
  const town = useTown();
  const places = usePlaces();
  const act = useLocalActions();
  const visits = useQuery({ queryKey: ["visits"], queryFn: api.visits });
  const [went, setWent] = useState<api.LocalPlace | null>(null);
  const regulars = (places.data ?? []).filter((p) => p.when_text);
  const posts = visits.data ?? [];
  const n = Math.max(regulars.length, posts.length);
  const rows: ({ t: "place"; p: api.LocalPlace } | { t: "visit"; v: (typeof posts)[number] })[] = [];
  for (let i = 0; i < n; i++) { if (regulars[i]) rows.push({ t: "place", p: regulars[i] }); if (posts[i]) rows.push({ t: "visit", v: posts[i] }); }
  const card = { borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, overflow: "hidden" } as const;
  return (
    <View style={{ backgroundColor: c.bg, paddingHorizontal: 14, gap: 10, paddingBottom: 130 }}>
      <Bounce onPress={() => openCheckIn()} style={{ ...card, flexDirection: "row", alignItems: "center", gap: 12, padding: 12 }}>
        <View style={{ width: 44, height: 44, borderRadius: rad.md, alignItems: "center", justifyContent: "center", backgroundColor: TOWN_FILL }}><Icon name="camera" size={19} color={fx.ink} /></View>
        <View style={{ flex: 1 }}><T size={15} weight="bold">been somewhere in {town.toLowerCase()}?</T><T size={12.5} color={c.muted2}>post a visit · it helps people find good spots</T></View>
        <T size={13.5} weight="bold" color={TOWN_INK}>post</T>
      </Bounce>
      {places.isLoading || visits.isLoading ? <Loading kind="posts" /> : rows.map((r) => r.t === "place" ? (
        <View key={"p" + r.p.id} style={card}>
          <View style={{ height: 190, backgroundColor: TOWN_FILL }}>
            {pic(r.p.image_path) ? <Image source={{ uri: pic(r.p.image_path)! }} style={{ flex: 1 }} contentFit="cover" /> : null}
            <View style={{ position: "absolute", left: 10, top: 10, height: 26, paddingHorizontal: 9, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: "rgba(255,253,246,0.92)" }}><Icon d={CATS[8][2]} size={12} color={fx.ink} /><T size={12} weight="bold" color={fx.ink}>{/every/.test(r.p.when_text ?? "") ? "weekly" : "monthly"}</T></View>
          </View>
          <Row gap={10} style={{ padding: 12, alignItems: "flex-end" }}>
            <View style={{ flex: 1, gap: 2 }}>
              <T size={12.5} weight="bold" color={TOWN_INK}>{r.p.when_text}</T>
              <T size={18} weight="display" asis>{r.p.name}</T>
              <T size={13.5} color={c.muted2} asis lines={2}>{r.p.blurb}</T>
              {r.p.likes ? <T size={12.5} color={c.muted}>{r.p.likes} saved</T> : null}
            </View>
            <Pressable onPress={() => act.save(r.p)} style={({ pressed }) => ({ height: 38, paddingHorizontal: 16, borderRadius: rad.md, justifyContent: "center", borderWidth: 1, borderColor: r.p.liked ? TOWN : c.line, backgroundColor: r.p.liked ? "rgba(221,150,69,0.14)" : pressed ? c.press : "transparent" })}><T size={14} weight="bold" color={r.p.liked ? TOWN_INK : c.ink}>{r.p.liked ? "saved" : "save"}</T></Pressable>
          </Row>
        </View>
      ) : (
        <View key={"v" + r.v.id} style={[card, { padding: 12, gap: 8 }]}>
          <Row gap={10}>
            <Pressable onPress={() => router.push(`/u/${r.v.author_id}`)}><Avatar name={r.v.author?.full_name ?? "?"} path={r.v.author?.avatar_path} id={r.v.author?.id} size={38} /></Pressable>
            <View style={{ flex: 1 }}><T size={15} weight="bold" asis lines={1}>{r.v.author?.full_name ?? "a student"}</T><T size={12.5} color={c.muted2}>{ago(r.v.created_at)}{r.v.verified ? " · was there" : ""}</T></View>
            <Pressable accessibilityLabel="Like" accessibilityState={{ selected: r.v.liked }} hitSlop={10} onPress={async () => { const was = liked[r.v.id] ?? !!r.v.liked; setLiked((m) => ({ ...m, [r.v.id]: !was })); try { await api.likeVisit(r.v.id, !was); visits.refetch(); } catch (e) { setLiked((m) => ({ ...m, [r.v.id]: was })); toast(friendlyError(e)); } }} style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
              <Icon name="heart" size={18} color={(liked[r.v.id] ?? r.v.liked) ? c.roseInk : c.ink} fill={(liked[r.v.id] ?? r.v.liked) ? c.roseInk : undefined} />{r.v.likeCount ? <T size={13} weight="bold">{r.v.likeCount}</T> : null}
            </Pressable>
          </Row>
          <Row gap={6} style={{ flexWrap: "wrap" }}>
            <Pressable onPress={() => { const p = (places.data ?? []).find((x) => x.id === r.v.place_id); if (p) setWent(p); }} style={{ height: 32, paddingHorizontal: 10, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 6, ...polished(c) }}><Icon name="pin" size={13} color={c.ink} /><T size={13.5} weight="bold" asis>{r.v.place}</T></Pressable>
            {r.v.activity ? <View style={{ height: 32, paddingHorizontal: 10, borderRadius: rad.sm, justifyContent: "center", ...pol(c, c.soft)}}><T size={13} weight="semi" asis>{r.v.activity}</T></View> : null}
          </Row>
          {r.v.caption ? <T size={14.5} asis>{r.v.caption}</T> : null}
          {pic(r.v.image_path) ? <Image source={{ uri: pic(r.v.image_path)! }} style={{ height: 210, borderRadius: rad.md, backgroundColor: c.soft }} contentFit="cover" /> : null}
        </View>
      ))}
      {!places.isLoading && !rows.length ? <T size={14} color={c.muted2} center style={{ paddingVertical: 30 }}>nothing here yet. be the first to post a visit.</T> : null}
      <CheckInSheet place={went} onClose={() => setWent(null)} />
    </View>
  );
}

/** The explore page on the town side: search, kinds of places, this week's pick, then a row of cards for each kind. */
export function LocalExplore({ top, header }: { top: number; header?: React.ReactNode }) {
  const c = useColors();
  const town = useTown();
  const places = usePlaces();
  const act = useLocalActions();
  const [cat, setCat] = useState("all");
  const [find, setFind] = useState("");
  const [went, setWent] = useState<api.LocalPlace | null>(null);
  const all = places.data ?? [];
  const term = find.trim().toLowerCase();
  // what students do in the app first, then how popular the place is around town, then the starter votes
  const score = (p: api.LocalPlace) => Math.max(0, ...p.acts.map((a) => a.up)) + p.likes * 3 + p.went * 2;
  const inCat = (k: string) => all.filter((p) => (k === "weekly" ? !!p.when_text : p.tags.includes(k))).sort((a, b) => (b.pop ?? 0) - (a.pop ?? 0) || (a.rank ?? 999) - (b.rank ?? 999) || score(b) - score(a));
  const found = useMemo(() => all.filter((p) => `${p.name} ${p.kind ?? ""} ${p.blurb ?? ""} ${p.acts.map((a) => a.label).join(" ")}`.toLowerCase().includes(term)), [all, term]);
  const pick = all.find((p) => /every/.test(p.when_text ?? "")) ?? all.find((p) => p.when_text) ?? null;
  const chip = (on: boolean) => ({ height: 38, paddingHorizontal: 13, borderRadius: rad.md, flexDirection: "row" as const, alignItems: "center" as const, gap: 7, ...(on ? polishedInk(c) : polished(c)) });
  const order = ["weekly", ...CATS.map((x) => x[0]).filter((k) => k !== "weekly")];
  return (
    <WentHost>
    <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" stickyHeaderIndices={[header ? 4 : 3]} contentContainerStyle={{ paddingTop: top, paddingBottom: 130, gap: 14 }}>
      {header}
      <PassportStrip />
      <EventsBoard />
      <Board />
      {/* the search stays at the top as you scroll the places (Dec 20) */}
      <View style={{ backgroundColor: c.bg, paddingVertical: 6 }}>
      <View style={[SEARCH_BOX, { marginHorizontal: 16, backgroundColor: c.glassBar }]}>
        <Icon name="search" size={18} color={TOWN_INK} />
        <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="Search places" value={find} onChangeText={setFind} placeholder="search places and things to do" placeholderTextColor={c.ph} style={{ flex: 1, fontSize: 16, color: c.ink, fontFamily: fonts.body }} />
        {find ? <Pressable accessibilityLabel="Clear search" hitSlop={8} onPress={() => setFind("")}><Icon name="close" size={15} color={c.muted2} /></Pressable> : null}
      </View>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7, paddingHorizontal: 16 }}>
        <Pressable accessibilityState={{ selected: cat === "all" }} onPress={() => setCat("all")} style={chip(cat === "all")}><T size={14} weight="bold" color={cat === "all" ? c.bg : c.ink}>all</T></Pressable>
        {CATS.slice(0, 8).map(([k, label, d]) => <Pressable key={k} accessibilityState={{ selected: cat === k }} onPress={() => setCat(cat === k ? "all" : k)} style={chip(cat === k)}><Icon d={d} size={15} color={cat === k ? c.bg : c.ink} /><T size={14} weight="bold" color={cat === k ? c.bg : c.ink}>{label}</T></Pressable>)}
      </ScrollView>
      {places.isLoading ? <View style={{ paddingHorizontal: 16 }}><Loading /></View> : term ? (
        <View style={{ paddingHorizontal: 16, gap: 10 }}>
          <T size={13} weight="black" color={c.muted2}>{found.length ? `${found.length} for "${find.trim()}"` : `nothing for "${find.trim()}"`}</T>
          {found.map((p) => <PlaceCard key={p.id} p={p} onWent={setWent} />)}
        </View>
      ) : cat !== "all" ? (
        <View style={{ paddingHorizontal: 16, gap: 10 }}>
          <View><T size={20} weight="display">{CATS.find((x) => x[0] === cat)?.[1]}</T><T size={13} color={c.muted2}>{CATS.find((x) => x[0] === cat)?.[3]}</T></View>
          {inCat(cat).map((p) => <PlaceCard key={p.id} p={p} onWent={setWent} />)}
        </View>
      ) : (
        <>
          {pick ? (
            <View style={{ marginHorizontal: 16, height: 210, borderRadius: rad.xl, overflow: "hidden", backgroundColor: TOWN_FILL }}>
              {pic(pick.image_path) ? <Image source={{ uri: pic(pick.image_path)! }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" /> : null}
              <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(40,24,12,0.34)" }} />
              <T size={21} weight="display" color={fx.cream} style={{ position: "absolute", left: 14, top: 10 }}>this week in {town.toLowerCase()}</T>
              <Tag bg={"rgba(255,253,246,0.3)"} fg={fx.cream} style={{ position: "absolute", right: 12, top: 12 }}>{pick.when_text}</Tag>
              <Row gap={10} style={{ position: "absolute", left: 14, right: 12, bottom: 12, alignItems: "flex-end" }}>
                <View style={{ flex: 1 }}><T size={24} weight="display" color={fx.cream} asis style={{ lineHeight: 27 }}>{pick.name}</T><T size={13} color="rgba(255,253,246,0.9)" asis lines={2}>{pick.blurb}</T></View>
                <Pressable onPress={() => act.save(pick)} style={{ height: 38, paddingHorizontal: 16, borderRadius: rad.md, justifyContent: "center", backgroundColor: fx.cream }}><T size={14} weight="bold" color={fx.ink}>{pick.liked ? "saved" : "save"}</T></Pressable>
              </Row>
            </View>
          ) : null}
          {order.map((k) => {
            const list = inCat(k); if (!list.length) return null;
            const meta = CATS.find((x) => x[0] === k)!;
            return (
              <View key={k} style={{ gap: 8 }}>
                <Row style={{ paddingHorizontal: 16 }}>
                  <Row gap={8} style={{ flex: 1 }}><Icon d={meta[2]} size={17} color={c.ink} /><T size={20} weight="display">{meta[1]}</T></Row>
                  <Pressable hitSlop={8} onPress={() => setCat(k)}><T size={13} weight="bold" color={TOWN_INK}>{list.length} {list.length === 1 ? "place" : "places"} ›</T></Pressable>
                </Row>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingHorizontal: 16 }}>
                  {list.slice(0, 8).map((p) => <PlaceCard key={p.id} p={p} width={250} onWent={setWent} />)}
                </ScrollView>
              </View>
            );
          })}
          {!all.length ? <T size={14} color={c.muted2} center style={{ padding: 30 }}>no places here yet. add the first one with "check in somewhere" on the + button.</T> : null}
        </>
      )}
      <CheckInSheet place={went} onClose={() => setWent(null)} />
    </ScrollView>
    </WentHost>
  );
}

/** Your passport at a glance: how many spots this semester, your latest stamps, and where you want to go. */
export function PassportStrip() {
  const c = useColors();
  const q = useQuery({ queryKey: ["passport"], queryFn: () => api.passport() });
  const pp = q.data;
  const stamps = (pp?.been ?? []).slice(0, 6);
  return (
    <Pressable accessibilityLabel="Open your passport" onPress={() => router.push("/passport")} style={({ pressed }) => ({ marginHorizontal: 16, padding: 14, borderRadius: rad.xl, backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: c.div, gap: 10 })}>
      <Row gap={10}>
        <View style={{ flex: 1 }}>
          <T size={22} weight="display">your passport</T>
          <T size={13} color={c.muted2}>{pp ? `${pp.semester} ${pp.semester === 1 ? "spot" : "spots"} this semester · ${pp.total} all time · ${pp.want.length} to go` : "every place you check in to"}</T>
        </View>
        <Icon name="chevron" size={14} color={c.muted} />
      </Row>
      {stamps.length ? (
        <Row gap={8}>
          {stamps.map((b, k) => (
            <View key={b.id} style={{ width: 46, height: 46, borderRadius: 23, overflow: "hidden", borderWidth: 2, borderColor: TOWN, backgroundColor: TOWN_FILL, transform: [{ rotate: `${(k % 3) * 5 - 5}deg` }] }}>
              {pic(b.photo ?? b.place_image) ? <Image source={{ uri: pic(b.photo ?? b.place_image)! }} style={{ flex: 1 }} contentFit="cover" /> : <T size={15} weight="display" color={TOWN_INK} center asis style={{ lineHeight: 42 }}>{b.name[0]}</T>}
            </View>
          ))}
        </Row>
      ) : (
        <T size={13.5} color={c.ink}>check in when you go somewhere and it's saved here, with what you did and your photos.</T>
      )}
    </Pressable>
  );
}

/** This semester's explorers at your school, and the clubs that got around the most. */
export function Board({ full }: { full?: boolean }) {
  const c = useColors();
  const q = useQuery({ queryKey: ["passportBoard"], queryFn: api.passportBoard });
  const b = q.data;
  const school = useSchool().data?.short_name ?? "campus";
  if (!b || (!b.students.length && !full)) return null;
  const list = full ? b.students : b.students.slice(0, 3);
  return (
    <View style={{ marginHorizontal: 16, gap: 8 }}>
      <Row>
        <T size={20} weight="display" asis style={{ flex: 1 }}>most spots at {school} this semester</T>
        {!full ? <Pressable hitSlop={8} onPress={() => router.push("/passport?tab=board")}><T size={13} weight="bold" color={TOWN_INK}>all ›</T></Pressable> : null}
      </Row>
      {list.map((s) => (
        <Pressable key={s.id} onPress={() => router.push(`/u/${s.id}`)} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 }}>
          <T size={15} weight="display" color={s.rank === 1 ? TOWN_INK : c.muted2} style={{ width: 22 }}>{s.rank}</T>
          <PersonRide name={s.full_name} path={s.avatar_path} id={s.id} ride={(s as any).ride} size={32} />
          <T size={15} weight="bold" asis lines={1} style={{ flex: 1 }}>{s.full_name}</T>
          <T size={14} weight="black">{s.n}</T>
        </Pressable>
      ))}
      {!list.length ? <T size={13.5} color={c.muted2}>nobody's on the board yet this semester. check in somewhere to be first.</T> : null}
      <T size={12.5} color={c.muted2}>{b.me.rank ? `you're #${b.me.rank} of ${b.me.of} with ${b.me.n}` : "check in somewhere to get on the board"} · counts places with a location check</T>
      {full && b.clubs.length ? (
        <>
          <T size={20} weight="display" style={{ marginTop: 10 }}>clubs that got around</T>
          {b.clubs.map((o, i) => (
            <Pressable key={o.id} onPress={() => router.push(`/org/${o.id}`)} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 46 }}>
              <T size={15} weight="display" color={c.muted2} style={{ width: 22 }}>{i + 1}</T>
              <Avatar name={o.name} path={o.logo_path} id={o.id} size={32} square bg={o.color ?? undefined} />
              <View style={{ flex: 1 }}><T size={15} weight="bold" asis lines={1}>{o.name}</T><T size={12} color={c.muted2}>{o.people} members checked in</T></View>
              <T size={14} weight="black">{o.n}</T>
            </Pressable>
          ))}
        </>
      ) : null}
    </View>
  );
}

/** You and your friends: who went to the most events this month. The whole list on the passport's board; the top
 *  three (and you) elsewhere. */
export function EventsBoard({ full }: { full?: boolean }) {
  const c = useColors();
  const q = useQuery({ queryKey: ["eventsBoard"], queryFn: api.eventsBoard, staleTime: 5 * 60_000 });
  const b = q.data;
  if (!b || (!full && b.people.length < 2)) return null;
  const me = b.people.find((p) => p.me);
  const list = full ? b.people : [...b.people.slice(0, 3), ...(me && me.rank > 3 ? [me] : [])];
  return (
    <View style={{ marginHorizontal: 16, gap: 8 }}>
      <Row>
        <T size={20} weight="display" asis style={{ flex: 1 }}>most events in {b.month}</T>
        {!full ? <Pressable hitSlop={8} onPress={() => router.push("/passport?tab=board")}><T size={13} weight="bold" color={TOWN_INK}>all ›</T></Pressable> : null}
      </Row>
      {list.map((s) => (
        <Pressable key={s.id} disabled={s.me} onPress={() => router.push(`/u/${s.id}`)} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 }}>
          <T size={15} weight="display" color={s.rank === 1 && s.n ? TOWN_INK : c.muted2} style={{ width: 22 }}>{s.n ? s.rank : "·"}</T>
          <PersonRide name={s.full_name} path={s.avatar_path} id={s.id} ride={s.ride} size={32} />
          <T size={15} weight={s.me ? "black" : "bold"} asis lines={1} style={{ flex: 1 }}>{s.me ? "you" : s.full_name}</T>
          <T size={14} weight="black">{s.n}</T>
        </Pressable>
      ))}
      {b.people.length < 2 ? <T size={13.5} color={c.muted2}>none of your friends have gone to anything yet this month.</T> : null}
      <T size={12.5} color={c.muted2}>you and your friends · events you said you'd go to or checked in at</T>
    </View>
  );
}
