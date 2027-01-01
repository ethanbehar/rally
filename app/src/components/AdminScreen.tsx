import { SideMenu } from "@/components/SideMenu";
import { useWide } from "@/lib/wide";
import ClubBuilder from "../../app/club-builder";
import CreatorBuilder from "../../app/creator-builder";
import BizAdmin from "../../app/biz-admin";
import QuestAdmin from "../../app/quest-admin";
import EggAdmin from "../../app/egg-admin";
import { adminClubAsks } from "@/lib/api/claims";
import { ProofLine } from "@/components/ProofLine";
import { Toggle } from "@/components/ui";
import { Tag } from "@/components/Tag";
import { FoundingAdmin } from "@/components/Founding";
import { polished, pol } from "@/lib/frost";
import { LifePanel } from "@/components/LifePanel";
import { DrawPanel } from "@/components/DrawPanel";
import { LookPanel } from "@/components/LookPanel";
import { router, useLocalSearchParams } from "expo-router";
import { ErrorsPanel } from "@/components/ErrorsPanel";
import { Icon, type IconName } from "@/components/Icon";
import { UsagePanel } from "@/components/UsagePanel";
import { OrgReviewGuide } from "@/components/OrgReviewGuide";
import { QuotesPanel, SuggestionsPanel } from "@/components/SuggestionsPanel";
import { GroupsPanel } from "@/components/GroupsPanel";
import { MilestonesPanel } from "@/components/MilestonesPanel";
import { ImportPanel } from "@/components/ImportPanel";
import { SchoolMapSheet } from "@/components/SchoolMapSheet";
import { TipsPanel } from "@/components/TipBox";
import { ContentPanel } from "@/components/ContentPanel";
import { TwoStep } from "@/components/TwoStep";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Alert, Linking, Pressable, ScrollView, View } from "react-native";
import { ActionList, Avatar, Button, Card, Embedded, Empty, Field, Loading, Row, Screen, Segmented, Sheet, T, useToast } from "@/components/ui";
import { useIsAdmin, useModOrgs, useModQueue, useSchool } from "@/hooks/data";
import * as api from "@/lib/api";
import { ago } from "@/lib/format";
import * as ImagePicker from "expo-image-picker";
import * as Clipboard from "expo-clipboard";
import { friendlyError, publicUrl, signedUrl, uploadImage } from "@/lib/supabase";
import { Image } from "expo-image";
import { useColors, rad, fx } from "@/lib/theme";

const REASON: Record<api.ReportReason, string> = { photo: "not their photo", name: "not their real name", not_student: "not a student", harassment: "harassment", spam: "spam", unsafe: "unsafe", other: "other" };
const LINK: Partial<Record<api.ModReport["target_type"], string>> = { profile: "/u/", event: "/event/", post: "/post/", task: "/task/", org: "/org/" };

/** Moderation for people in the admins table: reports and new orgs. */
type Tab = "reports" | "orgs" | "news" | "schools" | "ras" | "usage" | "errors" | "incoming" | "team" | "potw" | "drop" | "content" | "tools" | "log" | "automod" | "groups" | "ideas" | "quotes" | "milestones" | "import" | "tips" | "look" | "drawing" | "life" | "home" | "people" | "founding" | "clubs" | "booking" | "biz" | "quests" | "eggs" | "join" | "todo";
/** what each panel is called when two share a tab */
const PAGE_NAME: Partial<Record<Tab, string>> = { drop: "daily drop", potw: "photo of the week", ideas: "suggestions", tips: "tips", look: "banner", quotes: "duck quotes", drawing: "drawing", import: "add events", life: "campus life", join: "who can join", schools: "waitlists and new schools", incoming: "incoming students", founding: "founding members", team: "admins and mods", ras: "RAs", orgs: "new orgs", news: "who can post news", milestones: "milestones", groups: "groups", quests: "quests", eggs: "golden egg hunt", log: "changes", errors: "app errors" };

/** Admin is five pages. Each has a few tabs, and a tab can hold two or three panels one under the other. */
type HubTab = [label: string, panels: Tab[], adminOnly: boolean, icon: IconName];
type Hub = { k: string; /** its name in a computer's menu */ short: string; title: string; icon: IconName; tabs: HubTab[] };
// sorted by what you came to do: answer people, fill rally up, run today's extras, manage who's on it, see how it's going
const HUBS: Hub[] = [
  { k: "todo", short: "answer", title: "reports, new orgs, and ideas", icon: "bell", tabs: [["everything", ["todo"], false, "list"], ["reports", ["reports", "automod"], false, "flag"], ["new orgs and news", ["orgs", "news"], false, "megaphone"], ["ideas", ["ideas", "tips"], false, "star"]] },
  { k: "fill", short: "add to rally", title: "events, clubs, creators, and businesses", icon: "plus", tabs: [["events", ["import", "life"], false, "cal"], ["clubs", ["clubs"], true, "people"], ["creators and services", ["booking"], true, "music"], ["businesses", ["biz"], false, "dollar"]] },
  { k: "see", short: "home page", title: "banner, daily drop, and quests", icon: "image", tabs: [["banner", ["look", "quotes", "drawing"], false, "image"], ["daily drop", ["drop", "potw"], false, "ask"], ["quests", ["quests", "eggs"], true, "compass"]] },
  { k: "people", short: "people and setup", title: "sign-ups, team, and campus setup", icon: "people", tabs: [["sign-ups", ["join", "schools"], true, "addfriend"], ["find someone", ["people"], false, "search"], ["team", ["team"], true, "shield"], ["RAs", ["ras"], false, "home"], ["incoming and founding", ["incoming", "founding"], true, "handshake"], ["campus setup", ["tools"], false, "cap"]] },
  { k: "numbers", short: "how it's going", title: "numbers, milestones, and changes", icon: "chart", tabs: [["usage", ["usage"], false, "chart"], ["what people like", ["content"], false, "heart"], ["milestones", ["milestones", "groups"], false, "rocket"], ["changes", ["log", "errors"], false, "clock"]] },
];
const ADMIN_ONLY: Tab[] = ["team", "errors", "join", "schools", "incoming", "founding", "quests", "eggs", "clubs", "booking"];

