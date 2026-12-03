import { router } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Linking, Platform, Pressable, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, type IconName } from "@/components/Icon";
import { Avatar, Button, Empty, Loading, Row, Sheet, T, useToast } from "@/components/ui";
import { useSideSwipe } from "@/components/gestures";
import { SpaceMenu } from "@/components/SpaceMenu";
import { setCommunityMode } from "@/lib/community";
import { useIsAdmin, useSchool, useServices } from "@/hooks/data";
import * as api from "@/lib/api";
import { ago } from "@/lib/format";
import { friendlyError } from "@/lib/supabase";
import { fonts } from "@/lib/theme";

// The town side has its own look: forest and moss instead of campus cream and pink, so it never reads as campus.
const K = { bg: "#F3F1EA", forest: "#2F4A3A", moss: "#DCE5D2", mossInk: "#3E5A47", amber: "#E9B978", amberInk: "#7A4F14", card: "#FFFEF9", ink: "#24302A", muted: "#6B7A70", line: "#D4DBCF" };

const TRADES: [string, string][] = [["painter", "painters"], ["plumber", "plumbers"], ["electrician", "electricians"], ["contractor", "contractors"], ["roofer", "roofers"], ["handyman", "handymen"], ["cleaner", "cleaners"], ["landscaper", "landscaping"], ["movers", "movers"], ["hvac", "heating & ac"], ["auto", "auto"], ["other", "other"]];
const JOBS: [string, string, IconName][] = [["help", "a hand", "people"], ["yard", "yard & snow", "pin"], ["moving", "moving", "box"], ["painting", "painting", "edit"], ["cleaning", "cleaning", "star"], ["tutoring", "tutoring", "cap"], ["childcare", "babysitting", "smile"], ["tech", "tech help", "tool"], ["parttime", "part-time shift", "bank"], ["other", "other", "more"]];
const GUIDE: [string, string][] = [["holiday", "holidays"], ["outdoors", "beaches & outdoors"], ["market", "markets"], ["festival", "festivals"], ["club", "local clubs & leagues"], ["other", "other"]];
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

type Page = "home" | "jobs" | "pros" | "guide";
const PAGES: [Page, string, IconName][] = [["home", "home", "home"], ["pros", "pros", "verified"], ["jobs", "jobs", "dollar"], ["guide", "what's on", "cal"]];

/** The Troy community, for admins while it takes shape. Same shape as the campus app (pages along a bar at the
 *  bottom, swipe between them) in its own forest-and-moss look: home, jobs, trusted pros, and what's on. */
