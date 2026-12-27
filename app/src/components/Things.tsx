import { openOverlay, today } from "@/components/ShareOverlay";
import { useUnlocks } from "@/hooks/unlocks";
import { Tag } from "@/components/Tag";
import { pol, polished, polishedInk, cardFill } from "@/lib/frost";
// Things to do around town, as one big catalog: "skiing", "thrifting", "stargazing", each with the places you can
// do it under it, ranked by what people actually post. Challenges ride along the top: goals you join, Strava-style.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, TextInput, View, useWindowDimensions } from "react-native";
import { Icon, type IconName } from "@/components/Icon";
import { QuestBanner } from "@/components/Quests";
import { TodayCard } from "@/components/TodayStrip";
import { Button, Faces, Field, Row, Sheet, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { friendlyError, publicUrl } from "@/lib/supabase";
import { fx, rad, useColors } from "@/lib/theme";

export const CATS: [api.ThingCat | "all" | "season", string][] = [["all", "all"], ["season", "in season"], ["outdoors", "outdoors"], ["active", "active"], ["food", "food"], ["night", "night"], ["culture", "culture"], ["chill", "chill"]];
export const catIcon = (k: api.ThingCat): IconName => (({ outdoors: "compass", active: "walk", food: "heart", night: "star", culture: "globe", chill: "smile", seasonal: "cal" }) as Record<api.ThingCat, IconName>)[k] ?? "star";
const FILL = { position: "absolute" as const, top: 0, left: 0, right: 0, bottom: 0 };
const WASH: Record<api.ThingCat, [string, string]> = { outdoors: ["#7C9A7E", "#C9DCC1"], active: ["#C98C6A", "#F1D3BC"], food: ["#C9A15A", "#F2E0B5"], night: ["#4E4A6E", "#A8A1C9"], culture: ["#8C6F9E", "#E3C9E4"], chill: ["#6F8E9A", "#C6DCE3"], seasonal: ["#7FA3C4", "#DDEAF4"] };

/** What a challenge's progress reads like: "3 of 7 days". */
export const progressLine = (ch: api.Challenge) => `${ch.kind === "amount" ? Math.round(ch.mine * 10) / 10 : ch.mine} of ${ch.goal} ${ch.unit}`;

export function ChallengeCard({ ch, w }: { ch: api.Challenge; w: number }) {
  const c = useColors();
  const pct = Math.min(1, ch.mine / ch.goal);
  return (
    <Pressable onPress={() => router.push(`/challenge/${ch.id}` as never)} style={({ pressed }) => ({ width: w, padding: 12, gap: 6, borderRadius: rad.lg, backgroundColor: ch.done_at ? c.sage : c.card, borderWidth: 1, borderColor: ch.joined ? c.ink : c.div, opacity: pressed ? 0.8 : 1 })}>
      <Row gap={6}>
        {ch.org ? <T size={11} weight="black" color={c.muted2} asis lines={1} style={{ flex: 1 }}>{ch.org.name}</T> : <T size={11} weight="black" color={c.muted2} style={{ flex: 1 }}>{ch.kind === "days" ? "daily" : ch.kind === "amount" ? "log it" : "counts itself"}</T>}
        {ch.done_at ? <Icon name="check" size={13} color={c.sageInk} stroke={3} /> : null}
      </Row>
      <T size={15.5} weight="black" asis lines={2}>{ch.title}</T>
      {ch.joined ? (
        <>
          <View style={{ height: 7, borderRadius: 4, backgroundColor: c.soft, overflow: "hidden" }}><View style={{ width: `${Math.max(4, pct * 100)}%`, height: "100%", backgroundColor: c.sageInk }} /></View>
          <T size={12} weight="bold" color={c.muted2}>{ch.done_at ? "done" : progressLine(ch)}{ch.kind === "days" && !ch.done_at ? (ch.today ? " · today ✓" : " · not yet today") : ""}</T>
        </>
      ) : <T size={12} color={c.muted2}>{ch.goal} {ch.unit}{ch.people ? ` · ${ch.people} in` : ""}{ch.friends.length ? ` · ${ch.friends[0].full_name.split(" ")[0]}${ch.friends.length > 1 ? ` +${ch.friends.length - 1}` : ""}` : ""}</T>}
      {ch.sponsor_name ? <T size={11} color={c.muted2} asis lines={1}>with {ch.sponsor_name}</T> : null}
    </Pressable>
  );
}

function ThingCard({ t, w }: { t: api.Thing; w: number }) {
  const c = useColors();
  const pic = publicUrl("media", t.photo) ?? publicUrl("media", t.place_photo);
  const meta = [t.up ? `${t.up} saved` : null, t.fresh ? `${t.fresh} ${t.fresh === 1 ? "photo" : "photos"}` : null, t.places ? `${t.places} ${t.places === 1 ? "place" : "places"}` : t.anywhere ? "anywhere" : null].filter(Boolean).join(" · ");
  return (
    <Pressable onPress={() => router.push(`/thing/${t.id}` as never)} style={({ pressed }) => ({ width: w, borderRadius: rad.lg, overflow: "hidden", backgroundColor: c.card, borderWidth: 1, borderColor: c.div, opacity: pressed ? 0.8 : 1 })}>
      <View style={{ height: w * 0.82 }}>
        <LinearGradient colors={WASH[t.category] ?? WASH.chill} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={FILL} />
        {pic ? <Image source={{ uri: pic }} style={FILL} contentFit="cover" transition={200} /> : <View style={[FILL, { alignItems: "center", justifyContent: "center" }]}><Icon name={catIcon(t.category)} size={30} color="rgba(255,253,246,0.85)" /></View>}
        <LinearGradient colors={["rgba(20,14,10,0)", "rgba(20,14,10,0.62)"]} locations={[0.45, 1]} style={FILL} />
        {t.done ? <Tag bg={"rgba(255,253,246,0.94)"} fg={c.sageInk} icon="check" style={{ position: "absolute", top: 8, right: 8 }}>did it</Tag>
          : t.saved ? <View style={{ position: "absolute", top: 8, right: 8, width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,253,246,0.94)" }}><Icon name="save" size={13} color={c.ink} solid /></View> : null}
        <View style={{ position: "absolute", left: 10, right: 10, bottom: 9 }}>
          <T size={17} weight="display" color={fx.cream} asis lines={2}>{t.name}</T>
        </View>
      </View>
      <View style={{ paddingHorizontal: 10, paddingVertical: 8, gap: 4, minHeight: 34, justifyContent: "center" }}>
        {t.friends.length ? <Row gap={6}><Faces names={t.friends.map((f) => f.full_name)} paths={t.friends.map((f) => f.avatar_path)} size={18} /><T size={12} asis lines={1} style={{ flex: 1 }}>{t.friends[0].full_name.split(" ")[0]} did it</T></Row>
          : <T size={12} color={c.muted2} asis lines={1}>{meta || t.blurb || "be the first to post it"}</T>}
      </View>
    </Pressable>
  );
}

export function ThingsCatalog() {
  const c = useColors();
  const questsOn = useUnlocks().on("campus");   // quests and challenges come with "the whole campus"
  const { width } = useWindowDimensions();
  const things = useQuery({ queryKey: ["things"], queryFn: api.thingsCatalog });
  const chs = useQuery({ queryKey: ["challenges"], queryFn: api.challenges });
  const [cat, setCat] = useState<(typeof CATS)[number][0]>("all");
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  const W = Math.min(width, 640);
  const cardW = (W - 24 - 10) / 2;
  const all = things.data ?? [];
  const list = all.filter((t) => (cat === "all" ? true : cat === "season" ? t.in_season && t.seasonal : t.category === cat)).filter((t) => !q.trim() || t.name.includes(q.trim().toLowerCase()) || (t.blurb ?? "").toLowerCase().includes(q.trim().toLowerCase()));
  const mine = (chs.data ?? []).filter((x) => x.joined && !x.done_at);
  const rest = (chs.data ?? []).filter((x) => !(x.joined && !x.done_at));
  return (
    <View style={{ paddingHorizontal: 12, paddingTop: 12, paddingBottom: 120, gap: 12 }}>
      {questsOn ? <>
      {/* a community crawl, when one's on: the big everyone-at-once challenge, above the everyday ones */}
      <QuestBanner />
      {/* challenges: the ones you're in first, then the rest to join */}
      <Row><T size={18} weight="display" style={{ flex: 1 }}>challenges</T><Pressable hitSlop={8} onPress={() => router.push("/challenges" as never)}><T size={13} weight="bold" color={c.roseInk}>all ›</T></Pressable></Row>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -12 }} contentContainerStyle={{ paddingHorizontal: 12, gap: 8 }}>
        {[...mine, ...rest].slice(0, 10).map((ch) => <ChallengeCard key={ch.id} ch={ch} w={168} />)}
      </ScrollView>
      </> : null}

      {/* the moment to post a photo: something you saved a few days ago. "did you go?" */}
      {(() => {
        const ask = all.find((t) => t.saved && !t.done && t.saved_at && Date.now() - new Date(t.saved_at).getTime() > 2 * 864e5);
        if (!ask) return null;
        const counts = (chs.data ?? []).find((x) => x.joined && !x.done_at && x.kind === "count" && (!x.thing_name || x.thing_name === ask.name));
        return (
          <Pressable onPress={() => router.push(`/thing/${ask.id}` as never)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: rad.lg, ...cardFill(c), opacity: pressed ? 0.8 : 1 })}>
            <Icon name="camera" size={18} color={c.butterInk} />
            <View style={{ flex: 1 }}>
              <T size={15} weight="black" color={c.butterInk} asis>did you do {ask.name} yet?</T>
              <T size={12.5} color={c.butterInk} asis>{counts ? `post a photo · it counts for ${counts.title}` : "post a photo and it might be the cover"}</T>
            </View>
            <Icon name="chevron" size={12} color={c.butterInk} />
          </Pressable>
        );
      })()}
      <Row><T size={18} weight="display" style={{ flex: 1 }}>things to do</T><T size={12.5} color={c.muted2}>ranked by what people post</T></Row>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, height: 42, paddingHorizontal: 14, borderRadius: rad.md, ...polished(c) }}>
        <Icon name="search" size={15} color={c.muted2} />
        <TextInput value={q} onChangeText={setQ} placeholder={`search ${all.length} things to do`} placeholderTextColor={c.muted2} style={{ flex: 1, fontSize: 15, color: c.ink, height: 42 }} accessibilityLabel="Search things to do" />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -12 }} contentContainerStyle={{ paddingHorizontal: 12, gap: 6 }}>
        {CATS.map(([k, l]) => <Pressable key={k} accessibilityState={{ selected: cat === k }} onPress={() => setCat(k)} style={{ height: 32, paddingHorizontal: 12, borderRadius: 16, justifyContent: "center", ...pol(c, cat === k ? c.ink : c.soft)}}><T size={13} weight="bold" color={cat === k ? c.bg : c.ink}>{l}</T></Pressable>)}
      </ScrollView>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {list.map((t) => <ThingCard key={t.id} t={t} w={cardW} />)}
        <Pressable onPress={() => setAdding(true)} style={{ width: cardW, height: cardW * 0.82 + 34, borderRadius: rad.lg, ...polished(c), alignItems: "center", justifyContent: "center", gap: 6, padding: 12 }}>
          <Icon name="plus" size={20} color={c.muted2} />
          <T size={14} weight="bold" color={c.muted2} center>{q.trim() ? `add "${q.trim().toLowerCase()}"` : "add something to do"}</T>
        </Pressable>
      </View>
      {adding ? <AddThing initial={q.trim()} onClose={() => setAdding(false)} /> : null}
    </View>
  );
}

