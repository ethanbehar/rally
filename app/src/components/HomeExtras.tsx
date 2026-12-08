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
import { AskCard, useAsksWaiting } from "@/components/Asks";
import { useMe, useSuggestions } from "@/hooks/data";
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
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={w.prompt} onPress={() => router.push(`/draw?week=${w.id}` as never)}
      style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: 12, ...(strip ? null : { marginHorizontal: 14, marginBottom: 10 }), padding: 12, borderRadius: rad.lg, backgroundColor: c.butter, opacity: pressed ? 0.85 : 1 }, style]}>
      <View style={{ width: 40, height: 40, borderRadius: rad.md, backgroundColor: c.card, alignItems: "center", justifyContent: "center" }}><Icon name="edit" size={18} color={c.butterInk} /></View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T size={15.5} weight="black" asis lines={1}>{w.prompt}</T>
        <T size={12.5} color={c.butterInk} asis lines={1}>{w.open ? (done ? (w.mine === "pending" ? "yours is in · waiting for a quick look" : "yours is in · see everyone's") : `${until(w.closes_at)} · everyone's go on the banner`) : `${w.n} drawing${w.n === 1 ? "" : "s"} · pick your favorites`}</T>
      </View>
      {w.open && !done ? <View style={{ height: 34, paddingHorizontal: 14, borderRadius: rad.sm, backgroundColor: c.ink, justifyContent: "center" }}><T size={13} weight="bold" color={c.bg}>draw</T></View> : <Icon name="chevron" size={13} color={c.butterInk} />}
    </Pressable>
  );
}

/** Someone's first few days: who they may know (add in one tap) and one thing to do next. They can close it. */
export function WelcomeCard({ strip, onClose }: { strip?: boolean; onClose?: () => void } = {}) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const me = useMe();
  const sugg = useSuggestions();
  const look = useHomeLook();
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
  const steps: { label: string; icon: "people" | "save" | "edit" | "compass"; go: () => void }[] = [
    ...(fwq.data ? [{ label: `start here: ${fwq.data.title}${fwq.data.stops ? ` · ${fwq.data.mine} of ${fwq.data.stops}` : ""}`, icon: "compass" as const, go: () => router.push(`/quest/${fwq.data!.id}` as never) }] : []),
    { label: "find an org", icon: "people", go: () => router.navigate("/campus?seg=orgs" as never) },
    { label: "save something this week", icon: "save", go: () => router.navigate("/campus?seg=events" as never) },
    ...(look.data && !look.data.wall ? [{ label: "leave your mark on the wall", icon: "edit" as const, go: () => router.push("/wall" as never) }] : []),
  ];
  return (
    <View style={{ ...(strip ? null : { marginHorizontal: 14, marginBottom: 10 }), padding: 14, gap: 12, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.edge }}>
      <Row gap={8}>
        <View style={{ flex: 1 }}>
          <T size={18} weight="display" asis>{first ? `you're in, ${first}` : "you're in"}</T>
          <T size={13} color={c.muted2}>{people.length ? `${people.length === 8 ? "people" : people.length + (people.length === 1 ? " person" : " people")} you may know ${people.length === 1 ? "is" : "are"} already here` : "you're one of the first here. here's where to start"}</T>
        </View>
        <Pressable accessibilityLabel="Close" hitSlop={10} onPress={close}><Icon name="close" size={13} color={c.muted2} /></Pressable>
      </Row>
      {people.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -14 }} contentContainerStyle={{ gap: 10, paddingHorizontal: 14 }}>
          {people.map((p) => (
            <View key={p.id} style={{ width: 92, alignItems: "center", gap: 6 }}>
              <Pressable onPress={() => router.push(`/u/${p.id}`)}><Avatar name={p.full_name} path={p.avatar_path} id={p.id} size={52} /></Pressable>
              <T size={12.5} weight="bold" asis lines={1}>{String(p.full_name).split(" ")[0]}</T>
              <Pressable accessibilityLabel={`Add ${p.full_name}`} disabled={asked[p.id]} onPress={() => add(p.id)} style={{ height: 30, alignSelf: "stretch", borderRadius: rad.sm, alignItems: "center", justifyContent: "center", backgroundColor: asked[p.id] ? c.soft : c.ink }}>
                <T size={12.5} weight="bold" color={asked[p.id] ? c.muted2 : c.bg}>{asked[p.id] ? "requested" : "add"}</T>
              </Pressable>
            </View>
          ))}
        </ScrollView>
      ) : null}
      <View style={{ gap: 6 }}>
        {steps.map((s) => (
          <Pressable key={s.label} accessibilityRole="button" onPress={s.go} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, height: 42, paddingHorizontal: 12, borderRadius: rad.md, backgroundColor: pressed ? c.press : c.soft })}>
            <Icon name={s.icon} size={16} color={c.ink} />
            <T size={14} weight="bold" style={{ flex: 1 }}>{s.label}</T>
            <Icon name="chevron" size={12} color={c.muted2} />
          </Pressable>
        ))}
      </View>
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
    <View style={[{ ...(strip ? null : { marginHorizontal: 14, marginBottom: 10 }), height: strip ? undefined : 150, minHeight: 112, borderRadius: rad.lg, overflow: "hidden", backgroundColor: "#3f4a5c" }, style]}>
      <Image source={swap ? { uri: publicUrl("media", swap)! } : GOOSE_SCENES.fireworks} style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0 }} contentFit="cover" />
      <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, padding: 12, backgroundColor: "rgba(44,52,67,0.72)" }}>
        <T size={18} weight="display" color="#fffdf6" asis>{school ? `${school} just hit ${p.goal} people` : `${p.goal} people are here now`}</T>
        <T size={12.5} color="#fffdf6" style={{ opacity: 0.85 }}>you were here for it</T>
      </View>
      <Pressable accessibilityLabel="Close" hitSlop={10} onPress={() => { setSeen(p.key); AsyncStorage.setItem("rally.partySeen", p.key).catch(() => {}); onClose?.(); }} style={{ position: "absolute", right: 8, top: 8, width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,253,246,0.85)" }}><Icon name="close" size={11} color={c.ink} stroke={2.6} /></Pressable>
    </View>
  );
}