export default function Admin() {
  const c = useColors();
  const toast = useToast();
  const { tab: tabIn, as: asIn } = useLocalSearchParams<{ tab?: string; as?: string }>();
  const [allowAddr, setAllowAddr] = useState("");
  const [allowWhy, setAllowWhy] = useState("");
  const allowed = useQuery({ queryKey: ["allowedEmails"], queryFn: api.allowedEmails, enabled: tabIn === "join" || tabIn === "schools" });
  const signups = useQuery({ queryKey: ["signupsOpen"], queryFn: api.signupsOpen, enabled: tabIn === "join" || tabIn === "schools" });
  const qc = useQueryClient();
  const admin = useIsAdmin();
  const wide = useWide();
  const role = useQuery({ queryKey: ["myRole"], queryFn: api.myRole });
  const tips = useQuery({ queryKey: ["tips"], queryFn: api.tipsList });
  const waitingDraw = useQuery({ queryKey: ["drawingsPending"], queryFn: api.drawingsPending });
  const schoolQ = useSchool();
  const [mapOpen, setMapOpen] = useState(false);
  const [focusOpen, setFocusOpen] = useState(false);
  const qcFocus = useQueryClient();
  // an admin can look at exactly what a campus moderator sees (?as=mod): same pages, same limits on screen
  const previewMod = role.data === "admin" && asIn === "mod";
  const isMod = role.data === "mod" || previewMod;   // the mod tools for one school; everything else here is for admins
  // the school's own settings (name, type, map, how clubs get paid), the team and who gets let in are for admins. an
  // admin looking at the mod view sees what a mod sees, so nothing here works "by accident" because they're an admin
  const full = !!admin.data && !isMod;
  const team = useQuery({ queryKey: ["adminTeam"], queryFn: api.adminTeam, enabled: role.data === "admin" });
  const [modAddr, setModAddr] = useState("");
  const [themeOpen, setThemeOpen] = useState(false);
  const [theme, setTheme] = useState("");
  // each page is its own address, so back (the arrow, a swipe, the browser) goes to the admin home
  const tab: Tab = tabIn && ["todo", "clubs", "booking", "biz", "quests", "eggs", "join", "founding", "people", "life", "look", "drawing", "tips", "milestones", "import", "groups", "news", "orgs", "usage", "schools", "ras", "errors", "potw", "drop", "content", "tools", "team", "incoming", "log", "automod", "errors", "ideas", "quotes"].includes(tabIn) ? (tabIn as Tab) : "home";
  const setTab = (t: Tab) => router.push({ pathname: "/admin", params: { tab: t, ...(asIn ? { as: asIn } : {}) } } as never);
  const ras = useQuery({ queryKey: ["raRequests"], queryFn: api.raRequests, enabled: !!role.data });
  const [picked, setPicked] = useState<api.ModReport | null>(null);
  const news = useQuery({ queryKey: ["modNews"], queryFn: api.modNews });
  const boosts = useQuery({ queryKey: ["fundsBoostQueue"], queryFn: api.fundsBoostQueue });
  const wl = useQuery({ queryKey: ["waitlistAdmin"], queryFn: api.waitlistAdmin, enabled: role.data === "admin" });
  const [wlPick, setWlPick] = useState<api.WaitlistSchool | null>(null);
  const payQ = useQuery({ queryKey: ["schoolPay"], queryFn: api.schoolPay });
  const [eduOpen, setEduOpen] = useState(false);
  const [schEdit, setSchEdit] = useState<{ name: string; short: string; city: string } | null>(null);
  const [schDel, setSchDel] = useState(false);
  const [eduQ, setEduQ] = useState("");
  const edu = useQuery({ queryKey: ["eduSearch", eduQ.trim().toLowerCase()], queryFn: () => api.eduSearch(eduQ), enabled: eduOpen && eduQ.trim().length >= 2 });
  const setup = useQuery({ queryKey: ["schoolSetup"], queryFn: api.schoolSetup, enabled: role.data === "admin" && !previewMod });
  const shortOf = (name: string) => name.split(/\s+/).filter((x) => /^[A-Z]/.test(x) && !/^(of|the|at|and)$/i.test(x)).map((x) => x[0]).join("").slice(0, 6) || name.slice(0, 12);
  const [paySetOpen, setPaySetOpen] = useState(false);
  const [payForm, setPayForm] = useState<PayForm>({ on: false, acct: "", sid: "", digits: "", ways: ALL_WAYS });
  const [launchPay, setLaunchPay] = useState<PayForm>({ on: false, acct: "", sid: "", digits: "", ways: ALL_WAYS });
  const wlPeople = useQuery({ queryKey: ["waitlistPeople", wlPick?.key], queryFn: () => api.waitlistPeople(wlPick!.key), enabled: !!wlPick });
  const [launch, setLaunch] = useState<{ key: string; name: string; short: string; city: string } | null>(null);
  const [launching, setLaunching] = useState(false);
  const [asCat, setAsCat] = useState<Record<string, string>>({});
  const openNews = (news.data?.requests ?? []).filter((r) => r.open).length;
  const queue = useModQueue();
  const school = useSchool();
  const orgs = useModOrgs();
  const asks = useQuery({ queryKey: ["clubAsks"], queryFn: adminClubAsks, enabled: full });
  const proofs = useQuery({ queryKey: ["orgProofs"], queryFn: api.modOrgProofs, enabled: !!orgs.data?.length });
  const simQ = useQuery({ queryKey: ["campusSim"], queryFn: api.campusSim, staleTime: 600_000 });
  if (admin.isLoading || role.isLoading) return <Screen title="admin"><Loading /></Screen>;
  if (!role.data) return <Screen title="admin"><Empty quiet title="admins and moderators only" /></Screen>;
  // on the team, but this session hasn't done the second step yet
  if (role.data === "admin_2fa" || role.data === "mod_2fa") return <Screen title={role.data === "admin_2fa" ? "admin" : "campus mod"}><TwoStep role={role.data === "admin_2fa" ? "admin" : "mod"} /></Screen>;
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try { await fn(); qc.invalidateQueries({ queryKey: ["modQueue"] }); qc.invalidateQueries({ queryKey: ["modOrgs"] }); toast(ok); } catch (e) { toast(friendlyError(e)); }
    setPicked(null);
  };
  // one row per reported thing, newest first
  const seen = new Set<string>();
  const reports = (queue.data ?? []).filter((r) => { const k = r.target_type + r.target_id; if (seen.has(k)) return false; seen.add(k); return true; });

  // everything waiting, one under the other: a few of each, and "view all" for the rest
  const waitingView = () => {
    const rows: { k: Tab; label: string; n: number; items: { key: string; title: string; sub: string; onPress: () => void }[] }[] = [
      { k: "reports", label: "reports", n: reports.length, items: reports.slice(0, 3).map((r) => ({ key: r.id, title: r.summary ?? "(removed)", sub: `${r.target_type.replace("_", " ")} · ${REASON[r.reason]}${r.owner_name ? " · " + r.owner_name : ""}`, onPress: () => setPicked(r) })) },
      { k: "orgs", label: "new orgs", n: orgs.data?.length ?? 0, items: (orgs.data ?? []).slice(0, 3).map((o) => ({ key: o.id, title: o.name, sub: `${o.kind} · ${o.category}`, onPress: () => setTab("orgs") })) },
      { k: "news", label: "news access", n: openNews, items: (news.data?.requests ?? []).filter((r) => r.open).slice(0, 3).map((r) => ({ key: r.id, title: r.name, sub: r.category, onPress: () => setTab("news") })) },
      { k: "ras", label: "RAs", n: ras.data?.length ?? 0, items: (ras.data ?? []).slice(0, 3).map((r) => ({ key: r.id, title: r.user.full_name, sub: r.hall, onPress: () => setTab("ras") })) },
    ];
    rows.push({ k: "drawing", label: "drawings to approve", n: waitingDraw.data?.length ?? 0, items: [] }, { k: "tips", label: "ideas from students", n: tips.data?.length ?? 0, items: [] });
    const on = rows.filter((r) => r.n > 0);
    if (!on.length && !(asks.data ?? []).length) return <Row gap={10} style={{ padding: 14, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.edge }}><Icon name="check" size={16} color={c.muted2} /><T size={14.5} weight="bold">nothing right now</T></Row>;
    return (
      <View style={{ gap: 10 }}>
        {(asks.data ?? []).length ? (
          <Pressable accessibilityRole="button" onPress={() => setTab("clubs")} style={({ pressed }) => ({ padding: 14, gap: 2, borderRadius: rad.lg, borderWidth: 1, borderColor: c.edge, backgroundColor: pressed ? c.press : c.card })}>
            <Row gap={8}><T size={15} weight="black" asis style={{ flex: 1 }}>asking for their club<T size={13} weight="black" color={c.alert}>{"  " + asks.data!.length}</T></T><Icon name="chevron" size={13} color={c.muted} /></Row>
            <T size={12.5} color={c.muted2} asis lines={1}>{asks.data!.slice(0, 3).map((a) => a.club).join(", ")}</T>
          </Pressable>
        ) : null}
        {on.map((r) => (
          <View key={r.k} style={{ borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.edge, overflow: "hidden" }}>
            <Row gap={8} style={{ minHeight: 48, paddingHorizontal: 14 }}>
              <T size={15} weight="black" asis style={{ flex: 1 }}>{r.label}{r.n ? <T size={13} weight="black" color={c.alert}>{"  " + r.n}</T> : null}</T>
              <Pressable accessibilityRole="button" accessibilityLabel={`View all ${r.label}`} hitSlop={8} onPress={() => setTab(r.k)} style={({ pressed }) => ({ height: 30, paddingHorizontal: 11, borderRadius: rad.sm, justifyContent: "center", ...(pressed ? { backgroundColor: c.press } : polished(c)) })}><T size={12.5} weight="bold">{r.n || !r.items.length ? "open" : "view all"}</T></Pressable>
            </Row>
            {r.items.length ? r.items.map((it) => (
              <Pressable key={it.key} onPress={it.onPress} style={({ pressed }) => ({ paddingHorizontal: 14, paddingVertical: 10, borderTopWidth: 1, borderTopColor: c.div, backgroundColor: pressed ? c.press : "transparent" })}>
                <T size={14} weight="bold" asis lines={1}>{it.title}</T>
                <T size={12} color={c.muted2} asis lines={1}>{it.sub}</T>
              </Pressable>
            )) : null}
          </View>
        ))}
      </View>
    );
  };
  const pickBanner = async () => {
    try {
      const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [16, 9], quality: 0.85 });
      if (r.canceled) return;
      await api.setSchoolBanner(await uploadImage("media", r.assets[0].uri, "banners"));
      qc.invalidateQueries({ queryKey: ["school"] }); qc.invalidateQueries({ queryKey: ["schoolSetup"] }); toast("campus banner updated");
    } catch (e) { toast(friendlyError(e)); }
  };
  const waitsIn: Partial<Record<Tab, number>> = { clubs: asks.data?.length, orgs: orgs.data?.length, news: openNews, ras: ras.data?.length, reports: reports.length, drawing: waitingDraw.data?.length, tips: tips.data?.length };
  const panelsOf = (t: HubTab) => t[1].filter((x) => full || !ADMIN_ONLY.includes(x));
  const hubs = HUBS.map((h) => ({ ...h, tabs: h.tabs.filter((t) => (full || !t[2]) && panelsOf(t).length) })).filter((h) => h.tabs.length);
  const waitingN = Object.values(waitsIn).reduce((n, x) => n + (x ?? 0), 0);
  const waits = (ts: HubTab[]) => ts.reduce((n, t) => n + panelsOf(t).reduce((m, x) => m + (x === "todo" ? 0 : waitsIn[x] ?? 0), 0), 0);
  const hubN = (h: { k: string; tabs: HubTab[] }) => (h.k === "todo" ? waitingN : waits(h.tabs));
  const hub = hubs.find((h) => h.tabs.some((t) => t[1].includes(tab))) ?? null;
  const hubTab = hub?.tabs.find((t) => t[1].includes(tab)) ?? null;
  const count = (n: number) => (n ? <View style={{ minWidth: 22, height: 22, paddingHorizontal: 6, borderRadius: 11, backgroundColor: c.alert, alignItems: "center", justifyContent: "center" }}><T size={12} weight="black" color={fx.cream} style={{ lineHeight: 14 }}>{n > 99 ? "99+" : n}</T></View> : null);
  // the front page: five pages, each the full width. the first is everything waiting on you, as one number
  const homeView = () => (
    <View style={{ gap: 10 }}>
      {hubs.map((h) => (
        <Pressable key={h.k} accessibilityRole="button" onPress={() => setTab(panelsOf(h.tabs[0])[0])} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 68, paddingHorizontal: 16, borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: pressed ? c.press : c.card })}>
          <View style={{ width: 42, height: 42, borderRadius: rad.md, ...pol(c, c.soft), alignItems: "center", justifyContent: "center" }}><Icon name={h.icon} size={20} color={c.ink} /></View>
          <T size={16.5} weight="black" style={{ flex: 1, lineHeight: 21 }}>{h.title}</T>
          {count(hubN(h))}
          <Icon name="chevron" size={14} color={c.muted} />
        </Pressable>
      ))}
    </View>
  );
  // the tabs across the top of one of the five. switching stays on the page, so back still goes to the front page
  const shownTab = hubTab ?? hubs[0].tabs[0];   // a computer never shows the list of pages: it opens on the first
  const hubBar = () => { const h = hub ?? (wide ? hubs[0] : null), now = hubTab ?? h?.tabs[0]; return h && h.tabs.length > 1 ? (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: wide ? 0 : -16, flexGrow: 0, borderBottomWidth: 1, borderBottomColor: c.div }} contentContainerStyle={{ paddingHorizontal: wide ? 0 : 16, gap: 24 }}>
      {h.tabs.map((t) => {
        const on = t === now, n = waits([t]);
        return (
          <Pressable key={t[0]} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => router.setParams({ tab: panelsOf(t)[0] } as never)} style={{ height: 42, flexDirection: "row", alignItems: "center", gap: 6, borderBottomWidth: 2.5, borderBottomColor: on ? c.ink : "transparent" }}>
            <Icon name={t[3]} size={16} color={on ? c.ink : c.muted2} /><T size={15.5} asis weight={on ? "black" : "bold"} color={on ? c.ink : c.muted2}>{t[0]}</T>{count(n)}
          </Pressable>
        );
      })}
    </ScrollView>
  ) : null; };
  const panel = (k: Tab, i: number, all: Tab[]) => (
    <View key={k} style={{ gap: 10, marginTop: i ? 22 : 0 }}>
      {all.length > 1 ? <T size={17} weight="display">{PAGE_NAME[k] ?? k}</T> : null}
      {body(k)}
    </View>
  );
  const inside = (page: React.ReactNode) => <Embedded.Provider value>{page}</Embedded.Provider>;
  const joinPanel = () => (
    <>
        {/* the launch switch: off = nobody new can make an account except the addresses listed here */}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: rad.md, backgroundColor: c.soft }}>
          <View style={{ flex: 1 }}>
            <T size={14.5} weight="black">sign-ups are {signups.data ? "open" : "closed"}</T>
            <T size={12.5} color={c.muted2}>{signups.data ? "anyone with a school email can join" : "only the addresses below can join. everyone else goes on the waitlist"}</T>
          </View>
          <Toggle accessibilityLabel="Sign-ups open" value={!!signups.data} onValueChange={async (v) => { try { await api.setSignupsOpen(v); signups.refetch(); toast(v ? "sign-ups are open" : "sign-ups are closed"); } catch (e) { toast(friendlyError(e)); } }} />
        </View>
        <Field value={allowAddr} onChangeText={setAllowAddr} placeholder="their email address" autoCapitalize="none" keyboardType="email-address" />
        <Field value={allowWhy} onChangeText={setAllowWhy} placeholder="who is this? · optional" maxLength={60} />
        <Button label="let them in" disabled={!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(allowAddr.trim())} onPress={async () => { try { await api.allowEmail(allowAddr, allowWhy); setAllowAddr(""); setAllowWhy(""); allowed.refetch(); toast("done · they can sign in now"); } catch (e) { toast(friendlyError(e)); } }} />
        {(allowed.data ?? []).map((a) => (
          <Row key={a.email}>
            <View style={{ flex: 1 }}><T size={14.5} weight="bold" asis lines={1}>{a.email}</T>{a.note ? <T size={12.5} color={c.muted2} asis lines={1}>{a.note}</T> : null}</View>
            <Button small kind="outline" label="remove" onPress={async () => { try { await api.disallowEmail(a.email); allowed.refetch(); toast("removed · they can't make a new account"); } catch (e) { toast(friendlyError(e)); } }} />
          </Row>
        ))}
    </>
  );
  // one page of the admin screen. some pages in the bar are two or three of these one under the other
  const body = (tab: Tab) => (<>
      {tab === "team" && full ? (
        <>
          <T size={13} color={c.muted2}>admins can do everything, at every school. moderators get reports, new orgs, news access and RA requests for their own school only.</T>
          <T size={13} weight="black" color={c.muted2}>admins</T>
          {(team.data?.admins ?? []).map((a) => (
            <Row key={a.id} gap={10}><Avatar name={a.full_name} path={a.avatar_path} id={a.id} size={36} /><View style={{ flex: 1 }}><T size={14.5} weight="bold" asis lines={1}>{a.full_name}</T><T size={12} color={c.muted2} asis lines={1}>{a.email}{a.school ? " · " + a.school : ""}</T></View><Button small kind="outline" label="reset 2-step" onPress={async () => { try { await api.resetTwoStep(a.id); toast(`${a.full_name.split(" ")[0]} sets up two-step again next time`); } catch (e) { toast(friendlyError(e)); } }} /></Row>
          ))}
          <T size={13} weight="black" color={c.muted2} style={{ marginTop: 6 }}>moderators</T>
          {!(team.data?.mods ?? []).length ? <T size={13.5} color={c.muted2}>none yet</T> : (team.data?.mods ?? []).map((m) => (
            <Row key={m.id} gap={10}>
              <Avatar name={m.full_name} path={m.avatar_path} id={m.id} size={36} />
              <View style={{ flex: 1 }}><T size={14.5} weight="bold" asis lines={1}>{m.full_name}</T><T size={12} color={c.muted2} asis lines={1}>{m.email}{m.school ? " · moderates " + m.school : ""}</T></View>
              <Button small kind="outline" label="reset 2-step" onPress={async () => { try { await api.resetTwoStep(m.id); toast(`${m.full_name.split(" ")[0]} sets up two-step again next time`); } catch (e) { toast(friendlyError(e)); } }} />
              <Button small kind="outline" label="remove" onPress={async () => { try { await api.adminSetMod(m.id, false); team.refetch(); toast(`${m.full_name} is no longer a moderator`); } catch (e) { toast(friendlyError(e)); } }} />
            </Row>
          ))}
          <Card>
            <T size={14.5} weight="bold">add a moderator</T>
            <Field value={modAddr} onChangeText={setModAddr} placeholder="the school email they sign in with" autoCapitalize="none" autoCorrect={false} keyboardType="email-address" />
            <Button label="make them a moderator" disabled={!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(modAddr.trim())} onPress={async () => { try { const n = await api.adminSetMod(modAddr.trim(), true); setModAddr(""); team.refetch(); toast(`${n} is a moderator now · they've been told`); } catch (e) { toast(friendlyError(e)); } }} />
            <T size={12} color={c.muted2}>they need a rally account first. they'll moderate the school they belong to.</T>
          </Card>
        </>
      ) : tab === "groups" ? <GroupsPanel /> : tab === "usage" ? <UsagePanel mod={isMod} onContent={() => setTab("content")} /> : tab === "content" ? <ContentPanel onTab={setTab} /> : tab === "log" ? <LogPanel /> : tab === "automod" ? <AutomodPanel /> : tab === "tools" ? (
        <>
        {setup.data ? (() => {
          const d = setup.data!;
          // what this school has and what it's still missing. the first group you can do here; the second needs a build
          const rows: [boolean, string, string, (() => void) | null][] = [
            [d.located, "on the map", d.located ? (d.city ?? "found") : "no location yet · reopen it or ask rally's builder", null],
            [d.banner, "banner photo", d.banner ? "set · tap to change" : "behind the home and campus headers · tap to add", pickBanner],
            [!!(schoolQ.data)?.focus, "what it leans toward", (schoolQ.data)?.focus ? `${(schoolQ.data).focus} first · tap to change` : "clubs or events: which side of home opens first · tap to set", full ? () => setFocusOpen(true) : null],
            [!!(school.data as { potw_theme?: string | null } | null)?.potw_theme, "photo of the week theme", (school.data as { potw_theme?: string | null } | null)?.potw_theme ? `now: ${(school.data as { potw_theme?: string }).potw_theme}` : "anything on campus · tap to set", () => setThemeOpen(true)],
            ...(full && simQ.data ? [[simQ.data.on, "3D campus", simQ.data.on ? "everyone sees it on the campus page · tap to hide it" : "only the rally team sees it · turn it on once its maker says yes", () => Alert.alert(simQ.data!.on ? "hide the 3D campus?" : "show the 3D campus to everyone?", simQ.data!.on ? "only the rally team will see it" : "it's someone else's work, so check they're ok with it first", [{ text: "not now", style: "cancel" }, { text: simQ.data!.on ? "hide it" : "they said yes, show it", onPress: async () => { try { await api.setCampusSim((schoolQ.data as { id: string }).id, !simQ.data!.on); qc.invalidateQueries({ queryKey: ["campusSim"] }); } catch (e) { toast(friendlyError(e)); } } }])] as [boolean, string, string, () => void]] : []),
            [(schoolQ.data as any)?.map_span != null, "map view", (schoolQ.data as any)?.map_span != null ? `${(((schoolQ.data as any)?.areas ?? []) as unknown[]).length ? `${((schoolQ.data as any).areas as unknown[]).length + 1} areas` : "one campus"} · tap to change` : "how far in it opens, and any other campuses · tap to set", full ? () => setMapOpen(true) : null],
            [true, "how clubs get paid", ((payQ.data?.ways ?? []).map((w) => (w === "account" ? `${d.acct_label} (${d.sid_label})` : w === "link" ? "school site" : w)).join(", ") || "not set") + " · tap to change", !full ? null : () => { setPayForm({ on: d.pay_set, acct: d.acct_label ?? "", sid: d.sid_label ?? "", digits: payQ.data?.digits ? String(payQ.data.digits) : "", ways: (payQ.data?.ways ?? ALL_WAYS).filter((x) => x !== "account") }); setPaySetOpen(true); }],
            [d.mods > 0, "a moderator", d.mods ? `${d.mods} on campus` : full ? "pick a student from the team page" : "an admin adds them", full ? () => setTab("team") : null],
            [d.orgs > 0, "club directory", d.orgs ? `${d.orgs} orgs` : "none yet · clubs can add themselves, or send rally's builder the school's club list to import", null],
            [d.places + d.hours > 0, "places and hours", d.places + d.hours ? `${d.places} places · ${d.hours} with hours` : "none yet · needs the dining and library pages sent to rally's builder", null],
          ];
          const done = rows.filter((r) => r[0]).length;
          return (
            <View style={{ borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, padding: 14, gap: 10, marginBottom: 10 }}>
              <Row gap={8}><T size={15} weight="black" asis style={{ flex: 1 }}>{d.closed ? "closed · " : "setting up "}{d.name}</T>{full ? <Button small kind="outline" label="edit" onPress={() => { setSchEdit({ name: d.name, short: d.short_name, city: d.city ?? "" }); setSchDel(false); }} /> : null}</Row>
              <T size={12.5} weight="bold" color={c.muted2} asis style={{ marginTop: -6 }}>{done} of {rows.length} done · {d.people} {d.people === 1 ? "person" : "people"} · @{(d.domains ?? []).slice(0, 2).join(", @")}{d.closed ? " · not taking sign-ups" : ""}</T>
              {rows.map(([ok, title, sub, go]) => (
                <Pressable key={title} disabled={!go} onPress={go ?? undefined} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: ok ? c.ink : "transparent", borderWidth: ok ? 0 : 2, borderColor: c.grey2, alignItems: "center", justifyContent: "center" }}>{ok ? <Icon name="check" size={12} color={c.bg} stroke={3} /> : null}</View>
                  <View style={{ flex: 1, minWidth: 0 }}><T size={14} weight="bold">{title}</T><T size={12} color={c.muted2} asis>{sub}</T></View>
                  {go ? <Icon name="chevron" size={12} color={c.muted} /> : null}
                </Pressable>
              ))}
            </View>
          );
        })() : null}
        </>
      ) : tab === "todo" ? waitingView() : tab === "people" ? <PeoplePanel /> : tab === "clubs" ? inside(<ClubBuilder />) : tab === "booking" ? inside(<CreatorBuilder />) : tab === "biz" ? inside(<BizAdmin />) : tab === "quests" ? inside(<QuestAdmin />) : tab === "eggs" ? inside(<EggAdmin />) : tab === "join" ? joinPanel() : tab === "founding" ? <FoundingAdmin /> : tab === "life" ? <LifePanel /> : tab === "look" ? <LookPanel isAdmin={role.data === "admin" && !previewMod} /> : tab === "drawing" ? <DrawPanel isAdmin={role.data === "admin" && !previewMod} /> : tab === "tips" ? <TipsPanel /> : tab === "milestones" ? <MilestonesPanel /> : tab === "import" ? <ImportPanel /> : tab === "ideas" ? <SuggestionsPanel /> : tab === "quotes" ? <QuotesPanel /> : tab === "errors" ? <ErrorsPanel /> : tab === "incoming" ? <IncomingPanel /> : tab === "potw" ? <PotwPanel /> : tab === "drop" ? <DropPanel mod={isMod} /> : tab === "ras" ? <RAPanel list={ras.data} loading={ras.isLoading} refetch={() => ras.refetch()} /> : tab === "schools" ? (
        wl.isLoading ? <Loading /> : (
          <>
            <Button kind="soft" icon="plus" label="open a school" onPress={() => { setEduQ(""); setEduOpen(true); }} />
            <T size={13} color={c.muted2}>students who signed up with a school email from a school rally isn't at yet. open a school when its list is long enough and it has a campus rep, or open any school with the button above.</T>
            {!(wl.data ?? []).length ? <Empty quiet title="no waitlists yet" sub="they fill in as students try to sign up: other schools, and yours while sign-ups are closed" /> : (wl.data ?? []).map((w) => (
              <Card key={w.key} onPress={() => setWlPick(w)}>
                <Row>
                  <View style={{ flex: 1 }}><T size={16} weight="bold" asis lines={1}>{w.name}</T><T size={12} color={c.muted2} asis>{w.key}{w.open ? " · a school on rally, waiting for sign-ups to open" : ""}</T></View>
                  <View style={{ alignItems: "flex-end" }}><T size={24} weight="display">{w.count}</T><T size={11.5} color={c.muted2}>waiting</T></View>
                </Row>
                <Row gap={14}>
                  <T size={12.5} weight="bold" color={w.week ? c.roseInk : c.muted2}>+{w.week} this week</T>
                  <T size={12.5} weight="bold" color={w.reps ? c.ink : c.muted2}>{w.reps} {w.reps === 1 ? "rep" : "reps"}</T>
                  <T size={12.5} color={c.muted2}>{w.referred} via links · {w.shares} shares</T>
                  <T size={12.5} color={c.muted2}>last {ago(w.last)}</T>
                </Row>
              </Card>
            ))}
          </>
        )
      ) : tab === "news" ? (
        news.isLoading ? <Loading /> : (
          <>
            {/* fundraisers asking for 48 hours at the top of everyone's home */}
            {(boosts.data ?? []).length ? <T size={13} weight="black" color={c.muted2}>fundraisers asking for the top of home</T> : null}
            {(boosts.data ?? []).map((f) => (
              <Card key={f.id}>
                <T size={15} weight="bold" asis>{f.title}</T>
                <T size={12.5} color={c.muted2} asis>{f.org.name}{f.cause ? ` · ${f.cause}` : ""} · goal ${Math.round(f.goal_cents / 100)}</T>
                {f.about ? <T size={14} asis>{f.about}</T> : null}
                <Row gap={8}>
                  <Button small kind="outline" label="pass" style={{ flex: 1 }} onPress={async () => { try { await api.fundBoostDecide(f.id, false); boosts.refetch(); } catch (e) { toast(friendlyError(e)); } }} />
                  <Button small label="48 hours on home" style={{ flex: 2 }} onPress={async () => { try { await api.fundBoostDecide(f.id, true); boosts.refetch(); toast("it's on everyone's home"); } catch (e) { toast(friendlyError(e)); } }} />
                </Row>
              </Card>
            ))}
            <T size={13} weight="black" color={c.muted2}>requests to post news</T>
            {!(news.data?.requests ?? []).length ? <Empty quiet title="no requests" sub="orgs ask from their org tools" /> : (news.data?.requests ?? []).map((r) => {
              const a = asCat[r.id] ?? r.category;
              return (
                <Card key={r.id}>
                  <Row gap={10}>
                    <Avatar name={r.name} path={r.logo_path} id={r.id} size={36} square bg={r.color ?? undefined} />
                    <View style={{ flex: 1 }}><T size={15} weight="bold" asis lines={1}>{r.name}</T><T size={12} color={c.muted2}>{r.members} members · {r.officers} officers · {ago(r.created_at)}</T></View>
                  </Row>
                  <T size={12.5} weight="black" color={c.roseInk}>asks for {api.newsCatLabel(r.category)}</T>
                  <T size={14} asis>{r.why}</T>
                  {r.open ? (
                    <>
                      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                        {api.NEWS_CATS.map(([k, label]) => <Pressable key={k} accessibilityState={{ selected: a === k }} onPress={() => setAsCat({ ...asCat, [r.id]: k })} style={{ height: 30, paddingHorizontal: 11, borderRadius: rad.sm, justifyContent: "center", borderWidth: 1, borderColor: a === k ? c.ink : c.line }}><T size={12.5} weight={a === k ? "bold" : "semi"} color={a === k ? c.ink : c.muted2}>{label}</T></Pressable>)}
                      </View>
                      <Row gap={8}>
                        <Button small kind="outline" label="decline" style={{ flex: 1 }} onPress={async () => { try { await api.decideNews(r.id, false); news.refetch(); toast(`declined · ${r.name} was told`); } catch (e) { toast(friendlyError(e)); } }} />
                        <Button small label={a !== r.category ? `approve as ${api.newsCatLabel(a)}` : "approve"} style={{ flex: 2 }} onPress={async () => { try { await api.decideNews(r.id, true, a); news.refetch(); toast(`${r.name} can post ${api.newsCatLabel(a)}`); } catch (e) { toast(friendlyError(e)); } }} />
                      </Row>
                    </>
                  ) : <T size={12.5} weight="bold" color={r.status === "ok" ? c.muted2 : c.roseInk}>{r.status === "ok" ? `approved · ${api.newsCatLabel(r.category)}` : "declined"}</T>}
                </Card>
              );
            })}
            <T size={13} weight="black" color={c.muted2} style={{ marginTop: 6 }}>who can post news</T>
            {!(news.data?.have ?? []).length ? <T size={13.5} color={c.muted2}>no one yet</T> : (news.data?.have ?? []).map((o) => (
              <Row key={o.id} gap={10}>
                <Avatar name={o.name} path={o.logo_path} id={o.id} size={32} square bg={o.color ?? undefined} />
                <View style={{ flex: 1 }}><T size={14.5} weight="bold" asis lines={1}>{o.name}</T><T size={12} color={c.muted2}>{api.newsCatLabel(o.cat)}{o.official ? " · official org" : ""}</T></View>
                <Button small kind="outline" label="remove" onPress={async () => { try { await api.revokeNews(o.id); news.refetch(); toast(`news access removed · ${o.name}`); } catch (e) { toast(friendlyError(e)); } }} />
              </Row>
            ))}
            {(news.data?.off ?? []).length ? <T size={13} weight="black" color={c.muted2} style={{ marginTop: 6 }}>official orgs you took it from</T> : null}
            {(news.data?.off ?? []).map((o) => (
              <Row key={o.id} gap={10}>
                <Avatar name={o.name} path={o.logo_path} id={o.id} size={32} square bg={o.color ?? undefined} />
                <T size={14.5} weight="bold" asis lines={1} style={{ flex: 1 }}>{o.name}</T>
                <Button small kind="outline" label="give back" onPress={async () => { try { await api.restoreNews(o.id); news.refetch(); toast(`${o.name} can post news again`); } catch (e) { toast(friendlyError(e)); } }} />
              </Row>
            ))}
          </>
        )
      ) : tab === "reports" ? (
        queue.isLoading ? <Loading /> : !reports.length ? <Empty quiet title="all clear" sub="no open reports" /> : reports.map((r) => (
          <Card key={r.id} onPress={() => setPicked(r)}>
            <Row><T size={12.5} weight="black" color={c.roseInk} style={{ flex: 1 }}>{r.target_type.replace("_", " ")} · {REASON[r.reason]}{r.report_count > 1 ? ` · ${r.report_count} reports` : ""}</T><T size={11.5} color={c.faint}>{ago(r.created_at)}</T></Row>
            <Row gap={10} style={{ alignItems: "flex-start" }}>
              {r.image_path ? <Image source={{ uri: publicUrl("media", r.image_path)! }} style={{ width: 64, height: 64, borderRadius: rad.sm, backgroundColor: c.soft }} contentFit="cover" /> : null}
              <View style={{ flex: 1, minWidth: 0 }}>
                <T size={15} weight="bold" asis lines={3}>{r.summary ?? "(removed)"}</T>
                {r.owner_name ? <T size={12.5} color={c.muted2} asis>by {r.owner_name}</T> : null}
              </View>
            </Row>
            {r.details ? <T size={13} color={c.muted2} asis>{r.details}</T> : null}
            <T size={12} color={c.muted2} asis>reported by {r.reporter ?? "a deleted account"}</T>
          </Card>
        ))
      ) : (
        <>
        <OrgReviewGuide />
        {orgs.isLoading ? <Loading /> : !orgs.data?.length ? <Empty quiet title="no orgs waiting" /> : orgs.data.map((o) => (
          <Card key={o.id}>
            <Row>
              <Avatar name={o.name} path={o.logo_path} id={o.id} size={44} square bg={o.color} />
              <View style={{ flex: 1 }}><T size={15} weight="black" asis>{o.name}</T><T size={12.5} color={c.muted2}>{o.kind} · {o.category}</T></View>
            </Row>
            {o.tagline ? <T size={14} asis>{o.tagline}</T> : null}
            {proofs.data?.[o.id] ? <ProofLine who={[proofs.data[o.id].name, proofs.data[o.id].role].filter(Boolean).join(" · ")} proof={proofs.data[o.id].proof} /> : null}
            <Row>
              <Button small kind="outline" label="view" style={{ flex: 1 }} onPress={() => router.push(`/org/${o.id}`)} />
              <Button small kind="outline" label="decline" style={{ flex: 1 }} onPress={() => run(() => api.modReviewOrg(o.id, false), "declined")} />
              <Button small label="approve" style={{ flex: 1 }} onPress={() => run(() => api.modReviewOrg(o.id, true), `${o.name} is live`)} />
            </Row>
          </Card>
        ))}
        </>
      )}
  </>);

  const schoolChip = school.data ? <View style={{ flexDirection: "row", alignItems: "center", gap: 6, height: 30, paddingHorizontal: 10, borderRadius: rad.sm, ...polished(c), marginRight: 8 }}><Icon name="cap" size={13} color={c.muted2} /><T size={12.5} weight="bold" asis>{school.data.short_name}</T></View> : undefined;
  return (
    <Screen width={wide ? 0 : undefined} scroll={!wide} title={wide ? undefined : hub && tab !== "home" ? hub.title : isMod ? "campus mod" : "admin"} right={wide ? undefined : schoolChip}>
      {previewMod ? (
        <Pressable onPress={() => router.replace("/admin" as never)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: rad.md, ...(pressed ? { backgroundColor: c.press } : polished(c)) })}>
          <Icon name="eye" size={16} color={c.ink} />
          <T size={13.5} weight="bold" style={{ flex: 1 }}>you're seeing what a campus mod sees</T>
          <T size={13} weight="bold" color={c.muted2}>back to admin</T>
        </Pressable>
      ) : null}
      {isMod && tab === "home" ? <View style={{ padding: 14, borderRadius: rad.lg, backgroundColor: c.blue, gap: 3 }}><T size={15} weight="black" color={c.blueInk}>you moderate your school</T><T size={12.5} color={c.blueInk}>reports, new orgs, news access, RA requests, photo of the week, the daily drop and your school's numbers. everything you change is logged, and you can't change an admin's or another moderator's things.</T></View> : null}
      <Sheet open={themeOpen} onClose={() => setThemeOpen(false)} title="this week's photo theme" sub="shown when people send in a photo of the week. leave it empty for anything on campus.">
        <Field value={theme} onChangeText={setTheme} placeholder="your study spot" maxLength={60} autoFocus />
        <Button label="save" onPress={async () => { try { await api.setPotwTheme(theme); setThemeOpen(false); qc.invalidateQueries({ queryKey: ["school"] }); toast(theme.trim() ? "theme set" : "back to anything on campus"); } catch (e) { toast(friendlyError(e)); } }} />
      </Sheet>
      {wide ? (
        <SideMenu title={isMod ? "campus mod" : "admin"} right={schoolChip} on={(hub ?? hubs[0]).k} max={900} groups={[{ items: hubs.map((h) => ({ key: h.k, icon: h.icon, label: h.short, n: hubN(h), onPress: () => router.setParams({ tab: panelsOf(h.tabs[0])[0] } as never) })) }]}>
          <T size={24} weight="display">{(hub ?? hubs[0]).short}</T>
          {hubBar()}
          {panelsOf(shownTab).map(panel)}
        </SideMenu>
      ) : tab === "home" || !hubTab ? homeView() : <>
        {hubBar()}
        {panelsOf(hubTab).map(panel)}
      </>}
      <Sheet open={!!picked} onClose={() => setPicked(null)} title={picked ? REASON[picked.reason] : ""} sub={picked?.summary ?? undefined}>
        <ActionList items={[
          ...(picked && (picked.link || LINK[picked.target_type]) ? [{ label: "open it", onPress: () => { const p = picked; setPicked(null); router.push((p.link ?? LINK[p.target_type] + p.target_id) as never); } }] : []),
          { label: "dismiss · nothing wrong", onPress: () => run(() => api.modResolve(picked!.id, "dismiss"), "dismissed") },
          { label: picked?.target_type === "profile" ? "hide their photo or name" : "remove it", danger: true, onPress: () => run(() => api.modResolve(picked!.id, "hide"), "removed") },
          { label: "remove and pause the account", danger: true, onPress: () => run(() => api.modResolve(picked!.id, "suspend"), "account paused") },
        ]} />
        <T size={12} color={c.muted2}>paused accounts can't post or message and are hidden from everyone · un-pause them from school › people</T>
      </Sheet>
      <Sheet open={!!wlPick} onClose={() => setWlPick(null)} title={wlPick?.name ?? ""} sub={wlPick ? `${wlPick.count} waiting · ${wlPick.reps} ${wlPick.reps === 1 ? "rep" : "reps"} · since ${new Date(wlPick.first).toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase()}` : ""}>
        {wlPeople.isLoading ? <Loading /> : (
          <>
            <Row gap={8}>
              <Button small kind="soft" label="copy all emails" style={{ flex: 1 }} onPress={async () => { const list = (wlPeople.data ?? []).map((x) => x.email).join(", "); try { await Clipboard.setStringAsync(list); toast(`copied ${(wlPeople.data ?? []).length} emails`); } catch { toast("couldn't copy"); } }} />
              {wlPick && wlPick.open && wlPick.unnotified ? <Button small label={`email ${wlPick.unnotified} it's open`} loading={launching} style={{ flex: 1 }} onPress={async () => {
                if (launching) return;
                setLaunching(true);
                const r = await api.notifyWaitlist(wlPick.key).catch((e) => ({ sent: 0, error: friendlyError(e), reason: undefined as string | undefined })).finally(() => setLaunching(false));
                if (r.reason === "not set up") toast("email isn't connected yet · copy the emails and send it yourself");
                else if (r.error) toast(r.error); else { toast(`emailed ${r.sent}`); wl.refetch(); setWlPick(null); }
              }} /> : null}
              {wlPick && !wlPick.open ? <Button small label="open this school" style={{ flex: 1 }} onPress={() => { const w = wlPick; setWlPick(null); setLaunch({ key: w.key, name: w.name, short: w.name.split(/\s+/).filter((x) => /^[A-Z]/.test(x) && !/^(of|the|and|at)$/i.test(x)).map((x) => x[0]).join("").slice(0, 6), city: "" }); }} /> : null}
            </Row>
            {(wlPeople.data ?? []).map((x) => (
              <View key={x.email} style={{ paddingVertical: 8, borderTopWidth: 1, borderTopColor: c.div, gap: 2 }}>
                <Row gap={6}><T size={14.5} weight="bold" asis lines={1} style={{ flex: 1 }}>{x.email}</T>{x.first ? <View style={{ paddingHorizontal: 7, height: 20, borderRadius: 6, justifyContent: "center", backgroundColor: c.pink }}><T size={10.5} weight="black" color={c.pinkInk}>started the list</T></View> : null}{x.rep ? <View style={{ paddingHorizontal: 7, height: 20, borderRadius: 6, justifyContent: "center", backgroundColor: c.butter }}><T size={10.5} weight="black" color={c.ink}>wants to be rep</T></View> : null}</Row>
                <T size={12} color={c.muted2}>joined {ago(x.created_at)}{x.brought ? ` · brought ${x.brought}` : ""}{x.shares ? ` · shared ${x.shares}×` : ""}</T>
                <Pressable hitSlop={6} onPress={async () => { try { await api.makeFounding(x.email, !x.founding); wlPeople.refetch(); toast(x.founding ? "founding member removed" : "founding member · they get the badge when they sign up"); } catch (e) { toast(friendlyError(e)); } }} style={{ alignSelf: "flex-start" }}>
                  <T size={12.5} weight="bold" color={x.founding ? c.butterInk : c.muted2}>{x.founding ? "founding member ✓" : "make founding member"}</T>
                </Pressable>
                {x.rep_note ? <T size={13.5} asis>{x.rep_note}</T> : null}
              </View>
            ))}
          </>
        )}
      </Sheet>
      <Sheet open={!!schEdit} onClose={() => setSchEdit(null)} title="edit this school" sub={setup.data?.name}>
        <Field label="full name" value={schEdit?.name ?? ""} onChangeText={(v) => setSchEdit(schEdit && { ...schEdit, name: v })} />
        <Field label="short name" value={schEdit?.short ?? ""} onChangeText={(v) => setSchEdit(schEdit && { ...schEdit, short: v })} maxLength={20} />
        <Field label="town" value={schEdit?.city ?? ""} onChangeText={(v) => setSchEdit(schEdit && { ...schEdit, city: v })} />
        <Button label="save" disabled={!schEdit || schEdit.name.trim().length < 2 || schEdit.short.trim().length < 2} onPress={async () => {
          try { await api.adminSchoolEdit(setup.data!.id, schEdit!.name, schEdit!.short, schEdit!.city); setSchEdit(null); setup.refetch(); qc.invalidateQueries({ queryKey: ["school"] }); qc.invalidateQueries({ queryKey: ["adminSchools"] }); toast("saved"); } catch (e) { toast(friendlyError(e)); }
        }} />
        {setup.data && !setup.data.sample ? (
          <View style={{ gap: 8, marginTop: 6, paddingTop: 12, borderTopWidth: 1, borderTopColor: c.div }}>
            {/* closing keeps everyone's accounts and everything in them; it only stops new sign-ups */}
            <T size={12.5} color={c.muted2}>{setup.data.closed ? "this school is closed: nobody new can sign up, and the people already in keep everything." : "closing stops new sign-ups (new people go on the waitlist). everyone already in keeps their account and everything in it. you can reopen it any time."}</T>
            <Button kind="outline" label={setup.data.closed ? "reopen to new sign-ups" : "close to new sign-ups"} onPress={async () => {
              try { await api.adminSchoolClose(setup.data!.id, !setup.data!.closed); setup.refetch(); toast(setup.data!.closed ? "open again" : "closed to new sign-ups"); } catch (e) { toast(friendlyError(e)); }
            }} />
            {setup.data.accounts === 0 ? (
              <Button kind="outline" label={schDel ? "tap again to delete it for good" : "delete this school (nobody has joined)"} onPress={async () => {
                if (!schDel) { setSchDel(true); return; }
                try { await api.adminSchoolDelete(setup.data!.id); setSchEdit(null); setSchDel(false); await qc.invalidateQueries(); toast("deleted"); } catch (e) { toast(friendlyError(e)); }
              }} />
            ) : <T size={12} color={c.muted2}>a school with people in it can't be deleted, only closed.</T>}
          </View>
        ) : null}
      </Sheet>
      <Sheet open={eduOpen} onClose={() => setEduOpen(false)} title="open a school" sub="find it by name or by its email ending">
        <Field value={eduQ} onChangeText={setEduQ} placeholder="new york university · or nyu.edu" autoCapitalize="none" autoFocus />
        {(edu.data ?? []).map((h) => (
          <Pressable key={h.key} disabled={h.open} onPress={() => { setEduOpen(false); setLaunch({ key: h.key, name: h.name, short: shortOf(h.name), city: "" }); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52, paddingHorizontal: 6, borderRadius: rad.sm, backgroundColor: pressed ? c.press : "transparent", opacity: h.open ? 0.5 : 1 })}>
            <View style={{ flex: 1, minWidth: 0 }}><T size={15} weight="bold" asis lines={1}>{h.name}</T><T size={12} color={c.muted2} asis lines={1}>{h.domains.slice(0, 3).join(", ")}{h.domains.length > 3 ? ` +${h.domains.length - 3}` : ""}</T></View>
            <T size={12.5} weight="bold" color={c.muted2}>{h.open ? "already open" : "pick"}</T>
          </Pressable>
        ))}
        {eduQ.trim().length >= 2 && edu.isFetched && !(edu.data ?? []).length ? (
          /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(eduQ.trim()) ? (
            <Button kind="outline" label={`not on the list · open it with @${eduQ.trim().toLowerCase()}`} onPress={() => { const d = eduQ.trim().toLowerCase(); setEduOpen(false); setLaunch({ key: d, name: "", short: "", city: "" }); }} />
          ) : <T size={13} color={c.muted2}>not on the list. type its email ending (like school.edu) to open it anyway.</T>
        ) : null}
      </Sheet>
      <Sheet open={paySetOpen} onClose={() => setPaySetOpen(false)} title="how clubs get paid" sub={school.data?.name}>
        <SchoolPayFields v={payForm} set={setPayForm} />
        <Button label="save" disabled={!payReady(payForm)} onPress={async () => {
          try { await api.setSchoolPay(payForm.on ? payForm.acct : null, payForm.on ? payForm.sid : null, payForm.on && payForm.digits ? Number(payForm.digits) : null); await api.setSchoolWays(payForm.ways); setPaySetOpen(false); payQ.refetch(); setup.refetch(); toast("saved"); }
          catch (e) { toast(friendlyError(e)); }
        }} />
      </Sheet>
      <Sheet open={!!launch} onClose={() => setLaunch(null)} title="open this school" sub="anyone with this school's email can sign in now. the list gets an email, and whoever started it and the top referrers become founding members.">
        <Field value={launch?.name ?? ""} onChangeText={(v) => setLaunch(launch && { ...launch, name: v })} placeholder="full name" />
        <Field value={launch?.short ?? ""} onChangeText={(v) => setLaunch(launch && { ...launch, short: v })} placeholder="short name · e.g. Cornell" maxLength={20} />
        <Field value={launch?.city ?? ""} onChangeText={(v) => setLaunch(launch && { ...launch, city: v })} placeholder="town (found for you if blank)" />
        <T size={14} weight="black" style={{ marginTop: 6 }}>how do clubs get paid there?</T>
        <SchoolPayFields v={launchPay} set={setLaunchPay} />
        <Button label="open it" loading={launching} disabled={launching || !launch || launch.name.trim().length < 2 || launch.short.trim().length < 2 || !payReady(launchPay)} onPress={async () => {
          if (launching) return;
          setLaunching(true);   // opening a school also emails its waitlist: once only
          try {
            // where it is, looked up from its name: the campus map and "near you" start from there
            const spot = await api.findSchoolSpot(launch!.name.trim(), launch!.city.trim());
            const newId = await api.launchSchool({ key: launch!.key, name: launch!.name.trim(), short: launch!.short.trim(), city: launch!.city.trim() || spot?.city || "", lat: spot?.lat, lng: spot?.lng });
            if (launchPay.on && newId) await api.setSchoolPay(launchPay.acct, launchPay.sid, launchPay.digits ? Number(launchPay.digits) : null, newId);
            if (newId && launchPay.ways.length < ALL_WAYS.length) await api.setSchoolWays(launchPay.ways, newId);
            setLaunchPay({ on: false, acct: "", sid: "", digits: "", ways: ALL_WAYS });
            const r = await api.notifyWaitlist(launch!.key);
            setLaunch(null); wl.refetch(); qc.invalidateQueries({ queryKey: ["adminSchools"] });
            toast(r.sent ? `${launch!.short.trim()} is open · emailed ${r.sent}` : r.error ? `${launch!.short.trim()} is open · the email didn't send (${r.error})` : `${launch!.short.trim()} is open · email isn't connected, copy the list to tell them`);
          } catch (e) { toast(friendlyError(e)); } finally { setLaunching(false); }
        }} />
      </Sheet>
      <SchoolMapSheet open={mapOpen} onClose={() => { setMapOpen(false); setup.refetch(); }} />
      <Sheet open={focusOpen} onClose={() => setFocusOpen(false)} title="what does this school lean toward?" sub="it only changes what opens first on home. nothing is hidden either way">
        {([["clubs", "clubs", "home opens on \"my orgs\" for anyone in two or more"], ["events", "events", "home opens on \"for you\", with what's on tonight"], [null, "neither", "the usual: for you first"]] as const).map(([k, title, sub]) => (
          <Pressable key={title} onPress={async () => { try { await api.adminSchoolFocus((schoolQ.data as any).id, k); await qcFocus.invalidateQueries({ queryKey: ["school"] }); setFocusOpen(false); } catch (e) { toast(friendlyError(e)); } }} style={({ pressed }) => ({ minHeight: 54, paddingHorizontal: 12, justifyContent: "center", borderRadius: rad.md, borderWidth: 1.5, borderColor: ((schoolQ.data as any)?.focus ?? null) === k ? c.ink : c.edge, backgroundColor: pressed ? c.press : c.card })}>
            <T size={15} weight="bold">{title}</T><T size={12.5} color={c.muted2}>{sub}</T>
          </Pressable>
        ))}
      </Sheet>
    </Screen>
  );
}