function AddThing({ initial, onClose }: { initial: string; onClose: () => void }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const [name, setName] = useState(initial.toLowerCase());
  const [cat, setCat] = useState<api.ThingCat>("outdoors");
  const [blurb, setBlurb] = useState("");
  const [anywhere, setAnywhere] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <Sheet open onClose={onClose} title="add something to do" sub="an activity, not a place · places where you can do it show up under it">
      <View style={{ gap: 12 }}>
        <Field label="what is it" value={name} onChangeText={setName} maxLength={24} placeholder="skiing, thrifting, a sunrise hike" />
        <Row gap={6} style={{ flexWrap: "wrap" }}>{(CATS.slice(2) as [api.ThingCat, string][]).concat([["seasonal", "seasonal"]]).map(([k, l]) => <Pressable key={k} onPress={() => setCat(k)} style={{ height: 32, paddingHorizontal: 12, borderRadius: 16, justifyContent: "center", ...pol(c, cat === k ? c.ink : c.soft)}}><T size={13} weight="bold" color={cat === k ? c.bg : c.ink}>{l}</T></Pressable>)}</Row>
        <Field label="a line about it (optional)" value={blurb} onChangeText={setBlurb} maxLength={140} placeholder="what to bring, when it's best" />
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: anywhere }} onPress={() => setAnywhere(!anywhere)} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 40 }}>
          <View style={{ width: 22, height: 22, borderRadius: 6, ...(anywhere ? polishedInk(c) : polished(c)), alignItems: "center", justifyContent: "center" }}>{anywhere ? <Icon name="check" size={13} color={c.bg} stroke={3} /> : null}</View>
          <T size={14.5} weight="semi" style={{ flex: 1 }}>you can do it anywhere (no particular place)</T>
        </Pressable>
        <Button label="add it" loading={busy} onPress={async () => { setBusy(true); try { const id = await api.thingAdd(name, cat, blurb, anywhere); qc.invalidateQueries({ queryKey: ["things"] }); onClose(); router.push(`/thing/${id}` as never); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); } }} />
      </View>
    </Sheet>
  );
}

