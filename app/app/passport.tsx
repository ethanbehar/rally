import { router, useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { useState } from "react";
import { TextInput } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/components/ui";
import { friendlyError } from "@/lib/supabase";
import { fonts } from "@/lib/theme";
import { Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Board, TOWN, TOWN_FILL, TOWN_INK } from "@/components/Local";
import { Button, Empty, Loading, Row, Screen, Segmented, T } from "@/components/ui";
import * as api from "@/lib/api";
import { openCheckIn } from "@/lib/scope";
import { publicUrl } from "@/lib/supabase";
import { useColors } from "@/lib/theme";

const pic = (p?: string | null) => (p ? publicUrl("media", p) : null);
const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" }).toLowerCase();

/** Your passport: every place you've checked in to, the ones you want to go to, and the campus board. A friend's too. */
export default function PassportScreen() {
  const c = useColors();
  const { u, tab: tabIn } = useLocalSearchParams<{ u?: string; tab?: string }>();
  const [tab, setTab] = useState<"been" | "want" | "list" | "board">(tabIn === "board" ? "board" : tabIn === "want" ? "want" : tabIn === "list" ? "list" : "been");
  const q = useQuery({ queryKey: ["passport", u ?? "me"], queryFn: () => api.passport(u) });
  const pp = q.data;
  const mine = !u;
  if (q.isLoading) return <Screen title="passport"><Loading /></Screen>;
  if (!pp) return <Screen title="passport"><Empty title="can't open this passport" sub="you can see your friends' passports" /></Screen>;
  return (
    <Screen title={mine ? "your passport" : "their passport"}>
      <Row gap={10}>
        {[[pp.semester, "this semester"], [pp.total, "all time"], [pp.of ? `${Math.round((pp.total / pp.of) * 100)}%` : "0%", "of the list"]].map(([n, l]) => (
          <View key={String(l)} style={{ flex: 1, padding: 12, borderRadius: 16, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
            <T size={26} weight="display">{String(n)}</T>
            <T size={12} color={c.muted2}>{String(l)}</T>
          </View>
        ))}
      </Row>
      {mine ? <Segmented look="tabs" options={[["been", `been · ${pp.been.length}`], ["want", `to go · ${pp.want.length}`], ["list", "bucket list"], ["board", "board"]]} value={tab} onChange={setTab} /> : null}
      {tab === "list" && mine ? <BucketList /> : tab === "board" && mine ? <Board full /> : tab === "want" && mine ? (
        pp.want.length ? pp.want.map((w) => (
          <Pressable key={w.id} onPress={() => openCheckIn()} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 10, borderRadius: 16, backgroundColor: pressed ? c.warm : c.card, borderWidth: 1, borderColor: c.div })}>
            <View style={{ width: 54, height: 54, borderRadius: 12, overflow: "hidden", backgroundColor: TOWN_FILL }}>{pic(w.image_path) ? <Image source={{ uri: pic(w.image_path)! }} style={{ flex: 1 }} contentFit="cover" /> : null}</View>
            <View style={{ flex: 1 }}><T size={15.5} weight="bold" asis lines={1}>{w.name}</T><T size={12.5} color={c.muted2} asis lines={1}>{[w.kind, w.area].filter(Boolean).join(" · ")}</T></View>
            <T size={12.5} weight="bold" color={TOWN_INK}>went? check in</T>
          </Pressable>
        )) : <Empty title="nothing saved yet" sub="tap the bookmark on any place to save it here" />
      ) : pp.been.length ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {pp.been.map((b, k) => (
            <View key={b.id} style={{ width: "48%", flexGrow: 1, borderRadius: 18, overflow: "hidden", backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
              <View style={{ height: 120, backgroundColor: TOWN_FILL }}>
                {pic(b.photo ?? b.place_image) ? <Image source={{ uri: pic(b.photo ?? b.place_image)! }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" /> : null}
                <View style={{ position: "absolute", right: 8, top: 8, width: 54, height: 54, borderRadius: 27, borderWidth: 2, borderColor: TOWN, backgroundColor: "rgba(255,253,246,0.9)", alignItems: "center", justifyContent: "center", transform: [{ rotate: `${(k % 3) * 7 - 7}deg` }] }}>
                  <T size={10.5} weight="black" color={TOWN_INK}>{day(b.first_at)}</T>
                  {b.visits > 1 ? <T size={10} weight="bold" color={TOWN_INK}>×{b.visits}</T> : b.verified ? <Icon name="check" size={11} color={TOWN_INK} stroke={2.6} /> : null}
                </View>
              </View>
              <View style={{ padding: 10, gap: 2 }}>
                <T size={15} weight="display" asis lines={2}>{b.name}</T>
                {b.activity ? <T size={12.5} color={TOWN_INK} asis lines={1}>{b.activity}</T> : null}
                {b.caption ? <T size={12.5} color={c.muted2} asis lines={2}>{b.caption}</T> : null}
              </View>
            </View>
          ))}
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          <Empty title={mine ? "no stamps yet" : "no stamps yet"} sub={mine ? "check in when you go somewhere. it's saved here with what you did and your photo" : "they haven't checked in anywhere yet"} />
          {mine ? <Button label="check in somewhere" onPress={() => openCheckIn()} /> : null}
        </View>
      )}
      {mine && tab !== "board" ? <T size={13} weight="bold" color={c.muted2} center onPress={() => router.push("/campus?seg=places")}>browse places</T> : null}
    </Screen>
  );
}

/** Things you want to do while you're here, and the ones you've done. Add your own, or take an idea from a place. */
function BucketList() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ["bucket"], queryFn: api.bucket });
  const ideas = useQuery({ queryKey: ["bucketIdeas"], queryFn: api.bucketIdeas });
  const [text, setText] = useState("");
  const refresh = () => { qc.invalidateQueries({ queryKey: ["bucket"] }); qc.invalidateQueries({ queryKey: ["bucketIdeas"] }); };
  const add = async (label: string, place?: string | null) => { if (label.trim().length < 2) return; try { await api.addBucket(label, place); setText(""); refresh(); } catch (e) { toast(friendlyError(e)); } };
  const todo = (list.data ?? []).filter((b) => !b.done_at), done = (list.data ?? []).filter((b) => b.done_at);
  const row = (b: api.BucketItem) => (
    <View key={b.id} style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 50, paddingHorizontal: 12, borderRadius: 14, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: !!b.done_at }} accessibilityLabel={b.label} onPress={async () => { try { await api.tickBucket(b.id, !b.done_at); refresh(); if (!b.done_at) toast("ticked off · nice"); } catch (e) { toast(friendlyError(e)); } }}
        style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: b.done_at ? TOWN : c.line, backgroundColor: b.done_at ? TOWN : "transparent", alignItems: "center", justifyContent: "center" }}>
        {b.done_at ? <Icon name="check" size={13} color="#fffdf6" stroke={3} /> : null}
      </Pressable>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T size={15} weight="bold" asis lines={2} style={b.done_at ? { textDecorationLine: "line-through", opacity: 0.6 } : undefined}>{b.label}</T>
        {b.done_at ? <T size={12} color={c.muted2}>done {day(b.done_at)}</T> : null}
      </View>
      <Pressable accessibilityLabel="Remove" hitSlop={8} onPress={async () => { try { await api.dropBucket(b.id); refresh(); } catch (e) { toast(friendlyError(e)); } }}><Icon name="close" size={12} color={c.muted} stroke={2.6} /></Pressable>
    </View>
  );
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 50, paddingLeft: 14, paddingRight: 6, borderRadius: 14, backgroundColor: c.card, borderWidth: 1.5, borderStyle: "dashed", borderColor: c.line }}>
        <Icon name="plus" size={16} color={c.muted2} />
        <TextInput accessibilityLabel="Add to your bucket list" value={text} onChangeText={(v) => setText(v.slice(0, 60))} onSubmitEditing={() => add(text)} placeholder="add your own · e.g. go skydiving" placeholderTextColor={c.ph} returnKeyType="done"
          style={{ flex: 1, minHeight: 44, fontSize: 16, fontFamily: fonts.bodySemi, color: c.ink }} />
        {text.trim().length > 1 ? <Pressable onPress={() => add(text)} style={{ height: 36, paddingHorizontal: 14, borderRadius: 10, backgroundColor: c.ink, justifyContent: "center" }}><T size={13} weight="bold" color={c.bg}>add</T></Pressable> : null}
      </View>
      {todo.map(row)}
      {!todo.length && !done.length ? <T size={13.5} color={c.muted2} style={{ paddingHorizontal: 4 }}>nothing on it yet · add your own or grab an idea below</T> : null}
      {ideas.data?.length ? (
        <View style={{ gap: 8, marginTop: 6 }}>
          <T size={15} weight="display">ideas from around here</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {ideas.data.map((i) => (
              <Pressable key={i.label} onPress={() => add(i.label, i.place_id)} style={{ flexDirection: "row", alignItems: "center", gap: 6, height: 34, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: c.line, backgroundColor: c.card }}>
                <T size={13} weight="bold" asis>{i.label}</T><T size={12} weight="bold" color={TOWN_INK}>+</T>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}
      {done.length ? (
        <View style={{ gap: 8, marginTop: 6 }}>
          <T size={15} weight="display">done · {done.length}</T>
          {done.map(row)}
        </View>
      ) : null}
    </View>
  );
}