/** RA screenshots waiting for a look. Approving gives them the RA badge and announcements in their hall. */
/** Admitted students asking to join their class before they have a school email. */
// what the team has done, newest first: who, to whose thing, what changed
const TBL: Record<string, string> = { profiles: "account", orgs: "org", org_members: "org member", posts: "post", events: "event", comments: "comment", messages: "message", tasks: "task", reports: "report", mods: "moderator", admins: "admin", potw_entries: "photo of the week entry", drop_prompts: "daily drop question", schools: "school", deals: "deal", quests: "quest", places: "place", news_requests: "news access request", incoming_requests: "incoming student", verifications: "verification", listings: "listing", services: "service" };
function logLine(r: api.AdminLogRow) {
  const what = TBL[r.tbl] ?? r.tbl.replace(/_/g, " ");
  const ch = r.changed ?? [];
  if (r.tbl === "profiles" && ch.includes("suspended_at")) return `paused or unpaused ${r.who ?? "an account"}`;
  if (ch.includes("deleted_at") || ch.includes("removed_at")) return `took down ${r.who ? r.who + "'s " : "a "}${what}`;
  if (ch.includes("status")) return `changed the status of ${r.who ? r.who + "'s " : "a "}${what}`;
  const verb = r.op === "insert" ? "added" : r.op === "delete" ? "deleted" : "edited";
  return `${verb} ${r.op === "insert" ? "a" : r.who ? r.who + "'s" : "a"} ${what}${r.op === "update" && ch.length ? ` (${ch.slice(0, 3).join(", ").replace(/_/g, " ")})` : ""}`;
}
// what automod caught lately: hidden, sent to the queue, or flagged to admins. put back anything it got wrong
const CAT: Record<string, string> = { "sexual": "sexual", "sexual/minors": "minor", "harassment": "harassment", "harassment/threatening": "threat", "hate": "hate", "hate/threatening": "threat", "violence": "violence", "violence/graphic": "graphic", "self-harm": "self-harm", "self-harm/intent": "self-harm", "self-harm/instructions": "self-harm", "illicit": "illegal", "illicit/violent": "illegal" };
function AutomodPanel() {
  const c = useColors();
  const toast = useToast();
  const q = useQuery({ queryKey: ["automod"], queryFn: api.automodRecent });
  if (q.isLoading) return <Loading />;
  const list = q.data ?? [];
  return (
    <View style={{ gap: 8 }}>
      <T size={13} color={c.muted2}>everything people post is checked automatically. clearly bad things are hidden, unsure ones go to reports, and anything about a minor, a threat or self-harm comes to admins right away. put back anything it got wrong.</T>
      {!list.length ? <Empty quiet title="nothing caught" sub="what automod hides or flags shows up here" /> : (
        <View style={{ borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, overflow: "hidden" }}>
          {list.map((m, i) => (
            <View key={m.id} style={{ padding: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.div, gap: 6 }}>
              <Row gap={6}>
                <Tag bg={m.status === "alert" ? c.pink : m.status === "hidden" ? c.soft : c.blueTint} fg={m.status === "alert" ? c.pinkInk : m.status === "hidden" ? c.ink : c.blueInk}>{m.status === "review" ? "in the queue" : m.status}</Tag>
                <T size={12} color={c.muted2} asis lines={1} style={{ flex: 1 }}>{m.kind} · {m.author ?? "someone"} · {[...new Set((m.categories ?? []).map((k) => CAT[k] ?? k))].join(", ")}</T>
                <T size={11.5} color={c.faint}>{ago(m.at)}</T>
              </Row>
              {m.body ? <T size={13.5} asis lines={3}>{m.body}</T> : null}
              {m.images?.length ? <T size={12} color={c.muted2}>{m.images.length} photo{m.images.length > 1 ? "s" : ""}</T> : null}
              {m.status === "hidden" || m.status === "alert" ? (
                <Row gap={8}>
                  <Button small kind="outline" label="put it back" onPress={async () => { try { await api.modRestore(m.id); q.refetch(); toast("it's back up"); } catch (e) { toast(friendlyError(e)); } }} />
                </Row>
              ) : null}
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

function LogPanel() {
  const c = useColors();
  const q = useQuery({ queryKey: ["adminLog"], queryFn: () => api.adminLog() });
  if (q.isLoading) return <Loading />;
  const list = q.data ?? [];
  if (!list.length) return <Empty quiet title="nothing yet" sub="everything an admin or moderator changes on someone else's things shows up here" />;
  return (
    <View style={{ gap: 8 }}>
      <T size={13} color={c.muted2}>every change an admin or moderator makes to someone else's things. it can't be edited or deleted from the app.</T>
      <View style={{ borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, overflow: "hidden" }}>
        {list.map((r, i) => (
          <View key={r.id} style={{ paddingVertical: 10, paddingHorizontal: 14, borderTopWidth: i ? 1 : 0, borderTopColor: c.div, gap: 2 }}>
            <View style={{ flexDirection: "row", gap: 6 }}>
              <T size={13.5} weight="bold" asis style={{ flex: 1 }}><T size={13.5} weight="black" asis>{r.actor ?? "someone"}</T> {logLine(r)}</T>
              <T size={11.5} color={c.faint}>{ago(r.at)}</T>
            </View>
            {r.summary ? <T size={12} color={c.muted2} asis lines={1}>{r.summary}</T> : null}
          </View>
        ))}
      </View>
    </View>
  );
}

/** How clubs at a school collect money. Venmo and cash work everywhere; charging a student's account at the school
 *  needs the office's name, what the id number is called there, and how many digits it has. */
type PayForm = { on: boolean; acct: string; sid: string; digits: string; ways: api.PayMethod[] };
const ALL_WAYS: api.PayMethod[] = ["venmo", "cash", "link"];
function SchoolPayFields({ v, set }: { v: PayForm; set: (v: PayForm) => void }) {
  const c = useColors();
  return (
    <View style={{ gap: 10 }}>
      {/* some schools don't let clubs use person-to-person apps; untick what isn't allowed there */}
      <T size={13} color={c.muted2} asis>tick the ways clubs at this school are allowed to take money. some schools (NYU, for one) don't let clubs use venmo and similar apps.</T>
      {([["link", "on the school's own site", "a university store, engage, or a chapter's billing page"], ["venmo", "venmo", "person to person"], ["cash", "cash, in person", "at the door or to the treasurer"]] as [api.PayMethod, string, string][]).map(([k, label, sub]) => {
        const on = v.ways.includes(k);
        return (
          <Pressable key={k} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => set({ ...v, ways: on ? v.ways.filter((x) => x !== k) : [...v.ways, k] })} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, paddingHorizontal: 14, borderRadius: rad.md, borderWidth: 1, borderColor: on ? c.ink : c.line }}>
            <View style={{ flex: 1 }}><T size={14.5} weight="bold">{label}</T><T size={12} color={c.muted2}>{sub}</T></View>
            <View style={{ width: 22, height: 22, borderRadius: rad.sm, borderWidth: 2, borderColor: on ? c.ink : c.grey2, backgroundColor: on ? c.ink : "transparent", alignItems: "center", justifyContent: "center" }}>{on ? <Icon name="check" size={12} color={c.bg} stroke={3} /> : null}</View>
          </Pressable>
        );
      })}
      <T size={13} color={c.muted2} asis style={{ marginTop: 4 }}>turn the next one on only if clubs here can charge a student's account at the school (at RPI, clubs send the union a sheet and the bursar bills the student).</T>
      <Pressable accessibilityRole="switch" accessibilityState={{ checked: v.on }} onPress={() => set({ ...v, on: !v.on })} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: rad.md, borderWidth: v.on ? 1.5 : 1, borderColor: v.on ? c.ink : c.line, backgroundColor: v.on ? c.card : "transparent" }}>
        <T size={14.5} weight="bold" style={{ flex: 1 }}>clubs can charge student accounts here</T>
        <View style={{ width: 22, height: 22, borderRadius: rad.sm, borderWidth: 2, borderColor: v.on ? c.ink : c.grey2, backgroundColor: v.on ? c.ink : "transparent", alignItems: "center", justifyContent: "center" }}>{v.on ? <Icon name="check" size={12} color={c.bg} stroke={3} /> : null}</View>
      </Pressable>
      {v.on ? (
        <>
          <Field label="what the office is called" value={v.acct} onChangeText={(t) => set({ ...v, acct: t })} placeholder="bursar" maxLength={30} autoCapitalize="none" />
          <Field label="what students call their id number" value={v.sid} onChangeText={(t) => set({ ...v, sid: t })} placeholder="RIN · N number · UID · student id" maxLength={20} autoCapitalize="none" />
          <Field label="how many digits it has (blank if it varies or has letters)" value={v.digits} onChangeText={(t) => set({ ...v, digits: t.replace(/[^0-9]/g, "") })} placeholder="9" keyboardType="number-pad" maxLength={2} />
          <T size={12} color={c.muted2} asis>students see these exact words when they pay ("charge my bursar account", "your RIN"), so use what people on campus say.</T>
        </>
      ) : null}
    </View>
  );
}
const payReady = (v: PayForm) => (v.on || v.ways.length > 0) && (!v.on || (v.acct.trim().length >= 3 && v.sid.trim().length >= 2));

/** The daily drop for this school: the next two weeks, each day with its question (filled in from the shared list),
 *  which moderators can move around or swap for their own; students' suggestions; and the shared list itself. */
function DropPanel({ mod }: { mod?: boolean }) {
  const [view, setView] = useState<"queue" | "list">("queue");
  const c = useColors();
  return (
    <View style={{ gap: 12 }}>
      <Segmented options={[["queue", "next two weeks"], ["list", "shared list"]]} value={view} onChange={setView} />
      {view === "queue" ? <DropQueuePanel /> : <DropListPanel mod={mod} />}
      {view === "list" && mod ? <T size={12.5} color={c.muted2}>the shared list fills every school's empty days. rally's team keeps it; your own questions go in the queue.</T> : null}
    </View>
  );
}

function DropQueuePanel() {
  const c = useColors();
  const toast = useToast();
  const q = useQuery({ queryKey: ["dropQueue"], queryFn: api.dropQueue });
  const sug = useQuery({ queryKey: ["dropSuggestions"], queryFn: api.dropSuggestions });
  const [edit, setEdit] = useState<{ day: string; body: string; kind: "text" | "scale" | "pick" | "song"; a: string; b: string; custom: boolean; suggestion?: string | null } | null>(null);
  const [useFor, setUseFor] = useState<api.DropSuggestion | null>(null);
  const [busy, setBusy] = useState(false);
  if (q.isLoading) return <Loading />;
  const days = q.data ?? [];
  const movable = days.filter((d) => !d.locked);
  const label = (d: string) => { const x = new Date(d + "T12:00:00"); return { dow: x.toLocaleDateString("en", { weekday: "short" }).toLowerCase(), date: x.toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase() }; };
  const run = async (fn: () => Promise<unknown>, ok?: string) => { setBusy(true); try { await fn(); await q.refetch(); sug.refetch(); if (ok) toast(ok); return true; } catch (e) { toast(friendlyError(e)); return false; } finally { setBusy(false); } };
  const move = (i: number, dir: -1 | 1) => { const j = movable.findIndex((m) => m.day === days[i].day) + dir; const other = movable[j]; if (other) run(() => api.dropQueueSwap(days[i].day, other.day)); };
  const save = async () => {
    if (!edit) return;
    if (await run(() => api.dropQueueSet(edit.day, edit.body, edit.kind, edit.kind === "pick" ? [edit.a, edit.b] : null, edit.suggestion), `set for ${label(edit.day).dow} ${label(edit.day).date}`)) setEdit(null);
  };
  const open = (sg: api.DropSuggestion) => (sg.used_on ? null : setUseFor(sg));
  return (
    <View style={{ gap: 10 }}>
      <T size={13} color={c.muted2}>every day already has a question. move them around with the arrows, or tap one to put your own in. thursday and saturday are photo of the week.</T>
      <View style={{ borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, overflow: "hidden" }}>
        {days.map((d, i) => {
          const l = label(d.day);
          const photo = d.kind === "photo" || d.kind === "vote";
          const mi = movable.findIndex((m) => m.day === d.day);
          return (
            <Pressable key={d.day} disabled={d.locked} onPress={() => setEdit({ day: d.day, body: d.body ?? "", kind: (d.kind) === "photo" || d.kind === "vote" ? "text" : (d.kind as "text" | "scale" | "pick"), a: d.options?.[0] ?? "", b: d.options?.[1] ?? "", custom: d.custom })}
              style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 58, paddingLeft: 12, paddingRight: 6, paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: c.div, backgroundColor: pressed ? c.press : i === 0 ? c.butter : "transparent" })}>
              <View style={{ width: 44, alignItems: "center" }}>
                <T size={11.5} weight="bold" color={i === 0 ? c.butterInk : c.muted2}>{i === 0 ? "today" : l.dow}</T>
                <T size={13} weight="black" color={photo ? c.muted2 : c.ink}>{l.date}</T>
              </View>
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <T size={14.5} weight={photo ? "semi" : "bold"} color={photo ? c.muted2 : c.ink} asis lines={2}>{d.body ?? "—"}</T>
                <Row gap={6}>
                  {photo ? <Icon name="camera" size={11} color={c.muted2} /> : null}
                  {d.kind === "pick" && d.options ? <T size={11.5} color={c.muted2} asis>{d.options.join(" or ")}</T> : d.kind === "scale" ? <T size={11.5} color={c.muted2}>1 to 10</T> : null}
                  {d.custom ? <T size={11.5} weight="black" color={c.roseInk}>yours</T> : null}
                  {i === 0 ? <T size={11.5} weight="bold" color={c.butterInk}>{d.answers} answered so far</T> : null}
                </Row>
              </View>
              {d.locked ? null : (
                <View style={{ gap: 2 }}>
                  <Pressable accessibilityLabel="Move earlier" disabled={busy || mi <= 0} hitSlop={4} onPress={() => move(i, -1)} style={{ width: 32, height: 24, alignItems: "center", justifyContent: "center", opacity: mi <= 0 ? 0.25 : 1 }}><View style={{ transform: [{ rotate: "-90deg" }] }}><Icon name="chevron" size={12} color={c.ink} stroke={2.6} /></View></Pressable>
                  <Pressable accessibilityLabel="Move later" disabled={busy || mi >= movable.length - 1} hitSlop={4} onPress={() => move(i, 1)} style={{ width: 32, height: 24, alignItems: "center", justifyContent: "center", opacity: mi >= movable.length - 1 ? 0.25 : 1 }}><View style={{ transform: [{ rotate: "90deg" }] }}><Icon name="chevron" size={12} color={c.ink} stroke={2.6} /></View></Pressable>
                </View>
              )}
            </Pressable>
          );
        })}
      </View>
      <T size={13} weight="black" color={c.muted2} style={{ marginTop: 6 }}>suggested by students{sug.data?.length ? ` · ${sug.data.filter((x) => !x.used_on).length}` : ""}</T>
      {!(sug.data ?? []).length ? <T size={13} color={c.muted2}>students can suggest questions from the daily drop page. they land here.</T> : (sug.data ?? []).map((sg) => (
        <View key={sg.id} style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <T size={14.5} weight="bold" asis>{sg.body}</T>
            <T size={12} color={c.muted2} asis>{sg.by}{sg.used_on ? ` · on ${label(sg.used_on).dow} ${label(sg.used_on).date}` : ""}</T>
          </View>
          {sg.used_on ? null : <>
            <Button small kind="outline" label="pass" onPress={() => run(() => api.dismissDropSuggestion(sg.id))} />
            <Button small label="use it" onPress={() => open(sg)} />
          </>}
        </View>
      ))}
      <Sheet open={!!useFor} onClose={() => setUseFor(null)} title="which day?" sub={useFor?.body}>
        {movable.map((d) => (
          <Pressable key={d.day} onPress={() => { const sg = useFor!; setUseFor(null); run(() => api.dropQueueSet(d.day, sg.body, "text", null, sg.id), `set for ${label(d.day).dow} ${label(d.day).date}`); }}
            style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48, paddingHorizontal: 4, borderRadius: rad.sm, backgroundColor: pressed ? c.press : "transparent" })}>
            <T size={13} weight="black" style={{ width: 80 }}>{label(d.day).dow} {label(d.day).date}</T>
            <T size={13.5} color={c.muted2} asis lines={1} style={{ flex: 1 }}>replaces: {d.body}</T>
          </Pressable>
        ))}
      </Sheet>
      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit ? `${label(edit.day).dow}, ${label(edit.day).date}` : ""}>
        <Field value={edit?.body ?? ""} onChangeText={(t) => setEdit((e) => (e ? { ...e, body: t } : e))} placeholder="the best nap spot on campus" maxLength={120} multiline />
        <Segmented options={[["text", "type an answer"], ["scale", "1 to 10"], ["pick", "pick one of two"], ["song", "a song"]]} value={edit?.kind ?? "text"} onChange={(k) => setEdit((e) => (e ? { ...e, kind: k } : e))} />
        {edit?.kind === "pick" ? (
          <Row gap={8}>
            <View style={{ flex: 1 }}><Field value={edit.a} onChangeText={(t) => setEdit((e) => (e ? { ...e, a: t } : e))} placeholder="bagels" maxLength={30} /></View>
            <View style={{ flex: 1 }}><Field value={edit.b} onChangeText={(t) => setEdit((e) => (e ? { ...e, b: t } : e))} placeholder="bread" maxLength={30} /></View>
          </Row>
        ) : null}
        <T size={12} color={c.muted2}>short, specific and a little local gets the most answers. lowercase, no question mark needed.</T>
        <Button label={busy ? "saving…" : "save for this day"} disabled={busy || (edit?.body.trim().length ?? 0) < 3 || (edit?.kind === "pick" && (!edit.a.trim() || !edit.b.trim()))} onPress={save} />
        {edit?.custom ? <Button kind="outline" label="go back to the shared list's question" onPress={async () => { if (await run(() => api.dropQueueReset(edit!.day), "back to the shared list")) setEdit(null); }} /> : null}
      </Sheet>
    </View>
  );
}