/** Challenges someone finished, as small badges on their profile. */
export function ChallengeBadges({ userId }: { userId: string }) {
  const c = useColors();
  const q = useQuery({ queryKey: ["challengesDone", userId], queryFn: () => api.challengesDone(userId) });
  const done = q.data ?? [];
  if (!done.length) return null;
  return (
    <View style={{ gap: 6, marginTop: 4 }}>
      <T size={13} weight="black" color={c.muted2}>challenges finished</T>
      <Row gap={6} style={{ flexWrap: "wrap" }}>
        {done.slice(0, 8).map((d) => (
          <Pressable hitSlop={8} key={d.id} onPress={() => router.push(`/challenge/${d.id}` as never)} style={{ flexDirection: "row", alignItems: "center", gap: 5, height: 28, paddingHorizontal: 10, borderRadius: 14, ...cardFill(c) }}>
            <Icon name="check" size={11} color={c.sageInk} stroke={3} /><T size={12.5} weight="bold" color={c.sageInk} asis>{d.title}</T>
          </Pressable>
        ))}
      </Row>
    </View>
  );
}

/** Home's "today" strip: a card for each challenge you're in that's waiting on today's tap. Once you've tapped, it's
 *  gone until tomorrow; challenges that count themselves from your posts never ask. At most two, so it never takes over. */