export function CommunityApp() {
  const insets = useSafeAreaInsets();
  const admin = useIsAdmin();
  const school = useSchool();
  const town = (school.data?.city ?? "troy").split(",")[0].toLowerCase();
  const [page, setPage] = useState<Page>("home");
  const [trade0, setTrade0] = useState("all");
  const [menu, setMenu] = useState(false);
  const i = PAGES.findIndex(([k]) => k === page);
  const side = useSideSwipe(i < PAGES.length - 1 ? () => setPage(PAGES[i + 1][0]) : null, i > 0 ? () => setPage(PAGES[i - 1][0]) : null);
  // only admins can be in here; anyone else is sent back to their school
  useEffect(() => { if (admin.data === false) setCommunityMode(false); }, [admin.data]);
  if (admin.isLoading) return <View style={{ flex: 1, backgroundColor: K.bg }}><Loading /></View>;
  if (!admin.data) return <View style={{ flex: 1, backgroundColor: K.bg, paddingTop: insets.top + 40 }}><Empty title="not open yet" sub="the town side is coming later" /></View>;
  const sub: Record<Page, string> = {
    home: "who your neighbors actually hire, students who'll help out, and what's on around here.",
    jobs: "neighbors who need a hand, local shops with shifts, and students you can hire.",
    pros: "painters, plumbers and contractors neighbors have used and would hire again.",
    guide: "fireworks, beaches, festivals and leagues, all year.",
  };
  return (
    <View style={{ flex: 1, backgroundColor: K.bg }} {...side.handlers}>
      <ScrollView key={page} contentContainerStyle={{ paddingBottom: 140 + insets.bottom }}>
        <View style={{ backgroundColor: K.forest, paddingTop: insets.top + 10, paddingHorizontal: 18, paddingBottom: page === "home" ? 26 : 20, gap: page === "home" ? 14 : 8, borderBottomLeftRadius: 28, borderBottomRightRadius: 28 }}>
          {/* the town's name is the switcher, same as the school name on campus: tap it to go back to a school */}
          <Row style={{ justifyContent: "space-between" }}>
            <Pressable accessibilityRole="button" accessibilityLabel={`${town} community, switch`} onPress={() => setMenu(true)} hitSlop={8} style={{ flexDirection: "row", alignItems: "center", gap: 7, height: 40 }}>
              <T size={15} weight="black" color="#F3F1EA">{town} community</T>
              <View style={{ transform: [{ rotate: "90deg" }] }}><Icon name="chevron" size={12} color="#C9D6CC" stroke={2.6} /></View>
            </Pressable>
            <View style={{ paddingHorizontal: 10, height: 26, borderRadius: 8, backgroundColor: K.amber, justifyContent: "center" }}><T size={11.5} weight="black" color={K.amberInk}>admin preview</T></View>
          </Row>
          <T size={page === "home" ? 44 : 32} weight="display" color="#F3F1EA" style={{ letterSpacing: -1.2 }}>{page === "home" ? town : PAGES[i][1]}</T>
          <T size={page === "home" ? 15 : 14} color="#C9D6CC">{sub[page]}</T>
        </View>
        <View style={{ paddingHorizontal: 14, paddingTop: 14, gap: 12 }}>
          {page === "home" ? <Home go={(p, t) => { setTrade0(t ?? "all"); setPage(p); }} /> : page === "jobs" ? <Hire /> : page === "pros" ? <Pros trade0={trade0} /> : <Guide />}
        </View>
      </ScrollView>
      {/* the page bar, like campus: a floating pill along the bottom */}
      <View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, bottom: Math.max(insets.bottom - 16, 12), alignItems: "center" }}>
        <View style={{ flexDirection: "row", padding: 5, gap: 2, borderRadius: 26, backgroundColor: "rgba(47,74,58,0.94)", shadowColor: "#0f1a14", shadowOpacity: 0.3, shadowRadius: 18, shadowOffset: { width: 0, height: 6 }, ...(Platform.OS === "web" ? ({ backdropFilter: "blur(16px)", WebkitBackdropFilter: "blur(16px)" } as object) : null) }}>
          {PAGES.map(([k, l, ic]) => {
            const on = k === page;
            return (
              <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={l} onPress={() => setPage(k)} style={{ width: 78, height: 54, borderRadius: 21, alignItems: "center", justifyContent: "center", gap: 3, backgroundColor: on ? "rgba(220,229,210,0.18)" : "transparent" }}>
                <Icon name={ic} size={19} color={on ? "#F3F1EA" : "#A9BBAE"} />
                <T size={11.5} weight="bold" color={on ? "#F3F1EA" : "#A9BBAE"}>{l}</T>
              </Pressable>
            );
          })}
        </View>
      </View>
      <SpaceMenu open={menu} onClose={() => setMenu(false)} />
    </View>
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
          <Pressable key={k} onPress={() => go("pros", k)} style={({ pressed }) => ({ height: 34, paddingHorizontal: 12, borderRadius: 17, justifyContent: "center", backgroundColor: pressed ? K.line : K.moss })}><T size={13} weight="bold" color={K.mossInk}>{l}</T></Pressable>
        ))}
      </View>
      {(pros.data ?? []).slice(0, 3).map((p) => (
        <Pressable key={p.id} onPress={() => go("pros", p.trade)} style={[box, { flexDirection: "row", alignItems: "center", gap: 12 }]}>
          <View style={{ width: 42, height: 42, borderRadius: 12, backgroundColor: K.moss, alignItems: "center", justifyContent: "center" }}><Icon name="verified" size={18} color={K.mossInk} /></View>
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
                <Avatar name={sv.provider?.full_name ?? "?"} path={sv.provider?.avatar_path} size={40} />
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
        <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: j.business ? "#F5E6CC" : K.moss, alignItems: "center", justifyContent: "center" }}><Icon name={meta[2]} size={18} color={j.business ? K.amberInk : K.mossInk} /></View>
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

const box = { padding: 14, borderRadius: 18, backgroundColor: K.card, borderWidth: 1, borderColor: K.line } as const;
const input = { minHeight: 46, borderRadius: 12, paddingHorizontal: 12, backgroundColor: "#ECEFE6", fontSize: 16, color: K.ink, fontFamily: fonts.body } as const;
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
              <Avatar name={sv.provider?.full_name ?? "?"} path={sv.provider?.avatar_path} size={44} />
              <View style={{ flex: 1 }}><T size={15} weight="black" color={K.ink} asis lines={1}>{sv.title}</T><T size={12.5} color={K.muted} asis lines={1}>{sv.provider?.full_name} · {sv.category}</T></View>
              <T size={16} weight="display" color={K.mossInk}>{sv.price_cents ? `$${Math.round(sv.price_cents / 100)}` : "ask"}</T>
            </Pressable>
          ))}
        </>
      ) : null}
      <Sheet open={open} onClose={() => setOpen(false)} title="post a job" sub="what needs doing, roughly what you'll pay, and how to reach you">
        <TextInput value={f.title} onChangeText={(v) => setF({ ...f, title: v })} placeholder="e.g. rake the front yard" placeholderTextColor={K.muted} maxLength={80} style={input} />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {JOBS.map(([k, l]) => <Pressable key={k} onPress={() => setF({ ...f, kind: k })} style={{ height: 32, paddingHorizontal: 11, borderRadius: 16, justifyContent: "center", backgroundColor: f.kind === k ? K.forest : K.moss }}><T size={12.5} weight="bold" color={f.kind === k ? "#F3F1EA" : K.mossInk}>{l}</T></Pressable>)}
        </View>
        <TextInput value={f.details} onChangeText={(v) => setF({ ...f, details: v })} placeholder="details · how big, anything to bring" placeholderTextColor={K.muted} multiline maxLength={600} style={[input, { minHeight: 80, paddingTop: 12 }]} />
        <Row gap={8}>
          <TextInput value={f.pay_text} onChangeText={(v) => setF({ ...f, pay_text: v })} placeholder="pay · $40" placeholderTextColor={K.muted} maxLength={40} style={[input, { flex: 1 }]} />
          <TextInput value={f.when_text} onChangeText={(v) => setF({ ...f, when_text: v })} placeholder="when · sat morning" placeholderTextColor={K.muted} maxLength={60} style={[input, { flex: 1 }]} />
        </Row>
        <TextInput value={f.area} onChangeText={(v) => setF({ ...f, area: v })} placeholder="area · Lansingburgh" placeholderTextColor={K.muted} maxLength={60} style={input} />
        <TextInput value={f.contact} onChangeText={(v) => setF({ ...f, contact: v })} placeholder="how to reach you" placeholderTextColor={K.muted} maxLength={80} style={input} />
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
      <View style={{ minHeight: 48, borderRadius: 14, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 13, backgroundColor: K.card, borderWidth: 1, borderColor: K.line }}>
        <Icon name="search" size={17} color={K.mossInk} />
        <TextInput accessibilityLabel="Search pros" value={find} onChangeText={setFind} placeholder="painter, basement leak, movers…" placeholderTextColor={K.muted} style={{ flex: 1, minHeight: 46, fontSize: 16, color: K.ink, fontFamily: fonts.body }} />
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
            {p.again != null ? <View style={{ paddingHorizontal: 9, height: 24, borderRadius: 8, backgroundColor: K.moss, justifyContent: "center" }}><T size={12} weight="bold" color={K.mossInk}>{p.again}% would hire again</T></View> : null}
            {p.fair != null ? <View style={{ paddingHorizontal: 9, height: 24, borderRadius: 8, backgroundColor: "#F5E6CC", justifyContent: "center" }}><T size={12} weight="bold" color={K.amberInk}>{p.fair >= 2.5 ? "a good deal" : p.fair >= 1.6 ? "fair price" : "on the pricey side"}</T></View> : null}
            <View style={{ flex: 1 }} />
            {p.mine ? <Row gap={4}><Icon name="check" size={13} color={K.mossInk} stroke={2.8} /><T size={12.5} weight="bold" color={K.mossInk}>you vouched</T></Row> : (
              <Pressable accessibilityLabel={`I've hired ${p.name} and would again`} onPress={(e) => { e.stopPropagation?.(); quick(p); }} style={({ pressed }) => ({ height: 30, paddingHorizontal: 11, borderRadius: 10, flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: pressed ? "#253b2e" : K.forest })}>
                <Icon name="check" size={12} color="#F3F1EA" stroke={2.8} /><T size={12.5} weight="bold" color="#F3F1EA">hired them</T>
              </Pressable>
            )}
          </Row>
          {openId === p.id ? (
            <View style={{ gap: 8 }}>
              {p.about ? <T size={14} color={K.ink} asis>{p.about}</T> : null}
              {p.notes.map((n, i) => <View key={i} style={{ padding: 10, borderRadius: 12, backgroundColor: "#F1F3EC" }}><T size={13.5} color={K.ink} asis>{n.job ? <T size={13.5} weight="bold" color={K.ink} asis>{n.job} · </T> : null}{n.note}</T><T size={11.5} color={K.muted}>{n.name} · {ago(n.at)}</T></View>)}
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
        <TextInput value={f.name} onChangeText={(x) => setF({ ...f, name: x })} placeholder="business or person's name" placeholderTextColor={K.muted} maxLength={80} style={input} />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {TRADES.map(([k, l]) => <Pressable key={k} onPress={() => setF({ ...f, trade: k })} style={{ height: 32, paddingHorizontal: 11, borderRadius: 16, justifyContent: "center", backgroundColor: f.trade === k ? K.forest : K.moss }}><T size={12.5} weight="bold" color={f.trade === k ? "#F3F1EA" : K.mossInk}>{l}</T></Pressable>)}
        </View>
        <TextInput value={f.area} onChangeText={(x) => setF({ ...f, area: x })} placeholder="where they work · Troy and Albany" placeholderTextColor={K.muted} maxLength={60} style={input} />
        <Row gap={8}>
          <TextInput value={f.phone} onChangeText={(x) => setF({ ...f, phone: x })} placeholder="phone" placeholderTextColor={K.muted} keyboardType="phone-pad" maxLength={30} style={[input, { flex: 1 }]} />
          <TextInput value={f.website} onChangeText={(x) => setF({ ...f, website: x })} placeholder="website" placeholderTextColor={K.muted} autoCapitalize="none" maxLength={200} style={[input, { flex: 1 }]} />
        </Row>
        <Button label="add, then vouch" disabled={f.name.trim().length < 2} onPress={async () => { try { await api.addLocalPro({ ...f, name: f.name.trim() } as never); setAdd(false); qc.invalidateQueries({ queryKey: ["localPros"] }); toast("added · tap them to vouch"); setF({ name: "", trade: "painter", area: "", phone: "", website: "", about: "" }); } catch (e) { toast(friendlyError(e)); } }} />
      </Sheet>
      <Sheet open={!!vouch} onClose={() => setVouch(null)} title={vouch ? `vouch for ${vouch.name}` : ""}>
        <T size={13.5} weight="bold" color={K.muted}>would you hire them again?</T>
        <Row gap={8}>{[true, false].map((x) => <Pressable key={String(x)} onPress={() => setV({ ...v, again: x })} style={{ flex: 1, height: 42, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: v.again === x ? K.forest : K.moss }}><T size={14} weight="bold" color={v.again === x ? "#F3F1EA" : K.mossInk}>{x ? "yes" : "no"}</T></Pressable>)}</Row>
        <T size={13.5} weight="bold" color={K.muted}>the price was</T>
        <Row gap={8}>{([[1, "pricey"], [2, "fair"], [3, "a deal"]] as [number, string][]).map(([n, l]) => <Pressable key={n} onPress={() => setV({ ...v, fair: n })} style={{ flex: 1, height: 42, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: v.fair === n ? K.forest : K.moss }}><T size={14} weight="bold" color={v.fair === n ? "#F3F1EA" : K.mossInk}>{l}</T></Pressable>)}</Row>
        <TextInput value={v.job} onChangeText={(x) => setV({ ...v, job: x })} placeholder="what they did · fixed our basement leak" placeholderTextColor={K.muted} maxLength={60} style={input} />
        <TextInput value={v.note} onChangeText={(x) => setV({ ...v, note: x })} placeholder="anything neighbors should know" placeholderTextColor={K.muted} multiline maxLength={280} style={[input, { minHeight: 70, paddingTop: 12 }]} />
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
        {hot ? <View style={{ paddingHorizontal: 8, height: 22, borderRadius: 7, backgroundColor: K.amber, justifyContent: "center" }}><T size={11} weight="black" color={K.amberInk}>coming up</T></View> : null}
      </Row>
      <T size={12.5} weight="bold" color={K.mossInk} asis>{[g.when_text, g.where_text].filter(Boolean).join(" · ")}</T>
      {g.blurb ? <T size={14} color={K.ink} asis>{g.blurb}</T> : null}
      {g.months.length && g.months.length < 12 ? <T size={11.5} color={K.muted}>{g.months.map((x) => MONTHS[x - 1]).join(", ")}</T> : null}
    </View>
  );
  return (
    <>
      <View style={[box, { backgroundColor: "#F5E6CC", borderColor: "#F5E6CC", gap: 6 }]}>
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
        <TextInput value={f.title} onChangeText={(x) => setF({ ...f, title: x })} placeholder="e.g. Lansingburgh rec soccer" placeholderTextColor={K.muted} maxLength={80} style={input} />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {GUIDE.map(([k, l]) => <Pressable key={k} onPress={() => setF({ ...f, kind: k })} style={{ height: 32, paddingHorizontal: 11, borderRadius: 16, justifyContent: "center", backgroundColor: f.kind === k ? K.forest : K.moss }}><T size={12.5} weight="bold" color={f.kind === k ? "#F3F1EA" : K.mossInk}>{l}</T></Pressable>)}
        </View>
        <Row gap={8}>
          <TextInput value={f.when_text} onChangeText={(x) => setF({ ...f, when_text: x })} placeholder="when · every sunday" placeholderTextColor={K.muted} maxLength={80} style={[input, { flex: 1 }]} />
          <TextInput value={f.where_text} onChangeText={(x) => setF({ ...f, where_text: x })} placeholder="where" placeholderTextColor={K.muted} maxLength={80} style={[input, { flex: 1 }]} />
        </Row>
        <TextInput value={f.blurb} onChangeText={(x) => setF({ ...f, blurb: x })} placeholder="why it's worth it" placeholderTextColor={K.muted} multiline maxLength={240} style={[input, { minHeight: 70, paddingTop: 12 }]} />
        <T size={13} weight="bold" color={K.muted}>which months · none for all year</T>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 5 }}>
          {MONTHS.map((l, i) => { const on = f.months.includes(i + 1); return <Pressable key={l} onPress={() => setF({ ...f, months: on ? f.months.filter((x) => x !== i + 1) : [...f.months, i + 1] })} style={{ width: 46, height: 32, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: on ? K.forest : K.moss }}><T size={12} weight="bold" color={on ? "#F3F1EA" : K.mossInk}>{l}</T></Pressable>; })}
        </View>
        <Button label="add" disabled={f.title.trim().length < 3} onPress={async () => { try { await api.addGuideItem({ ...f, title: f.title.trim() } as never); setAdd(false); qc.invalidateQueries({ queryKey: ["townGuide"] }); setF({ title: "", kind: "festival", when_text: "", where_text: "", blurb: "", months: [] }); } catch (e) { toast(friendlyError(e)); } }} />
      </Sheet>
    </>
  );
}