function DropListPanel({ mod }: { mod?: boolean }) {
  const c = useColors();
  const toast = useToast();
  const q = useQuery({ queryKey: ["dropPrompts"], queryFn: api.dropPromptsAdmin });
  const [edit, setEdit] = useState<{ id: string | null; body: string; kind: "text" | "scale" | "pick" | "song"; a: string; b: string } | null>(null);
  const [busy, setBusy] = useState(false);
  if (q.isLoading) return <Loading />;
  const list = q.data ?? [];
  const day = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase();
  const save = async () => {
    if (!edit) return; setBusy(true);
    try { await api.saveDropPrompt(edit.id, edit.body, edit.kind, edit.kind === "pick" ? [edit.a, edit.b] : null); setEdit(null); q.refetch(); toast(edit.id ? "question updated" : "question added"); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  return (
    <View style={{ gap: 10 }}>
      <T size={13} color={c.muted2}>the questions every school's empty days are filled from. the one asked longest ago comes up next.</T>
      {mod ? null : <Button icon="plus" label="add a question" onPress={() => setEdit({ id: null, body: "", kind: "text", a: "", b: "" })} />}
      <View style={{ borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, overflow: "hidden" }}>
        {list.map((p, i) => (
          <Pressable key={p.id} disabled={mod} onPress={() => setEdit({ id: p.id, body: p.body, kind: p.kind ?? "text", a: p.options?.[0] ?? "", b: p.options?.[1] ?? "" })} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 11, paddingHorizontal: 14, borderTopWidth: i ? 1 : 0, borderTopColor: c.div, backgroundColor: pressed ? c.press : "transparent" })}>
            <View style={{ flex: 1, gap: 1 }}>
              <T size={14} weight="bold" asis>{p.body}{p.kind === "pick" && p.options ? `  (${p.options.join(" / ")})` : p.kind === "scale" ? "  (1 to 10)" : ""}</T>
              <T size={11.5} color={c.muted2}>{p.last ? `last asked ${day(p.last)}${p.times > 1 ? ` · ${p.times} times` : ""} · ${p.answers ?? 0} ${p.answers === 1 ? "answer" : "answers"}${p.times > 1 ? " on average" : ""}` : "not asked yet"}</T>
            </View>
            {mod ? null : <Icon name="edit" size={15} color={c.muted} />}
          </Pressable>
        ))}
      </View>
      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? "edit question" : "new question"}>
        <Field value={edit?.body ?? ""} onChangeText={(t) => setEdit((e) => (e ? { ...e, body: t } : e))} placeholder="the best nap spot on campus" maxLength={120} multiline autoFocus />
        <Segmented options={[["text", "type an answer"], ["scale", "1 to 10"], ["pick", "pick one of two"], ["song", "a song"]]} value={edit?.kind ?? "text"} onChange={(k) => setEdit((e) => (e ? { ...e, kind: k } : e))} />
        {edit?.kind === "pick" ? (
          <Row gap={8}>
            <View style={{ flex: 1 }}><Field value={edit.a} onChangeText={(t) => setEdit((e) => (e ? { ...e, a: t } : e))} placeholder="bagels" maxLength={30} /></View>
            <View style={{ flex: 1 }}><Field value={edit.b} onChangeText={(t) => setEdit((e) => (e ? { ...e, b: t } : e))} placeholder="bread" maxLength={30} /></View>
          </Row>
        ) : null}
        <T size={12} color={c.muted2}>short and specific gets the most answers. lowercase, no question mark needed.</T>
        <Button label={busy ? "saving…" : edit?.id ? "save" : "add it"} disabled={busy || (edit?.body.trim().length ?? 0) < 3 || (edit?.kind === "pick" && (!edit.a.trim() || !edit.b.trim()))} onPress={save} />
        {edit?.id ? <Button kind="outline" label="delete it" onPress={async () => { try { await api.deleteDropPrompt(edit.id!); setEdit(null); q.refetch(); toast("question deleted"); } catch (e) { toast(friendlyError(e)); } }} /> : null}
      </Sheet>
    </View>
  );
}

