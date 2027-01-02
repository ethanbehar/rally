// The officer workspace: where an e-board runs the club. Officers only. It opens on a dashboard every time; a tab
// row (home, events, tasks, members, money, notes, calendar) sits under the header in the same order in every club,
// and you can swipe between tabs. The header has the club switcher, search and a + that adds to the tab you're on.
// `/org/workspace/all` is every club you're an officer of, together.
import { Chips } from "@/components/Chips";
import { ClubLog } from "@/components/ClubLog";
import { ClubPass } from "@/components/ClubPass";
import { DashRow } from "@/components/DashRow";
import { PopMenu } from "@/components/PopMenu";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ClubMonth, MoneySheet, TaskDeck, WhoDoes } from "@/components/ClubToday";
import { OrgGoalEditor } from "@/components/LifePanel";
import { router, useLocalSearchParams } from "expo-router";
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Alert, Platform, Pressable, ScrollView, Share, View } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { EventCover } from "@/components/EventCover";
import { Icon, type IconName } from "@/components/Icon";
import { MenuTitle, SideMenu, type MenuItem } from "@/components/SideMenu";
import { markSwipeOpen } from "@/lib/peek";
import { useWide } from "@/lib/wide";
import { OrgDesk } from "@/components/OrgDesk";
import { OrgManage } from "@/components/OrgManage";
import { Avatar, Button, Embedded, Empty, Field, Loading, PageTabs, Row, Screen, Segmented, Sheet, T, Toggle, useToast } from "@/components/ui";
import { useSwipe } from "@/components/gestures";
import { useMe, useOrg } from "@/hooks/data";
import { PickBox } from "@/components/PickBox";
import { DashBlocks, grip, useDash, START, type Built } from "@/components/DashBlocks";
import { EventPlan } from "@/components/EventPlan";
import { ClubMoney, cash as dollars, moved } from "@/components/ClubMoney";
import { CountBar, SideCard, Two } from "@/components/DashRow";
import { Star, StarHost, useStars } from "@/components/Stars";
import { TaskBoard } from "@/components/TaskBoard";
import { MyPlace, usePagePeople } from "@/components/PageFaces";
import * as api from "@/lib/api";
import * as ws from "@/lib/api/workspace";
import { orgWord, when } from "@/lib/format";
import { pickPhoto } from "@/lib/pickPhoto";
import { friendlyError, publicUrl, uploadImage } from "@/lib/supabase";
import { fx, pickBox, rad, useColors } from "@/lib/theme";

export const WS_TABS = ["home", "events", "tasks", "members", "money", "inbox", "calendar", "notes"] as const;
export type WsTab = (typeof WS_TABS)[number] | "settings";
/** the second row, for the tabs with more than one thing in them. the first of each is where it opens */
const SUBS: Partial<Record<WsTab, [string, string][]>> = { home: [["", "today"], ["insights", "insights"], ["log", "log"]], events: [["", "planning"], ["attendance", "attendance"]], members: [["", "everyone"], ["roles", "invites and teams"], ["elections", "elections"], ["handover", "handing over"]], money: [["", "budget"], ["goals", "goals"], ["dues", "dues"]], inbox: [["", "questions"], ["announce", "announce"]], notes: [["", "notes"], ["albums", "photo albums"]] };
const Applications = lazy(() => import("../apps/[id]")), Albums = lazy(() => import("../albums/[id]")), Binder = lazy(() => import("../notes/[id]")), Elections = lazy(() => import("../elections/[id]"));
type Add = "event" | "task" | "announcement" | "poll" | "expense" | "note" | "content";
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const plus = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };
/** "today", "tmrw", "fri dec 26", and "3d late" once it has passed */
export const dayWord = (day: string | null, late = true) => {
  if (!day) return "no date";
  const d = new Date(day + "T12:00:00"); const n = Math.round((d.getTime() - new Date(iso(new Date()) + "T12:00:00").getTime()) / 86400000);
  if (n === 0) return "today"; if (n === 1) return "tmrw"; if (n < 0 && late) return `${-n}d late`;
  return d.toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric" }).toLowerCase().replace(",", "");
};
const saveFile = async (name: string, text: string) => {
  if (Platform.OS === "web") { const a = document.createElement("a"); a.href = "data:text/csv;charset=utf-8," + encodeURIComponent(text); a.download = name; a.click(); }
  else await Share.share({ message: text, title: name });
};

