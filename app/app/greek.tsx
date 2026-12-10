// Greek life, for someone thinking about rushing: how recruitment works here (each council's own way and dates),
// your rush list (the chapters you're talking to and where you stand), the rush calendar across every chapter,
// and the chapters themselves with the facts people compare. Plus the three-question quiz and rush reminders.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Linking, Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon } from "@/components/Icon";
import { Avatar, Button, Empty, Field, Loading, Row, Screen, Sheet, T, useCanModerate, useToast } from "@/components/ui";
import { useMe } from "@/hooks/data";
import * as api from "@/lib/api";
import { friendlyError, publicUrl } from "@/lib/supabase";
import { fx, rad, useColors } from "@/lib/theme";

const KINDS = [["all", "all"], ["frat", "fraternities"], ["sor", "sororities"], ["other", "co-ed & other"]] as const;
type Kind = (typeof KINDS)[number][0];
const kindOf = (o: { name: string; tagline: string | null; about: string | null; council?: string | null }) => {
  const t = `${o.name} ${o.tagline ?? ""} ${o.about ?? ""} ${o.council ?? ""}`.toLowerCase();
  return /soror|women|panhel/.test(t) ? "sor" : /frat|brother|men's|interfrat|ifc/.test(t) ? "frat" : "other";
};
// the rush quiz: each answer nudges toward words chapters use about themselves
const QUIZ = [
  { q: "a good friday night is", a: [["a big party", "social party mixer"], ["a small hangout", "brother sister close tight small"], ["a project or a game", "engineering service professional academic"]] },
  { q: "you want a chapter that's", a: [["big and everywhere", "largest social active"], ["small and close", "small close tight family"], ["built around a cause", "service philanthropy community volunteer"]] },
  { q: "what matters most", a: [["the house and events", "house social events"], ["grades and career", "academic professional career scholarship"], ["giving back", "service philanthropy volunteer"]] },
] as const;
const STATUS: Record<string, string> = { interested: "on their list", invited: "invited to events", bid: "you have a bid", accepted: "you're in" };
const dayKey = (iso: string) => new Date(iso).toDateString();
const dayLabel = (iso: string) => {
  const d = new Date(iso), t = new Date(); t.setHours(0, 0, 0, 0);
  const n = Math.round((new Date(d).setHours(0, 0, 0, 0) - +t) / 864e5);
  return n === 0 ? "today" : n === 1 ? "tomorrow" : d.toLocaleDateString("en", { weekday: "long", month: "short", day: "numeric" }).toLowerCase();
};
const time = (iso: string) => new Date(iso).toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" }).toLowerCase().replace(":00", "").replace(" ", "");

