import { openFriends } from "@/lib/friendsPop";
// Two cards that sit at the top of home when they have something to say: the welcome for someone's first days
// (who's already here, one thing to do), and the drawing week while it's open.
import { useUnlocks } from "@/hooks/unlocks";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { cardFill, pol, clip } from "@/lib/frost";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Animated, Platform, Pressable, ScrollView, View } from "react-native";
import { Icon, type IconName } from "@/components/Icon";
import { POSES } from "@/lib/duck";
import { Image } from "expo-image";
import { Avatar, GOOSE_SCENES, Row, T, useToast } from "@/components/ui";
import { GooseRide } from "@/components/GooseRide";
import { PlanCard, usePlans, justAnswered } from "@/components/Plans";
import { TodayCard } from "@/components/TodayStrip";
import { AskCard, useAsksWaiting } from "@/components/Asks";
import { EggHuntCard, useHunt } from "@/components/EggHunt";
import { useFriends, useMe, useMyOrgs, useSuggestions } from "@/hooks/data";
import * as api from "@/lib/api";
import { friendlyError, publicUrl } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";

const DAY = 86_400_000;
const until = (iso: string) => { const d = new Date(iso).getTime() - Date.now(); return d < 0 ? "closed" : d < 3_600_000 ? "closes within the hour" : d < DAY ? `closes in ${Math.round(d / 3_600_000)} hours` : `closes ${new Date(iso).toLocaleDateString("en-US", { weekday: "long" }).toLowerCase()}`; };

export function useHomeLook() { return useQuery({ queryKey: ["homeLook"], queryFn: api.homeLook, staleTime: 5 * 60_000 }); }

/** The drawing week, while you can still draw: the prompt, when it closes, and the way in. */
export function DrawWeekCard({ strip, style }: { style?: any; strip?: boolean } = {}) {
  const c = useColors();
  const look = useHomeLook();
  const w = look.data?.week;
  if (!w || (!w.open && !w.showing)) return null;
  const done = !!w.mine;
  if (!w.open && !w.n) return null;
  const go = () => router.push(`/draw?week=${w.id}` as never);
  return (
    <TodayCard style={[strip ? null : { marginHorizontal: 14, marginBottom: 10 }, style]} label={w.prompt} onPress={go} tint={c.butter} thumb={<Icon name="edit" size={20} color={c.butterInk} />}
      kicker="drawing week" title={w.prompt}
      sub={w.open ? (done ? (w.mine === "pending" ? "yours is in · waiting for a quick look" : "yours is in · see everyone's") : `${until(w.closes_at)} · everyone's go on the banner`) : `${w.n} drawing${w.n === 1 ? "" : "s"} · pick your favorites`}
      actions={w.open && !done ? [{ label: "draw", icon: "edit", main: true, onPress: go }] : undefined} />
  );
}

/** Someone's first few days, as a trail of five stamps: friends, an org, an event, the wall, the quest. A stamp fills
 *  in rose when it happens on its own, and the duck sits on the one you're looking at (the next thing to do, unless you
 *  tap another). Under the trail, that one step and the way to do it; people you may know sit under "add 3 friends".
 *  When every stamp is in it says so and can be closed; it goes after 8 days anyway. */