export default function Workspace() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const p = useLocalSearchParams<{ id: string; tab?: string; event?: string; add?: string; sub?: string; handoff?: string }>();
  const id = String(p.id);
  const all = id === "all";
  const [tab, setTab] = useState<WsTab>(p.tab === "settings" || (WS_TABS as readonly string[]).includes(p.tab ?? "") ? (p.tab as WsTab) : "home");
  const [sub, setSub] = useState(p.handoff === "1" ? "handover" : p.sub ?? "");
  // a link to another part of the dashboard while it's already open
  useEffect(() => { if (p.tab === "settings" || (WS_TABS as readonly string[]).includes(p.tab ?? "")) { setTab(p.tab as WsTab); setSub(p.sub ?? ""); } }, [p.tab, p.sub]);
  const inbox = useQuery({ queryKey: ["orgInbox", id], queryFn: () => api.orgInbox(id), enabled: !all });
  const waiting = (inbox.data ?? []).filter((m) => !m.reply && !m.handled_at).length;
  const [add, setAdd] = useState<Add | null>(null);
  const [addFor, setAddFor] = useState<{ event_id?: string } | null>(null);
  const [switcher, setSwitcher] = useState(false);
  const [find, setFind] = useState(false);
  const mine = useQuery({ queryKey: ["wsMine"], queryFn: ws.wsMine, staleTime: 30_000 });
  const home = useQuery({ queryKey: ["wsHome", id], queryFn: () => ws.wsHome(id), enabled: !all, retry: false });
  useEffect(() => { if (p.add && !all) setAdd(p.add as Add); }, [p.add, all]);
  // pressing "events" again, while one is open, goes back to the list
  const [fresh, setFresh] = useState(0);
  const go = (t: WsTab, s = "") => { if (t === "events") setFresh((n) => n + 1); setTab(t); setSub(s); };
  const step = (d: number) => { const all: WsTab[] = [...WS_TABS, "settings"], i = all.indexOf(tab) + d; if (i >= 0 && i < all.length) go(all[i]); };
  const wide = useWide();
  const swipe = useSwipe(wide ? {} : { left: () => step(1), right: () => step(-1) });
  const again = () => { qc.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith("ws") }); };
  const open = (a: Add, f?: { event_id?: string }) => { setAddFor(f ?? null); setAdd(a); };
  // the + always says what it can make, right where you pressed it
  const [newAt, setNewAt] = useState<{ x: number; y: number } | null>(null);
  const quick = (e?: unknown) => { const n = (e as { nativeEvent?: { pageX?: number; pageY?: number } } | undefined)?.nativeEvent; setNewAt({ x: (n?.pageX ?? 9999) - 190, y: n?.pageY ?? 60 }); };
  const NEW: [Add, IconName, string][] = [["event", "cal", "event"], ["task", "check", "task"], ["announcement", "megaphone", "announcement"], ["poll", "poll", "poll"], ["expense", "dollar", "money in or out"], ["note", "edit", "meeting note"], ["content", "image", "post to make"]];
  const clubs = mine.data?.clubs ?? [];
  const org = home.data?.org;
  const denied = !all && home.isError;
  const full = useOrg(all ? "" : id), greek = full.data?.org?.kind === "greek";
  const subs: [string, string][] = [...(SUBS[tab] ?? []), ...(tab === "members" && (greek || sub === "rush") ? [["rush", "rush"] as [string, string]] : [])];
  // the parts that came from the old settings and tools pages
  const at = `${tab}/${sub}`;
  const desk = ({ "inbox/": "inbox", "inbox/announce": "announce", "home/insights": "insights", "settings/page": "page", ...(wide ? { "settings/": "page" } : null), "settings/channels": "channels" } as const)[at as "inbox/"];
  // pages of their own anywhere else, drawn in here
  const whole = at === "settings/apps" ? <Applications /> : at === "notes/albums" ? <Albums /> : at === "members/elections" ? <Elections /> : at === "members/handover" ? <><ClubPass o={id} /><Binder only="handoff" /></> : at === "home/log" ? <ClubLog o={id} /> : at === "money/goals" ? <Goals o={id} /> : null;
  const manage = ({ "members/roles": "people", "members/rush": "rush", "money/dues": "dues", "events/attendance": "attendance", "settings/welcome": "overview" } as const)[at as "members/roles"];

  const head = (
    <Pressable accessibilityRole="button" accessibilityLabel="Switch club" onPress={() => setSwitcher(true)} style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1, minWidth: 0 }}>
      {all ? <View style={{ width: 28, height: 28, borderRadius: rad.sm, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}><Icon name="layers" size={15} color={c.ink} /></View>
        : <Avatar name={org?.name ?? ""} path={org?.logo_path} size={28} square bg={org?.color ?? undefined} />}
      <T size={16} weight="black" asis lines={1} style={{ flexShrink: 1 }}>{all ? "all my clubs" : org?.name ?? ""}</T>
      <View style={{ transform: [{ rotate: "90deg" }] }}><Icon name="chevron" size={12} color={c.muted2} stroke={2.6} /></View>
      {clubs.some((x) => x.needs && x.id !== id) ? <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: c.rose }} /> : null}
    </Pressable>
  );
  const right = all ? undefined : (
    <Row gap={14}>
      <Pressable accessibilityLabel="Search this club" hitSlop={8} onPress={() => setFind(true)}><Icon name="search" size={20} color={c.ink} /></Pressable>
      <Pressable accessibilityLabel="Make something new" hitSlop={8} onPress={quick}><Icon name="plus" size={22} color={c.ink} stroke={2.4} /></Pressable>
    </Row>
  );

  if (denied) return <Screen title="club dashboard">{/officer|allowed|permission/i.test(String((home.error as Error)?.message)) ? <Empty title="officers only" sub="the dashboard is for this club's e-board" /> : <Empty title="the dashboard didn't load" sub={friendlyError(home.error)} action="try again" onAction={() => { void home.refetch(); }} />}</Screen>;
  const section = (
          <View {...swipe} style={{ gap: 14, minHeight: 420 }}>
            {whole ? <Embedded.Provider value><Suspense fallback={<Loading />}>{whole}</Suspense></Embedded.Provider>
              : desk ? <Embedded.Provider value><OrgDesk id={id} part={desk} onAnnounce={() => go("inbox", "announce")} /></Embedded.Provider>
              : manage ? <Embedded.Provider value><OrgManage id={id} part={manage} onDues={() => go("money", "dues")} /></Embedded.Provider>
              : tab === "settings" ? <Settings o={id} word={orgWord(full.data?.org)} pick={setSub} />
              : tab === "home" ? <Home waiting={waiting} o={id} d={home.data} loading={home.isLoading} go={go} open={open} again={again} />
              : tab === "events" ? <Events key={`${p.event ?? ""}:${fresh}`} o={id} first={p.event} go={go} open={open} again={again} />
              : tab === "tasks" ? <Tasks o={id} again={again} />
              : tab === "members" ? <Members o={id} go={go} role={home.data?.role} again={again} />
              : tab === "money" ? <ClubMoney o={id} go={() => go("money", "dues")} open={() => open("expense")} again={again} />
              : tab === "notes" ? <Notes o={id} open={open} />
              : <Calendar o={id} open={open} again={again} />}
          </View>
  );
  const sheets = (<>
      <Sheet open={switcher} onClose={() => setSwitcher(false)} title="your clubs">
        <View style={{ gap: 2 }}>
          {clubs.length > 1 ? <Line icon="layers" title="all my clubs" sub="every task, event and announcement" on={all} onPress={() => { setSwitcher(false); router.replace("/org/workspace/all" as never); }} /> : null}
          {clubs.map((k) => (
            <Pressable key={k.id} accessibilityRole="button" onPress={() => { setSwitcher(false); router.replace(`/org/workspace/${k.id}?tab=${tab}` as never); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, opacity: pressed ? 0.7 : 1 })}>
              <Avatar name={k.name} path={k.logo_path} size={36} square bg={k.color ?? undefined} />
              <T size={15.5} weight={k.id === id ? "black" : "bold"} asis lines={1} style={{ flex: 1 }}>{k.name}</T>
              {k.needs ? <View accessibilityLabel="needs you" style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: c.rose }} /> : null}
              {k.id === id ? <Icon name="check" size={16} color={c.ink} stroke={2.6} /> : null}
            </Pressable>
          ))}
        </View>
      </Sheet>
      <PopMenu at={newAt} onClose={() => setNewAt(null)} items={NEW.map(([k, icon, label]) => ({ label, icon, onPress: () => open(k) }))} />
      {!all ? <AddSheets o={id} add={add} seed={addFor} onClose={() => setAdd(null)} done={(msg) => { setAdd(null); again(); toast(msg); }} /> : null}
      {!all ? <Search o={id} open={find} onClose={() => setFind(false)} go={(t) => { setFind(false); setTab(t); }} /> : null}
  </>);
  // a computer: everything in one list down the left, and it stays there whatever you open
  if (wide) {
    const places: [string, string, IconName, [string, string][]][] = [
      ["home", "today", "home", [["home/", "today"], ["tasks/", "tasks"], ["inbox/", waiting ? `questions ${waiting}` : "questions"], ["inbox/announce", "announce"], ["home/insights", "insights"], ["home/log", "log"]]],
      ["events", "events", "cal", [["events/", "planning"], ["events/attendance", "attendance"], ["calendar/", "posts to make"]]],
      ["people", "people", "people", [["members/", "everyone"], ["members/roles", "invites and teams"], ...(greek ? [["members/rush", "rush"] as [string, string]] : []), ["members/elections", "elections"], ["members/handover", "handing over"]]],
      ["money", "money", "dollar", [["money/", "budget"], ["money/goals", "goals"], ["money/dues", "dues"]]],
      ["files", "files", "folder", [["notes/", "notes"], ["notes/albums", "photo albums"]]],
      ["settings", "settings", "gear", [["settings/page", "page"], ["settings/channels", "channels"], ["settings/welcome", "joining"], ["settings/apps", "applications"]]]];
    const here = at === "settings/" ? "settings/page" : at, place = places.find((x) => x[3].some((y) => y[0] === here)) ?? places[0], to = (key: string) => { const [t, x = ""] = key.split("/") as [WsTab, string?]; go(t, x); };
    const groups: { label?: string; items: MenuItem[] }[] = all ? [{ label: "clubs", items: [{ key: "all", label: "all my clubs", icon: "layers" as const, onPress: () => {} }, ...clubs.map((k) => ({ key: k.id, label: k.name, n: k.needs ? 1 : 0, onPress: () => { markSwipeOpen(); router.replace(`/org/workspace/${k.id}` as never); } }))] }]
      : [{ items: places.map(([key, label, icon, parts]) => ({ key, label, icon, n: key === "home" ? waiting : undefined, onPress: () => to(parts[0][0]) })) }];
    const on = all ? "all" : place[0];
    return (
      <Screen full="pop" scroll={false} width={0}>
        <SideMenu on={on} max={1040} head={head} groups={groups}>
          {all ? <MenuTitle>all my clubs</MenuTitle> : (
            <Row gap={18} style={{ minHeight: 38, paddingRight: 30, flexWrap: "wrap" }}>{place[3].length > 1 ? <PageTabs options={place[3].map(([key, label]) => [key, label] as const)} value={here} onChange={(k) => to(k)} /> : <T size={20} weight="display">{place[3][0]?.[1]}</T>}
              <Row gap={4} style={{ marginLeft: "auto" }}><Pressable accessibilityRole="button" accessibilityLabel="Search this club" onPress={() => setFind(true)} style={(st) => ({ width: 36, height: 36, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", backgroundColor: st.pressed || (st as { hovered?: boolean }).hovered ? c.soft : "transparent" })}><Icon name="search" size={17} color={c.ink} /></Pressable><Pressable accessibilityRole="button" accessibilityLabel="Make something new" onPress={quick} style={({ pressed }) => ({ height: 36, paddingHorizontal: 13, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 7, backgroundColor: c.ink, opacity: pressed ? 0.85 : 1 })}><Icon name="plus" size={13} color={c.bg} stroke={2.8} /><T size={14} weight="bold" color={c.bg}>new</T></Pressable></Row></Row>)}
          {all ? <AllClubs data={mine.data} loading={mine.isLoading} again={again} /> : <StarHost o={id}>{section}</StarHost>}
        </SideMenu>
        {sheets}
      </Screen>);
  }
  return (
    <Screen titleNode={head} right={right}>
      {all ? <AllClubs data={mine.data} loading={mine.isLoading} again={again} /> : (
        <>
          <TabRow tab={tab} onPick={(t) => go(t)} waiting={waiting} />
          {subs.length > 1 ? <Segmented look="tabs" options={subs.map(([k, l]) => [k, k === "" && tab === "inbox" && waiting ? `${l} · ${waiting}` : l] as [string, string])} value={sub} onChange={setSub} /> : null}
          {tab === "settings" ? (sub ? <Pressable accessibilityRole="button" accessibilityLabel="Back to settings" hitSlop={8} onPress={() => setSub("")} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", height: 30, opacity: pressed ? 0.6 : 1 })}><Icon name="back" size={15} color={c.muted2} /><T size={14} weight="bold" color={c.muted2}>settings</T><T size={14} weight="bold">· {sub === "welcome" ? "joining" : sub === "apps" ? "applications" : sub}</T></Pressable> : <T size={19} weight="display">settings</T>) : null}
          <StarHost o={id}>{section}</StarHost>
        </>
      )}
      {sheets}
    </Screen>
  );
}

// ---------- small shared pieces ----------
/** everything that's set once and left alone: the last part of the dashboard, not a place of its own. what you do every week is in the other tabs */
function Settings({ o, word, pick }: { o: string; word: string; pick: (sub: string) => void }) {
  const c = useColors();
  const rows: [string, IconName, () => void][] = [
    ["page", "globe", () => pick("page")], ["channels", "hash", () => pick("channels")], ["joining", "addfriend", () => pick("welcome")], ["applications", "layers", () => pick("apps")],
    [`${word} challenge`, "flag", () => router.push(`/challenge/new?org=${o}` as never)],
  ];
  return <Box>{rows.map(([t, icon, go], i) => <View key={t} style={{ paddingHorizontal: 14, borderTopWidth: i ? 1 : 0, borderTopColor: c.div }}><Line icon={icon} title={t} onPress={go} right={<Icon name="chevron" size={13} color={c.muted} />} /></View>)}</Box>;
}
function TabRow({ tab, onPick, waiting }: { tab: WsTab; onPick: (t: WsTab) => void; waiting: number }) {
  return <PageTabs options={([...WS_TABS, "settings"] as WsTab[]).map((t) => [t, t, t === "inbox" ? waiting : 0] as const)} value={tab} onChange={onPick} />;
}
function Line({ icon, title, sub, onPress, on, right }: { icon?: IconName; title: string; sub?: string; onPress?: () => void; on?: boolean; right?: React.ReactNode }) {
  const c = useColors();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 11, opacity: pressed ? 0.7 : 1 })}>
      {icon ? <Icon name={icon} size={19} color={c.ink} /> : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <T size={15.5} weight={on ? "black" : "bold"} asis lines={1}>{title}</T>
        {sub ? <T size={12.5} color={c.muted2} asis lines={1}>{sub}</T> : null}
      </View>
      {right ?? (on ? <Icon name="check" size={16} color={c.ink} stroke={2.6} /> : null)}
    </Pressable>
  );
}
/** a dashboard card: what it is, one number, one line, one button. tapping the card opens its section */
function Tile({ label, big, line, action, onAction, onPress, ring, loading }: { label: string; big: string; line?: string; action?: string; onAction?: () => void; onPress: () => void; ring?: number; loading?: boolean }) {
  const c = useColors();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, padding: 14, gap: 8, opacity: pressed ? 0.85 : 1 })}>
      <Row gap={10}>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <T size={12.5} weight="black" color={c.muted2}>{label}</T>
          <T size={21} weight="display" asis lines={1}>{big}</T>
          {line ? <T size={13} color={c.muted2} asis lines={1}>{line}</T> : null}
        </View>
        {ring != null ? <Ring v={ring} /> : null}
        {action ? <Button small kind="soft" label={action} loading={loading} onPress={onAction} /> : null}
      </Row>
    </Pressable>
  );
}
/** how much of a checklist is done, as a ring */
function Ring({ v, size = 44 }: { v: number; size?: number }) {
  const c = useColors();
  const pct = Math.max(0, Math.min(1, v));
  if (Platform.OS !== "web") return <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 4, borderColor: pct >= 1 ? c.ink : c.div, alignItems: "center", justifyContent: "center" }}><T size={11.5} weight="black">{Math.round(pct * 100)}</T></View>;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center", ...({ background: `conic-gradient(${c.ink} ${pct * 360}deg, ${c.div} 0deg)` } as object) }}>
      <View style={{ width: size - 9, height: size - 9, borderRadius: size / 2, backgroundColor: c.card, alignItems: "center", justifyContent: "center" }}>{size < 40 ? (pct >= 1 ? <Icon name="check" size={12} color={c.ink} stroke={3} /> : <T size={11} weight="black">{Math.round(pct * 100)}</T>) : <T size={11.5} weight="black">{Math.round(pct * 100)}%</T>}</View>
    </View>
  );
}
/** pick a day: a few quick ones, and a stepper for anything else */
function DayPick({ value, onChange, label = "due" }: { value: string | null; onChange: (d: string | null) => void; label?: string }) {
  const c = useColors();
  const move = (n: number) => { const d = new Date((value ?? iso(new Date())) + "T12:00:00"); d.setDate(d.getDate() + n); onChange(iso(d)); };
  return (
    <View style={{ gap: 6 }}>
      <T size={12.5} weight="black" color={c.muted2}>{label}</T>
      <Row gap={6} style={{ flexWrap: "wrap" }}>
        {([[plus(0), "today"], [plus(1), "tmrw"], [plus(7), "in a week"]] as [string, string][]).map(([d, l]) => (
          <Pressable key={l} onPress={() => onChange(d)} style={{ height: 36, paddingHorizontal: 12, borderRadius: rad.sm, justifyContent: "center", ...pickBox(c, value === d) }}><T size={13.5} weight="bold" color={value === d ? c.ink : c.muted2}>{l}</T></Pressable>
        ))}
        <Row gap={0} style={{ height: 36, borderRadius: rad.sm, backgroundColor: c.soft }}>
          <Pressable accessibilityLabel="A day earlier" onPress={() => move(-1)} style={{ width: 34, height: 36, alignItems: "center", justifyContent: "center" }}><T size={17} weight="black">−</T></Pressable>
          <T size={13.5} weight="bold" asis style={{ minWidth: 76, textAlign: "center" }}>{value ? dayWord(value, false) : "no date"}</T>
          <Pressable accessibilityLabel="A day later" onPress={() => move(1)} style={{ width: 34, height: 36, alignItems: "center", justifyContent: "center" }}><T size={17} weight="black">+</T></Pressable>
        </Row>
      </Row>
    </View>
  );
}
function Box({ children }: { children: React.ReactNode }) {
  const c = useColors();
  return <View style={{ borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, overflow: "hidden" }}>{children}</View>;
}
function Head({ children, right }: { children: string; right?: React.ReactNode }) {
  const c = useColors();
  return <Row gap={8}><T size={13} weight="black" color={c.muted2} style={{ flex: 1 }}>{children}</T>{right}</Row>;
}
/** a task as a small card: press it to open, the corner when it's done */
function TaskCard({ t, onToggle, onPress, showClub, width }: { t: ws.WsTask; onToggle: () => void; onPress?: () => void; showClub?: boolean; width?: number }) {
  const c = useColors(), late = !t.done && !!t.due_on && t.due_on < iso(new Date());
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t.title} onPress={onPress} style={(st) => ({ width, minHeight: 92, padding: 14, gap: 10, justifyContent: "space-between", borderRadius: rad.md, borderWidth: 1, borderColor: c.edge, backgroundColor: c.card, opacity: st.pressed ? 0.85 : t.done ? 0.6 : 1, ...({ backgroundImage: `radial-gradient(${c.ink}12 1px, transparent 1.3px)`, backgroundSize: "22px 22px" } as object) })}>
      <T size={15} weight="bold" asis lines={2} style={{ lineHeight: 20 }}>{t.title}</T>
      <Row gap={8}>
        {t.owner ? <Avatar name={t.owner} path={t.owner_path} id={t.owner_id ?? undefined} size={22} /> : null}
        <T size={13} asis lines={1} color={late ? c.roseInk : c.muted2} style={{ flex: 1 }}>{[showClub ? t.club : null, t.done ? "done" : dayWord(t.due_on), t.event].filter(Boolean).join(" · ")}</T>
        <Pressable accessibilityRole="button" accessibilityLabel={t.done ? `Put back: ${t.title}` : `Done: ${t.title}`} hitSlop={8} onPress={onToggle} style={(st) => ({ width: 32, height: 28, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", backgroundColor: st.pressed || (st as { hovered?: boolean }).hovered ? c.press : c.soft })}><Icon name={t.done ? "undo" : "check"} size={13} color={c.ink} stroke={2.6} /></Pressable>
      </Row>
    </Pressable>
  );
}
/** cards side by side: in columns on a computer, a row you push along on a phone */
function TaskShelf({ list, onToggle, onPress, showClub }: { list: ws.WsTask[]; onToggle: (t: ws.WsTask) => void; onPress?: (t: ws.WsTask) => void; showClub?: boolean }) {
  const wide = useWide(), card = (t: ws.WsTask) => <TaskCard key={t.id} t={t} showClub={showClub} width={wide ? undefined : 232} onToggle={() => onToggle(t)} onPress={onPress ? () => onPress(t) : undefined} />;
  return wide ? <View style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(232px, 1fr))", gap: 10 } as object}>{list.map(card)}</View>
    : <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 10, paddingHorizontal: 16 }}>{list.map(card)}</ScrollView>;
}

