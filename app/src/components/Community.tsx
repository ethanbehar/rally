import { router } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Linking, Pressable, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, type IconName } from "@/components/Icon";
import { Avatar, Button, Empty, HeroSheet, Loading, Logo, Row, Sheet, T, useToast } from "@/components/ui";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Bar } from "../../app/(tabs)/_layout";
import { useSideSwipe } from "@/components/gestures";
import { SpaceMenu } from "@/components/SpaceMenu";
import { AdminTag, CommunityTitle, TOWN_COLOR } from "@/components/CommunityTitle";
import { setCommunityMode } from "@/lib/community";
import { useIsAdmin, useMe, useSchool, useServices } from "@/hooks/data";
import * as api from "@/lib/api";
import { ago } from "@/lib/format";
import { friendlyError } from "@/lib/supabase";
import { fonts, useColors, rad, fx } from "@/lib/theme";

// The same look as every other community on Rally: cream, brown ink, pink and blue.
const K = { bg: fx.paper, forest: fx.ink, moss: "#F1E8DA", mossInk: fx.oxblood, amber: fx.pink, amberInk: fx.pinkInk, card: fx.cream, ink: fx.ink, muted: "#6E5A50", line: "#F3E8E2" };

const TRADES: [string, string][] = [["painter", "painters"], ["plumber", "plumbers"], ["electrician", "electricians"], ["contractor", "contractors"], ["roofer", "roofers"], ["handyman", "handymen"], ["cleaner", "cleaners"], ["landscaper", "landscaping"], ["movers", "movers"], ["hvac", "heating & ac"], ["auto", "auto"], ["other", "other"]];
const JOBS: [string, string, IconName][] = [["help", "a hand", "people"], ["yard", "yard & snow", "pin"], ["moving", "moving", "box"], ["painting", "painting", "edit"], ["cleaning", "cleaning", "star"], ["tutoring", "tutoring", "cap"], ["childcare", "babysitting", "smile"], ["tech", "tech help", "tool"], ["parttime", "part-time shift", "bank"], ["other", "other", "more"]];
const GUIDE: [string, string][] = [["farm", "farms & stands"], ["holiday", "holidays"], ["outdoors", "beaches & outdoors"], ["market", "markets"], ["festival", "festivals"], ["club", "local clubs & leagues"], ["other", "other"]];
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

type Page = "home" | "pros" | "jobs" | "guide" | "you";
const PAGES: { name: Page; label: string; icon: IconName }[] = [
  { name: "home", label: "home", icon: "home" }, { name: "pros", label: "pros", icon: "verified" }, { name: "jobs", label: "jobs", icon: "dollar" },
  { name: "guide", label: "what's on", icon: "cal" }, { name: "you", label: "you", icon: "people" },
];

/** The Troy community, for admins while it takes shape. It looks and works like every other community on Rally:
 *  the photo banner with the name you tap to switch, pages along the same bar at the bottom, swipe between them. */
