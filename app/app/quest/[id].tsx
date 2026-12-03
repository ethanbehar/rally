// One quest: the stops (rate each one), the ranking everyone's scores add up to, and who's furthest along.
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WentHost, coverOf, useAskPhoto } from "@/components/Activities";
import { TOWN_FILL } from "@/components/Local";
import { daysLeft } from "@/components/Quests";
import { Icon } from "@/components/Icon";
import { Avatar, Button, Empty, Loading, Row, Segmented, Sheet, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { friendlyError, publicUrl } from "@/lib/supabase";
import { fonts, useColors } from "@/lib/theme";

export default function QuestScreen() {
  return <WentHost><Quest /></WentHost>;
}

function Quest() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const qc = useQueryClient();
  const ask = useAskPhoto();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery({ queryKey: ["quest", id], queryFn: () => api.questDetail(id) });
  const [tab, setTab] = useState<"stops" | "ranking" | "board">("stops");
  const [rate, setRate] = useState<api.QuestStop | null>(null);
  const [score, setScore] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const refresh = () => ["quest", "quests", "myList", "passport", "localPlaces", "activities", "passportBoard"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
  if (q.isLoading) return <View style={{ flex: 1, backgroundColor: c.bg }}><Loading /></View>;
  const d = q.data;
  if (!d) return <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 40 }}><Empty title="this quest isn't here" sub="it may have ended" /></View>;
  const rating = d.quest.verb === "rate";
  const left = daysLeft(d.quest.ends_at);
  const over = left === 0 && d.quest.ends_at != null && new Date(d.quest.ends_at).getTime() < Date.now();
  const total = d.stops.length;
  const open = (s: api.QuestStop) => { setRate(s); setScore(s.my_score); setNote(""); };
  const save = async () => {
    if (!rate) return;
    if (rating && !score) { toast("pick a score"); return; }
    setBusy(true);
    try {
      const visit = await api.questMark(d.quest.id, rate.id, rating ? score : null, note);
      const s = rate; setRate(null); refresh();
      const now = d.me + (s.done ? 0 : 1);
      if (visit && !s.cover) ask({ visit, place: s.name, hasCover: false });
      else toast(now >= total ? `that's every stop · quest done` : `${now} of ${total}`);
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  const cover = publicUrl("media", d.quest.cover_path);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 60 + insets.bottom }}>
        <View style={{ height: 230 + insets.top, backgroundColor: c.rose }}>
          {cover ? <Image source={{ uri: cover }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" /> : null}
          <LinearGradient colors={["rgba(30,20,15,0.45)", "rgba(30,20,15,0.05)", "rgba(30,20,15,0.6)"]} locations={[0, 0.45, 1]} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
          <Pressable accessibilityLabel="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/campus"))} style={{ position: "absolute", left: 14, top: insets.top + 10, width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(255,253,246,0.9)", alignItems: "center", justifyContent: "center" }}><Icon name="back" size={17} color="#4E4440" /></Pressable>
          <View style={{ position: "absolute", left: 18, right: 18, bottom: 18, gap: 4 }}>
            <Row gap={6}>
              <View style={{ paddingHorizontal: 8, height: 22, borderRadius: 7, backgroundColor: "#fffdf6", justifyContent: "center" }}><T size={11} weight="black" color={c.roseInk}>quest</T></View>
              <T size={12.5} weight="bold" color="rgba(255,253,246,0.92)">{[`${d.people} in`, over ? "over" : left != null ? `${left} ${left === 1 ? "day" : "days"} left` : null].filter(Boolean).join(" · ")}</T>
            </Row>
            <T size={30} weight="display" color="#fffdf6" asis>{d.quest.title}</T>
          </View>
        </View>
        <View style={{ padding: 16, gap: 14 }}>
          {d.quest.blurb ? <T size={14.5} asis>{d.quest.blurb}</T> : null}
          <View style={{ gap: 6 }}>
            <Row><T size={14} weight="black" style={{ flex: 1 }}>{d.me} of {total} stops</T>{d.me >= total && total ? <T size={13} weight="black" color={c.roseInk}>done</T> : null}</Row>
            <View style={{ flexDirection: "row", gap: 4 }}>{d.stops.map((s) => <View key={s.id} style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: s.done ? c.rose : c.soft }} />)}</View>
          </View>
          {!d.joined && !over ? <Button label="join the quest" onPress={async () => { try { await api.joinQuest(d.quest.id, true); refresh(); toast("you're in · get to your first stop"); } catch (e) { toast(friendlyError(e)); } }} /> : null}
          <Segmented look="tabs" options={[["stops", "stops"], ["ranking", rating ? "ranking" : "most visited"], ["board", "who's ahead"]]} value={tab} onChange={setTab} />

          {tab === "stops" ? d.stops.map((s, i) => (
            <View key={s.id} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 9, borderRadius: 16, backgroundColor: c.card, borderWidth: 1, borderColor: s.done ? c.pink : c.div }}>
              <View style={{ width: 58, height: 58, borderRadius: 12, overflow: "hidden", backgroundColor: TOWN_FILL }}>
                {coverOf(s) ? <Image source={{ uri: coverOf(s)! }} style={{ flex: 1 }} contentFit="cover" /> : null}
                <View style={{ position: "absolute", left: 4, top: 4, width: 20, height: 20, borderRadius: 10, backgroundColor: "rgba(255,253,246,0.92)", alignItems: "center", justifyContent: "center" }}><T size={11} weight="black" color="#4E4440">{i + 1}</T></View>
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <T size={15.5} weight="black" asis lines={1}>{s.name}</T>
                <T size={12.5} color={c.muted2} asis lines={1}>{[s.area, rating && s.avg != null ? `${s.avg} avg from ${s.n}` : s.n ? `${s.n} been` : null].filter(Boolean).join(" · ")}</T>
                {s.friends.length ? <T size={12} color={c.roseInk} asis lines={1}>{s.friends[0].name}{s.friends[0].score ? ` gave it ${s.friends[0].score}` : " went"}{s.friends.length > 1 ? ` · +${s.friends.length - 1}` : ""}</T> : null}
              </View>
              {s.done ? (
                <Pressable accessibilityLabel={rating ? `You gave ${s.name} ${s.my_score}. Change it` : `${s.name}, done`} disabled={!rating || over} onPress={() => open(s)} style={{ minWidth: 46, height: 46, borderRadius: 23, backgroundColor: c.rose, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 }}>
                  {rating ? <T size={18} weight="display" color="#fffdf6">{s.my_score}</T> : <Icon name="check" size={18} color="#fffdf6" stroke={3} />}
                </Pressable>
              ) : over ? null : (
                <Pressable onPress={() => open(s)} style={({ pressed }) => ({ height: 38, paddingHorizontal: 13, borderRadius: 11, justifyContent: "center", backgroundColor: pressed ? "#3a302c" : c.ink })}>
                  <T size={13.5} weight="bold" color={c.bg}>{rating ? "rate it" : "got there"}</T>
                </Pressable>
              )}
            </View>
          )) : tab === "ranking" ? (
            d.ranking.length ? d.ranking.map((r, i) => (
              <View key={r.id} style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52, paddingHorizontal: 12, borderRadius: 14, backgroundColor: i === 0 ? c.pink : c.card, borderWidth: 1, borderColor: c.div }}>
                <T size={18} weight="display" color={i === 0 ? c.pinkInk : c.muted2} style={{ width: 24 }}>{i + 1}</T>
                <T size={15.5} weight="bold" asis lines={1} style={{ flex: 1 }}>{r.name}</T>
                {rating ? <T size={18} weight="display">{r.avg}</T> : null}
                <T size={12} color={c.muted2} style={{ width: 54, textAlign: "right" }}>{r.n} {rating ? (r.n === 1 ? "score" : "scores") : "been"}</T>
              </View>
            )) : <Empty title="no scores yet" sub="rate the first stop and you start the ranking" />
          ) : (
            d.board.length ? d.board.map((b, i) => (
              <Pressable key={b.id} onPress={() => router.push(`/u/${b.id}`)} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 50, paddingHorizontal: 12, borderRadius: 14, backgroundColor: b.me ? c.warm : c.card, borderWidth: 1, borderColor: c.div }}>
                <T size={15} weight="display" color={c.muted2} style={{ width: 22 }}>{i + 1}</T>
                <Avatar name={b.full_name} path={b.avatar_path} size={32} />
                <View style={{ flex: 1 }}><T size={15} weight="bold" asis lines={1}>{b.me ? "you" : b.full_name}</T>{b.friend ? <T size={11.5} color={c.roseInk}>friend</T> : null}</View>
                <T size={15} weight="black">{b.n}/{total}</T>
              </Pressable>
            )) : <Empty title="nobody's started" sub="be first on the board" />
          )}
        </View>
      </ScrollView>

      <Sheet open={!!rate} onClose={() => setRate(null)} title={rate?.name} sub={rating ? "out of 10, how good was it?" : "made it there?"}>
        {rating ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7, justifyContent: "center" }}>
            {Array.from({ length: 10 }, (_, k) => k + 1).map((n) => (
              <Pressable key={n} accessibilityState={{ selected: score === n }} onPress={() => setScore(n)} style={{ width: 52, height: 52, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: score === n ? c.ink : c.soft }}>
                <T size={19} weight="display" color={score === n ? c.bg : c.ink}>{n}</T>
              </Pressable>
            ))}
          </View>
        ) : null}
        <TextInput value={note} onChangeText={setNote} maxLength={140} placeholder={rating ? "one line about it · optional" : "a note · optional"} placeholderTextColor={c.ph}
          style={{ minHeight: 48, borderRadius: 12, paddingHorizontal: 12, backgroundColor: c.soft, fontSize: 16, color: c.ink, fontFamily: fonts.body }} />
        <Button label={rating ? (score ? `give it ${score}` : "pick a score") : "got there"} loading={busy} disabled={rating && !score} onPress={save} />
        <T size={12} color={c.muted2} center>it's crossed off your list and stamped on your passport</T>
      </Sheet>
    </View>
  );
}