// ---------- home: the dashboard ----------
function Home({ o, d, loading, go, open, again, waiting }: { waiting: number; o: string; d?: ws.WsHome; loading: boolean; go: (t: WsTab, sub?: string) => void; open: (a: Add, f?: { event_id?: string }) => void; again: () => void }) {
  const c = useColors();
  const toast = useToast();
  const [busy, setBusy] = useState(""), [whose, setWhose] = useState<string | null>(null), [edit, setEdit] = useState<ws.WsTask | null>(null), wide = useWide();
  const list = useQuery({ queryKey: ["wsTasks", o], queryFn: () => ws.wsTasks(o) }), people = useQuery({ queryKey: ["wsMembers", o], queryFn: () => ws.wsMembers(o), staleTime: 60_000 }), cal = useQuery({ queryKey: ["wsCalendar", o], queryFn: () => ws.wsCalendar(o) }), cash = useQuery({ queryKey: ["wsMoney", o], queryFn: () => ws.wsMoney(o) });
  const full = useOrg(o), stars = useStars(), dash = useDash(o), has = (k: string) => (dash.data ?? START).some((b) => b.kind === k);
  const inbox = useQuery({ queryKey: ["orgInbox", o], queryFn: () => api.orgInbox(o) }), posts = useQuery({ queryKey: ["wsContent", o], queryFn: () => ws.wsContent(o), enabled: has("posts") }), log = useQuery({ queryKey: ["wsLog", o, "dash"], queryFn: () => ws.wsLog(o, null, null), enabled: has("log") });
  if (loading || !d || dash.isLoading) return <Loading />;
  const t = d.today;
  const run = async (key: string, f: () => Promise<unknown>, said: string) => { setBusy(key); try { await f(); toast(said); again(); } catch (e) { toast(friendlyError(e)); } finally { setBusy(""); } };
  const ev = d.event, m = d.money, a = d.announcement;
  // what's waiting on somebody, and nothing that's already on the page below
  const needs = ([
    waiting ? ["ask", `${waiting} ${waiting === 1 ? "question" : "questions"} to answer`, () => go("inbox")] : null,
    t.unpaid ? ["dues", `${t.unpaid} unpaid ${m.dues?.title?.toLowerCase() ?? "dues"}`, () => go("money", "dues"), ["remind them", () => { void run("dues", () => api.duesRemind(m.dues!.id), "reminded"); }]] : null,
    t.requests ? ["req", `${t.requests} ${t.requests === 1 ? "expense" : "expenses"} to approve`, () => go("money")] : null,
    t.rsvp_closes ? ["rsvp", `${t.rsvp_closes.title} sign-ups close ${when(t.rsvp_closes.at).split(" ")[0]}`, () => go("events")] : null,
  ] as ([string, string, () => void, [string, () => void]?] | null)[]).filter((x): x is [string, string, () => void, [string, () => void]?] => !!x);
  const officers = (people.data ?? []).filter((x) => x.role !== "member"), tasks = list.data ?? [], open_ = tasks.filter((x) => !x.done).sort((x, y) => (x.due_on ?? "9").localeCompare(y.due_on ?? "9")), mine = open_.filter((x) => x.mine), view = whose ?? (mine.length ? "mine" : "all");
  const pile = view === "mine" ? mine : view === "all" ? open_ : open_.filter((x) => (x.owner_id ?? "") === view.slice(1)), named = view[0] === "@" ? officers.find((x) => x.id === view.slice(1))?.full_name.split(" ")[0] ?? "nobody yet" : null;
  const panel = (title: string, right: React.ReactNode, kids: React.ReactNode, style?: object) => <View style={[{ borderRadius: rad.lg, backgroundColor: c.card, padding: 16, gap: 12 }, style]}><Row gap={8} {...grip} style={{ minHeight: 30, cursor: "grab" } as object}><T size={16} weight="display" style={{ flex: 1 }}>{title}</T>{right}</Row>{kids}</View>;
  const plusBtn = (label: string, press: () => void) => <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={6} onPress={press} style={({ pressed }) => ({ width: 30, height: 30, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? c.press : c.soft })}><Icon name="plus" size={13} color={c.ink} stroke={2.6} /></Pressable>;
  const see = (label: string, press: () => void) => <Pressable accessibilityRole="button" hitSlop={8} onPress={press}><T size={14} weight="bold" color={c.muted2}>{label}</T></Pressable>;
  const todo = panel("to do", <Row gap={10}>
      {named ? <Pressable accessibilityRole="button" accessibilityLabel={`Only ${named}'s. Show everyone's`} hitSlop={6} onPress={() => setWhose("all")} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}><T size={14} weight="bold">{named}</T><Icon name="close" size={9} color={c.muted2} stroke={3} /></Pressable>
        : mine.length && mine.length < open_.length ? <PageTabs size={13.5} height={28} options={[["mine", "yours"], ["all", "all"]] as const} value={view as "mine" | "all"} onChange={setWhose} /> : null}
      {see("board", () => go("tasks"))}{plusBtn("Add a task", () => open("task"))}</Row>,
    <TaskDeck key={view} tasks={pile} onDone={async (x) => { try { await ws.wsTaskDone(x.id, true); again(); toast("done", { label: "undo", onPress: () => { void ws.wsTaskDone(x.id, false).then(again); } }); } catch (e) { toast(friendlyError(e)); throw e; } }} onOpen={setEdit} onAdd={() => open("task")} />);
  const who = panel("who's on what", null, <WhoDoes officers={officers} tasks={open_} onPick={(u) => setWhose(`@${u}`)} />);
  const month = <View style={{ borderRadius: rad.lg, backgroundColor: c.card, padding: 16 }}><ClubMonth right={plusBtn("Add an event", () => open("event"))} items={cal.data ?? []} onOpen={(x) => { if (x.kind === "task") { const k = tasks.find((y) => y.id === x.id); if (k) setEdit(k); } else if (x.kind === "event") router.push(`/event/${x.id}` as never); else go(x.kind === "meeting" ? "notes" : "calendar"); }} /></View>;
  const lines = cash.data ? moved(cash.data) : [], left = lines.reduce((n, l) => n + (l.kind === "income" ? l.amount_cents : -l.amount_cents), cash.data?.start_cents ?? 0);
  const sheet = panel("money", see("open the sheet", () => go("money")), <><Row gap={8} style={{ alignItems: "baseline" }}><T size={24} weight="display" asis>{dollars(left)}</T><T size={14} color={c.muted2}>left</T></Row><MoneySheet o={o} rows={lines} plain most={4} again={again} /></>);
  // the next event, with its picture: the first thing anyone wants to see
  const next = (full.data?.events ?? []).find((x: { id: string }) => x.id === ev?.id) as { cover_path?: string | null } | undefined, share = ev?.capacity ? Math.min(1, ev.going / ev.capacity) : 0;
  const soon = ev && next ? <Pressable accessibilityRole="button" accessibilityLabel={`${ev.title}, ${ev.going} going`} onPress={() => router.push(`/event/${ev.id}` as never)} style={({ pressed }) => ({ height: 208, borderRadius: rad.lg, overflow: "hidden", opacity: pressed ? 0.9 : 1 })}>
    <EventCover e={next as never} /><LinearGradient pointerEvents="none" colors={["rgba(24,15,10,0.05)", "rgba(24,15,10,0.78)"]} locations={[0.25, 1]} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
    <View {...grip} style={{ position: "absolute", top: 0, left: 0, right: 0, height: 52, cursor: "grab" } as object} />
    <View style={{ position: "absolute", top: 10, right: 10, borderRadius: rad.sm, backgroundColor: "rgba(255,253,246,0.9)" }}><Star kind="event" id={ev.id} title={ev.title} /></View>
    <View pointerEvents="none" style={{ position: "absolute", left: 16, right: 16, bottom: 14, gap: 4 }}><T size={22} weight="display" asis lines={2} color={fx.cream}>{ev.title}</T><T size={14.5} weight="bold" color={fx.cream}>{when(ev.starts_at)} · {ev.going}{ev.capacity ? ` of ${ev.capacity}` : ""} going</T>{ev.capacity ? <View style={{ height: 5, borderRadius: 3, marginTop: 4, backgroundColor: "rgba(255,253,246,0.3)" }}><View style={{ width: `${share * 100}%`, height: 5, borderRadius: 3, backgroundColor: fx.cream }} /></View> : null}</View>
  </Pressable> : null;
  const TO: Record<ws.WsStarKind, [WsTab, string?]> = { task: ["tasks"], question: ["inbox"], event: ["events"], member: ["members"], money: ["money"], note: ["notes"], content: ["calendar"] }, ICON: Record<ws.WsStarKind, IconName> = { task: "check", question: "mail", event: "cal", member: "person", money: "dollar", note: "edit", content: "image" };
  const starred = stars?.list.length ? panel("starred", null, <View style={{ marginTop: -6 }}>{stars.list.slice(0, 8).map((x) => <Pressable key={x.kind + x.id} accessibilityRole="button" onPress={() => { const k = x.kind === "task" ? tasks.find((y) => y.id === x.id) : null; if (k) setEdit(k); else go(...TO[x.kind]); }} style={(st) => ({ flexDirection: "row", alignItems: "center", gap: 11, minHeight: 42, borderRadius: rad.sm, backgroundColor: st.pressed || (st as { hovered?: boolean }).hovered ? c.soft : "transparent" })}><View style={{ width: 28, alignItems: "center" }}><Icon name={ICON[x.kind]} size={15} color={c.muted2} /></View><T size={14.5} weight="bold" asis lines={1} style={{ flex: 1, minWidth: 0 }}>{x.title}</T>{x.sub ? <T size={13} color={c.muted2} asis lines={1}>{x.sub}</T> : null}<Star kind={x.kind} id={x.id} title={x.title} /></Pressable>)}</View>) : null;
  const rowsOf = (list: { key: string; title: string; sub?: string | null; right?: React.ReactNode; press?: () => void; face?: React.ReactNode }[]) => <View style={{ marginTop: -6, marginBottom: -4 }}>{list.map((x) => <Pressable key={x.key} accessibilityRole="button" disabled={!x.press} onPress={x.press} style={(st) => ({ flexDirection: "row", alignItems: "center", gap: 11, minHeight: 44, marginHorizontal: -8, paddingHorizontal: 8, borderRadius: rad.sm, backgroundColor: x.press && (st.pressed || (st as { hovered?: boolean }).hovered) ? c.soft : "transparent" })}>{x.face}<T size={14.5} weight="bold" asis lines={1} style={{ flex: 1, minWidth: 0 }}>{x.title}</T>{x.sub ? <T size={13.5} color={c.muted2} asis lines={1} style={{ flexShrink: 0 }}>{x.sub}</T> : null}{x.right}</Pressable>)}</View>;
  const asked = (inbox.data ?? []).filter((x) => !x.reply && !x.handled_at), making = (posts.data ?? []).filter((x) => !x.posted), none = (t: string) => <T size={14} color={c.muted2}>{t}</T>;
  const built: Built[] = [
    { kind: "next", label: "next event", icon: "cal", node: soon ?? (ev ? <View {...grip}><Tile label="next event" big={ev.title} ring={ev.check_total ? ev.check_done / ev.check_total : undefined} line={`${when(ev.starts_at)} · ${ev.going}${ev.capacity ? ` of ${ev.capacity}` : ""} going`} onPress={() => go("events")} /></View> : null) },
    { kind: "todo", label: "to do", icon: "check", node: todo }, { kind: "month", label: "calendar", icon: "cal", node: month }, { kind: "who", label: "who's on what", icon: "people", node: who }, { kind: "money", label: "money", icon: "dollar", node: sheet }, { kind: "starred", label: "starred", icon: "star", node: starred },
    { kind: "questions", label: "questions", icon: "mail", node: asked.length ? panel("questions", see("all", () => go("inbox")), rowsOf(asked.slice(0, 5).map((x) => ({ key: x.id, title: x.body, sub: x.sender?.full_name?.split(" ")[0], face: <Avatar name={x.sender?.full_name ?? "?"} path={x.sender?.avatar_path} id={x.sender?.id} size={26} />, press: () => go("inbox") })))) : null },
    { kind: "posts", label: "posts to make", icon: "image", node: panel("posts to make", <>{see("all", () => go("calendar"))}{plusBtn("Plan a post", () => open("content"))}</>, making.length ? rowsOf(making.slice(0, 5).map((x) => ({ key: x.id, title: x.title, sub: dayWord(x.due_on), press: () => go("calendar") }))) : none("nothing planned")) },
    { kind: "dues", label: "dues", icon: "dollar", node: cash.data?.dues.length ? panel("dues", see("who paid", () => go("money", "dues")), <View style={{ gap: 12 }}>{cash.data.dues.slice(0, 3).map((x) => <View key={x.id} style={{ gap: 6 }}><Row gap={8}><T size={14.5} weight="bold" asis lines={1} style={{ flex: 1 }}>{x.title}</T><T size={13.5} color={c.muted2}>{x.paid} of {x.of}</T></Row><View style={{ height: 7, borderRadius: 4, backgroundColor: c.soft, overflow: "hidden" }}><View style={{ width: `${x.of ? (x.paid / x.of) * 100 : 0}%`, height: 7, backgroundColor: c.denim }} /></View></View>)}</View>) : null },
    { kind: "announcement", label: "latest announcement", icon: "megaphone", node: a ? <View {...grip}><Tile label="latest announcement" big={a.title} line={[a.of ? `seen by ${a.seen} of ${a.of}` : null, when(a.at)].filter(Boolean).join(" · ")} action={a.pinned ? "unpin" : "pin"} loading={busy === "pin"} onAction={() => run("pin", () => ws.wsPin(o, a.pinned ? null : a.id), a.pinned ? "unpinned" : "pinned to the top of the club")} onPress={() => router.push(`/post/${a.id}` as never)} /></View> : null },
    { kind: "last", label: "last event", icon: "clock", node: d.last_event ? <View {...grip}><Tile label="last event" big={`${d.last_event.came} came`} line={`${d.last_event.title} · ${d.last_event.going} said going${d.last_event.stars ? ` · ★ ${d.last_event.stars}` : ""}`} onPress={() => go("events")} /></View> : null },
    { kind: "people", label: "people", icon: "people", node: <View {...grip}><Tile label="people" big={String(d.members.total)} line={[d.members.new_week ? `${d.members.new_week} new this week` : null, d.members.inactive ? `${d.members.inactive} haven't been lately` : null].filter(Boolean).join(" · ") || undefined} action="invite" onAction={() => go("members", "roles")} onPress={() => go("members")} /></View> },
    { kind: "poll", label: "open poll", icon: "poll", node: d.poll ? <View {...grip}><Tile label="open poll" big={d.poll.question} line={`${d.poll.voters} voted${d.poll.closes_at ? ` · closes ${when(d.poll.closes_at)}` : ""}`} onPress={() => router.push(`/chat/${d.poll!.thread_id}` as never)} /></View> : null },
    { kind: "log", label: "what changed", icon: "list", node: log.data?.length ? panel("what changed", see("all", () => go("home", "log")), rowsOf(log.data.slice(0, 6).map((x) => ({ key: String(x.id), title: [x.name?.split(" ")[0], x.did, x.what].filter(Boolean).join(" "), sub: when(x.at), face: <Avatar name={x.name ?? "?"} path={x.avatar} id={x.who ?? undefined} size={24} /> })))) : null },
  ];
  return (
    <>
      <DashBlocks o={o} built={built} top={needs.length ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>{needs.map(([key, label, to, act]) => (
        <Pressable key={key} accessibilityRole="button" onPress={to} style={(st) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44, paddingLeft: 14, paddingRight: act ? 6 : 12, borderRadius: rad.md, backgroundColor: st.pressed || (st as { hovered?: boolean }).hovered ? c.press : c.edge })}>
          <T size={14.5} weight="bold" asis lines={1}>{label}</T>{act ? <Button small label={act[0]} loading={busy === key} onPress={act[1]} /> : <Icon name="chevron" size={11} color={c.ink} stroke={2.4} />}
        </Pressable>))}</ScrollView> : null} />
      <TaskSheet o={o} task={edit} open={!!edit} onClose={() => setEdit(null)} done={() => { setEdit(null); again(); }} />
    </>
  );
}