export function WelcomeCard({ strip, onClose }: { strip?: boolean; onClose?: () => void } = {}) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const me = useMe();
  const sugg = useSuggestions();
  const look = useHomeLook();
  const friends = useFriends();
  const orgs = useMyOrgs();
  const saved = useQuery({ queryKey: ["savedCount"], queryFn: api.savedCount, staleTime: 60_000 });
  const fwq = useQuery({ queryKey: ["firstWeekQuest"], queryFn: api.firstWeekQuest, staleTime: 10 * 60_000 });
  const [off, setOff] = useState<boolean | null>(null);
  const [asked, setAsked] = useState<Record<string, boolean>>({});
  const [pick, setPick] = useState<string | null>(null);
  useEffect(() => { AsyncStorage.getItem("rally.welcomeOff").then((v) => setOff(v === "1")).catch(() => setOff(false)); }, []);
  const made = (me.data as any)?.created_at as string | undefined;
  if (off !== false || !me.data || !made || Date.now() - new Date(made).getTime() > 8 * DAY) return null;
  const people = ((sugg.data ?? []) as any[]).slice(0, 8);
  const close = () => { setOff(true); AsyncStorage.setItem("rally.welcomeOff", "1").catch(() => {}); onClose?.(); };
  const add = async (id: string) => { setAsked((a) => ({ ...a, [id]: true })); try { await api.requestFriend(id); qc.invalidateQueries({ queryKey: ["friends"] }); } catch (e) { setAsked((a) => ({ ...a, [id]: false })); toast(friendlyError(e)); } };
  const first = (me.data.full_name ?? "").split(" ")[0];
  const nFriends = (friends.data ?? []).length, nAsked = Object.values(asked).filter(Boolean).length;
  const q = fwq.data;
  const steps: { key: string; short: string; icon: IconName; label: string; sub: string; done: boolean; go: () => void }[] = [
    { key: "friends", short: "friends", icon: "addfriend", label: "add 3 friends", sub: nFriends >= 3 ? "you've got your people" : `${nFriends} so far${nAsked ? ` · ${nAsked} asked` : ""} · it's who you'll see things with`, done: nFriends >= 3, go: () => openFriends() },
    { key: "org", short: "an org", icon: "flag", label: "join an org", sub: "clubs post their stuff straight to your feed", done: (orgs.data ?? []).length > 0, go: () => router.navigate("/campus?seg=orgs" as never) },
    { key: "save", short: "an event", icon: "save", label: "save an event", sub: "we'll remind you before it starts", done: (saved.data ?? 0) > 0, go: () => router.navigate("/campus?seg=events" as never) },
    ...(look.data ? [{ key: "wall", short: "the wall", icon: "edit" as IconName, label: "leave your mark on the wall", sub: "a little drawing everyone sees", done: !!look.data.wall, go: () => router.push("/wall" as never) }] : []),
    ...(q ? [{ key: "quest", short: "quest", icon: "map" as IconName, label: `finish ${q.title}`, sub: q.stops ? `${Math.min(q.mine, q.stops)} of ${q.stops} stops` : "a walk around campus", done: !!q.stops && q.mine >= q.stops, go: () => router.push(`/quest/${q.id}` as never) }] : []),
  ];
  const done = steps.filter((x) => x.done).length, all = done === steps.length;
  const focus = steps.find((x) => x.key === pick) ?? steps.find((x) => !x.done) ?? steps[steps.length - 1];
  const S = 36;
  return (
    <View style={{ ...(strip ? null : { marginHorizontal: 14, marginBottom: 10 }), padding: 14, gap: 12, borderRadius: rad.lg, ...cardFill(c), borderWidth: 1 }}>
      <Row gap={8}>
        <View style={{ flex: 1 }}>
          <T size={16.5} weight="display" asis>{all ? `you're all set${first ? `, ${first}` : ""}` : first ? `you're in, ${first}` : "you're in"}</T>
          <T size={12.5} color={c.muted2}>{all ? "every stamp's in. rally's yours now" : `${done} of ${steps.length} stamps · your first week`}</T>
        </View>
        <Pressable accessibilityLabel="Close" hitSlop={10} onPress={close}><Icon name="close" size={13} color={c.muted2} /></Pressable>
      </Row>
      {/* the trail: stamps joined by a dotted path, the duck perched on the one you're looking at */}
      <View style={{ paddingTop: 20 }}>
        <View pointerEvents="none" style={{ position: "absolute", left: S / 2, right: S / 2, top: 20 + S / 2 - 1, flexDirection: "row", justifyContent: "space-between" }}>
          {Array.from({ length: 26 }, (_, i) => <View key={i} style={{ width: 3, height: 3, borderRadius: 1.5, backgroundColor: c.line }} />)}
        </View>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          {steps.map((x) => {
            const on = x.key === focus.key;
            return (
              <Pressable key={x.key} accessibilityRole="button" accessibilityLabel={`${x.label}${x.done ? ", done" : ""}`} accessibilityState={{ selected: on, checked: x.done }} onPress={() => setPick(x.key)} hitSlop={6} style={{ alignItems: "center", gap: 5, width: S + 18, marginHorizontal: -9 }}>
                {on ? <DuckPop key={x.key} party={all} /> : null}
                <View style={{ width: S, height: S, borderRadius: S / 2, alignItems: "center", justifyContent: "center",
                  backgroundColor: x.done ? c.rose : c.card, borderWidth: x.done ? 0 : 1.8, borderColor: on ? c.ink : c.line, borderStyle: x.done || on ? "solid" : "dashed",
                  transform: [{ rotate: x.done ? (x.key.length % 2 ? "-8deg" : "7deg") : "0deg" }] }}>
                  <Icon name={x.done ? "check" : x.icon} size={x.done ? 15 : 15} color={x.done ? "#fff" : on ? c.ink : c.muted2} stroke={x.done ? 3 : 2.2} />
                </View>
                <T size={11} weight={on ? "black" : "bold"} color={on ? c.ink : c.muted2} lines={1}>{x.short}</T>
              </Pressable>
            );
          })}
        </View>
      </View>
      {all ? null : (
        <View style={{ gap: 10 }}>
          <Row gap={10} style={{ padding: 10, paddingLeft: 12, borderRadius: rad.md, backgroundColor: focus.done ? c.sage : c.soft }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <T size={14.5} weight="black" asis lines={1} style={focus.done ? { textDecorationLine: "line-through", color: c.muted2 } : null}>{focus.label}</T>
              <T size={12} color={c.muted2} asis lines={2}>{focus.done ? "done · that stamp's yours" : focus.sub}</T>
            </View>
            {focus.done ? <Icon name="check" size={16} color={c.sageInk} stroke={3} /> : (
              <Pressable accessibilityRole="button" accessibilityLabel={focus.label} onPress={focus.go} style={({ pressed }) => ({ height: 34, paddingHorizontal: 14, borderRadius: rad.sm, ...pol(c, c.ink), alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 5, opacity: pressed ? 0.8 : 1 })}>
                <T size={13} weight="bold" color={c.bg}>go</T><Icon name="chevron" size={10} color={c.bg} stroke={3} />
              </Pressable>
            )}
          </Row>
          {focus.key === "friends" && !focus.done && people.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -12 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 12 }}>
              {people.map((p) => (
                <View key={p.id} style={{ width: 104, alignItems: "center", gap: 6, paddingVertical: 10, paddingHorizontal: 6, borderRadius: rad.md, borderWidth: 1, borderColor: c.div }}>
                  <Pressable onPress={() => router.push(`/u/${p.id}`)}><Avatar name={p.full_name} path={p.avatar_path} id={p.id} size={44} /></Pressable>
                  <View style={{ alignItems: "center", alignSelf: "stretch" }}>
                    <T size={13} weight="bold" asis lines={1}>{String(p.full_name).split(" ")[0]}</T>
                    <T size={11} color={c.muted2} asis lines={1} center>{p.why ?? " "}</T>
                  </View>
                  <Pressable accessibilityLabel={`Add ${p.full_name}`} disabled={asked[p.id]} onPress={() => add(p.id)} style={{ height: 30, alignSelf: "stretch", borderRadius: rad.sm, alignItems: "center", justifyContent: "center", ...pol(c, asked[p.id] ? c.soft : c.ink)}}>
                    <T size={12.5} weight="bold" color={asked[p.id] ? c.muted2 : c.bg}>{asked[p.id] ? "requested" : "add"}</T>
                  </Pressable>
                </View>
              ))}
            </ScrollView>
          ) : null}
        </View>
      )}
    </View>
  );
}

