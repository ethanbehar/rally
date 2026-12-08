// Two cards that sit at the top of home when they have something to say: the welcome for someone's first days
// (who's already here, one thing to do), and the drawing week while it's open.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Image } from "expo-image";
import { Avatar, GOOSE_SCENES, Row, T, useToast } from "@/components/ui";
import { GooseRide } from "@/components/GooseRide";
import { PlanCard, usePlans } from "@/components/Plans";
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

/** Someone's first few days, as a checklist: five things that make rally worth opening, each ticking itself off as
 *  it happens, with "2 of 5" and a bar. People they may know sit under "add 3 friends", which is the way to do it.
 *  Done steps drop to the bottom. When everything is done it says so and can be closed; it goes after 8 days anyway. */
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
  useEffect(() => { AsyncStorage.getItem("rally.welcomeOff").then((v) => setOff(v === "1")).catch(() => setOff(false)); }, []);
  const made = (me.data as any)?.created_at as string | undefined;
  if (off !== false || !me.data || !made || Date.now() - new Date(made).getTime() > 8 * DAY) return null;
  const people = ((sugg.data ?? []) as any[]).slice(0, 8);
  const close = () => { setOff(true); AsyncStorage.setItem("rally.welcomeOff", "1").catch(() => {}); onClose?.(); };
  const add = async (id: string) => { setAsked((a) => ({ ...a, [id]: true })); try { await api.requestFriend(id); qc.invalidateQueries({ queryKey: ["friends"] }); } catch (e) { setAsked((a) => ({ ...a, [id]: false })); toast(friendlyError(e)); } };
  const first = (me.data.full_name ?? "").split(" ")[0];
  const nFriends = (friends.data ?? []).length, nAsked = Object.values(asked).filter(Boolean).length;
  const q = fwq.data;
  const steps: { key: string; label: string; sub?: string; done: boolean; go: () => void }[] = [
    { key: "friends", label: "add 3 friends", sub: nFriends < 3 ? `${nFriends} so far${nAsked ? ` · ${nAsked} asked` : ""}` : undefined, done: nFriends >= 3, go: () => router.push("/friends" as never) },
    { key: "org", label: "join an org", done: (orgs.data ?? []).length > 0, go: () => router.navigate("/campus?seg=orgs" as never) },
    { key: "save", label: "save an event", done: (saved.data ?? 0) > 0, go: () => router.navigate("/campus?seg=events" as never) },
    ...(look.data ? [{ key: "wall", label: "leave your mark on the wall", done: !!look.data.wall, go: () => router.push("/wall" as never) }] : []),
    ...(q ? [{ key: "quest", label: `finish ${q.title}`, sub: q.stops && q.mine < q.stops ? `${q.mine} of ${q.stops}` : undefined, done: !!q.stops && q.mine >= q.stops, go: () => router.push(`/quest/${q.id}` as never) }] : []),
  ];
  const done = steps.filter((x) => x.done).length, all = done === steps.length;
  const order = [...steps.filter((x) => !x.done), ...steps.filter((x) => x.done)];
  return (
    <View style={{ ...(strip ? null : { marginHorizontal: 14, marginBottom: 10 }), padding: 12, gap: 10, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
      <Row gap={8}>
        <View style={{ flex: 1 }}>
          <T size={16.5} weight="display" asis>{all ? `you're all set${first ? `, ${first}` : ""}` : first ? `you're in, ${first}` : "you're in"}</T>
          <T size={12.5} color={c.muted2}>{all ? "that's everything. rally's yours now" : `${done} of ${steps.length} · your first week`}</T>
        </View>
        <Pressable accessibilityLabel="Close" hitSlop={10} onPress={close}><Icon name="close" size={13} color={c.muted2} /></Pressable>
      </Row>
      <View style={{ height: 5, borderRadius: 3, backgroundColor: c.soft, overflow: "hidden" }}><View style={{ width: `${Math.round((done / steps.length) * 100)}%`, height: 5, borderRadius: 3, backgroundColor: c.rose }} /></View>
      {all ? null : order.map((x) => (
        <View key={x.key} style={{ gap: 8 }}>
          <Pressable accessibilityRole="button" accessibilityState={{ checked: x.done }} disabled={x.done} onPress={x.go} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 40, paddingHorizontal: 10, borderRadius: rad.md, backgroundColor: pressed ? c.press : x.done ? "transparent" : c.soft })}>
            <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: x.done ? 0 : 1.8, borderColor: c.line, backgroundColor: x.done ? c.ink : c.card, alignItems: "center", justifyContent: "center" }}>{x.done ? <Icon name="check" size={11} color={c.bg} stroke={3} /> : null}</View>
            <T size={14} weight="bold" color={x.done ? c.muted2 : c.ink} asis lines={1} style={[{ flex: 1 }, x.done ? { textDecorationLine: "line-through" } : null]}>{x.label}</T>
            {x.sub ? <T size={12} color={c.muted2}>{x.sub}</T> : null}
            {x.done ? null : <Icon name="chevron" size={12} color={c.muted2} />}
          </Pressable>
          {x.key === "friends" && !x.done && people.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -12 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 12 }}>
              {people.map((p) => (
                <View key={p.id} style={{ width: 104, alignItems: "center", gap: 6, paddingVertical: 10, paddingHorizontal: 6, borderRadius: rad.md, borderWidth: 1, borderColor: c.div }}>
                  <Pressable onPress={() => router.push(`/u/${p.id}`)}><Avatar name={p.full_name} path={p.avatar_path} id={p.id} size={44} /></Pressable>
                  <View style={{ alignItems: "center", alignSelf: "stretch" }}>
                    <T size={13} weight="bold" asis lines={1}>{String(p.full_name).split(" ")[0]}</T>
                    <T size={11} color={c.muted2} asis lines={1} center>{p.why ?? " "}</T>
                  </View>
                  <Pressable accessibilityLabel={`Add ${p.full_name}`} disabled={asked[p.id]} onPress={() => add(p.id)} style={{ height: 30, alignSelf: "stretch", borderRadius: rad.sm, alignItems: "center", justifyContent: "center", backgroundColor: asked[p.id] ? c.soft : c.ink }}>
                    <T size={12.5} weight="bold" color={asked[p.id] ? c.muted2 : c.bg}>{asked[p.id] ? "requested" : "add"}</T>
                  </Pressable>
                </View>
              ))}
            </ScrollView>
          ) : null}
        </View>
      ))}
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
      thumb={<Image source={swap ? { uri: publicUrl("media", swap)! } : GOOSE_SCENES.fireworks} style={{ width: 54, height: 54 }} contentFit="cover" />}
      kicker="a milestone" title={school ? `${school} just hit ${p.goal} people` : `${p.goal} people are here now`} sub="you were here for it"
      onClose={() => { setSeen(p.key); AsyncStorage.setItem("rally.partySeen", p.key).catch(() => {}); onClose?.(); }} />
  );
}