// ---------- events ----------
function Events({ o, open, again, first, go }: { /** one to open on */ first?: string; go: (t: WsTab, sub?: string) => void; o: string; open: (a: Add, f?: { event_id?: string }) => void; again: () => void }) {
  const c = useColors();
  const toast = useToast();
  const q = useQuery({ queryKey: ["wsEvents", o], queryFn: () => ws.wsEvents(o) });
  const tasks = useQuery({ queryKey: ["wsTasks", o], queryFn: () => ws.wsTasks(o) });
  const tpl = useQuery({ queryKey: ["wsTemplates", o], queryFn: () => ws.wsTemplates(o), staleTime: 300_000 });
  const cal = useQuery({ queryKey: ["wsCalendar", o], queryFn: () => ws.wsCalendar(o) });
  const [openId, setOpenId] = useState<string | null>(first ?? null);
  const [pick, setPick] = useState<string | null>(null);
  const [saveAs, setSaveAs] = useState<string | null>(null), [edit, setEdit] = useState<ws.WsTask | null>(null), people = useQuery({ queryKey: ["wsMembers", o], queryFn: () => ws.wsMembers(o), staleTime: 60_000 }), full = useOrg(o), covers = new Map(((full.data?.events ?? []) as { id: string }[]).map((x) => [x.id, x]));
  const [name, setName] = useState(""), wide = useWide();
  if (q.isLoading) return <Loading />;
  const list = q.data ?? [];
  const up = list.filter((e) => !e.past), past = list.filter((e) => e.past);
  const card = (e: ws.WsEvent, first: boolean) => {
    return <DashRow key={e.id} first={first} face={wide ? <View style={{ width: 54, height: 40, borderRadius: rad.sm, overflow: "hidden", backgroundColor: c.soft }}><EventCover e={(covers.get(e.id) ?? { id: e.id, title: e.title }) as never} /></View> : undefined} title={e.title} more={e.past ? [`${e.came} of ${e.going} came`, when(e.starts_at), e.stars ? `★ ${e.stars}` : " "] : wide ? [when(e.starts_at), `${e.going}${e.capacity ? ` of ${e.capacity}` : ""} going${e.capacity && e.going > e.capacity ? `, ${e.going - e.capacity} waiting` : ""}`] : [when(e.starts_at)]}
      right={<>{e.check_total ? <Ring v={e.check_done / e.check_total} size={34} /> : null}<Star kind="event" id={e.id} title={e.title} /><Icon name="chevron" size={11} color={c.muted} /></>} onPress={() => setOpenId(e.id)} />;
  };
  const one = list.find((e) => e.id === openId);
  return (
    <>
      {one ? <EventPlan key={one.id} o={o} e={one} cover={covers.get(one.id) ?? { id: one.id, title: one.title }} tasks={(tasks.data ?? []).filter((t) => t.event_id === one.id)} officers={(people.data ?? []).filter((m) => m.role !== "member")} again={again} onBack={() => setOpenId(null)} onTask={setEdit} onAdd={(k) => open(k, { event_id: one.id })} onTemplate={() => setPick(one.id)} onSaveTemplate={() => { setName(""); setSaveAs(one.id); }} onNotes={() => go("notes")} /> : <>
      {!list.length ? <Empty quiet title="no events yet" action="new event" onAction={() => open("event")} /> : null}
      <Two main={<>
      {up.length ? <Head>coming up</Head> : null}
      {up.length ? <Box>{up.map((e, i) => card(e, !i))}</Box> : null}
      {past.length ? <Head>past</Head> : null}
      {past.length ? <Box>{past.map((e, i) => card(e, !i))}</Box> : null}
      </>} side={wide && list.length ? <View style={{ borderRadius: rad.lg, backgroundColor: c.card, padding: 16 }}><ClubMonth items={(cal.data ?? []).filter((x) => x.kind === "event" || x.kind === "meeting")} onOpen={(x) => { if (x.kind === "event" && list.some((e) => e.id === x.id)) setOpenId(x.id); else if (x.kind === "event") router.push(`/event/${x.id}` as never); else go("notes"); }} /></View> : null} />
      </>}
      <TaskSheet o={o} task={edit} open={!!edit} onClose={() => setEdit(null)} done={() => { setEdit(null); again(); }} />
      <Sheet open={!!pick} onClose={() => setPick(null)} title="tasks from a template">
        <View>
          {(tpl.data ?? []).map((t) => (
            <Line key={t.id} icon="list" title={t.name} sub={`${t.items.length} tasks${t.own ? " · yours" : ""}`} onPress={async () => { const ev = pick!; setPick(null); try { const n = await ws.wsApplyTemplate(ev, t.id); toast(n ? `${n} tasks added` : "already on the list"); setOpenId(ev); again(); } catch (e) { toast(friendlyError(e)); } }} />
          ))}
        </View>
      </Sheet>
      <Sheet open={!!saveAs} onClose={() => setSaveAs(null)} title="save as a template" footer={<Button label="save" disabled={name.trim().length < 2} onPress={async () => {
        const e = list.find((x) => x.id === saveAs); const its = (tasks.data ?? []).filter((t) => t.event_id === saveAs);
        const items = its.map((t) => ({ t: t.title, d: e && t.due_on ? Math.round((new Date(e.starts_at).getTime() - new Date(t.due_on + "T12:00:00").getTime()) / 86400000) : 0 }));
        try { await ws.wsTemplateSave(o, name, items); setSaveAs(null); toast("saved"); tpl.refetch(); } catch (err) { toast(friendlyError(err)); }
      }} />}>
        <Field label="name" value={name} onChangeText={setName} placeholder="spring formal" maxLength={40} />
      </Sheet>
    </>
  );
}