function PotwPanel() {
  const c = useColors();
  const toast = useToast();
  const q = useQuery({ queryKey: ["potwAdmin"], queryFn: api.potwAdmin });
  if (q.isLoading) return <Loading />;
  const list = q.data ?? [];
  const weeks = [...new Set(list.map((e) => e.week))];
  return (
    <View style={{ gap: 10 }}>
      <T size={13} color={c.muted2}>this runs itself through the daily drop: thursday is the photo drop (entries thursday and friday), saturday and sunday are the vote, and the winner goes up monday. a thin week gets topped up from event albums saturday morning. you only step in if something's off.</T>
      {!list.length ? <Empty quiet title="no photos yet" sub="this week's and last week's entries show up here" /> : weeks.sort().reverse().map((w) => {
        const rows = list.filter((e) => e.week === w);
        const top = rows.find((e) => !e.removed && e.chosen) ?? rows.find((e) => !e.removed);
        const past = !rows[0].current;
        return (
          <View key={w} style={{ gap: 8 }}>
            <T size={13} weight="black" color={c.muted2} style={{ marginTop: 6 }}>{past ? "last week · on the banner now" : "this week · " + ([6, 0].includes(new Date().getDay()) ? "voting" : [4, 5].includes(new Date().getDay()) ? "taking photos" : "opens thursday")}</T>
            {rows.map((e) => (
              <Card key={e.id} style={e.removed ? { opacity: 0.5 } : undefined}>
                <Row gap={12}>
                  <Image source={{ uri: publicUrl("media", e.image_path)! }} style={{ width: 84, height: 64, borderRadius: rad.sm, backgroundColor: c.soft }} contentFit="cover" />
                  <View style={{ flex: 1, gap: 2 }}>
                    <T size={14.5} weight="bold" asis lines={1}>{e.author}</T>
                    <T size={12.5} color={c.muted2}>{e.wins} won · {e.losses} lost{e.source === "album" ? " · from an event album" : ""}</T>
                    {e.removed ? <T size={12.5} weight="bold" color={c.roseInk}>taken out</T> : e.chosen ? <T size={12.5} weight="bold" color={c.blueInk}>chosen by rally</T> : e.id === top?.id ? <T size={12.5} weight="bold" color={c.blueInk}>{past ? "winner" : "leading"}</T> : null}
                  </View>
                </Row>
                {!e.removed ? (
                  <Row gap={8}>
                    <Button small kind="outline" label="take out" style={{ flex: 1 }} onPress={async () => { try { await api.potwFlag(e.id); q.refetch(); toast("taken out of the running"); } catch (x) { toast(friendlyError(x)); } }} />
                    <Button small kind={e.chosen ? "outline" : undefined} label={e.chosen ? "undo choice" : "make it the winner"} style={{ flex: 2 }} onPress={async () => { try { await api.potwChoose(e.id, !e.chosen); q.refetch(); toast(e.chosen ? "back to the votes" : "chosen · it wins this week"); } catch (x) { toast(friendlyError(x)); } }} />
                  </Row>
                ) : null}
              </Card>
            ))}
          </View>
        );
      })}
    </View>
  );
}