export function useChallengeToday(skip?: boolean) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const chs = useQuery({ queryKey: ["challenges"], queryFn: api.challenges, enabled: !skip, staleTime: 60_000 });
  const due = (chs.data ?? []).filter((x) => x.joined && !x.done_at && !x.today && x.kind !== "count" && (!x.ends_at || new Date(x.ends_at) > new Date())).slice(0, 2);
  return due.map((ch) => (
    <TodayCard key={`ch-${ch.id}`} tint={c.sage} thumb={<Icon name={ch.kind === "amount" ? "walk" : "check"} size={20} color={c.sageInk} />}
      kicker={ch.streak > 1 ? `${ch.streak} days in a row` : "your challenge"} title={ch.title} sub={progressLine(ch)} onPress={() => router.push(`/challenge/${ch.id}` as never)}
      under={<View style={{ height: 5, borderRadius: 3, backgroundColor: c.soft, overflow: "hidden", marginTop: 4 }}><View style={{ width: `${Math.max(4, Math.min(1, ch.mine / ch.goal) * 100)}%`, height: "100%", backgroundColor: c.sageInk }} /></View>}
      actions={ch.kind === "days"
        ? [{ label: "did it", icon: "check", main: true, onPress: async () => { try { const r = await api.challengeLog(ch.id); if (r.done) openOverlay({ kicker: "i finished", title: ch.title, context: "challenge", stats: [[`${ch.goal} ${ch.unit}`, "done"], [today(), "today"]] }); toast(r.done ? `you finished ${ch.title}` : `counted · ${r.progress} of ${ch.goal}. see you tomorrow`); qc.invalidateQueries({ queryKey: ["challenges"] }); } catch (e) { toast(friendlyError(e)); } } }]
        : [{ label: `log ${ch.unit}`, icon: "plus", main: true, onPress: () => router.push(`/challenge/${ch.id}` as never) }]} />
  ));
}