// ---------- tasks ----------
function Tasks({ o, again }: { o: string; again: () => void }) {
  const me = useMe(), stars = useStars();
  const q = useQuery({ queryKey: ["wsTasks", o], queryFn: () => ws.wsTasks(o) }), people = useQuery({ queryKey: ["wsMembers", o], queryFn: () => ws.wsMembers(o), staleTime: 60_000 });
  const [who, setWho] = useState<string>("all");
  const [edit, setEdit] = useState<ws.WsTask | null>(null);
  if (q.isLoading) return <Loading />;
  const list = (q.data ?? []).filter((t) => who === "all" || (who === "mine" ? t.mine : who === "star" ? !!stars?.has("task", t.id) : t.owner_id === who.slice(1)));
  const officers = (people.data ?? []).filter((m) => m.role !== "member");
  return (
    <>
      <Chips options={[["all", "everyone's"], ["mine", "mine"], ["star", "starred"], ...officers.filter((m) => m.id !== me.data?.id).map((m) => [`@${m.id}`, m.full_name.split(" ")[0]] as [string, string])]} value={who} onChange={setWho} />
      <TaskBoard o={o} tasks={list} officers={officers} again={again} onOpen={setEdit} />
      <TaskSheet o={o} task={edit} open={!!edit} onClose={() => setEdit(null)} done={() => { setEdit(null); again(); }} />
    </>
  );
}
function TaskSheet({ o, task, seed, open, onClose, done }: { o: string; task?: ws.WsTask | null; seed?: { event_id?: string } | null; open: boolean; onClose: () => void; done: (msg: string) => void }) {
  const toast = useToast();
  const mem = useQuery({ queryKey: ["wsMembers", o], queryFn: () => ws.wsMembers(o), enabled: open, staleTime: 60_000 });
  const evs = useQuery({ queryKey: ["wsEvents", o], queryFn: () => ws.wsEvents(o), enabled: open, staleTime: 60_000 });
  const [title, setTitle] = useState(""); const [owner, setOwner] = useState<string>(""); const [due, setDue] = useState<string | null>(null); const [ev, setEv] = useState<string>("");
  useEffect(() => { if (open) { setTitle(task?.title ?? ""); setOwner(task?.owner_id ?? ""); setDue(task?.due_on ?? null); setEv(task?.event_id ?? seed?.event_id ?? ""); } }, [open, task, seed]);
  const officers = (mem.data ?? []).filter((m) => m.role !== "member");
  const upcoming = (evs.data ?? []).filter((e) => !e.past || e.id === ev);
  return (
    <Sheet open={open} onClose={onClose} title={task ? "task" : "new task"} more={task ? [{ label: "delete", icon: "trash", danger: true, onPress: async () => { try { await ws.wsTaskRemove(task.id); done("deleted"); } catch (e) { toast(friendlyError(e)); } } }] : undefined}
      footer={<Button label="save" disabled={!title.trim()} onPress={async () => { try { await ws.wsTaskSave(o, { ...(task ? { id: task.id } : {}), title, owner_id: owner, due_on: due ?? "", event_id: ev }); done("saved"); } catch (e) { toast(friendlyError(e)); } }} />}>
      <View style={{ gap: 14 }}>
        <Field label="task" value={title} onChangeText={setTitle} placeholder="book the room" maxLength={120} autoFocus={!task} />
        <View style={{ gap: 6 }}>
          <Head>who</Head>
          <Chips options={[["", "anyone"], ...officers.map((m) => [m.id, m.full_name.split(" ")[0]] as const)] as const} value={owner} onChange={setOwner} />
        </View>
        <DayPick value={due} onChange={setDue} />
        {upcoming.length ? <View style={{ gap: 6 }}><Head>for an event</Head><Chips options={[["", "none"], ...upcoming.map((e) => [e.id, e.title] as const)] as const} value={ev} onChange={setEv} /></View> : null}
      </View>
    </Sheet>
  );
}