export function CommunityApp() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const admin = useIsAdmin();
  const school = useSchool();
  const me = useMe();
  const town = (school.data?.city ?? "Troy").split(",")[0];
  const [page, setPage] = useState<Page>("home");
  const [trade0, setTrade0] = useState("all");
  const [menu, setMenu] = useState(false);
  const i = PAGES.findIndex((x) => x.name === page);
  const side = useSideSwipe(i < PAGES.length - 1 ? () => setPage(PAGES[i + 1].name) : null, i > 0 ? () => setPage(PAGES[i - 1].name) : null);
  // only admins can be in here; anyone else is sent back to their school
  useEffect(() => { if (admin.data === false) setCommunityMode(false); }, [admin.data]);
  if (admin.isLoading) return <View style={{ flex: 1, backgroundColor: c.bg }}><Loading /></View>;
  if (!admin.data) return <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 40 }}><Empty title="not open yet" sub="the town side is coming later" /></View>;
  const sub: Record<Page, string> = {
    home: "who neighbors hire, students who'll help, and what's on",
    pros: "people neighbors have used and would hire again",
    jobs: "neighbors who need a hand, shops with shifts, students for hire",
    guide: "farms, fireworks, beaches and festivals, all year",
    you: "what you've posted and who you've vouched for",
  };
  const FILL = { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 } as const;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }} {...side.handlers}>
      <ScrollView key={page} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 140 + insets.bottom }}>
        {/* a window onto a photo of town, then the cream card, the same as home on campus */}
        <View style={{ height: (page === "home" ? 186 : 120) + insets.top }}>
          <Image source={{ uri: "https://rallyu.app/demo/river.jpg" }} style={FILL} contentFit="cover" />
          <LinearGradient colors={["rgba(30,20,15,0.34)", "rgba(250,246,238,0)"]} locations={[0, 0.6]} style={FILL} />
          <Row gap={8} style={{ position: "absolute", left: 16, top: insets.top + 10 }}>
            <Logo height={34} />
            <T size={22} weight="display" color={fx.cream} style={{ textShadowColor: "rgba(60,40,30,0.3)", textShadowRadius: 6 }}>rally</T>
            <AdminTag />
          </Row>
        </View>
        <HeroSheet style={{ paddingHorizontal: 8, minHeight: 760 }}>
          <Row gap={7} style={{ paddingHorizontal: 6, height: 40 }}>
            {/* the town's name is the switcher, like the school name: tap it to go back to a school */}
            <CommunityTitle icon="home" name={page === "home" ? town : PAGES[i].label} color={TOWN_COLOR} canSwitch admin onPress={() => setMenu(true)} />
          </Row>
          <T size={13} color={c.muted2} style={{ paddingHorizontal: 6, marginTop: -4, marginBottom: 2 }}>{sub[page]}</T>
          <View style={{ paddingHorizontal: 6, paddingTop: 10, gap: 12 }}>
            {page === "home" ? <Home go={(p, t) => { setTrade0(t ?? "all"); setPage(p); }} /> : page === "jobs" ? <Hire /> : page === "pros" ? <Pros trade0={trade0} /> : page === "guide" ? <Guide /> : <You />}
          </View>
        </HeroSheet>
      </ScrollView>
      {/* the same page bar as campus */}
      <Bar tabs={PAGES} index={i} go={(n) => setPage(n as Page)} unread={0} me={me.data} bottom={Math.max(insets.bottom - 16, 12)} />
      <SpaceMenu open={menu} onClose={() => setMenu(false)} />
    </View>
  );
}