/** A goal the whole school is moving, as a bar. Shows the newest one that's still running. */
export function GoalCard({ strip, style }: { style?: any; strip?: boolean } = {}) {
  const c = useColors();
  const q = useQuery({ queryKey: ["goals"], queryFn: api.goalsList, staleTime: 5 * 60_000 });
  const g = (q.data ?? []).find((x) => x.live && (!x.ends_at || new Date(x.ends_at).getTime() > Date.now()));
  if (!g) return null;
  const pct = Math.max(0.02, Math.min(1, g.count / g.target));
  return (
    <View style={[{ ...(strip ? null : { marginHorizontal: 14, marginBottom: 10 }), padding: 12, gap: 8, justifyContent: "center", borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.edge }, style]}>
      {g.org_name ? <T size={12} weight="bold" color={c.muted2} asis lines={1}>{g.org_name}</T> : null}
      <Row gap={8}><T size={15} weight="black" asis style={{ flex: 1 }}>{g.title}</T><T size={12.5} weight="bold" color={c.muted2}>{g.count.toLocaleString()} of {g.target.toLocaleString()}</T></Row>
      <View style={{ height: 10, borderRadius: 5, backgroundColor: c.soft, overflow: "hidden" }}><View style={{ width: `${Math.round(pct * 100)}%`, height: 10, borderRadius: 5, backgroundColor: g.count >= g.target ? c.sageInk : c.blueInk }} /></View>
      <T size={12.5} color={c.muted2} asis>{g.count >= g.target ? "done. everyone here did that" : g.blurb ?? (g.kind === "visits" ? "post a \"been there\" to add one" : g.kind === "checkins" ? "check in at any event to add one" : "everyone's in on this one")}</T>
    </View>
  );
}