// ---------- members ----------
const STAGES: [ws.WsStage, string][] = [["interested", "interested"], ["once", "came once"], ["regular", "regular"], ["officer", "officer"]];
function Members({ o, role, again, go }: { go: (t: WsTab, sub?: string) => void; o: string; role?: string; again: () => void }) {
  const c = useColors();
  const toast = useToast();
  const q = useQuery({ queryKey: ["wsMembers", o], queryFn: () => ws.wsMembers(o) });
  const [f, setF] = useState<"all" | "active" | "inactive" | "unpaid" | "new" | ws.WsStage>("all");
  const [msg, setMsg] = useState(false); const [body, setBody] = useState("");
  const [one, setOne] = useState<ws.WsMember | null>(null), wide = useWide();
  if (q.isLoading) return <Loading />;
  const all = q.data ?? [];
  const d30 = Date.now() - 30 * 86400000;
  const isActive = (m: ws.WsMember) => (m.last_seen ? new Date(m.last_seen).getTime() > d30 : new Date(m.joined_at).getTime() > d30);
  const list = all.filter((m) => f === "all" ? true : f === "active" ? isActive(m) : f === "inactive" ? !isActive(m) : f === "unpaid" ? m.paid === false : f === "new" ? new Date(m.joined_at).getTime() > d30 : m.stage === f);
  const n = (k: ws.WsStage) => all.filter((m) => m.stage === k).length;
  return (
    <>
      <Row gap={8} style={{ flexWrap: "wrap" }}>
        <Chips options={[["all", `everyone ${all.length}`], ...STAGES.map(([k, l]) => [k, `${l} ${n(k)}`] as [ws.WsStage, string]), ["active", "been lately"], ["inactive", "not in 30 days"], ["unpaid", "unpaid dues"], ["new", "new this month"]] as [typeof f, string][]} value={f} onChange={setF} />
        <View style={{ flex: 1 }} />
        <Button small kind="soft" icon="send" label={!wide ? "message" : f === "all" ? "message everyone" : `message these ${list.length}`} disabled={!list.length} onPress={() => { setBody(""); setMsg(true); }} />
        <Button small kind="soft" icon="plus" label="invite" onPress={() => go("members", "roles")} />
      </Row>
      <Two main={!list.length ? <Empty quiet title="nobody here" /> : <Box>
          {list.map((m, i) => <DashRow key={m.id} first={!i} title={m.full_name} face={<Avatar name={m.full_name} path={m.avatar_path} id={m.id} size={30} />}
            more={[m.role === "owner" ? m.title ?? "president" : m.title ?? (m.role === "officer" ? "officer" : STAGES.find((s) => s[0] === m.stage)?.[1]), `${m.attended} ${m.attended === 1 ? "event" : "events"}`, `joined ${new Date(m.joined_at).toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase()}`]}
            right={<>{m.paid === false ? <T size={13} weight="bold" color={c.roseInk}>unpaid</T> : m.paid ? <T size={13} color={c.muted2}>paid</T> : null}<Star kind="member" id={m.id} title={m.full_name} /></>} onPress={() => setOne(m)} />)}
        </Box>} side={wide && all.length ? <><SideCard title="how far along"><View>{STAGES.map(([k, l]) => <CountBar key={k} label={l} n={n(k)} of={all.length} on={f === k} onPress={() => setF(f === k ? "all" : k)} />)}</View></SideCard>
        <SideCard title="right now"><View>{([["active", "been lately", all.filter(isActive).length], ["inactive", "not in 30 days", all.filter((m) => !isActive(m)).length], ["new", "new this month", all.filter((m) => new Date(m.joined_at).getTime() > d30).length], ["unpaid", "unpaid dues", all.filter((m) => m.paid === false).length]] as [typeof f, string, number][]).map(([k, l, x]) => <CountBar key={k} label={l} n={x} of={all.length} on={f === k} color={k === "unpaid" ? c.rose : undefined} onPress={() => setF(f === k ? "all" : k)} />)}</View></SideCard></> : null} />
      <Sheet open={msg} onClose={() => setMsg(false)} title={`message ${list.length}`} sub="they each get a notification from the club"
        footer={<Button label="send" disabled={body.trim().length < 2} onPress={async () => { try { const k = await ws.wsMessage(o, list.map((m) => m.id), body); setMsg(false); toast(`sent to ${k}`); } catch (e) { toast(friendlyError(e)); } }} />}>
        <Field value={body} onChangeText={setBody} placeholder="dues are due friday" multiline maxLength={300} autoFocus style={{ minHeight: 90 }} />
      </Sheet>
      <MemberSheet o={o} owner={role === "owner"} m={one} onClose={() => setOne(null)} again={again} pass={() => { setOne(null); go("members", "handover"); }} />
    </>
  );
}

const TITLES = ["president", "vice president", "treasurer", "secretary", "social chair", "events", "marketing", "team lead"].map((t) => [t, t] as [string, string]);
/** one person: their title, whether they help run it, how far along they are, points. everything about somebody is here (Jan 2) */
function MemberSheet({ o, owner, m, onClose, again, pass }: { o: string; owner: boolean; m: ws.WsMember | null; onClose: () => void; again: () => void; pass: () => void }) {
  const c = useColors(), toast = useToast(), qc = useQueryClient(), me = useMe(), [now, setNow] = useState<ws.WsMember | null>(null), [pts, setPts] = useState(""), [why, setWhy] = useState(""), [giving, setGiving] = useState(false);
  const faces = usePagePeople("org", m ? o : undefined), here = faces.data?.find((p) => p.id === m?.id), order = (faces.data ?? []).map((p) => p.id), [words, setWords] = useState(false);
  useEffect(() => { setNow(m); setPts(""); setWhy(""); setGiving(false); }, [m]);
  if (!m || !now) return <Sheet open={false} onClose={onClose}><View /></Sheet>;
  const run = async (f: () => Promise<unknown>, x?: Partial<ws.WsMember>, said?: string) => { try { await f(); if (x) setNow({ ...now, ...x }); again(); qc.invalidateQueries({ queryKey: ["org", o] }); if (said) toast(said); return true; } catch (e) { toast(friendlyError(e)); return false; } };
  const row = (label: string, kids: React.ReactNode) => <Row gap={12} style={{ minHeight: 44 }}><T size={15} weight="bold" style={{ flex: 1 }}>{label}</T>{kids}</Row>, self = m.id === me.data?.id, first = m.full_name.split(" ")[0];
  return (
    <Sheet open onClose={onClose} title={m.full_name} more={[{ label: "profile", icon: "person", onPress: () => { onClose(); router.push(`/u/${m.id}` as never); } },
      ...(m.role !== "owner" && !self ? [{ label: `remove ${first}`, icon: "trash" as const, danger: true, onPress: () => Alert.alert(`remove ${m.full_name}?`, "they come off the list and out of the chat", [{ text: "cancel", style: "cancel" }, { text: "remove", style: "destructive", onPress: () => { void run(() => api.removeMember(o, m.id), undefined, "removed").then((ok) => ok && onClose()); } }]) }] : [])]}>
      <View style={{ gap: 6 }}>
        {row("title", <View style={{ width: 190 }}><PickBox options={TITLES} value="" own={now.title ?? ""} clears max={30} placeholder="none" onChange={(t) => void run(() => api.setMemberTitle(o, m.id, t), { title: t })} onOwn={(t) => void run(() => api.setMemberTitle(o, m.id, t || null), { title: t || null })} /></View>)}
        {row("helps run it", now.role === "owner" ? <T size={15} color={c.muted2}>owner</T> : <Toggle accessibilityLabel="Helps run it" value={now.role === "officer"} onValueChange={(on) => void run(() => api.setMember(o, m.id, on ? "officer" : "member"), { role: on ? "officer" : "member" }, on ? `${first} is an officer` : `${first} is a member`)} />)}
        {here ? row("on the club's page", here.hidden && !here.off && !self ? <T size={15} color={c.muted2}>chose not to be shown</T> : <Toggle accessibilityLabel="On the club's page" value={!here.hidden} onValueChange={(on) => void run(() => (self ? api.pagePersonMine("org", o, { listed: on }).then(() => (on && here.off ? api.pagePersonSet("org", o, m.id, { off: false }) : undefined)) : api.pagePersonSet("org", o, m.id, { off: !on }))).then(() => faces.refetch())} />) : null}
        {here && !here.hidden && order.length > 1 ? row("place on the page", <Row gap={6}><T size={15} color={c.muted2}>{order.indexOf(m.id) + 1} of {order.length}</T>{([["Earlier", -1], ["Later", 1]] as [string, number][]).map(([l, by]) => <Pressable key={l} accessibilityRole="button" accessibilityLabel={l} disabled={order.indexOf(m.id) + by < 0 || order.indexOf(m.id) + by >= order.length} onPress={() => { const ids = [...order], n = ids.indexOf(m.id); [ids[n], ids[n + by]] = [ids[n + by], ids[n]]; void run(() => api.pagePeopleOrder("org", o, ids)).then(() => faces.refetch()); }} style={({ pressed }) => ({ width: 34, height: 34, borderRadius: rad.sm, backgroundColor: pressed ? c.press : c.soft, alignItems: "center", justifyContent: "center", transform: [{ rotate: by < 0 ? "-90deg" : "90deg" }] })}><Icon name="chevron" size={12} color={c.ink} /></Pressable>)}</Row>) : null}
        {row("how far along", <Chips options={[...STAGES, ["auto", "work it out for me"]] as [ws.WsStage | "auto", string][]} value={now.stage} onChange={(k) => void run(() => ws.wsSetStage(o, m.id, k === "auto" ? "" : k), k === "auto" ? { stage_manual: false } : { stage: k, stage_manual: true })} />)}
        {row("been to", <T size={15} color={c.muted2}>{now.attended} {now.attended === 1 ? "event" : "events"}</T>)}
        {giving ? <Row gap={8}><View style={{ width: 84 }}><Field value={pts} onChangeText={(v) => setPts(v.replace(/[^0-9-]/g, "").slice(0, 4))} placeholder="5" keyboardType="numbers-and-punctuation" /></View><View style={{ flex: 1 }}><Field value={why} onChangeText={setWhy} placeholder="what for" maxLength={80} /></View><Button small label="give" disabled={!Number(pts) || !why.trim()} onPress={() => void run(() => api.givePoints(o, m.id, Number(pts), why.trim()), undefined, "points saved").then((ok) => { if (ok) { setGiving(false); qc.invalidateQueries({ queryKey: ["orgPoints", o] }); } })} /></Row>
          : <Row gap={8} style={{ paddingTop: 4 }}><Button small kind="soft" icon="star" label="give points" onPress={() => setGiving(true)} />{self && here ? <Button small kind="soft" icon="edit" label="your words on the page" onPress={() => setWords(true)} /> : null}{owner && now.role === "officer" ? <Button small kind="soft" label="hand the club to them" onPress={pass} /> : null}</Row>}
      </View>
      <MyPlace kind="org" id={o} name="the club" open={words} onClose={() => setWords(false)} />
    </Sheet>
  );
}