/** Whack-a-mole: the duck pops up out of the stamp you tapped (and ducks back down out of the last one). */
function DuckPop({ party }: { party?: boolean }) {
  const y = useRef(new Animated.Value(26)).current;
  useEffect(() => { Animated.spring(y, { toValue: 0, useNativeDriver: Platform.OS !== "web", speed: 22, bounciness: 14 }).start(); }, [y]);
  return (
    // clipped at the stamp's top edge, so it comes up out of the hole rather than appearing in the air
    <View pointerEvents="none" style={{ position: "absolute", top: -24, width: 30, height: 26, overflow: "hidden", alignItems: "center" }}>
      <Animated.View style={{ transform: [{ translateY: y }] }}>
        <Image source={party ? POSES.party : POSES.plain} style={{ width: 26, height: 26 }} contentFit="contain" />
      </Animated.View>
    </View>
  );
}

/** The school just passed a head count worth marking: fireworks, once, until you close it. */
export function MilestoneCard({ school, strip, onClose, style }: { style?: any; school?: string | null; strip?: boolean; onClose?: () => void }) {
  const c = useColors();
  const look = useHomeLook();
  const p = look.data?.party;
  const [seen, setSeen] = useState<string | null | undefined>(undefined);
  useEffect(() => { AsyncStorage.getItem("rally.partySeen").then((v) => setSeen(v)).catch(() => setSeen(null)); }, []);
  if (!p || seen === undefined || seen === p.key) return null;
  const swap = look.data?.art?.fireworks;
  return (
    <TodayCard style={[strip ? null : { marginHorizontal: 14, marginBottom: 10 }, style]} tint={c.blue}
      thumb={<Image source={swap ? { uri: publicUrl("media", swap)! } : GOOSE_SCENES.fireworks} style={{ width: 42, height: 42 }} contentFit="cover" />}
      kicker="a milestone" title={school ? `${school} just hit ${p.goal} people` : `${p.goal} people are here now`} sub="you were here for it"
      onClose={() => { setSeen(p.key); AsyncStorage.setItem("rally.partySeen", p.key).catch(() => {}); onClose?.(); }} />
  );
}