/** A moment album that's open: the day's name, a few of the photos, and the way in. */
export function MomentCard({ strip, style }: { style?: any; strip?: boolean } = {}) {
  const c = useColors();
  const q = useQuery({ queryKey: ["moments"], queryFn: api.momentsList, staleTime: 5 * 60_000 });
  const m = (q.data ?? []).find((x) => x.open);
  if (!m) return null;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${m.title}: add your photos`} onPress={() => router.push(`/moment/${m.id}` as never)} style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: 12, ...(strip ? null : { marginHorizontal: 14, marginBottom: 10 }), padding: 10, borderRadius: rad.lg, backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: c.edge }, style]}>
      <Row gap={2} style={{ width: 86, height: 56, borderRadius: rad.md, overflow: "hidden", backgroundColor: c.blue }}>
        {m.covers.slice(0, 2).map((p) => <Image key={p} source={{ uri: publicUrl("media", p)! }} style={{ flex: 1, height: 56 }} contentFit="cover" />)}
        {!m.covers.length ? <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}><Icon name="camera" size={18} color={c.blueInk} /></View> : null}
      </Row>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T size={15.5} weight="black" asis lines={1}>{m.title}</T>
        <T size={12.5} color={c.muted2} asis lines={1}>{m.n ? `${m.n} photo${m.n === 1 ? "" : "s"} so far · add yours` : m.blurb ?? "one album for everyone · add the first photo"}</T>
      </View>
      <Icon name="chevron" size={13} color={c.muted2} />
    </Pressable>
  );
}

/** The last weeks of a semester: your recap is ready, and it's made to be shared. */
export const recapSeason = (d = new Date()) => { const m = d.getMonth(), day = d.getDate(); return m === 11 || (m === 0 && day <= 7) || (m === 3 && day >= 25) || m === 4; };
/** Enough has happened for a recap to say something: three events, or a couple plus tasks or orgs. */
export const recapEnough = (w?: api.Wrapped | null) => !!w && (w.events >= 3 || (w.events >= 1 && w.tasks_done + w.tasks_posted + w.orgs >= 2));
/** Where "i've opened this term's recap" is remembered. Opening it moves it off the feed and onto your profile. */
export const recapKey = () => "rally.recapSeen." + new Date().getFullYear() + (new Date().getMonth() > 6 ? "f" : "s");
/** The way in to the recap: a strip of the app's own colours with the goose on it, not a plain row. */
export function RecapCard({ strip, onClose, profile, style }: { style?: any; strip?: boolean; onClose?: () => void; /** on your profile: no close button, it just stays for the season */ profile?: boolean } = {}) {
  const c = useColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Your semester on rally" onPress={() => { router.push("/wrapped" as never); onClose?.(); }} style={({ pressed }) => [{ ...(strip || profile ? null : { marginHorizontal: 14, marginBottom: 10 }), height: 92, borderRadius: rad.lg, overflow: "hidden", flexDirection: "row", opacity: pressed ? 0.88 : 1 }, style]}>
      {["#C9E2E8", "#FFF0C4", "#ffd5d8", "#DCE5D2", "#F3B9A6"].map((k) => <View key={k} style={{ flex: 1, backgroundColor: k }} />)}
      <View style={{ position: "absolute", left: 14, top: 12, right: 110 }}>
        <T size={19} weight="display" color="#4E4440">your semester on rally</T>
        <T size={12.5} weight="bold" color="#6E5A50">where you went, who with, what you joined</T>
      </View>
      <View pointerEvents="none" style={{ position: "absolute", right: 12, bottom: 6 }}><GooseRide ride="rocket" height={54} play={false} /></View>
      {profile ? null : <Pressable accessibilityLabel="Not now" hitSlop={10} onPress={() => { AsyncStorage.setItem(recapKey(), "1").catch(() => {}); onClose?.(); }} style={{ position: "absolute", right: 8, top: 8, width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,253,246,0.8)" }}><Icon name="close" size={10} color={c.ink} stroke={2.6} /></Pressable>}
    </Pressable>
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