// ---------- money ----------
/** raising money, and a number the whole school can follow */
function Goals({ o }: { o: string }) {
  return <Two even main={<OrgGoalEditor orgId={o} />} side={<Box><View style={{ paddingHorizontal: 14 }}><Line icon="dollar" title="start a fundraiser" onPress={() => router.push(`/fund/new?org=${o}` as never)} right={<Icon name="chevron" size={13} />} /></View></Box>} />;
}
// ---------- notes ----------
function Notes({ o, open }: { o: string; open: (a: Add) => void }) {
  const c = useColors(), wide = useWide();
  const q = useQuery({ queryKey: ["wsNotes", o], queryFn: () => ws.wsNotes(o) });
  const toast = useToast(), [openId, setOpenId] = useState<string | null>(null), [edit, setEdit] = useState<{ id: string; title: string; body: string; decisions: string; held_on: string } | null>(null);
  if (q.isLoading) return <Loading />;
  const list = (q.data ?? []).filter((n) => n.kind !== "handoff"), one = wide ? list.find((n) => n.id === openId) ?? list[0] : undefined;
  const note = (n: ws.WsNote) => <>
              {n.attendees.length ? <T size={13} color={c.muted2} asis>{n.attendees.join(", ")}</T> : null}
              {n.body ? <T size={14.5} asis style={{ lineHeight: 21 }}>{n.body}</T> : null}
              {n.decisions ? <View style={{ gap: 3 }}><T size={12.5} weight="black" color={c.muted2}>decided</T><T size={14.5} asis style={{ lineHeight: 21 }}>{n.decisions}</T></View> : null}
              {n.actions.length ? <View style={{ gap: 3 }}><T size={12.5} weight="black" color={c.muted2}>action items</T>{n.actions.map((a) => <T key={a.id} size={14} asis color={a.done ? c.muted2 : c.ink} style={a.done ? { textDecorationLine: "line-through" } : undefined}>{a.title}{a.owner ? ` · ${a.owner}` : ""}{a.due_on && !a.done ? ` · ${dayWord(a.due_on)}` : ""}</T>)}</View> : null}
              <Button small kind="soft" icon="edit" label="edit" style={{ alignSelf: "flex-start" }} onPress={() => setEdit({ id: n.id, title: n.title, body: n.body ?? "", decisions: n.decisions ?? "", held_on: n.held_on })} />
            </>;
  return (
    <>
      {!list.length ? <Empty quiet title="no meeting notes yet" action="write one" onAction={() => open("note")} /> : null}
      {list.length ? <Two even main={<Box>{list.map((n, i) => (
        <View key={n.id} style={{ borderTopWidth: i ? 1 : 0, borderTopColor: c.div, backgroundColor: one?.id === n.id ? c.soft : "transparent" }}>
          <DashRow first title={n.title} more={[dayWord(n.held_on, false), n.attendees.length ? `${n.attendees.length} there` : " ", n.actions.length ? `${n.actions.filter((a) => a.done).length} of ${n.actions.length} done` : " "]} right={<><Star kind="note" id={n.id} title={n.title} />{wide ? null : <View style={{ transform: [{ rotate: openId === n.id ? "-90deg" : "90deg" }] }}><Icon name="chevron" size={11} color={c.muted} /></View>}</>} onPress={() => setOpenId(!wide && openId === n.id ? null : n.id)} />
          {!wide && openId === n.id ? <View style={{ paddingHorizontal: 14, paddingBottom: 14, gap: 10, borderTopWidth: 1, borderTopColor: c.div, paddingTop: 12 }}>{note(n)}</View> : null}
        </View>
      ))}</Box>} side={one ? <SideCard title={one.title} right={<T size={14} color={c.muted2}>{dayWord(one.held_on, false)}</T>}>{note(one)}</SideCard> : null} /> : null}
      <Sheet open={!!edit} onClose={() => setEdit(null)} title="meeting note" footer={<Button label="save" disabled={(edit?.title.trim().length ?? 0) < 2} onPress={async () => { const x = edit!; try { await ws.wsNoteSave(o, x); setEdit(null); q.refetch(); toast("saved"); } catch (e) { toast(friendlyError(e)); } }} />}>
        {edit ? <View style={{ gap: 12 }}><Field label="meeting" value={edit.title} onChangeText={(title) => setEdit({ ...edit, title })} maxLength={80} /><DayPick value={edit.held_on} onChange={(d) => setEdit({ ...edit, held_on: d ?? edit.held_on })} label="date" />
          <Field label="notes" value={edit.body} onChangeText={(body) => setEdit({ ...edit, body })} multiline style={{ minHeight: 120 }} maxLength={8000} /><Field label="decisions" value={edit.decisions} onChangeText={(decisions) => setEdit({ ...edit, decisions })} multiline style={{ minHeight: 60 }} maxLength={4000} /></View> : null}
      </Sheet>
    </>
  );
}

// ---------- calendar ----------
function Calendar({ o, open, again }: { o: string; open: (a: Add, f?: { event_id?: string }) => void; again: () => void }) {
  const c = useColors(), toast = useToast(), wide = useWide(), today = iso(new Date());
  const q = useQuery({ queryKey: ["wsCalendar", o], queryFn: () => ws.wsCalendar(o) });
  const evs = useQuery({ queryKey: ["wsEvents", o], queryFn: () => ws.wsEvents(o), enabled: wide });
  const [edit, setEdit] = useState<{ id: string; title: string; kind: string; due_on: string } | null>(null);
  const ct = useQuery({ queryKey: ["wsContent", o], queryFn: () => ws.wsContent(o) });
  const save = async (x: Record<string, unknown>) => { try { await ws.wsContentSave(o, x); again(); } catch (e) { toast(friendlyError(e)); } };
  const list = ct.data ?? [], rows = (g: ws.WsContent[]) => <Box>{g.map((x, i) => (
    <DashRow key={x.id} first={!i} icon="image" off={x.posted} title={x.title} more={wide ? [x.event ?? x.kind, x.owner ?? "anyone"] : [x.posted ? "posted" : dayWord(x.due_on)]} at={wide ? (x.posted ? "posted" : dayWord(x.due_on)) : null}
      onPress={() => setEdit({ id: x.id, title: x.title, kind: x.kind, due_on: x.due_on })} right={<Row gap={6}><Star kind="content" id={x.id} title={x.title} /><Button small kind="soft" label={x.posted ? "undo" : "posted"} onPress={() => void save({ id: x.id, posted: !x.posted })} /><Pressable accessibilityLabel={`Remove ${x.title}`} hitSlop={8} onPress={() => void save({ id: x.id, remove: true })} style={{ width: 24, alignItems: "center" }}><Icon name="close" size={11} color={c.muted2} /></Pressable></Row>} />))}</Box>;
  if (ct.isLoading) return <Loading />;
  const todo = list.filter((x) => !x.posted), late = todo.filter((x) => x.due_on < today), next = todo.filter((x) => x.due_on >= today), made = list.filter((x) => x.posted).slice(0, 12), bare = (evs.data ?? []).filter((e) => !e.past && !list.some((x) => x.event_id === e.id)).slice(0, 5);
  return (
    <>
      {wide ? null : <View style={{ borderRadius: rad.lg, backgroundColor: c.card, padding: 16 }}><ClubMonth items={q.data ?? []} onOpen={(x) => { if (x.kind === "event") router.push(`/event/${x.id}` as never); }} /></View>}
      {!list.length ? <Empty quiet title="no posts planned" action="plan one" onAction={() => open("content")} /> : null}
      <Two main={<>{late.length ? <><Head>late</Head>{rows(late)}</> : null}{next.length ? <><Head>to make</Head>{rows(next)}</> : null}{made.length ? <><Head>posted</Head>{rows(made)}</> : null}</>}
        side={wide ? <><View style={{ borderRadius: rad.lg, backgroundColor: c.card, padding: 16 }}><ClubMonth items={(q.data ?? []).filter((x) => x.kind === "content" || x.kind === "event")} onOpen={(x) => { const p = list.find((y) => y.id === x.id); if (p) setEdit({ id: p.id, title: p.title, kind: p.kind, due_on: p.due_on }); else if (x.kind === "event") router.push(`/event/${x.id}` as never); }} /></View>
          {bare.length ? <SideCard title="nothing planned for"><View>{bare.map((e) => <Row key={e.id} gap={8} style={{ minHeight: 42 }}><T size={14.5} weight="bold" asis lines={1} style={{ flex: 1, minWidth: 0 }}>{e.title}</T><T size={13} color={c.muted2}>{when(e.starts_at).split(" · ")[0]}</T><Button small kind="soft" label="plan" onPress={() => open("content", { event_id: e.id })} /></Row>)}</View></SideCard> : null}</> : null} />
      <Sheet open={!!edit} onClose={() => setEdit(null)} title="post to make" footer={<Button label="save" disabled={!edit?.title.trim()} onPress={() => { const x = edit!; setEdit(null); void save(x); }} />}>
        {edit ? <View style={{ gap: 12 }}><Field label="what" value={edit.title} onChangeText={(title) => setEdit({ ...edit, title })} maxLength={100} /><Chips options={[["post", "instagram post"], ["story", "story"], ["reel", "reel"], ["flyer", "flyer"]] as const} value={edit.kind as "post"} onChange={(kind) => setEdit({ ...edit, kind })} /><DayPick value={edit.due_on} onChange={(d) => setEdit({ ...edit, due_on: d ?? edit.due_on })} label="post it on" /></View> : null}
      </Sheet>
    </>
  );
}