export default function Greek() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const me = useMe();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const canMod = useCanModerate();
  const chapters = useQuery({ queryKey: ["greek", "chapters"], queryFn: api.greekChapters });
  const mine = useQuery({ queryKey: ["greek", "mine"], queryFn: api.myRushAll });
  const [kind, setKind] = useState<Kind>("all");
  const [remind, setRemind] = useState(false);
  const [quiz, setQuiz] = useState(false);
  const [step, setStep] = useState(0);
  const [words, setWords] = useState("");
  const [editInfo, setEditInfo] = useState(false);
  useEffect(() => { const p = (me.data as any)?.privacy; if (p && typeof p.rush_remind === "boolean") setRemind(p.rush_remind); }, [me.data]);
  const all = chapters.data ?? [];
  const score = (o: api.GreekChapter) => { const t = `${o.name} ${o.tagline ?? ""} ${o.about ?? ""}`.toLowerCase(); return words.split(" ").filter((w) => w && t.includes(w)).length; };
  const list = all.filter((o) => kind === "all" || kindOf(o) === kind).sort((a, b) => (words ? score(b) - score(a) : 0) || Number(!!b.mine) - Number(!!a.mine) || (a.rush_next ? 0 : 1) - (b.rush_next ? 0 : 1) || a.name.localeCompare(b.name));
  const councils = (mine.data?.info?.councils ?? []).filter((k) => kind === "all" || kind === "other" || k.for === "all" || (kind === "sor" ? k.for === "sororities" : k.for === "fraternities"));
  const events = (mine.data?.events ?? []).filter((e) => kind === "all" || kindOf({ ...e.org, tagline: null, about: null, council: all.find((x) => x.id === e.org.id)?.council }) === kind);
  const days = [...new Set(events.map((e) => dayKey(e.starts_at)))];
  const refresh = () => { qc.invalidateQueries({ queryKey: ["greek"] }); };
  const interested = async (o: api.GreekChapter) => {
    try {
      if (o.mine) { await api.rushWithdraw(o.id); toast(`off ${o.name}'s list`); }
      else { await api.rushSignUp(o.id); toast(`${o.name}'s rush chairs can see you're interested`); }
      refresh();
    } catch (e) { toast(friendlyError(e)); }
  };
  const going = async (e: api.MyRush["events"][number]) => {
    try { await api.rsvp(e.id, e.me === "going" ? "not_going" : "going"); refresh(); } catch (er) { toast(friendlyError(er)); }
  };
  const cardW = Math.min(width, 560) - 32;
  return (
    <Screen hero={
      <View style={{ height: insets.top + 150, backgroundColor: "#7C4B5C" }}>
        <LinearGradient colors={["#7C4B5C", "#C98C8F", "#E8C3A8"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
        {/* the chapters' letters, faint, as the banner's pattern */}
        <View pointerEvents="none" style={{ position: "absolute", right: -10, top: insets.top + 6, flexDirection: "row", flexWrap: "wrap", width: 230, opacity: 0.16, transform: [{ rotate: "-8deg" }] }}>
          {"ΣΔΚΑΩΦΓΘΛΠΧΨΒΕΖΗ".split("").map((l, i) => <T key={i} size={38} weight="display" color={fx.cream} style={{ width: 46 }}>{l}</T>)}
        </View>
        <View style={{ flex: 1, paddingTop: insets.top + 8, paddingHorizontal: 14, paddingBottom: 14, justifyContent: "space-between" }}>
          <Pressable accessibilityLabel="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/campus" as never))} style={{ width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,253,246,0.9)" }}><Icon name="back" size={16} color={c.ink} /></Pressable>
          <View>
            <T size={30} weight="display" color={fx.cream}>greek life</T>
            <T size={13.5} weight="semi" color="rgba(255,253,246,0.9)">{all.length ? `${all.length} chapters` : "chapters"}{events.length ? ` · ${events.length} rush events coming up` : ""}</T>
          </View>
        </View>
      </View>
    }>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 6 }}>
        {KINDS.map(([k, label]) => <Pressable key={k} accessibilityState={{ selected: kind === k }} onPress={() => setKind(k)} style={{ height: 34, paddingHorizontal: 13, borderRadius: 17, justifyContent: "center", backgroundColor: kind === k ? c.ink : c.soft }}><T size={13} weight="bold" color={kind === k ? c.bg : c.ink}>{label}</T></Pressable>)}
      </ScrollView>

      {/* how recruitment works here: each council's own way, dates and sign-up */}
      {councils.length ? councils.map((k) => (
        <View key={k.name} style={{ padding: 14, gap: 8, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
          <Row gap={8}>
            <View style={{ width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: c.pink }}><Icon name="star" size={15} color={c.pinkInk} /></View>
            <View style={{ flex: 1 }}><T size={15} weight="black" asis>{k.name}</T><T size={12.5} color={c.muted2}>{k.for === "all" ? "every chapter" : k.for}{k.dates ? ` · ${k.dates}` : ""}</T></View>
          </Row>
          {k.about ? <T size={14} asis style={{ lineHeight: 20 }}>{k.about}</T> : null}
          {k.url ? <Button small kind="soft" icon="link" label={k.for === "sororities" ? "register with them" : "their recruitment page"} onPress={() => Linking.openURL(k.url!).catch(() => {})} /> : null}
        </View>
      )) : null}
      {canMod ? <Pressable onPress={() => setEditInfo(true)} hitSlop={6}><T size={13} weight="bold" color={c.roseInk}>{(mine.data?.info?.councils ?? []).length ? "edit how recruitment works here" : "add how recruitment works here (councils, dates, links)"} · mods</T></Pressable> : null}

      <Row gap={8}>
        <Pressable accessibilityLabel="Rush quiz" onPress={() => { setStep(0); setWords(""); setQuiz(true); }} style={({ pressed }) => ({ flex: 1, padding: 14, borderRadius: rad.lg, backgroundColor: pressed ? c.press : c.pink, gap: 2 })}><T size={15} weight="black">help me find my fit</T><T size={12.5} color={c.pinkInk}>three questions, then your matches</T></Pressable>
        <Pressable accessibilityLabel="Rush reminders" accessibilityState={{ selected: remind }} onPress={async () => { const n = !remind; setRemind(n); try { await api.updateMe({ privacy: { ...((me.data as any)?.privacy ?? {}), rush_remind: n } } as never); me.refetch(); toast(n ? "you'll get a notification when a chapter posts a rush event" : "reminders off"); } catch (e) { setRemind(!n); toast(friendlyError(e)); } }} style={({ pressed }) => ({ flex: 1, padding: 14, borderRadius: rad.lg, backgroundColor: pressed ? c.press : remind ? c.blue : c.soft, gap: 2 })}><T size={15} weight="black">{remind ? "reminders on" : "remind me"}</T><T size={12.5} color={c.muted2}>when rush events go up</T></Pressable>
      </Row>

      {/* your rush list: the chapters you're talking to */}
      {(mine.data?.chapters ?? []).length ? (
        <View style={{ gap: 8 }}>
          <T size={18} weight="display">your rush list</T>
          {(mine.data?.chapters ?? []).map((ch) => (
            <Pressable key={ch.id} onPress={() => router.push((ch.status === "bid" ? `/bid/${ch.id}` : `/org/${ch.id}`) as never)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 10, borderRadius: rad.md, backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: ch.status === "bid" ? c.roseInk : c.div })}>
              <Avatar name={ch.name} path={ch.logo_path} id={ch.id} size={40} square bg={ch.color ?? undefined} />
              <View style={{ flex: 1, minWidth: 0 }}><T size={15} weight="black" asis lines={1}>{ch.name}</T><T size={12.5} weight="bold" color={ch.status === "bid" ? c.roseInk : c.muted2}>{STATUS[ch.status] ?? ch.status}</T></View>
              {ch.status === "bid" ? <View style={{ height: 30, paddingHorizontal: 12, borderRadius: 15, justifyContent: "center", backgroundColor: c.roseInk }}><T size={13} weight="black" color={fx.cream}>open it</T></View> : <Icon name="chevron" size={12} color={c.muted2} />}
            </Pressable>
          ))}
          <T size={12} color={c.muted2}>only that chapter's officers see you're on their list. take yourself off anytime from their card below.</T>
        </View>
      ) : null}

      {/* every chapter's rush events, by day */}
      <T size={18} weight="display">rush calendar</T>
      {mine.isLoading ? <Loading /> : !events.length ? <T size={14} color={c.muted2}>no rush events posted yet. turn on reminders and you'll hear when they go up.</T> : days.map((d) => (
        <View key={d} style={{ gap: 6 }}>
          <T size={13} weight="black" color={c.muted2}>{dayLabel(events.find((e) => dayKey(e.starts_at) === d)!.starts_at)}</T>
          {events.filter((e) => dayKey(e.starts_at) === d).map((e) => (
            <Pressable key={e.id} onPress={() => router.push(`/event/${e.id}` as never)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderRadius: rad.md, backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: c.div })}>
              <Avatar name={e.org.name} path={e.org.logo_path} id={e.org.id} size={36} square bg={e.org.color ?? undefined} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <T size={14.5} weight="black" asis lines={1}>{e.title}</T>
                <T size={12} color={c.muted2} asis lines={1}>{time(e.starts_at)} · {e.org.name}{e.location_name ? ` · ${e.location_name}` : ""}</T>
              </View>
              {e.me === "came" ? <T size={12.5} weight="black" color={c.sageInk}>you went</T>
                : <Pressable accessibilityLabel={e.me === "going" ? "Not going" : "Going"} onPress={() => going(e)} style={{ height: 30, paddingHorizontal: 12, borderRadius: 15, justifyContent: "center", backgroundColor: e.me === "going" ? c.sage : c.ink }}><T size={13} weight="bold" color={e.me === "going" ? c.sageInk : c.bg}>{e.me === "going" ? "going ✓" : "i'll go"}</T></Pressable>}
            </Pressable>
          ))}
        </View>
      ))}

      {/* the chapters, with what people compare */}
      <Row><T size={18} weight="display" style={{ flex: 1 }}>chapters</T>{words ? <Pressable hitSlop={8} onPress={() => setWords("")}><T size={13} weight="bold" color={c.roseInk}>sorted by your quiz · clear</T></Pressable> : null}</Row>
      {chapters.isLoading ? <Loading /> : !list.length ? <Empty title="no chapters here yet" sub="chapters show up as they join rally" /> : list.map((o) => {
        const banner = publicUrl("media", o.banner_path);
        const facts = [`${o.members} members`, o.founded ? `est. ${o.founded}` : null, o.gpa ? `${o.gpa} gpa` : null, o.house ? "has a house" : null].filter(Boolean) as string[];
        return (
          <Pressable key={o.id} onPress={() => router.push(`/org/${o.id}` as never)} style={({ pressed }) => ({ width: cardW, borderRadius: rad.lg, overflow: "hidden", backgroundColor: c.card, borderWidth: 1, borderColor: c.div, opacity: pressed ? 0.94 : 1 })}>
            <View style={{ height: 96, backgroundColor: o.color ?? c.pink }}>
              {banner ? <Image source={{ uri: banner }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" transition={200} /> : null}
              {o.rush_next ? <View style={{ position: "absolute", right: 10, top: 10, height: 24, paddingHorizontal: 9, borderRadius: 12, justifyContent: "center", backgroundColor: "rgba(255,253,246,0.95)" }}><T size={12} weight="black" color={c.roseInk}>rush {dayLabel(o.rush_next)}</T></View> : null}
            </View>
            <View style={{ paddingHorizontal: 12, paddingBottom: 12, marginTop: -22, gap: 6 }}>
              <View style={{ alignSelf: "flex-start", borderRadius: 13, borderWidth: 3, borderColor: c.card }}><Avatar name={o.name} path={o.logo_path} id={o.id} size={44} square bg={o.color ?? undefined} /></View>
              <View><T size={16.5} weight="black" asis>{o.name}</T>{o.tagline ? <T size={13} color={c.muted2} asis lines={2}>{o.tagline}</T> : null}</View>
              <Row gap={6} style={{ flexWrap: "wrap" }}>{facts.map((f) => <View key={f} style={{ height: 24, paddingHorizontal: 9, borderRadius: rad.sm, justifyContent: "center", backgroundColor: c.soft }}><T size={12} weight="bold">{f}</T></View>)}</Row>
              <Row gap={8}>
                <Pressable accessibilityLabel={o.mine ? "Take me off their list" : "I'm interested"} onPress={() => interested(o)} style={{ flex: 1, height: 38, borderRadius: 19, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, backgroundColor: o.mine ? c.sage : c.ink }}>
                  <Icon name={o.mine ? "check" : "heart"} size={14} color={o.mine ? c.sageInk : c.bg} />
                  <T size={13.5} weight="black" color={o.mine ? c.sageInk : c.bg}>{o.mine ? STATUS[o.mine] ?? "on their list" : "i'm interested"}</T>
                </Pressable>
              </Row>
            </View>
          </Pressable>
        );
      })}

      <Sheet open={quiz} onClose={() => setQuiz(false)} title={step >= QUIZ.length ? "your matches are sorted" : QUIZ[step].q}>
        {step >= QUIZ.length ? (
          <>
            <T size={14} color={c.muted2}>the chapters are now in order of how well each one's own description fits your answers. it's a starting point; going to rush tells you far more.</T>
            <Button label="see my matches" onPress={() => setQuiz(false)} />
          </>
        ) : QUIZ[step].a.map(([label, w]) => (
          <Pressable key={label} onPress={() => { setWords((words + " " + w).trim()); setStep(step + 1); }} style={({ pressed }) => ({ minHeight: 52, paddingHorizontal: 16, borderRadius: rad.lg, justifyContent: "center", backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: c.div })}><T size={15.5} weight="bold">{label}</T></Pressable>
        ))}
      </Sheet>
      {editInfo ? <CouncilsEditor councils={mine.data?.info?.councils ?? []} onClose={() => { setEditInfo(false); refresh(); }} /> : null}
    </Screen>
  );
}