function IncomingPanel() {
  const c = useColors();
  const toast = useToast();
  const q = useQuery({ queryKey: ["incomingRequests"], queryFn: api.incomingRequests });
  const [urls, setUrls] = useState<Record<string, string>>({});
  useEffect(() => { (q.data ?? []).forEach((r) => { if (r.letter_path && !urls[r.id]) api.letterUrl(r.letter_path).then((u) => u && setUrls((x) => ({ ...x, [r.id]: u }))); }); }, [q.data]);   // eslint-disable-line react-hooks/exhaustive-deps
  if (q.isLoading) return <Loading />;
  const list = q.data ?? [];
  if (!list.length) return <Empty quiet title="no one waiting" sub="admitted students who ask to join their class show up here with their letter" />;
  return (
    <View style={{ gap: 10 }}>
      {list.map((r) => (
        <Card key={r.id}>
          <Row gap={12}>
            {urls[r.id] ? <Pressable onPress={() => Linking.openURL(urls[r.id])}><Image source={{ uri: urls[r.id] }} style={{ width: 64, height: 80, borderRadius: rad.sm, ...pol(c, c.soft)}} contentFit="cover" /></Pressable> : <View style={{ width: 64, height: 80, borderRadius: rad.sm, ...pol(c, c.soft), alignItems: "center", justifyContent: "center" }}><T size={11} color={c.muted2} center>no letter</T></View>}
            <View style={{ flex: 1, gap: 2 }}>
              <T size={15.5} weight="black" asis>{r.full_name}</T>
              <T size={13} color={c.muted2} asis>{r.email}</T>
              <T size={12.5} color={c.muted2}>class of '{String(r.class_year).slice(2)} · {new Date(r.created_at).toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase()}</T>
              {r.status !== "waiting" ? <T size={12.5} weight="bold" color={r.status === "ok" ? c.blueInk : c.roseInk}>{r.status === "ok" ? "let in" : "declined"}</T> : null}
            </View>
          </Row>
          {r.status === "waiting" ? (
            <Row gap={8}>
              <Button small kind="outline" label="decline" style={{ flex: 1 }} onPress={async () => { try { await api.decideIncoming(r.id, false); q.refetch(); } catch (e) { toast(friendlyError(e)); } }} />
              <Button small label="let them in" style={{ flex: 2 }} onPress={async () => { try { await api.decideIncoming(r.id, true); q.refetch(); toast(`${r.full_name.split(" ")[0]} can sign in now`); } catch (e) { toast(friendlyError(e)); } }} />
            </Row>
          ) : null}
        </Card>
      ))}
    </View>
  );
}