/** You, on the town side: your profile, the jobs you posted and the pros you vouched for. */
function You() {
  const c = useColors();
  const me = useMe();
  const jobs = useQuery({ queryKey: ["townJobs"], queryFn: api.townJobs });
  const pros = useQuery({ queryKey: ["localPros"], queryFn: api.localPros });
  const mine = (jobs.data ?? []).filter((j: any) => j.created_by === me.data?.id);
  const vouched = (pros.data ?? []).filter((p) => p.mine);
  if (!me.data) return <Loading />;
  return (
    <>
      <Pressable onPress={() => router.push(`/u/${me.data!.id}`)} style={[box, { flexDirection: "row", alignItems: "center", gap: 12 }]}>
        <Avatar name={me.data.full_name} path={me.data.avatar_path} id={me.data.id} size={54} />
        <View style={{ flex: 1 }}><T size={18} weight="display" asis>{me.data.full_name}</T><T size={12.5} color={c.muted2}>neighbors see your first name on what you post</T></View>
        <Icon name="chevron" size={14} color={c.muted} />
      </Pressable>
      <T size={17} weight="display" style={{ marginTop: 4 }}>jobs you posted</T>
      {mine.length ? mine.map((j) => <JobCard key={j.id} j={j} />) : <T size={13.5} color={c.muted2}>nothing yet · post one from jobs</T>}
      <T size={17} weight="display" style={{ marginTop: 4 }}>pros you vouched for</T>
      {vouched.length ? vouched.map((p) => (
        <View key={p.id} style={[box, { flexDirection: "row", alignItems: "center", gap: 12 }]}>
          <View style={{ width: 38, height: 38, borderRadius: rad.md, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}><Icon name="verified" size={17} color={c.ink} /></View>
          <View style={{ flex: 1 }}><T size={15} weight="black" asis lines={1}>{p.name}</T><T size={12.5} color={c.muted2}>{p.trade}</T></View>
        </View>
      )) : <T size={13.5} color={c.muted2}>nobody yet · tap "hired them" on anyone you've used</T>}
      <T size={12.5} color={c.muted2} style={{ marginTop: 8 }}>to go back to your school, tap the name at the top.</T>
    </>
  );
}

/** Home: a little of everything, each with a way into its page. */
function Home({ go }: { go: (p: Page, trade?: string) => void }) {
  const jobs = useQuery({ queryKey: ["townJobs"], queryFn: api.townJobs });
  const pros = useQuery({ queryKey: ["localPros"], queryFn: api.localPros });
  const guide = useQuery({ queryKey: ["townGuide"], queryFn: api.townGuide });
  const students = useServices();
  const m = new Date().getMonth() + 1;
  const soon = (guide.data ?? []).filter((g) => g.months.includes(m) || g.months.includes((m % 12) + 1)).slice(0, 3);
  const neighbors = (jobs.data ?? []).filter((j) => !j.business && j.status === "open").slice(0, 3);
  const shifts = (jobs.data ?? []).filter((j) => j.business && j.status === "open");
  const head = (t: string, p: Page, n?: number) => (
    <Row style={{ marginTop: 6 }}><T size={20} weight="display" color={K.ink} style={{ flex: 1 }}>{t}</T><T size={13} weight="bold" color={K.mossInk} onPress={() => go(p)}>{n ? `all ${n} ›` : "see all ›"}</T></Row>
  );
  if (jobs.isLoading) return <Loading />;
  return (
    <>
      {head("who's good around here", "pros", (pros.data ?? []).length)}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {TRADES.slice(0, 8).map(([k, l]) => (
          <Pressable key={k} onPress={() => go("pros", k)} style={({ pressed }) => ({ height: 34, paddingHorizontal: 12, borderRadius: rad.sm, justifyContent: "center", backgroundColor: pressed ? K.line : K.moss })}><T size={13} weight="bold" color={K.mossInk}>{l}</T></Pressable>
        ))}
      </View>
      {(pros.data ?? []).slice(0, 3).map((p) => (
        <Pressable key={p.id} onPress={() => go("pros", p.trade)} style={[box, { flexDirection: "row", alignItems: "center", gap: 12 }]}>
          <View style={{ width: 42, height: 42, borderRadius: rad.md, backgroundColor: K.moss, alignItems: "center", justifyContent: "center" }}><Icon name="verified" size={18} color={K.mossInk} /></View>
          <View style={{ flex: 1 }}><T size={15} weight="black" color={K.ink} asis lines={1}>{p.name}</T><T size={12.5} color={K.muted} asis>{p.trade}{p.again != null ? ` · ${p.again}% would hire again` : ""}</T></View>
          <T size={18} weight="display" color={K.mossInk}>{p.vouches}</T>
        </Pressable>
      ))}
      {head("neighbors need a hand", "jobs", (jobs.data ?? []).filter((j) => !j.business).length)}
      {neighbors.map((j) => <JobCard key={j.id} j={j} compact />)}
      {shifts.length ? (
        <>
          {head("shifts at local spots", "jobs", shifts.length)}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -14 }} contentContainerStyle={{ gap: 10, paddingHorizontal: 14 }}>
            {shifts.map((j) => (
              <View key={j.id} style={[box, { width: 230, gap: 4 }]}>
                <T size={12.5} weight="bold" color={K.mossInk} asis lines={1}>{j.poster_name}</T>
                <T size={16} weight="black" color={K.ink} asis lines={2}>{j.title}</T>
                <T size={18} weight="display" color={K.mossInk} asis>{j.pay_text}</T>
                <T size={12.5} color={K.muted} asis lines={1}>{[j.when_text, j.area].filter(Boolean).join(" · ")}</T>
              </View>
            ))}
          </ScrollView>
        </>
      ) : null}
      {(students.data ?? []).length ? (
        <>
          {head("students you can hire", "jobs")}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -14 }} contentContainerStyle={{ gap: 10, paddingHorizontal: 14 }}>
            {(students.data ?? []).slice(0, 8).map((sv) => (
              <Pressable key={sv.id} onPress={() => router.push(`/service/${sv.id}`)} style={[box, { width: 170, gap: 6 }]}>
                <Avatar name={sv.provider?.full_name ?? "?"} path={sv.provider?.avatar_path} id={sv.provider?.id} size={40} />
                <T size={14} weight="black" color={K.ink} asis lines={2}>{sv.title}</T>
                <T size={12.5} color={K.muted} asis lines={1}>{sv.provider?.full_name?.split(" ")[0]} · {sv.price_cents ? `$${Math.round(sv.price_cents / 100)}` : "ask"}</T>
              </Pressable>
            ))}
          </ScrollView>
        </>
      ) : null}
      {soon.length ? head("coming up around here", "guide") : null}
      {soon.map((g) => (
        <View key={g.id} style={[box, { gap: 4, borderColor: K.amber }]}>
          <T size={16} weight="black" color={K.ink} asis>{g.title}</T>
          <T size={12.5} weight="bold" color={K.mossInk} asis>{[g.when_text, g.where_text].filter(Boolean).join(" · ")}</T>
        </View>
      ))}
    </>
  );
}