/** A goal the whole school is moving, as a bar. Shows the newest one that's still running. */
export function GoalCard({ strip, style }: { style?: any; strip?: boolean } = {}) {
  const c = useColors();
  const q = useQuery({ queryKey: ["goals"], queryFn: api.goalsList, staleTime: 5 * 60_000 });
  const g = (q.data ?? []).find((x) => x.live && (!x.ends_at || new Date(x.ends_at).getTime() > Date.now()));
  if (!g) return null;
  const pct = Math.max(0.02, Math.min(1, g.count / g.target));
  const done = g.count >= g.target;
  return (
    <TodayCard style={[strip ? null : { marginHorizontal: 14, marginBottom: 10 }, style]} tint={c.blue} thumb={<Icon name="flag" size={20} color={c.blueInk} />}
      kicker={g.org_name ?? "a goal for everyone here"} title={g.title}
      sub={done ? "done. everyone here did that" : `${g.count.toLocaleString()} of ${g.target.toLocaleString()} · ${g.blurb ?? (g.kind === "visits" ? "post a \"been there\" to add one" : g.kind === "checkins" ? "check in at any event to add one" : "everyone's in on this one")}`}
      under={<View style={{ height: 5, marginTop: 5, borderRadius: 3, backgroundColor: c.soft, overflow: "hidden" }}><View style={{ width: `${Math.round(pct * 100)}%`, height: 5, borderRadius: 3, backgroundColor: done ? c.sageInk : c.blueInk }} /></View>} />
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
      thumb={m.covers.length ? <Image source={{ uri: publicUrl("media", m.covers[0])! }} style={{ width: 54, height: 54 }} contentFit="cover" /> : <Icon name="camera" size={20} color={c.blueInk} />}
      kicker="one album for everyone" title={m.title} sub={m.n ? `${m.n} photo${m.n === 1 ? "" : "s"} so far` : m.blurb ?? "nobody's added one yet"}
      actions={[{ label: "add yours", icon: "camera", main: true, onPress: go }]} />
  );
}