function RAPanel({ list, loading, refetch }: { list?: api.RARequest[]; loading: boolean; refetch: () => void }) {
  const c = useColors();
  const toast = useToast();
  const urls = useQuery({ queryKey: ["raProofs", (list ?? []).map((r) => r.id).join()], enabled: !!list?.length,
    queryFn: async () => Object.fromEntries(await Promise.all((list ?? []).map(async (r) => [r.id, await signedUrl(r.proof_path, "verify")] as const))) });
  if (loading) return <Loading />;
  if (!list?.length) return <Empty quiet title="no RA requests" sub="RAs send a screenshot from their hall space. they show up here" />;
  return (
    <>
      {list.map((r) => (
        <Card key={r.id}>
          <Row>
            <Avatar name={r.user.full_name} path={r.user.avatar_path} id={r.user.id} size={38} />
            <View style={{ flex: 1 }}><T size={15} weight="bold" asis>{r.user.full_name}</T><T size={12.5} color={c.muted2} asis>{r.hall} · {r.school} · {r.user.school_email}</T></View>
            <T size={12} color={c.muted2}>{ago(r.created_at)}</T>
          </Row>
          {urls.data?.[r.id] ? <Image source={{ uri: urls.data[r.id]! }} style={{ width: "100%", height: 320, borderRadius: rad.md, backgroundColor: c.soft }} contentFit="contain" /> : <View style={{ height: 120, borderRadius: rad.md, backgroundColor: c.soft }} />}
          <Row gap={8}>
            <Button small kind="outline" label="decline" style={{ flex: 1 }} onPress={async () => { try { await api.decideRA(r.id, false); refetch(); toast("declined · they can send another"); } catch (e) { toast(friendlyError(e)); } }} />
            <Button small label="verify" style={{ flex: 1 }} onPress={async () => { try { await api.decideRA(r.id, true); refetch(); toast(`${r.user.full_name.split(" ")[0]} is the RA for ${r.hall}`); } catch (e) { toast(friendlyError(e)); } }} />
          </Row>
        </Card>
      ))}
    </>
  );
}