/** One job: who's asking, what, the pay. Businesses show their name; everything sample says so. */
function JobCard({ j, compact }: { j: api.TownJob; compact?: boolean }) {
  const toast = useToast();
  const qc = useQueryClient();
  const meta = JOBS.find(([k]) => k === j.kind) ?? JOBS[0];
  return (
    <View style={[box, { gap: 8 }]}>
      <Row gap={10}>
        <View style={{ width: 40, height: 40, borderRadius: rad.md, backgroundColor: j.business ? fx.butter : K.moss, alignItems: "center", justifyContent: "center" }}><Icon name={meta[2]} size={18} color={j.business ? K.amberInk : K.mossInk} /></View>
        <View style={{ flex: 1 }}>
          <T size={15.5} weight="black" color={K.ink} asis>{j.title}</T>
          <T size={12.5} color={K.muted} asis>{[j.poster_name, j.area, ago(j.created_at)].filter(Boolean).join(" · ")}</T>
        </View>
        {j.pay_text ? <T size={16} weight="display" color={K.mossInk} asis>{j.pay_text}</T> : null}
      </Row>
      {j.details && !compact ? <T size={14} color={K.ink} asis>{j.details}</T> : null}
      <Row gap={8} style={{ flexWrap: "wrap" }}>
        {j.when_text ? <T size={12.5} weight="bold" color={K.muted} asis>{j.when_text}</T> : null}
        {j.contact && !compact ? <T size={12.5} weight="bold" color={K.muted} asis>· {j.contact}</T> : null}
        <View style={{ flex: 1 }} />
        {j.status !== "open" ? <T size={12.5} weight="bold" color={K.amberInk}>taken</T> : null}
        {!compact ? <T size={12.5} weight="bold" color={K.mossInk} onPress={async () => { try { await api.setTownJob(j.id, j.status === "open" ? "taken" : "done"); qc.invalidateQueries({ queryKey: ["townJobs"] }); } catch (e) { toast(friendlyError(e)); } }}>{j.status === "open" ? "mark taken" : "mark done"}</T> : null}
      </Row>
    </View>
  );
}

const box = { padding: 14, borderRadius: rad.lg, backgroundColor: K.card, borderWidth: 1, borderColor: K.line } as const;
const input = { minHeight: 46, borderRadius: rad.md, paddingHorizontal: 12, backgroundColor: "#F1E8DA", fontSize: 16, color: K.ink, fontFamily: fonts.body } as const;
function Chips<T2 extends string>({ list, value, onChange }: { list: [T2, string][]; value: T2 | "all"; onChange: (v: T2 | "all") => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
      {([["all", "all"], ...list] as [T2 | "all", string][]).map(([k, l]) => (
        <Pressable key={k} onPress={() => onChange(k)} style={{ height: 34, paddingHorizontal: 12, borderRadius: 17, justifyContent: "center", backgroundColor: value === k ? K.ink : "transparent", borderWidth: 1, borderColor: value === k ? K.ink : K.line }}>
          <T size={13} weight="bold" color={value === k ? K.bg : K.ink}>{l}</T>
        </Pressable>
      ))}
    </ScrollView>
  );
}