/** "this week at RPI": new people, new orgs and new events in the last seven days, with a few new faces. It is for a
 *  small campus, so people can see it filling up: it stops showing once a school passes 500 people, shows once a week,
 *  and only when someone or some org is actually new. */
const pulseWeek = () => { const d = new Date(); const y = new Date(d.getFullYear(), 0, 1); return `${d.getFullYear()}-${Math.floor((d.getTime() - y.getTime()) / 604800000)}`; };
export function PulseCard({ school, strip, onClose, style }: { style?: any; school?: string | null; strip?: boolean; onClose?: () => void }) {
  const c = useColors();
  const q = useQuery({ queryKey: ["schoolPulse"], queryFn: api.schoolPulse, staleTime: 10 * 60_000 });
  // a new account can have no name yet: those faces are skipped, never drawn (a missing name crashed home on Dec 24)
  const p = q.data ? { ...q.data, faces: (q.data.faces ?? []).filter((f) => f && typeof f.name === "string" && f.name.trim()) } : q.data;
  const [seen, setSeen] = useState<string | null | undefined>(undefined);
  useEffect(() => { AsyncStorage.getItem("rally.pulseSeen").then((v) => setSeen(v)).catch(() => setSeen(null)); }, []);
  if (!p || seen === undefined || seen === pulseWeek() || p.members >= 500 || p.people + p.orgs < 1) return null;
  const n = (k: number, one: string, many: string) => (k ? `${k} ${k === 1 ? one : many}` : null);
  const lead = n(p.people, "new person", "new people") ?? n(p.orgs, "new org", "new orgs")!;
  const rest = [p.people ? n(p.orgs, "new org", "new orgs") : null, n(p.events, "new event", "new events")].filter(Boolean);
  return (
    <TodayCard style={[strip ? null : { marginHorizontal: 14, marginBottom: 10 }, style]} tint={c.blue} bare={!!p.faces.length}
      thumb={p.faces.length ? <Avatar name={p.faces[0].name} path={p.faces[0].avatar_path} id={p.faces[0].id} size={42} /> : <Icon name="people" size={20} color={c.ink} />}
      title={`${lead} this week`} sub={rest.length ? rest.join(" · ") : school ? `${school} is filling up` : "it's filling up"}
      onPress={() => router.push("/campus" as never)}
      onClose={() => { setSeen(pulseWeek()); AsyncStorage.setItem("rally.pulseSeen", pulseWeek()).catch(() => {}); onClose?.(); }} />
  );
}

/** The newest school-wide goal that's still running, if there is one. */
export function useLiveGoal() {
  const q = useQuery({ queryKey: ["goals"], queryFn: api.goalsList, staleTime: 5 * 60_000 });
  return (q.data ?? []).find((x) => x.live && (!!x.reward || !!x.org_id) && (!x.ends_at || new Date(x.ends_at).getTime() > Date.now())) ?? null;
}