/** Campus mods write how recruitment works here: each council, who it's for, its dates, its own sign-up link. */
function CouncilsEditor({ councils, onClose }: { councils: api.GreekCouncil[]; onClose: () => void }) {
  const c = useColors();
  const toast = useToast();
  const blank: api.GreekCouncil = { name: "", for: "all", about: "", dates: "", url: "" };
  const [list, setList] = useState<api.GreekCouncil[]>(councils.length ? councils : [{ ...blank, name: "Panhellenic Council", for: "sororities" }, { ...blank, name: "Interfraternity Council", for: "fraternities" }]);
  const [busy, setBusy] = useState(false);
  const set = (i: number, p: Partial<api.GreekCouncil>) => setList(list.map((x, j) => (j === i ? { ...x, ...p } : x)));
  return (
    <Sheet open onClose={onClose} title="how recruitment works here" sub="shown to everyone looking at greek life · formal recruitment still runs in each council's own system">
      <View style={{ gap: 16 }}>
        {list.map((k, i) => (
          <View key={i} style={{ gap: 8, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: c.div }}>
            <Row gap={8}><View style={{ flex: 1 }}><Field label="council" value={k.name} onChangeText={(v) => set(i, { name: v })} maxLength={60} /></View>
              <Pressable accessibilityLabel="Remove" hitSlop={8} onPress={() => setList(list.filter((_, j) => j !== i))}><Icon name="close" size={14} color={c.muted2} /></Pressable></Row>
            <Row gap={6}>{(["sororities", "fraternities", "all"] as const).map((f) => <Pressable key={f} onPress={() => set(i, { for: f })} style={{ height: 30, paddingHorizontal: 11, borderRadius: 15, justifyContent: "center", backgroundColor: k.for === f ? c.ink : c.soft }}><T size={12.5} weight="bold" color={k.for === f ? c.bg : c.ink}>{f === "all" ? "everyone" : f}</T></Pressable>)}</Row>
            <Field label="how it works" value={k.about} onChangeText={(v) => set(i, { about: v })} multiline maxLength={400} placeholder="register once and visit every chapter; bids come through the council" />
            <Field label="dates" value={k.dates} onChangeText={(v) => set(i, { dates: v })} maxLength={60} placeholder="jan 16 – 24" />
            <Field label="their sign-up or info page" value={k.url ?? ""} onChangeText={(v) => set(i, { url: v })} autoCapitalize="none" maxLength={300} placeholder="https://" />
          </View>
        ))}
        {list.length < 4 ? <Button kind="soft" icon="plus" label="add a council" onPress={() => setList([...list, { ...blank }])} /> : null}
        <Button label="save" loading={busy} onPress={async () => { setBusy(true); try { await api.saveGreekInfo(list.map((k) => ({ ...k, url: k.url?.trim() ? (/^https?:/i.test(k.url) ? k.url.trim() : `https://${k.url.trim()}`) : null }))); toast("saved"); onClose(); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); } }} />
      </View>
    </Sheet>
  );
}