function Hire() {
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["townJobs"], queryFn: api.townJobs });
  const students = useServices();
  const [who, setWho] = useState<"all" | "neighbors" | "shifts" | "students">("all");
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ title: "", details: "", kind: "help", pay_text: "", when_text: "", area: "", contact: "" });
  return (
    <>
      <View style={[box, { backgroundColor: K.moss, borderColor: K.moss, gap: 8 }]}>
        <T size={18} weight="black" color={K.mossInk}>need something done?</T>
        <T size={14} color={K.mossInk}>raking, moving a couch, painting a room, helping with a laptop. post it and students nearby can pick it up, for a lot less than a company charges.</T>
        <Button label="post a job" onPress={() => setOpen(true)} />
      </View>
      <Chips list={[["neighbors", "neighbors"], ["shifts", "part-time shifts"], ["students", "students for hire"]] as ["neighbors" | "shifts" | "students", string][]} value={who} onChange={setWho} />
      {who !== "shifts" && who !== "all" && who !== "neighbors" ? null : q.isLoading ? <Loading /> : !(q.data ?? []).length ? <Empty title="no jobs yet" sub="post the first one to see how it looks" /> : (q.data ?? []).filter((j) => who === "all" || (who === "shifts" ? j.business : !j.business)).map((j) => <JobCard key={j.id} j={j} />)}
      {who === "students" || who === "all" ? (
        <>
          {who === "all" ? <T size={13} weight="black" color={K.muted}>students for hire</T> : null}
          {(students.data ?? []).map((sv) => (
            <Pressable key={sv.id} onPress={() => router.push(`/service/${sv.id}`)} style={[box, { flexDirection: "row", alignItems: "center", gap: 12 }]}>
              <Avatar name={sv.provider?.full_name ?? "?"} path={sv.provider?.avatar_path} id={sv.provider?.id} size={44} />
              <View style={{ flex: 1 }}><T size={15} weight="black" color={K.ink} asis lines={1}>{sv.title}</T><T size={12.5} color={K.muted} asis lines={1}>{sv.provider?.full_name} · {sv.category}</T></View>
              <T size={16} weight="display" color={K.mossInk}>{sv.price_cents ? `$${Math.round(sv.price_cents / 100)}` : "ask"}</T>
            </Pressable>
          ))}
        </>
      ) : null}
      <Sheet open={open} onClose={() => setOpen(false)} title="post a job" sub="what needs doing, roughly what you'll pay, and how to reach you">
        <TextInput maxFontSizeMultiplier={1.3} value={f.title} onChangeText={(v) => setF({ ...f, title: v })} placeholder="e.g. rake the front yard" placeholderTextColor={K.muted} maxLength={80} style={input} />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {JOBS.map(([k, l]) => <Pressable key={k} onPress={() => setF({ ...f, kind: k })} style={{ height: 32, paddingHorizontal: 11, borderRadius: rad.sm, justifyContent: "center", backgroundColor: f.kind === k ? K.forest : K.moss }}><T size={12.5} weight="bold" color={f.kind === k ? fx.cream : K.mossInk}>{l}</T></Pressable>)}
        </View>
        <TextInput maxFontSizeMultiplier={1.3} value={f.details} onChangeText={(v) => setF({ ...f, details: v })} placeholder="details · how big, anything to bring" placeholderTextColor={K.muted} multiline maxLength={600} style={[input, { minHeight: 80, paddingTop: 12 }]} />
        <Row gap={8}>
          <TextInput maxFontSizeMultiplier={1.3} value={f.pay_text} onChangeText={(v) => setF({ ...f, pay_text: v })} placeholder="pay · $40" placeholderTextColor={K.muted} maxLength={40} style={[input, { flex: 1 }]} />
          <TextInput maxFontSizeMultiplier={1.3} value={f.when_text} onChangeText={(v) => setF({ ...f, when_text: v })} placeholder="when · sat morning" placeholderTextColor={K.muted} maxLength={60} style={[input, { flex: 1 }]} />
        </Row>
        <TextInput maxFontSizeMultiplier={1.3} value={f.area} onChangeText={(v) => setF({ ...f, area: v })} placeholder="area · Lansingburgh" placeholderTextColor={K.muted} maxLength={60} style={input} />
        <TextInput maxFontSizeMultiplier={1.3} value={f.contact} onChangeText={(v) => setF({ ...f, contact: v })} placeholder="how to reach you" placeholderTextColor={K.muted} maxLength={80} style={input} />
        <Button label="post it" disabled={f.title.trim().length < 3} onPress={async () => { try { await api.addTownJob({ ...f, title: f.title.trim() } as never); setOpen(false); setF({ title: "", details: "", kind: "help", pay_text: "", when_text: "", area: "", contact: "" }); qc.invalidateQueries({ queryKey: ["townJobs"] }); } catch (e) { toast(friendlyError(e)); } }} />
      </Sheet>
    </>
  );
}