/** A goal the whole school is moving, as a bar. It sits in the feed (it's going on, not waiting on you). */
export function GoalCard({ style }: { style?: any; feed?: boolean } = {}) {
  const c = useColors();
  const g = useLiveGoal();
  // it used to sit in the feed for as long as the goal ran, with no way to put it away (Dec 20). the x hides this
  // goal for good on this phone; a new goal shows again
  const [hidden, setHidden] = useState<string | null | undefined>(undefined);
  useEffect(() => { AsyncStorage.getItem("rally.goalHidden").then((v) => setHidden(v), () => setHidden(null)); }, []);
  if (!g || hidden === undefined || hidden === String((g as { id?: string }).id ?? g.title)) return null;
  const pct = Math.max(0.02, Math.min(1, g.count / g.target));
  const done = g.count >= g.target;
  const how = g.blurb ?? (g.kind === "visits" ? "post a \"been there\" to add one" : g.kind === "checkins" ? "check in at any event to add one" : "everyone's in on this one");
  return (
    <View style={[{ padding: 14, gap: 10, borderRadius: rad.md, ...cardFill(c), borderWidth: 1 }, style]}>
      <Row gap={10}>
        <View style={{ width: 34, height: 34, borderRadius: rad.sm, backgroundColor: c.blue, alignItems: "center", justifyContent: "center" }}><Icon name="flag" size={16} color={c.blueInk} /></View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <T size={12} weight="bold" color={c.muted2} asis lines={1}>{g.org_name ?? "a goal for everyone here"}</T>
          <T size={15.5} weight="black" asis lines={2}>{g.title}</T>
        </View>
        <Pressable accessibilityLabel="Hide this goal" hitSlop={10} onPress={() => { const k = String((g as { id?: string }).id ?? g.title); setHidden(k); AsyncStorage.setItem("rally.goalHidden", k).catch(() => {}); }} style={{ alignSelf: "flex-start", padding: 2 }}><Icon name="close" size={13} color={c.muted2} /></Pressable>
      </Row>
      {g.reward ? (
        <Row gap={8} style={{ paddingHorizontal: 10, paddingVertical: 8, borderRadius: rad.sm, backgroundColor: c.wheatSoft }}>
          <Icon name={done ? "check" : "star"} size={14} color={c.ink} />
          <T size={13.5} weight="bold" asis style={{ flex: 1 }}>{done ? `unlocked: ${g.reward}` : `when we hit it: ${g.reward}`}</T>
        </Row>
      ) : null}
      <View style={{ height: 8, borderRadius: 4, backgroundColor: c.soft, overflow: "hidden", ...clip }}><View style={{ width: `${Math.round(pct * 100)}%`, height: 8, borderRadius: 4, backgroundColor: done ? c.sageInk : c.blueInk }} /></View>
      <Row gap={8}>
        <T size={13} weight="black">{g.count.toLocaleString()}<T size={13} color={c.muted2}> of {g.target.toLocaleString()}</T></T>
        <T size={12} color={c.muted2} asis lines={1} style={{ flex: 1, textAlign: "right" }}>{done ? "done. everyone here did that" : g.reward ? `${(g.target - g.count).toLocaleString()} to go · ${how}` : how}</T>
      </Row>
    </View>
  );
}

/** A moment album that's open: the day's name, a few of the photos, and the way in. */
export function MomentCard({ strip, style }: { style?: any; strip?: boolean } = {}) {
  const c = useColors();
  const q = useQuery({ queryKey: ["moments"], queryFn: api.momentsList, staleTime: 5 * 60_000 });
  const m = (q.data ?? []).find((x) => x.open);
  if (!m) return null;
  const go = () => router.push(`/moment/${m.id}` as never);
  return (
    <TodayCard style={[strip ? null : { marginHorizontal: 14, marginBottom: 10 }, style]} label={`${m.title}: add your photos`} onPress={go} tint={c.blue}
      thumb={m.covers.length ? <Image source={{ uri: publicUrl("media", m.covers[0])! }} style={{ width: 42, height: 42 }} contentFit="cover" /> : <Icon name="camera" size={20} color={c.blueInk} />}
      kicker="one album for everyone" title={m.title} sub={m.n ? `${m.n} photo${m.n === 1 ? "" : "s"} so far` : m.blurb ?? "nobody's added one yet"}
      actions={[{ label: "add yours", icon: "camera", main: true, onPress: go }]} />
  );
}