/** Find someone at your school by name or school email, and pause or un-pause them. A search, not a list: every
 *  search is written to the team's log, and emails only show when you searched by one. */
function PeoplePanel() {
  const c = useColors();
  const toast = useToast();
  const [q, setQ] = useState("");
  const [ran, setRan] = useState("");
  const [why, setWhy] = useState("");
  const [pick, setPick] = useState<api.FoundPerson | null>(null);
  const found = useQuery({ queryKey: ["modFind", ran], queryFn: () => api.modFindPeople(ran), enabled: ran.length >= 2 });
  const go = () => { const t = q.trim(); if (t.length < 2) { toast("type at least two letters"); return; } setRan(t); };
  const act = async (fn: () => Promise<unknown>, ok: string) => { try { await fn(); toast(ok); setPick(null); setWhy(""); found.refetch(); } catch (e) { toast(friendlyError(e)); } };
  return (
    <View style={{ gap: 10 }}>
      <T size={13} color={c.muted2}>look someone up at your school by name or school email. every search goes in the log, and there's no full list on purpose.</T>
      <Row gap={8}>
        <View style={{ flex: 1 }}><Field value={q} onChangeText={setQ} onSubmitEditing={go} placeholder="a name or school email" autoCapitalize="none" autoCorrect={false} returnKeyType="search" /></View>
        <Button small label="find" onPress={go} />
      </Row>
      {found.isLoading && ran ? <Loading /> : ran && !(found.data ?? []).length ? <Empty quiet title="nobody by that name here" /> : (found.data ?? []).map((p) => (
        <Pressable key={p.id} onPress={() => setPick(p)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderRadius: rad.md, ...polished(c), ...(pressed ? { backgroundColor: c.press } : null) })}>
          <Avatar name={p.full_name} path={p.avatar_path} id={p.id} size={38} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <T size={14.5} weight="bold" asis lines={1}>{p.full_name}</T>
            <T size={12} color={c.muted2} asis lines={1}>{[p.class_year ? `class of '${String(p.class_year).slice(2)}` : null, `joined ${new Date(p.joined).toLocaleDateString("en-US", { month: "short", year: "numeric" }).toLowerCase()}`, p.orgs ? `${p.orgs} org${p.orgs === 1 ? "" : "s"}` : null, p.email].filter(Boolean).join(" · ")}</T>
          </View>
          {p.suspended ? <T size={12} weight="black" color={c.danger}>paused</T> : p.reports ? <T size={12} weight="black" color={c.alert}>{p.reports} report{p.reports === 1 ? "" : "s"}</T> : null}
        </Pressable>
      ))}
      <Sheet open={!!pick} onClose={() => { setPick(null); setWhy(""); }} title={pick?.full_name} sub={pick?.suspended ? `paused${pick.suspended_reason ? " · " + pick.suspended_reason : ""}` : "they can't post, message or be seen while paused"}>
        {pick ? (
          <>
            <Button kind="soft" label="see their profile" onPress={() => { const id = pick.id; setPick(null); router.push(`/u/${id}` as never); }} />
            {pick.suspended ? <Button label="un-pause" onPress={() => act(() => api.modUnsuspend(pick.id), "un-paused")} /> : (
              <>
                <Field value={why} onChangeText={setWhy} placeholder="why? they'll see this" maxLength={200} />
                <Button kind="danger" label="pause the account" disabled={why.trim().length < 3} onPress={() => act(() => api.modSuspend(pick.id, why.trim()), "paused")} />
              </>
            )}
          </>
        ) : null}
      </Sheet>
    </View>
  );
}