function Pros({ trade0 = "all" }: { trade0?: string }) {
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["localPros"], queryFn: api.localPros });
  const [trade, setTrade] = useState<string>(trade0);
  const [find, setFind] = useState("");
  const [add, setAdd] = useState(false);
  const [f, setF] = useState({ name: "", trade: "painter", area: "", phone: "", website: "", about: "" });
  const [vouch, setVouch] = useState<api.LocalPro | null>(null);
  const [v, setV] = useState({ again: true, fair: 2 as number | null, note: "", job: "" });
  const [openId, setOpenId] = useState<string | null>(null);
  const term = find.trim().toLowerCase();
  const list = (q.data ?? []).filter((p) => (trade === "all" || p.trade === trade) && (!term || `${p.name} ${p.trade} ${p.area ?? ""} ${p.about ?? ""} ${p.notes.map((n) => `${n.job ?? ""} ${n.note ?? ""}`).join(" ")}`.toLowerCase().includes(term)));
  // the quick way: you've hired them and would again. details are optional
  const quick = async (p: api.LocalPro) => { try { await api.vouchPro(p.id, { again: true, fair: null, note: null, job: null }); qc.invalidateQueries({ queryKey: ["localPros"] }); toast(`vouched for ${p.name}`); } catch (e) { toast(friendlyError(e)); } };
  return (
    <>
      <View style={{ minHeight: 48, borderRadius: rad.md, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 13, backgroundColor: K.card, borderWidth: 1, borderColor: K.line }}>
        <Icon name="search" size={17} color={K.mossInk} />
        <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="Search pros" value={find} onChangeText={setFind} placeholder="painter, basement leak, movers…" placeholderTextColor={K.muted} style={{ flex: 1, minHeight: 46, fontSize: 16, color: K.ink, fontFamily: fonts.body }} />
        {find ? <Pressable accessibilityLabel="Clear search" hitSlop={8} onPress={() => setFind("")}><Icon name="close" size={15} color={K.muted} /></Pressable> : null}
      </View>
      <Chips list={TRADES} value={trade as never} onChange={setTrade} />
      {q.isLoading ? <Loading /> : !list.length ? <Empty title="no one here yet" sub="add someone you've hired and vouch for them" /> : list.map((p) => (
        <Pressable key={p.id} onPress={() => setOpenId(openId === p.id ? null : p.id)} style={[box, { gap: 8 }]}>
          <Row gap={10}>
            <View style={{ flex: 1 }}><T size={16} weight="black" color={K.ink} asis>{p.name}</T><T size={12.5} color={K.muted} asis>{[TRADES.find(([k]) => k === p.trade)?.[0], p.area].filter(Boolean).join(" · ")}</T></View>
            <View style={{ alignItems: "flex-end" }}>
              <T size={18} weight="display" color={K.mossInk}>{p.vouches}</T>
              <T size={11} color={K.muted}>{p.vouches === 1 ? "neighbor vouches" : "neighbors vouch"}</T>
            </View>
          </Row>
          <Row gap={6} style={{ flexWrap: "wrap" }}>
            {p.again != null ? <View style={{ paddingHorizontal: 9, height: 24, borderRadius: rad.sm, backgroundColor: K.moss, justifyContent: "center" }}><T size={12} weight="bold" color={K.mossInk}>{p.again}% would hire again</T></View> : null}
            {p.fair != null ? <View style={{ paddingHorizontal: 9, height: 24, borderRadius: rad.sm, backgroundColor: fx.butter, justifyContent: "center" }}><T size={12} weight="bold" color={K.amberInk}>{p.fair >= 2.5 ? "a good deal" : p.fair >= 1.6 ? "fair price" : "on the pricey side"}</T></View> : null}
            <View style={{ flex: 1 }} />
            {p.mine ? <Row gap={4}><Icon name="check" size={13} color={K.mossInk} stroke={2.8} /><T size={12.5} weight="bold" color={K.mossInk}>you vouched</T></Row> : (
              <Pressable accessibilityLabel={`I've hired ${p.name} and would again`} onPress={(e) => { e.stopPropagation?.(); quick(p); }} style={({ pressed }) => ({ height: 30, paddingHorizontal: 11, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: pressed ? fx.inkDeep : K.forest })}>
                <Icon name="check" size={12} color={fx.cream} stroke={2.8} /><T size={12.5} weight="bold" color={fx.cream}>hired them</T>
              </Pressable>
            )}
          </Row>
          {openId === p.id ? (
            <View style={{ gap: 8 }}>
              {p.about ? <T size={14} color={K.ink} asis>{p.about}</T> : null}
              {p.notes.map((n, i) => <View key={i} style={{ padding: 10, borderRadius: rad.md, backgroundColor: "#F7F1E7" }}><T size={13.5} color={K.ink} asis>{n.job ? <T size={13.5} weight="bold" color={K.ink} asis>{n.job} · </T> : null}{n.note}</T><T size={11.5} color={K.muted}>{n.name} · {ago(n.at)}</T></View>)}
              <Row gap={8}>
                {p.phone ? <Button small kind="outline" icon="phone" label="call" style={{ flex: 1 }} onPress={() => Linking.openURL(`tel:${p.phone}`)} /> : null}
                {p.website ? <Button small kind="outline" label="website" style={{ flex: 1 }} onPress={() => Linking.openURL(/^https?:/.test(p.website!) ? p.website! : `https://${p.website}`)} /> : null}
                <Button small label={p.mine ? "add details" : "vouch with details"} style={{ flex: 1 }} onPress={() => { setVouch(p); setV({ again: true, fair: 2, note: "", job: "" }); }} />
              </Row>
            </View>
          ) : null}
        </Pressable>
      ))}
      <Button kind="soft" icon="plus" label="add someone you've hired" onPress={() => setAdd(true)} />
      <Sheet open={add} onClose={() => setAdd(false)} title="add a local pro" sub="someone you've actually hired">
        <TextInput maxFontSizeMultiplier={1.3} value={f.name} onChangeText={(x) => setF({ ...f, name: x })} placeholder="business or person's name" placeholderTextColor={K.muted} maxLength={80} style={input} />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {TRADES.map(([k, l]) => <Pressable key={k} onPress={() => setF({ ...f, trade: k })} style={{ height: 32, paddingHorizontal: 11, borderRadius: rad.sm, justifyContent: "center", backgroundColor: f.trade === k ? K.forest : K.moss }}><T size={12.5} weight="bold" color={f.trade === k ? fx.cream : K.mossInk}>{l}</T></Pressable>)}
        </View>
        <TextInput maxFontSizeMultiplier={1.3} value={f.area} onChangeText={(x) => setF({ ...f, area: x })} placeholder="where they work · Troy and Albany" placeholderTextColor={K.muted} maxLength={60} style={input} />
        <Row gap={8}>
          <TextInput maxFontSizeMultiplier={1.3} value={f.phone} onChangeText={(x) => setF({ ...f, phone: x })} placeholder="phone" placeholderTextColor={K.muted} keyboardType="phone-pad" maxLength={30} style={[input, { flex: 1 }]} />
          <TextInput maxFontSizeMultiplier={1.3} value={f.website} onChangeText={(x) => setF({ ...f, website: x })} placeholder="website" placeholderTextColor={K.muted} autoCapitalize="none" maxLength={200} style={[input, { flex: 1 }]} />
        </Row>
        <Button label="add, then vouch" disabled={f.name.trim().length < 2} onPress={async () => { try { await api.addLocalPro({ ...f, name: f.name.trim() } as never); setAdd(false); qc.invalidateQueries({ queryKey: ["localPros"] }); toast("added · tap them to vouch"); setF({ name: "", trade: "painter", area: "", phone: "", website: "", about: "" }); } catch (e) { toast(friendlyError(e)); } }} />
      </Sheet>
      <Sheet open={!!vouch} onClose={() => setVouch(null)} title={vouch ? `vouch for ${vouch.name}` : ""}>
        <T size={13.5} weight="bold" color={K.muted}>would you hire them again?</T>
        <Row gap={8}>{[true, false].map((x) => <Pressable key={String(x)} onPress={() => setV({ ...v, again: x })} style={{ flex: 1, height: 42, borderRadius: rad.md, alignItems: "center", justifyContent: "center", backgroundColor: v.again === x ? K.forest : K.moss }}><T size={14} weight="bold" color={v.again === x ? fx.cream : K.mossInk}>{x ? "yes" : "no"}</T></Pressable>)}</Row>
        <T size={13.5} weight="bold" color={K.muted}>the price was</T>
        <Row gap={8}>{([[1, "pricey"], [2, "fair"], [3, "a deal"]] as [number, string][]).map(([n, l]) => <Pressable key={n} onPress={() => setV({ ...v, fair: n })} style={{ flex: 1, height: 42, borderRadius: rad.md, alignItems: "center", justifyContent: "center", backgroundColor: v.fair === n ? K.forest : K.moss }}><T size={14} weight="bold" color={v.fair === n ? fx.cream : K.mossInk}>{l}</T></Pressable>)}</Row>
        <TextInput maxFontSizeMultiplier={1.3} value={v.job} onChangeText={(x) => setV({ ...v, job: x })} placeholder="what they did · fixed our basement leak" placeholderTextColor={K.muted} maxLength={60} style={input} />
        <TextInput maxFontSizeMultiplier={1.3} value={v.note} onChangeText={(x) => setV({ ...v, note: x })} placeholder="anything neighbors should know" placeholderTextColor={K.muted} multiline maxLength={280} style={[input, { minHeight: 70, paddingTop: 12 }]} />
        <Button label="vouch" onPress={async () => { try { await api.vouchPro(vouch!.id, { again: v.again, fair: v.fair, note: v.note.trim() || null, job: v.job.trim() || null }); setVouch(null); qc.invalidateQueries({ queryKey: ["localPros"] }); } catch (e) { toast(friendlyError(e)); } }} />
      </Sheet>
    </>
  );
}