// ---------- quick add ----------
function AddSheets({ o, add, seed, onClose, done }: { o: string; add: Add | null; seed: { event_id?: string } | null; onClose: () => void; done: (msg: string) => void }) {
  const toast = useToast();
  const c = useColors();
  const evs = useQuery({ queryKey: ["wsEvents", o], queryFn: () => ws.wsEvents(o), enabled: !!add, staleTime: 60_000 });
  const mem = useQuery({ queryKey: ["wsMembers", o], queryFn: () => ws.wsMembers(o), enabled: add === "note", staleTime: 60_000 });
  const [a, setA] = useState(""); const [b, setB] = useState(""); const [cc, setCc] = useState("");
  const [day, setDay] = useState<string | null>(plus(0)); const [kind, setKind] = useState("expense"); const [flag, setFlag] = useState(false); const [flag2, setFlag2] = useState(false);
  const [ev, setEv] = useState(""); const [opts, setOpts] = useState(["", ""]); const [receipt, setReceipt] = useState<string | null>(null); const [acts, setActs] = useState<{ title: string; owner_id: string }[]>([]);
  useEffect(() => { if (add) { setA(""); setB(""); setCc(""); setDay(add === "content" ? plus(1) : plus(0)); setKind(add === "content" ? "post" : "expense"); setFlag(false); setFlag2(false); setEv(seed?.event_id ?? ""); setOpts(["", ""]); setReceipt(null); setActs([]); } }, [add, seed]);
  useEffect(() => { if (add === "event") { onClose(); router.push(`/compose?kind=event&org=${o}` as never); } }, [add, o, onClose]);
  const act = async (f: () => Promise<unknown>, msg: string) => { try { await f(); done(msg); } catch (e) { toast(friendlyError(e)); } };
  const upcoming = (evs.data ?? []).filter((e) => !e.past);
  const officers = (mem.data ?? []).filter((m) => m.role !== "member");
  return (
    <>
      <TaskSheet o={o} seed={seed} open={add === "task"} onClose={onClose} done={done} />
      <Sheet open={add === "announcement"} onClose={onClose} title="announcement" sub="every member gets a notification"
        footer={<Button label="send to all members" disabled={b.trim().length < 2} onPress={() => act(async () => { const pid = await api.orgAnnounce(o, a, b); if (flag) await ws.wsPin(o, pid); }, "sent")} />}>
        <View style={{ gap: 12 }}>
          <Field label="title" value={a} onChangeText={setA} placeholder="meeting moved" maxLength={80} />
          <Field label="message" value={b} onChangeText={setB} placeholder="what should they know?" multiline style={{ minHeight: 90 }} maxLength={2000} />
          <Check on={flag} onChange={setFlag} label="pin to the top of the club" />
          <T size={12.5} color={c.muted2}>for a smaller group, filter the members tab and tap message</T>
        </View>
      </Sheet>
      <Sheet open={add === "poll"} onClose={onClose} title="poll" sub="goes in the club's chat"
        footer={<Button label="post poll" disabled={a.trim().length < 2 || opts.filter((x) => x.trim()).length < 2} onPress={() => act(() => ws.wsPoll(o, { question: a.trim(), options: opts.map((x) => x.trim()).filter(Boolean), multi: flag, anonymous: flag2, closes_at: day ? new Date(day + "T23:59:00").toISOString() : null }), "posted")} />}>
        <View style={{ gap: 12 }}>
          <Field label="question" value={a} onChangeText={setA} placeholder="which night works?" maxLength={140} />
          {opts.map((x, i) => <Field key={i} value={x} onChangeText={(v) => setOpts(opts.map((y, j) => (j === i ? v : y)))} placeholder={`option ${i + 1}`} maxLength={60} />)}
          {opts.length < 6 ? <T size={13} weight="bold" color={c.roseInk} onPress={() => setOpts([...opts, ""])}>add an option</T> : null}
          <Check on={flag} onChange={setFlag} label="people can pick more than one" />
          <Check on={flag2} onChange={setFlag2} label="anonymous" />
          <DayPick value={day} onChange={setDay} label="closes at the end of" />
        </View>
      </Sheet>
      <Sheet open={add === "expense"} onClose={onClose} title="money"
        footer={<Button label="save" disabled={!(Number(a) > 0)} onPress={() => act(() => ws.wsLedgerSave(o, { kind: kind === "income" ? "income" : "expense", amount_cents: Math.round(Number(a) * 100), category: cc || "other", note: b, on_date: day, receipt_path: receipt ?? "", request: kind === "request", event_id: ev }), kind === "request" ? "sent to the treasurer" : "saved")} />}>
        <View style={{ gap: 12 }}>
          <Chips options={[["expense", "expense"], ["income", "income"], ["request", "pay me back"]] as const} value={kind as "expense"} onChange={setKind} />
          <Field label="amount" value={a} onChangeText={(v) => setA(v.replace(/[^0-9.]/g, ""))} placeholder="42.50" keyboardType="decimal-pad" />
          <Field label="what for" value={b} onChangeText={setB} placeholder="pizza for kickoff" maxLength={200} />
          <View style={{ gap: 6 }}><Head>category</Head><Chips options={(kind === "income" ? ["dues", "union budget", "fundraiser", "tickets", "sponsor", "other"] : ["food", "supplies", "travel", "venue", "gear", "printing", "other"]).map((x) => [x, x] as const)} value={cc || "other"} onChange={setCc} /></View>
          <DayPick value={day} onChange={setDay} label="date" />
          <Row gap={10}>
            <Button small kind="soft" icon="camera" label={receipt ? "receipt added" : "receipt photo"} onPress={async () => { try { const uri = await pickPhoto(null); if (uri) setReceipt(await uploadImage("media", uri, "receipts")); } catch (e) { toast(friendlyError(e)); } }} />
            {receipt ? <Image source={{ uri: publicUrl("media", receipt)! }} style={{ width: 36, height: 36, borderRadius: rad.sm }} contentFit="cover" /> : null}
          </Row>
        </View>
      </Sheet>
      <Sheet open={add === "note"} onClose={onClose} title="meeting note"
        footer={<Button label="save" disabled={a.trim().length < 2} onPress={() => act(() => ws.wsNoteSave(o, { title: a, body: b, decisions: cc, held_on: day, event_id: ev, actions: acts.filter((x) => x.title.trim()).map((x) => ({ ...x, due_on: plus(7) })) }), "saved")} />}>
        <View style={{ gap: 12 }}>
          <Field label="meeting" value={a} onChangeText={setA} placeholder="e-board sync" maxLength={80} />
          <DayPick value={day} onChange={setDay} label="date" />
          {(evs.data ?? []).filter((e) => e.past).length ? <View style={{ gap: 6 }}><Head>who was there, from check-in</Head><Chips options={[["", "skip"], ...(evs.data ?? []).filter((e) => e.past).slice(0, 6).map((e) => [e.id, e.title] as const)] as const} value={ev} onChange={setEv} /></View> : null}
          <Field label="notes" value={b} onChangeText={setB} multiline style={{ minHeight: 90 }} maxLength={8000} placeholder="what you talked about" />
          <Field label="decisions" value={cc} onChangeText={setCc} multiline style={{ minHeight: 60 }} maxLength={4000} placeholder="what you agreed on" />
          <Head>action items · each becomes a task</Head>
          {acts.map((x, i) => (
            <View key={i} style={{ gap: 6 }}>
              <Field value={x.title} onChangeText={(v) => setActs(acts.map((y, j) => (j === i ? { ...y, title: v } : y)))} placeholder="who does what" maxLength={120} />
              <Chips options={[["", "anyone"], ...officers.map((m) => [m.id, m.full_name.split(" ")[0]] as const)] as const} value={x.owner_id} onChange={(v) => setActs(acts.map((y, j) => (j === i ? { ...y, owner_id: v } : y)))} />
            </View>
          ))}
          <T size={13} weight="bold" color={c.roseInk} onPress={() => setActs([...acts, { title: "", owner_id: "" }])}>add an action item</T>
        </View>
      </Sheet>
      <Sheet open={add === "content"} onClose={onClose} title="plan a post" sub="you get a reminder the day before"
        footer={<Button label="save" disabled={a.trim().length < 1 || !day} onPress={() => act(() => ws.wsContentSave(o, { title: a, kind, due_on: day, event_id: ev }), "planned")} />}>
        <View style={{ gap: 12 }}>
          <Field label="what" value={a} onChangeText={setA} placeholder="pitch night flyer" maxLength={100} />
          <Chips options={[["post", "instagram post"], ["story", "story"], ["reel", "reel"], ["flyer", "flyer"]] as const} value={kind as "post"} onChange={setKind} />
          <DayPick value={day} onChange={setDay} label="post it on" />
          {upcoming.length ? <View style={{ gap: 6 }}><Head>for an event</Head><Chips options={[["", "none"], ...upcoming.map((e) => [e.id, e.title] as const)] as const} value={ev} onChange={setEv} /></View> : null}
        </View>
      </Sheet>
    </>
  );
}
function Check({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  const c = useColors();
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => onChange(!on)} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: on ? c.ink : c.grey2, backgroundColor: on ? c.ink : "transparent", alignItems: "center", justifyContent: "center" }}>{on ? <Icon name="check" size={13} color={c.bg} stroke={3} /> : null}</View>
      <T size={14.5} weight="bold">{label}</T>
    </Pressable>
  );
}

// ---------- search ----------
function Search({ o, open, onClose, go }: { o: string; open: boolean; onClose: () => void; go: (t: WsTab) => void }) {
  const [q, setQ] = useState("");
  const r = useQuery({ queryKey: ["wsSearch", o, q.trim().toLowerCase()], queryFn: () => ws.wsSearch(o, q), enabled: open && q.trim().length >= 2 });
  useEffect(() => { if (!open) setQ(""); }, [open]);
  const ICON: Record<ws.WsHit["kind"], IconName> = { member: "people", event: "cal", task: "check", note: "edit", expense: "dollar" };
  const TAB: Record<ws.WsHit["kind"], WsTab> = { member: "members", event: "events", task: "tasks", note: "notes", expense: "money" };
  return (
    <Sheet open={open} onClose={onClose} title="search">
      <View style={{ gap: 8, minHeight: 260 }}>
        <Field value={q} onChangeText={setQ} placeholder="members, events, tasks, notes, expenses" autoFocus returnKeyType="search" />
        {(r.data ?? []).map((h) => <Line key={h.kind + h.id} icon={ICON[h.kind]} title={h.title} sub={`${h.kind} · ${h.sub}`} onPress={() => (h.kind === "member" ? (onClose(), router.push(`/u/${h.id}` as never)) : go(TAB[h.kind]))} />)}
        {q.trim().length >= 2 && r.data && !r.data.length ? <Empty quiet title={`nothing for "${q.trim()}"`} /> : null}
      </View>
    </Sheet>
  );
}

// ---------- all my clubs ----------
function AllClubs({ data, loading, again }: { data?: ws.WsMine; loading: boolean; again: () => void }) {
  const c = useColors();
  const toast = useToast();
  if (loading || !data) return <Loading />;
  if (!data.clubs.length) return <Empty title="no clubs to run yet" />;
  return (
    <>
      <Head>your tasks</Head>
      {!data.tasks.length ? <Empty quiet title="nothing assigned to you" /> : <TaskShelf list={data.tasks} showClub onPress={(t) => router.push(`/org/workspace/${t.org_id}?tab=tasks` as never)} onToggle={async (t) => { try { await ws.wsTaskDone(t.id, true); again(); } catch (e) { toast(friendlyError(e)); } }} />}
      <Head>events</Head>
      {!data.events.length ? <Empty quiet title="nothing in the next month" /> : (
        <Box>
          {data.events.map((e, i) => (
            <DashRow key={e.id} first={!i} title={e.title} more={[when(e.starts_at), e.club, `${e.going} going`]} right={e.check_total ? <Ring v={e.check_done / e.check_total} size={34} /> : null} onPress={() => router.push(`/org/workspace/${e.org_id}?tab=events` as never)} />
          ))}
        </Box>
      )}
      <Head>announcements</Head>
      {!data.announcements.length ? <Empty quiet title="none lately" /> : (
        <Box>
          {data.announcements.map((a, i) => (
            <DashRow key={a.id} first={!i} title={a.title} more={[a.club, `seen by ${a.seen} of ${a.of}`, when(a.at)]} onPress={() => router.push(`/post/${a.id}` as never)} />
          ))}
        </Box>
      )}
    </>
  );
}
