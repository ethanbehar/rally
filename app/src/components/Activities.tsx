// Activities: the things to do at places around your school, as their own list. Two taps is the whole flow:
// save it (it lands on your "to go" list), then "went" once you've done it. No check-in, no location. Saves that sit
// for a couple of days get a gentle "did you make it?" card. After "went" you can add a photo, and the newest photo
// of a place becomes its cover with your name on it.
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Icon } from "@/components/Icon";
import { TOWN, TOWN_FILL, TOWN_INK } from "@/components/Local";
import { QuestBanner } from "@/components/Quests";
import { Button, Faces, Loading, Row, Sheet, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { friendlyError, publicUrl, uploadImage } from "@/lib/supabase";
import { useColors } from "@/lib/theme";

const pic = (p?: string | null) => (p ? publicUrl("media", p) : null);
/** The picture for a place: a student's photo when there is one, otherwise the place's own. */
export const coverOf = (x: { cover?: api.Cover; image_path: string | null }) => pic(x.cover?.path ?? x.image_path);
const FILL = { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 } as const;

type Ask = { visit: string; place: string; hasCover: boolean } | null;
const AskCtx = createContext<(a: Ask) => void>(() => {});
/** Ask for a photo of a place you just crossed off (its first photo becomes the cover). */
export const useAskPhoto = () => useContext(AskCtx);

/** Wraps a screen so "went" anywhere inside it can ask for a photo afterwards. */
export function WentHost({ children }: { children: React.ReactNode }) {
  const [ask, setAsk] = useState<Ask>(null);
  return <AskCtx.Provider value={setAsk}>{children}<PhotoAsk ask={ask} onClose={() => setAsk(null)} /></AskCtx.Provider>;
}

/** Save, went, not yet, remove: each shows at once and the server catches up behind. */
export function useWent() {
  const qc = useQueryClient();
  const toast = useToast();
  const askPhoto = useContext(AskCtx);
  const refresh = () => ["activities", "passport", "localPlaces", "wentNudges", "bucket", "bucketIdeas", "passportBoard", "visits", "myList", "quests", "quest"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
  const patch = (id: string, f: (a: api.Activity) => api.Activity) => { const before = qc.getQueryData(["activities"]); qc.setQueryData(["activities"], (old: api.Activity[] | undefined) => (old ?? []).map((a) => (a.id === id ? f(a) : a))); return before; };
  return {
    save: (a: api.Activity) => {
      const on = !a.saved; const b = patch(a.id, (x) => ({ ...x, saved: on, saves: Math.max(0, x.saves + (on ? 1 : -1)) }));
      toast(on ? `added to your list` : "taken off your list");
      api.saveActivity(a.id, on).then(refresh).catch((e) => { qc.setQueryData(["activities"], b); toast(friendlyError(e)); });
    },
    went: async (place: { id: string; name: string; cover?: api.Cover }, label?: string | null, actId?: string) => {
      const b = actId ? patch(actId, (x) => ({ ...x, done: true, saved: false, went: x.went + 1 })) : null;
      try {
        const visit = await api.placeCheckIn({ place_id: place.id, activity: label ?? null });
        refresh();
        // only ask for a photo when the place has none yet: yours becomes its cover. otherwise just cross it off
        if (!place.cover) askPhoto({ visit, place: place.name, hasCover: false }); else toast(`crossed off · ${place.name} is on your passport`);
      } catch (e) { if (b) qc.setQueryData(["activities"], b); toast(friendlyError(e)); }
    },
    later: async (placeId: string, drop = false) => {
      qc.setQueryData(["wentNudges"], (old: api.WentNudge[] | undefined) => (old ?? []).filter((n) => n.id !== placeId));
      try { await api.wentLater(placeId, drop); toast(drop ? "taken off your list" : "we'll check back next week"); refresh(); } catch (e) { toast(friendlyError(e)); refresh(); }
    },
  };
}

/** Right after "went": add a photo? The first one of a place becomes its cover. */
function PhotoAsk({ ask, onClose }: { ask: Ask; onClose: () => void }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  if (!ask) return null;
  const add = async (camera: boolean) => {
    const perm = camera ? await ImagePicker.requestCameraPermissionsAsync().catch(() => null) : null;
    if (camera && !perm?.granted) { toast("camera's off · pick one from your photos"); return; }
    const r = camera ? await ImagePicker.launchCameraAsync({ quality: 0.85 }) : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.85 });
    if (r.canceled) return;
    setBusy(true);
    try {
      const path = await uploadImage("media", r.assets[0].uri, "visits");
      await api.setVisitPhoto(ask.visit, path);
      ["activities", "passport", "localPlaces", "visits"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
      toast(ask.hasCover ? "added to your passport" : `you took the cover photo for ${ask.place}`);
      onClose();
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  return (
    <Sheet open onClose={onClose}>
      <View style={{ alignItems: "center", gap: 10, paddingTop: 4 }}>
        <View style={{ width: 64, height: 64, borderRadius: 32, borderWidth: 2.5, borderColor: TOWN, alignItems: "center", justifyContent: "center", transform: [{ rotate: "-8deg" }] }}>
          <Icon name="check" size={26} color={TOWN_INK} stroke={3} />
        </View>
        <T size={22} weight="display" center asis>crossed off · {ask.place}</T>
        <T size={14} color={c.muted2} center style={{ maxWidth: 300 }}>
          {ask.hasCover ? "add a photo from it? it goes on your passport and helps people pick where to go." : "nobody's added a photo yet. yours becomes the cover, with your name on it."}
        </T>
      </View>
      <Button label={ask.hasCover ? "add a photo" : "take the cover photo"} icon="camera" loading={busy} onPress={() => add(true)} />
      <Button kind="soft" label="pick from my photos" disabled={busy} onPress={() => add(false)} />
      <T size={13.5} weight="bold" color={c.muted2} center onPress={onClose} style={{ paddingVertical: 6 }}>not now</T>
    </Sheet>
  );
}

/** "did you make it to …?" for something you saved a couple of days ago. One at a time. */
export function WentNudge({ style, slim }: { style?: object; slim?: boolean }) {
  const c = useColors();
  const q = useQuery({ queryKey: ["wentNudges"], queryFn: api.wentNudges });
  const w = useWent();
  const n = q.data?.[0];
  if (!n) return null;
  // one thin line, so it never competes with the cards around it
  if (slim) return (
    <View style={[{ flexDirection: "row", alignItems: "center", gap: 10, height: 48, paddingLeft: 6, paddingRight: 4, borderRadius: 14, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }, style]}>
      <View style={{ width: 36, height: 36, borderRadius: 10, overflow: "hidden", backgroundColor: TOWN_FILL }}>{coverOf(n) ? <Image source={{ uri: coverOf(n)! }} style={{ flex: 1 }} contentFit="cover" /> : null}</View>
      <T size={14} weight="bold" asis lines={1} style={{ flex: 1 }}>did you make it to {n.name}?</T>
      <Pressable accessibilityLabel={`Cross ${n.name} off your list`} onPress={() => w.went({ id: n.id, name: n.name, cover: n.cover }, n.act)} style={({ pressed }) => ({ height: 34, paddingHorizontal: 12, borderRadius: 10, justifyContent: "center", backgroundColor: pressed ? "#3a302c" : c.ink })}>
        <T size={13} weight="bold" color={c.bg}>did it</T>
      </Pressable>
      <Pressable accessibilityLabel="Not yet" hitSlop={8} onPress={() => w.later(n.id)} style={{ padding: 6 }}><Icon name="close" size={13} color={c.muted} stroke={2.6} /></Pressable>
    </View>
  );
  return (
    <View style={[{ flexDirection: "row", alignItems: "center", gap: 12, padding: 10, borderRadius: 16, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }, style]}>
      <View style={{ width: 52, height: 52, borderRadius: 12, overflow: "hidden", backgroundColor: TOWN_FILL }}>{coverOf(n) ? <Image source={{ uri: coverOf(n)! }} style={{ flex: 1 }} contentFit="cover" /> : null}</View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T size={12} weight="bold" color={TOWN_INK}>on your list</T>
        <T size={15} weight="black" asis lines={2}>did you make it to {n.act ? `${n.act} at ` : ""}{n.name}?</T>
        <Row gap={14} style={{ marginTop: 3 }}>
          <T size={13} weight="bold" color={c.muted2} onPress={() => w.later(n.id)}>not yet</T>
          <T size={13} weight="bold" color={c.muted2} onPress={() => w.later(n.id, true)}>remove</T>
        </Row>
      </View>
      <Pressable accessibilityLabel={`Cross ${n.name} off your list`} onPress={() => w.went({ id: n.id, name: n.name, cover: n.cover }, n.act)} style={({ pressed }) => ({ height: 40, paddingHorizontal: 14, borderRadius: 12, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: pressed ? "#3a302c" : c.ink })}>
        <Icon name="check" size={14} color={c.bg} stroke={2.8} /><T size={14} weight="bold" color={c.bg}>did it</T>
      </Pressable>
    </View>
  );
}

/** One activity: the picture, where it is, who's done it, and the two buttons. */
function ActivityCard({ a, lit }: { a: api.Activity; lit?: boolean }) {
  const c = useColors();
  const w = useWent();
  const photo = coverOf(a);
  const meta = [a.went ? `${a.went} went` : null, a.saves ? `${a.saves} saved` : null].filter(Boolean).join(" · ");
  return (
    <View style={{ borderRadius: 18, overflow: "hidden", backgroundColor: c.card, borderWidth: lit ? 2 : 1, borderColor: lit ? TOWN : c.div }}>
      <View style={{ height: 150, backgroundColor: TOWN_FILL }}>
        {photo ? <Image source={{ uri: photo }} style={FILL} contentFit="cover" transition={200} /> : null}
        {a.cover ? (
          <Pressable onPress={() => router.push(`/u/${a.cover!.by_id}`)} style={{ position: "absolute", left: 8, bottom: 8, height: 22, paddingHorizontal: 8, borderRadius: 7, justifyContent: "center", backgroundColor: "rgba(20,14,10,0.5)" }}>
            <T size={11} weight="bold" color="#fffdf6" asis>photo by {a.cover.by}</T>
          </Pressable>
        ) : null}
        {a.done ? (
          <View style={{ position: "absolute", right: 10, top: 10, width: 50, height: 50, borderRadius: 25, borderWidth: 2, borderColor: TOWN, backgroundColor: "rgba(255,253,246,0.92)", alignItems: "center", justifyContent: "center", transform: [{ rotate: "-9deg" }] }}>
            <Icon name="check" size={16} color={TOWN_INK} stroke={3} /><T size={9.5} weight="black" color={TOWN_INK}>done</T>
          </View>
        ) : null}
      </View>
      <View style={{ padding: 12, gap: 3 }}>
        <T size={19} weight="display" asis lines={2}>{a.label}</T>
        <T size={13} weight="semi" color={TOWN_INK} asis lines={1}>{[a.place, a.area].filter(Boolean).join(" · ")}</T>
        {a.friends.length ? (
          <Row gap={7} style={{ marginTop: 4 }}>
            <Faces names={a.friends.map((f) => f.full_name)} paths={a.friends.map((f) => f.avatar_path)} size={20} />
            <T size={12.5} asis lines={1} style={{ flex: 1 }}>{a.friends[0].full_name.split(" ")[0]}{a.friends.length > 1 ? ` and ${a.friends.length - 1} more` : ""} did this</T>
          </Row>
        ) : meta ? <T size={12.5} color={c.muted2}>{meta}</T> : null}
        <Row gap={8} style={{ marginTop: 8 }}>
          {a.done && !a.saved ? (
            <>
              <View style={{ flex: 1, height: 42, borderRadius: 12, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, backgroundColor: c.soft }}>
                <Icon name="check" size={15} color={TOWN_INK} stroke={2.8} /><T size={14} weight="bold" color={TOWN_INK}>crossed off</T>
              </View>
              <Pressable accessibilityLabel="Add it to your list again" onPress={() => w.save(a)} style={({ pressed }) => ({ height: 42, paddingHorizontal: 14, borderRadius: 12, alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderColor: c.line, backgroundColor: pressed ? c.press : "transparent" })}>
                <T size={14} weight="bold">again</T>
              </Pressable>
            </>
          ) : a.saved ? (
            <>
              <Pressable accessibilityLabel="On your list. Take it off" onPress={() => w.save(a)} style={({ pressed }) => ({ height: 42, paddingHorizontal: 13, borderRadius: 12, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, borderWidth: 1.5, borderColor: TOWN, backgroundColor: pressed ? c.press : "rgba(221,150,69,0.14)" })}>
                <Icon name="save" size={14} color={TOWN_INK} fill={TOWN_INK} /><T size={13.5} weight="bold" color={TOWN_INK}>on your list</T>
              </Pressable>
              <Pressable accessibilityLabel="Cross it off" onPress={() => w.went({ id: a.place_id, name: a.place, cover: a.cover }, a.label, a.id)} style={({ pressed }) => ({ flex: 1, height: 42, borderRadius: 12, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, backgroundColor: pressed ? "#3a302c" : c.ink })}>
                <Icon name="check" size={15} color={c.bg} stroke={2.8} /><T size={14} weight="bold" color={c.bg}>cross it off</T>
              </Pressable>
            </>
          ) : (
            <>
              <Pressable accessibilityLabel="Add to your list" onPress={() => w.save(a)} style={({ pressed }) => ({ flex: 1, height: 42, borderRadius: 12, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, backgroundColor: pressed ? "#3a302c" : c.ink })}>
                <Icon name="plus" size={15} color={c.bg} stroke={2.8} /><T size={14} weight="bold" color={c.bg}>add to my list</T>
              </Pressable>
              <Pressable accessibilityLabel="Already did it" onPress={() => w.went({ id: a.place_id, name: a.place, cover: a.cover }, a.label, a.id)} style={({ pressed }) => ({ height: 42, paddingHorizontal: 13, borderRadius: 12, alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderColor: c.line, backgroundColor: pressed ? c.press : "transparent" })}>
                <T size={13.5} weight="bold">already did it</T>
              </Pressable>
            </>
          )}
        </Row>
      </View>
    </View>
  );
}

const FILTERS: [string, string][] = [["all", "all"], ["mine", "on my list"], ["done", "crossed off"], ["farm", "farms"], ["outdoors", "outdoors"], ["gym", "gyms"], ["food", "food"], ["date", "date ideas"], ["rain", "rainy day"], ["fun", "nights out"]];

/** The activities page on campus: your nudge, then everything to do, most popular first. */
export function ActivitiesPage({ focus, header }: { focus?: string | null; header?: React.ReactNode }) {
  const c = useColors();
  const q = useQuery({ queryKey: ["activities"], queryFn: api.activities });
  const [f, setF] = useState("all");
  const all = q.data ?? [];
  const mine = all.filter((a) => a.saved).length, done = all.filter((a) => a.done).length;
  const shown = useMemo(() => {
    const l = all.filter((a) => (f === "all" ? true : f === "mine" ? a.saved : f === "done" ? a.done : a.tags.includes(f) || a.category === f));
    // the one you tapped on the campus tile goes first
    const i = focus && f === "all" ? l.findIndex((a) => a.id === focus) : -1;
    return i > 0 ? [l[i], ...l.slice(0, i), ...l.slice(i + 1)] : l;
  }, [all, f, focus]);
  const chips = FILTERS.filter(([k]) => k === "all" || k === "mine" || k === "done" || all.some((a) => a.tags.includes(k) || a.category === k));
  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 130 }}>
      {header}
      <WentNudge />
      <T size={15} weight="black" style={{ marginTop: 4 }}>all activities</T>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -12 }} contentContainerStyle={{ gap: 6, paddingHorizontal: 12 }}>
        {chips.map(([k, l]) => (
          <Pressable key={k} accessibilityState={{ selected: f === k }} onPress={() => setF(k)} style={{ height: 34, paddingHorizontal: 13, borderRadius: 999, justifyContent: "center", borderWidth: 1.5, borderColor: f === k ? c.ink : c.line, backgroundColor: f === k ? c.ink : "transparent" }}>
            <T size={13} weight="bold" color={f === k ? c.bg : c.ink}>{k === "mine" && mine ? `${l} · ${mine}` : k === "done" && done ? `${l} · ${done}` : l}</T>
          </Pressable>
        ))}
      </ScrollView>
      {q.isLoading ? <Loading kind="posts" /> : shown.length ? shown.map((a) => <ActivityCard key={a.id} a={a} lit={a.id === focus && f === "all"} />) : (
        <T size={14} color={c.muted2} center style={{ paddingVertical: 30 }}>{f === "mine" ? "nothing on your list yet · add anything below" : f === "done" ? "nothing crossed off yet" : "nothing here yet"}</T>
      )}
    </ScrollView>
  );
}