/** The last weeks of a semester: your recap is ready, and it's made to be shared. */
// the semester recap is switched off for everyone for now (Dec 12): no card on home or your profile. admins open it
// from settings. turn it back on by restoring the season check below.
export const recapSeason = (_d = new Date()) => false;
/** Enough has happened for a recap to say something: three events, or a couple plus tasks or orgs. */
export const recapEnough = (w?: api.Wrapped | null) => !!w && (w.events >= 3 || (w.events >= 1 && w.tasks_done + w.tasks_posted + w.orgs >= 2));
/** Where "i've opened this term's recap" is remembered. Opening it moves it off the feed and onto your profile. */
export const recapKey = () => "rally.recapSeen." + new Date().getFullYear() + (new Date().getMonth() > 6 ? "f" : "s");
/** The way in to the recap, with the goose riding its rocket. */
export function RecapCard({ strip, onClose, profile, style }: { style?: any; strip?: boolean; onClose?: () => void; /** on your profile: no close button, it just stays for the season */ profile?: boolean } = {}) {
  const c = useColors();
  return (
    <TodayCard style={[strip || profile ? null : { marginHorizontal: 14, marginBottom: 10 }, style]} label="Your semester on rally" onPress={() => { router.push("/wrapped" as never); onClose?.(); }} tint={c.butter}
      thumb={<View pointerEvents="none" style={{ marginTop: 6 }}><GooseRide ride="rocket" height={34} play={false} /></View>}
      kicker="your recap is ready" title="your semester on rally" sub="where you went, who with, what you joined"
      onClose={profile ? undefined : () => { AsyncStorage.setItem(recapKey(), "1").catch(() => {}); onClose?.(); }} />
  );
}

/** Which of the cards above have something to say right now, in the order they matter, ready to sit in the "today"
 *  strip as cards you slide through (so they share one card's height instead of stacking above the feed). */
export function useHomeCards(school?: string | null): React.ReactNode[] {
  const look = useHomeLook();
  const plans = usePlans();
  const asks = useAsksWaiting();
  const hunt = useHunt();
  const unlocks = useUnlocks();
  const moments = useQuery({ queryKey: ["moments"], queryFn: api.momentsList, staleTime: 5 * 60_000 });
  const rk = recapKey();
  const wr = useQuery({ queryKey: ["wrapped"], queryFn: api.wrapped, staleTime: 30 * 60_000, enabled: recapSeason() });
  const [flags, setFlags] = useState<{ welcome: boolean; party: string | null; recap: boolean; pulse?: string | null } | null>(null);
  useEffect(() => {
    Promise.all([AsyncStorage.getItem("rally.welcomeOff"), AsyncStorage.getItem("rally.partySeen"), AsyncStorage.getItem(rk), AsyncStorage.getItem("rally.pulseSeen")])
      .then(([w, p, r, pu]) => setFlags({ welcome: w === "1", party: p, recap: r === "1", pulse: pu })).catch(() => setFlags({ welcome: false, party: null, recap: false }));
  }, [rk]);
  if (!flags) return [];
  const out: React.ReactNode[] = [];
  // asks waiting on you come first: they're the thing someone is actually waiting for
  for (const a of asks.data ?? []) out.push(<AskCard key={"ask" + a.id} a={a} />);
  // then plans waiting on your answer, then ones you're in that happen today
  const soon = Date.now() + 18 * 3_600_000;
  for (const p of plans.data ?? []) if (justAnswered.has(p.id) || p.me === "asked" || (!p.me && !p.mine) || !p.at || new Date(p.at).getTime() < soon) out.push(<PlanCard key={"plan" + p.id} p={p} />);
  if (unlocks.on("campus") && hunt.data && !hunt.data.done) out.push(<EggHuntCard key="hunt" />);
  const w = look.data?.week, party = look.data?.party;
  if (party && flags.party !== party.key) out.push(<MilestoneCard key="party" strip school={school} onClose={() => setFlags({ ...flags, party: party.key })} />);
  // the welcome card is taller than the strip's cards, so it sits under the strip, not in it
  if (w && (w.open || (w.showing && w.n > 0))) out.push(<DrawWeekCard key="draw" strip />);
  if ((moments.data ?? []).some((x) => x.open)) out.push(<MomentCard key="moment" strip />);
  if (unlocks.on("campus") && recapSeason() && !flags.recap && recapEnough(wr.data)) out.push(<RecapCard key="recap" strip onClose={() => setFlags({ ...flags, recap: true })} />);
  return out;
}
