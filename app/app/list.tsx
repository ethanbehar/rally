import { pol } from "@/lib/frost";
// Your list: everything you want to do here that has no date. Events with a date go on your calendar; this is the
// rest. Cross things off as you do them (they get stamped on your passport). It keeps itself fresh: crossed-off
// things drop away after two weeks, and anything that's sat for two months asks if you still want it.
import { GLASS, PhotoHero } from "@/components/PhotoHero";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { TOWN, TOWN_FILL, TOWN_INK } from "@/components/Local";
import { WentHost, coverOf, useAskPhoto } from "@/components/Activities";
import { Check } from "@/components/Bucket";
import { Icon } from "@/components/Icon";
import { Loading, Row, Screen, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { fonts, useColors, rad, fx } from "@/lib/theme";

export default function ListScreen() {
  return <WentHost><List /></WentHost>;
}

function List() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const ask = useAskPhoto();
  const q = useQuery({ queryKey: ["myList"], queryFn: api.myList });
  const ideas = useQuery({ queryKey: ["bucketIdeas"], queryFn: api.bucketIdeas });
  const [text, setText] = useState("");
  const [matches, setMatches] = useState<api.ListMatch[]>([]);
  const [suggested, setSuggested] = useState<Record<string, boolean>>({});
  // as you type, things already on Rally that match, so your item can be the real place instead of just words
  useEffect(() => {
    const t = text.trim(); if (t.length < 3) { setMatches([]); return; }
    const h = setTimeout(() => { api.listMatch(t).then(setMatches).catch(() => setMatches([])); }, 250);
    return () => clearTimeout(h);
  }, [text]);
  const refresh = () => ["myList", "bucket", "bucketIdeas", "activities", "localPlaces", "passport", "passportBoard", "wentNudges"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
  const patch = (id: string, f: (x: api.ListItem) => api.ListItem | null) => qc.setQueryData(["myList"], (old: api.ListItem[] | undefined) => (old ?? []).map((x) => (x.id === id ? f(x) : x)).filter(Boolean) as api.ListItem[]);
  const cross = async (it: api.ListItem) => {
    const on = !it.done_at;
    patch(it.id, (x) => ({ ...x, done_at: on ? new Date().toISOString() : null }));
    try {
      const visit = await api.listCross(it.id, on);
      refresh();
      if (on && visit && it.place && !it.cover) ask({ visit, place: it.place, hasCover: false });
      else if (on) toast(it.place ? `crossed off · ${it.place} is on your passport` : "crossed off");
    } catch (e) { toast(friendlyError(e)); refresh(); }
  };
  const drop = async (it: api.ListItem) => { patch(it.id, () => null); try { await api.dropBucket(it.id); refresh(); } catch (e) { toast(friendlyError(e)); refresh(); } };
  const keep = async (it: api.ListItem) => { patch(it.id, (x) => ({ ...x, stale: false })); try { await api.listKeep(it.id); } catch (e) { toast(friendlyError(e)); refresh(); } };
  const addMatch = async (m: api.ListMatch) => {
    try { if (m.kind === "activity" && m.id) await api.saveActivity(m.id, true); else await api.likePlace(m.place_id, true); setText(""); setMatches([]); refresh(); toast("added to your list"); }
    catch (e) { toast(friendlyError(e)); }
  };
  const addOwn = async () => {
    const l = text.trim(); if (l.length < 2) return;
    try { await api.addBucket(l); setText(""); setMatches([]); refresh(); } catch (e) { toast(friendlyError(e)); }
  };
  const all = q.data ?? [];
  const todo = all.filter((x) => !x.done_at), done = all.filter((x) => x.done_at), stale = todo.filter((x) => x.stale);

  const row = (it: api.ListItem) => {
    const own = it.kind === "own";
    const pic = coverOf(it);
    const crossed = !!it.done_at;
    return (
      // Sprints' look: quiet white cards with a hairline and soft shadow, a square gold check; your own ideas in its pale yellow
      <View key={it.id} style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 58, padding: 8, paddingLeft: 12, borderRadius: 8,
        backgroundColor: own ? "#EEE3C6" : c.card, borderWidth: own ? 0 : 1, borderColor: c.div, shadowColor: "#0f0f0f", shadowOpacity: own ? 0 : 0.06, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, opacity: crossed ? 0.6 : 1 }}>
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: crossed }} accessibilityLabel={crossed ? `Put ${it.label} back on your list` : `Cross off ${it.label}`} hitSlop={10} onPress={() => cross(it)}>
          <Check on={crossed} size={20} />
        </Pressable>
        <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
          <T size={15} weight="semi" asis lines={2} color={own ? fx.ink : undefined} style={crossed ? { textDecorationLine: "line-through" } : undefined}>{it.label}</T>
          {own ? (
            <Row gap={8}>
              <T size={12} weight="bold" color="#6b5428">your idea</T>
              {!crossed && !suggested[it.id] ? <T size={12} weight="bold" color={c.muted2} onPress={async () => { try { await api.suggestIdea(it.label); setSuggested((s) => ({ ...s, [it.id]: true })); toast("sent · if others would like it too, we'll add it for everyone"); } catch (e) { if ((e as { code?: string })?.code === "23505") { setSuggested((s) => ({ ...s, [it.id]: true })); toast("already sent"); } else toast(friendlyError(e)); } }}>suggest it to everyone</T> : null}
              {suggested[it.id] ? <T size={12} color={c.muted2}>suggested</T> : null}
            </Row>
          ) : (
            <T size={12.5} color={c.muted2} asis lines={1}>{[it.kind === "place" ? it.area : null, it.friends ? `${it.friends} ${it.friends === 1 ? "friend has" : "friends have"} been` : null].filter(Boolean).join(" · ")}</T>
          )}
        </View>
        {pic ? <View style={{ width: 44, height: 44, borderRadius: 6, overflow: "hidden", backgroundColor: TOWN_FILL }}><Image source={{ uri: pic }} style={{ flex: 1 }} contentFit="cover" /></View> : null}
        {!crossed ? <Pressable accessibilityLabel={`Take ${it.label} off your list`} hitSlop={8} onPress={() => drop(it)} style={{ padding: 4 }}><Icon name="close" size={12} color={c.muted} stroke={2.6} /></Pressable> : null}
      </View>
    );
  };

  return (
    <Screen hero={<PhotoHero photo="ev/hike.jpg" title="your list" sub="things to do around here · cross them off" right={<Pressable accessibilityLabel="Your passport" onPress={() => router.push("/passport")} hitSlop={8} style={{ height: 34, paddingHorizontal: 12, borderRadius: 17, backgroundColor: GLASS, justifyContent: "center" }}><T size={13} weight="bold" color={c.ink}>passport</T></Pressable>} />}>
      <View style={{ gap: 6 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52, paddingLeft: 14, paddingRight: 6, borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1.5, borderColor: text ? c.ink : c.line }}>
          <Icon name="plus" size={16} color={c.muted2} />
          <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="Add to your list" value={text} onChangeText={(v) => setText(v.slice(0, 60))} onSubmitEditing={() => (matches[0] && matches[0].label.toLowerCase() === text.trim().toLowerCase() ? addMatch(matches[0]) : addOwn())} placeholder="add something · a place, or your own idea" placeholderTextColor={c.ph} returnKeyType="done"
            style={{ flex: 1, minHeight: 46, fontSize: 16, fontFamily: fonts.bodySemi, color: c.ink }} />
        </View>
        {matches.length ? (
          <View style={{ borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, overflow: "hidden" }}>
            <T size={11.5} weight="black" color={c.muted2} style={{ paddingHorizontal: 12, paddingTop: 9 }}>on rally already</T>
            {matches.map((m) => (
              <Pressable key={m.kind + (m.id ?? m.place_id)} onPress={() => addMatch(m)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, padding: 10, backgroundColor: pressed ? c.press : "transparent" })}>
                <View style={{ width: 38, height: 38, borderRadius: rad.sm, overflow: "hidden", backgroundColor: TOWN_FILL }}>{m.image_path ? <Image source={{ uri: coverOf({ image_path: m.image_path })! }} style={{ flex: 1 }} contentFit="cover" /> : null}</View>
                <View style={{ flex: 1 }}><T size={14.5} weight="bold" asis lines={1}>{m.label}</T><T size={12} color={c.muted2}>{m.kind === "activity" ? "a thing to do" : "a place"}</T></View>
                <T size={13} weight="black" color={TOWN_INK}>add</T>
              </Pressable>
            ))}
            {text.trim().length >= 2 ? (
              <Pressable onPress={addOwn} style={({ pressed }) => ({ padding: 12, borderTopWidth: 1, borderTopColor: c.div, backgroundColor: pressed ? c.press : "transparent" })}>
                <T size={13.5} weight="bold" color={c.muted2} asis>add "{text.trim()}" as your own idea</T>
              </Pressable>
            ) : null}
          </View>
        ) : text.trim().length >= 2 ? (
          <Pressable onPress={addOwn} style={{ alignSelf: "flex-start", height: 34, paddingHorizontal: 13, borderRadius: rad.sm, ...pol(c, c.ink), justifyContent: "center" }}><T size={13} weight="bold" color={c.bg}>add as your own idea</T></Pressable>
        ) : null}
      </View>

      {stale.slice(0, 2).map((it) => (
        <View key={"s" + it.id} style={{ padding: 12, borderRadius: rad.lg, backgroundColor: c.warm, gap: 8 }}>
          <T size={14.5} weight="bold" asis>still want to {it.kind === "own" ? `"${it.label}"` : it.kind === "place" ? `go to ${it.label}` : it.label}?</T>
          <T size={12.5} color={c.muted2}>it's been on your list a couple of months.</T>
          <Row gap={8}>
            <Pressable onPress={() => keep(it)} style={{ flex: 1, height: 38, borderRadius: rad.md, ...pol(c, c.ink), alignItems: "center", justifyContent: "center" }}><T size={13.5} weight="bold" color={c.bg}>yes, keep it</T></Pressable>
            <Pressable onPress={() => cross(it)} style={{ flex: 1, height: 38, borderRadius: rad.md, borderWidth: 1.5, borderColor: c.line, alignItems: "center", justifyContent: "center" }}><T size={13.5} weight="bold">did it</T></Pressable>
            <Pressable onPress={() => drop(it)} style={{ flex: 1, height: 38, borderRadius: rad.md, borderWidth: 1.5, borderColor: c.line, alignItems: "center", justifyContent: "center" }}><T size={13.5} weight="bold">remove</T></Pressable>
          </Row>
        </View>
      ))}

      {q.isLoading ? <Loading kind="posts" /> : (
        <>
          {todo.map(row)}
          {!todo.length ? <T size={14} color={c.muted2} center style={{ paddingVertical: 14 }}>nothing on your list. add a place, something to do, or your own idea.</T> : null}
          {done.length ? (
            <>
              <T size={13} weight="black" color={c.muted2} style={{ marginTop: 6 }}>crossed off lately · {done.length}</T>
              {done.map(row)}
            </>
          ) : null}
          <Pressable onPress={() => router.push("/passport")}><T size={13} weight="bold" color={TOWN_INK}>everything you've done is on your passport ›</T></Pressable>
        </>
      )}

      {ideas.data?.length ? (
        <View style={{ gap: 8, marginTop: 8 }}>
          <T size={17} weight="display">ideas from around here</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {ideas.data.map((i) => (
              <Pressable key={i.label} onPress={async () => { try { await api.addBucket(i.label, i.place_id); refresh(); toast("added to your list"); } catch (e) { toast(friendlyError(e)); } }} style={{ flexDirection: "row", alignItems: "center", gap: 6, height: 34, paddingHorizontal: 12, borderRadius: rad.sm, borderWidth: 1, borderColor: c.line, backgroundColor: c.card }}>
                <T size={13} weight="bold" asis>{i.label}</T><T size={12} weight="bold" color={TOWN_INK}>+</T>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}
    </Screen>
  );
}