function Guide() {
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["townGuide"], queryFn: api.townGuide });
  const [kind, setKind] = useState<string>("all");
  const [add, setAdd] = useState(false);
  const [f, setF] = useState({ title: "", kind: "festival", when_text: "", where_text: "", blurb: "", months: [] as number[] });
  const m = new Date().getMonth() + 1;
  const soon = (g: api.GuideItem) => g.months.length > 0 && (g.months.includes(m) || g.months.includes((m % 12) + 1));
  const all = (q.data ?? []).filter((g) => kind === "all" || g.kind === kind);
  const now = all.filter(soon), rest = all.filter((g) => !soon(g));
  const card = (g: api.GuideItem, hot: boolean) => (
    <View key={g.id} style={[box, { gap: 6, borderColor: hot ? K.amber : K.line }]}>
      <Row gap={8}>
        <T size={16} weight="black" color={K.ink} asis style={{ flex: 1 }}>{g.title}</T>
        {hot ? <View style={{ paddingHorizontal: 8, height: 22, borderRadius: rad.sm, backgroundColor: K.amber, justifyContent: "center" }}><T size={11} weight="black" color={K.amberInk}>coming up</T></View> : null}
      </Row>
      <T size={12.5} weight="bold" color={K.mossInk} asis>{[g.when_text, g.where_text].filter(Boolean).join(" · ")}</T>
      {g.blurb ? <T size={14} color={K.ink} asis>{g.blurb}</T> : null}
      {g.months.length && g.months.length < 12 ? <T size={11.5} color={K.muted}>{g.months.map((x) => MONTHS[x - 1]).join(", ")}</T> : null}
    </View>
  );
  return (
    <>
      <View style={[box, { backgroundColor: fx.butter, borderColor: fx.butter, gap: 6 }]}>
        <T size={18} weight="black" color={K.amberInk}>what's on around here, all year</T>
        <T size={14} color={K.amberInk}>where the fireworks are on the fourth, which beach is worth the drive, the festivals and leagues locals know about. not just museums.</T>
      </View>
      <Chips list={GUIDE} value={kind as never} onChange={setKind} />
      {q.isLoading ? <Loading /> : (
        <>
          {now.length ? <T size={13} weight="black" color={K.amberInk}>this time of year</T> : null}
          {now.map((g) => card(g, true))}
          {rest.length ? <T size={13} weight="black" color={K.muted}>the rest of the year</T> : null}
          {rest.map((g) => card(g, false))}
        </>
      )}
      <Button kind="soft" icon="plus" label="add something" onPress={() => setAdd(true)} />
      <Sheet open={add} onClose={() => setAdd(false)} title="add to the guide">
        <TextInput maxFontSizeMultiplier={1.3} value={f.title} onChangeText={(x) => setF({ ...f, title: x })} placeholder="e.g. Lansingburgh rec soccer" placeholderTextColor={K.muted} maxLength={80} style={input} />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {GUIDE.map(([k, l]) => <Pressable key={k} onPress={() => setF({ ...f, kind: k })} style={{ height: 32, paddingHorizontal: 11, borderRadius: rad.sm, justifyContent: "center", backgroundColor: f.kind === k ? K.forest : K.moss }}><T size={12.5} weight="bold" color={f.kind === k ? fx.cream : K.mossInk}>{l}</T></Pressable>)}
        </View>
        <Row gap={8}>
          <TextInput maxFontSizeMultiplier={1.3} value={f.when_text} onChangeText={(x) => setF({ ...f, when_text: x })} placeholder="when · every sunday" placeholderTextColor={K.muted} maxLength={80} style={[input, { flex: 1 }]} />
          <TextInput maxFontSizeMultiplier={1.3} value={f.where_text} onChangeText={(x) => setF({ ...f, where_text: x })} placeholder="where" placeholderTextColor={K.muted} maxLength={80} style={[input, { flex: 1 }]} />
        </Row>
        <TextInput maxFontSizeMultiplier={1.3} value={f.blurb} onChangeText={(x) => setF({ ...f, blurb: x })} placeholder="why it's worth it" placeholderTextColor={K.muted} multiline maxLength={240} style={[input, { minHeight: 70, paddingTop: 12 }]} />
        <T size={13} weight="bold" color={K.muted}>which months · none for all year</T>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 5 }}>
          {MONTHS.map((l, i) => { const on = f.months.includes(i + 1); return <Pressable key={l} onPress={() => setF({ ...f, months: on ? f.months.filter((x) => x !== i + 1) : [...f.months, i + 1] })} style={{ width: 46, height: 32, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", backgroundColor: on ? K.forest : K.moss }}><T size={12} weight="bold" color={on ? fx.cream : K.mossInk}>{l}</T></Pressable>; })}
        </View>
        <Button label="add" disabled={f.title.trim().length < 3} onPress={async () => { try { await api.addGuideItem({ ...f, title: f.title.trim() } as never); setAdd(false); qc.invalidateQueries({ queryKey: ["townGuide"] }); setF({ title: "", kind: "festival", when_text: "", where_text: "", blurb: "", months: [] }); } catch (e) { toast(friendlyError(e)); } }} />
      </Sheet>
    </>
  );
}