/** The last weeks of a semester: your recap is ready, and it's made to be shared. */
export const recapSeason = (d = new Date()) => { const m = d.getMonth(), day = d.getDate(); return m === 11 || (m === 0 && day <= 7) || (m === 3 && day >= 25) || m === 4; };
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
/** On your profile, for the rest of the season, once it's been opened or put away on the feed. */
export function RecapOnProfile() {
  const w = useQuery({ queryKey: ["wrapped"], queryFn: api.wrapped, staleTime: 30 * 60_000, enabled: recapSeason() });
  if (!recapSeason() || !recapEnough(w.data)) return null;
  return <RecapCard profile />;
}

/** Which of the cards above have something to say right now, in the order they matter, ready to sit in the "today"
 *  strip as cards you slide through (so they share one card's height instead of stacking above the feed). */
export function useHomeCards(school?: string | null): React.ReactNode[] {
  const look = useHomeLook();
  const me = useMe();
  const plans = usePlans();
  const asks = useAsksWaiting();
  const hunt = useHunt();
  const goals = useQuery({ queryKey: ["goals"], queryFn: api.goalsList, staleTime: 5 * 60_000 });
  const moments = useQuery({ queryKey: ["moments"], queryFn: api.momentsList, staleTime: 5 * 60_000 });
  const rk = recapKey();
  const wr = useQuery({ queryKey: ["wrapped"], queryFn: api.wrapped, staleTime: 30 * 60_000, enabled: recapSeason() });
  const [flags, setFlags] = useState<{ welcome: boolean; party: string | null; recap: boolean } | null>(null);
  useEffect(() => {
    Promise.all([AsyncStorage.getItem("rally.welcomeOff"), AsyncStorage.getItem("rally.partySeen"), AsyncStorage.getItem(rk)])
      .then(([w, p, r]) => setFlags({ welcome: w === "1", party: p, recap: r === "1" })).catch(() => setFlags({ welcome: false, party: null, recap: false }));
  }, [rk]);
  if (!flags) return [];
  const out: React.ReactNode[] = [];
  // asks waiting on you come first: they're the thing someone is actually waiting for
  for (const a of asks.data ?? []) out.push(<AskCard key={"ask" + a.id} a={a} />);
  // then plans waiting on your answer, then ones you're in that happen today
  const soon = Date.now() + 18 * 3_600_000;
  for (const p of plans.data ?? []) if (p.me === "asked" || (!p.me && !p.mine) || new Date(p.at).getTime() < soon) out.push(<PlanCard key={"plan" + p.id} p={p} />);
  if (hunt.data && !hunt.data.done) out.push(<EggHuntCard key="hunt" />);
  const made = (me.data as any)?.created_at as string | undefined;
  const w = look.data?.week, party = look.data?.party;
  if (party && flags.party !== party.key) out.push(<MilestoneCard key="party" strip school={school} onClose={() => setFlags({ ...flags, party: party.key })} />);
  // the welcome card is taller than the strip's cards, so it sits under the strip, not in it
  if (w && (w.open || (w.showing && w.n > 0))) out.push(<DrawWeekCard key="draw" strip />);
  if ((moments.data ?? []).some((x) => x.open)) out.push(<MomentCard key="moment" strip />);
  if ((goals.data ?? []).some((x) => x.live && (!x.ends_at || new Date(x.ends_at).getTime() > Date.now()))) out.push(<GoalCard key="goal" strip />);
  if (recapSeason() && !flags.recap && recapEnough(wr.data)) out.push(<RecapCard key="recap" strip onClose={() => setFlags({ ...flags, recap: true })} />);
  return out;
}
