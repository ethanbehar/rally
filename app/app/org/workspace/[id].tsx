// The officer workspace: where an e-board runs the club. Officers only. It opens on a dashboard every time; a tab
// row (home, events, tasks, members, money, notes, calendar) sits under the header in the same order in every club,
// and you can swipe between tabs. The header has the club switcher, search and a + that adds to the tab you're on.
// `/org/workspace/all` is every club you're an officer of, together.
import { Deck } from "@/components/CampusFrame";
import { Chips } from "@/components/Chips";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Platform, Pressable, ScrollView, Share, View } from "react-native";
import { Image } from "expo-image";
import { Icon, type IconName } from "@/components/Icon";
import { MenuTitle, SideMenu, type MenuItem } from "@/components/SideMenu";
import { markSwipeOpen } from "@/lib/peek";
import { useWide } from "@/lib/wide";
import { OrgDesk } from "@/components/OrgDesk";
import { OrgManage } from "@/components/OrgManage";
import { Avatar, Button, Embedded, Empty, Field, Loading, Row, Screen, Segmented, Sheet, T, useToast } from "@/components/ui";
import { useSwipe } from "@/components/gestures";
import { useOrg } from "@/hooks/data";
import * as api from "@/lib/api";
import * as ws from "@/lib/api/workspace";
import { orgWord, when } from "@/lib/format";
import { pickPhoto } from "@/lib/pickPhoto";
import { friendlyError, publicUrl, uploadImage } from "@/lib/supabase";
import { pickBox, rad, useColors } from "@/lib/theme";

export const WS_TABS = ["home", "events", "tasks", "members", "money", "inbox", "calendar", "notes"] as const;
export type WsTab = (typeof WS_TABS)[number] | "settings";
/** the second row, for the tabs with more than one thing in them. the first of each is where it opens */
const SUBS: Partial<Record<WsTab, [string, string][]>> = { home: [["", "today"], ["insights", "insights"]], events: [["", "planning"], ["attendance", "attendance"]], members: [["", "everyone"], ["roles", "roles and invites"]], money: [["", "budget"], ["dues", "dues"]], inbox: [["", "questions"], ["announce", "announce"]], notes: [["", "notes"], ["albums", "photo albums"], ["binder", "handoff binder"]] };
const Applications = lazy(() => import("../apps/[id]")), Albums = lazy(() => import("../albums/[id]")), Binder = lazy(() => import("../notes/[id]"));
type Add = "event" | "task" | "announcement" | "poll" | "expense" | "note" | "content";
const usd = (c: number) => `$${(c / 100).toFixed(c % 100 ? 2 : 0)}`;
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
  const p = useLocalSearchParams<{ id: string; tab?: string; add?: string; sub?: string; handoff?: string }>();
  const id = String(p.id);
  const all = id === "all";
  const [tab, setTab] = useState<WsTab>(p.tab === "settings" || (WS_TABS as readonly string[]).includes(p.tab ?? "") ? (p.tab as WsTab) : "home");
  const [sub, setSub] = useState(p.sub ?? "");
  // a link to another part of the dashboard while it's already open
  useEffect(() => { if (p.tab === "settings" || (WS_TABS as readonly string[]).includes(p.tab ?? "")) { setTab(p.tab as WsTab); setSub(p.sub ?? ""); } }, [p.tab, p.sub]);
  const inbox = useQuery({ queryKey: ["orgInbox", id], queryFn: () => api.orgInbox(id), enabled: !all });
  const waiting = (inbox.data ?? []).filter((m) => !m.reply).length;
  const [add, setAdd] = useState<Add | "menu" | null>(null);
  const [addFor, setAddFor] = useState<{ event_id?: string } | null>(null);
  const [switcher, setSwitcher] = useState(false);
  const [find, setFind] = useState(false);
  const mine = useQuery({ queryKey: ["wsMine"], queryFn: ws.wsMine, staleTime: 30_000 });
  const home = useQuery({ queryKey: ["wsHome", id], queryFn: () => ws.wsHome(id), enabled: !all, retry: false });
  useEffect(() => { if (p.add && !all) setAdd(p.add as Add); }, [p.add, all]);
  const go = (t: WsTab, s = "") => { setTab(t); setSub(s); };
  const step = (d: number) => { if (tab === "settings") { if (d < 0) go("home"); return; } const i = WS_TABS.indexOf(tab) + d; if (i >= 0 && i < WS_TABS.length) go(WS_TABS[i]); };
  const wide = useWide();
  const swipe = useSwipe({ left: () => step(1), right: () => step(-1) });
  const again = () => { qc.invalidateQueries({ predicate: (q) => String(q.queryKey[0]).startsWith("ws") }); };
  const open = (a: Add, f?: { event_id?: string }) => { setAddFor(f ?? null); setAdd(a); };
  // the + opens the thing that belongs to the tab you're on; on home it asks
  const quick = () => (tab === "tasks" ? open("task") : tab === "events" ? open("event") : tab === "money" ? open("expense") : tab === "notes" ? open("note") : tab === "calendar" ? open("content") : tab === "inbox" ? open("announcement") : setAdd("menu"));
  const clubs = mine.data?.clubs ?? [];
  const org = home.data?.org;
  const denied = !all && home.isError;
  const full = useOrg(all ? "" : id), greek = full.data?.org?.kind === "greek";
  const subs: [string, string][] = [...(SUBS[tab] ?? []), ...(tab === "members" && (greek || sub === "rush") ? [["rush", "rush"] as [string, string]] : [])];
  // the parts that came from the old settings and tools pages
  const at = `${tab}/${sub}`;
  const desk = ({ "inbox/": "inbox", "inbox/announce": "announce", "home/insights": "insights", "settings/page": "page", ...(wide ? { "settings/": "page" } : null), "settings/channels": "channels" } as const)[at as "inbox/"];
  // pages of their own anywhere else, drawn in here
  const whole = at === "settings/apps" ? <Applications /> : at === "notes/albums" ? <Albums /> : at === "notes/binder" ? <Binder /> : null;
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
      <Pressable accessibilityLabel="Add" hitSlop={8} onPress={quick}><Icon name="plus" size={22} color={c.ink} stroke={2.4} /></Pressable>
      <Pressable accessibilityLabel="Club settings" accessibilityState={{ selected: tab === "settings" }} hitSlop={8} onPress={() => (tab === "settings" ? go("home") : go("settings"))} style={{ padding: 5, marginRight: 4, borderRadius: rad.sm, backgroundColor: tab === "settings" ? c.soft : "transparent" }}><Icon name="orgGear" size={22} color={c.ink} /></Pressable>
    </Row>
  );

  if (denied) return <Screen title="club dashboard">{/officer|allowed|permission/i.test(String((home.error as Error)?.message)) ? <Empty title="officers only" sub="the dashboard is for this club's e-board" /> : <Empty title="the dashboard didn't load" sub={friendlyError(home.error)} action="try again" onAction={() => { void home.refetch(); }} />}</Screen>;
  const section = (
          <View {...swipe} style={{ gap: 14, minHeight: 420 }}>
            {whole ? <Embedded.Provider value><Suspense fallback={<Loading />}>{whole}</Suspense></Embedded.Provider>
              : desk ? <Embedded.Provider value><OrgDesk id={id} part={desk} onAnnounce={() => go("inbox", "announce")} /></Embedded.Provider>
              : manage ? <Embedded.Provider value><OrgManage id={id} part={manage} handoff={p.handoff === "1"} onDues={() => go("money", "dues")} /></Embedded.Provider>
              : tab === "settings" ? <Settings o={id} word={orgWord(full.data?.org)} pick={setSub} />
              : tab === "home" ? <Home waiting={waiting} o={id} d={home.data} loading={home.isLoading} go={go} open={open} again={again} />
              : tab === "events" ? <Events o={id} open={open} again={again} />
              : tab === "tasks" ? <Tasks o={id} again={again} />
              : tab === "members" ? <Members o={id} go={go} role={home.data?.role} again={again} />
              : tab === "money" ? <Money o={id} go={go} open={open} again={again} />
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
      <Sheet open={add === "menu"} onClose={() => setAdd(null)} title="add">
        <View>
          {([["event", "cal", "event"], ["task", "check", "task"], ["announcement", "megaphone", "announcement"], ["poll", "poll", "poll"], ["expense", "dollar", "expense or income"], ["note", "edit", "meeting note"], ["content", "image", "post to plan"]] as [Add, IconName, string][]).map(([k, icon, label]) => (
            <Line key={k} icon={icon} title={label} onPress={() => open(k)} />
          ))}
        </View>
      </Sheet>
      {!all ? <AddSheets o={id} add={add === "menu" ? null : add} seed={addFor} onClose={() => setAdd(null)} done={(msg) => { setAdd(null); again(); toast(msg); }} /> : null}
      {!all ? <Search o={id} open={find} onClose={() => setFind(false)} go={(t) => { setFind(false); setTab(t); }} /> : null}
  </>);
  // a computer: everything in one list down the left, and it stays there whatever you open
  if (wide) {
    const places: [string, string, IconName, [string, string][]][] = [
      ["home", "today", "home", [["home/", "today"], ["tasks/", "tasks"], ["inbox/", waiting ? `questions ${waiting}` : "questions"], ["inbox/announce", "announce"], ["home/insights", "insights"]]],
      ["events", "events", "cal", [["events/", "planning"], ["events/attendance", "attendance"], ["calendar/", "posts to make"]]],
      ["people", "people", "people", [["members/", "everyone"], ["members/roles", "roles and invites"], ...(greek ? [["members/rush", "rush"] as [string, string]] : [])]],
      ["money", "money", "dollar", [["money/", "budget"], ["money/dues", "dues"]]],
      ["files", "files", "folder", [["notes/", "notes"], ["notes/albums", "photo albums"], ["notes/binder", "handoff"]]],
      ["settings", "settings", "orgGear", [["settings/page", "page settings"], ["settings/channels", "channels"], ["settings/welcome", "welcome note"], ["settings/apps", "applications"]]]];
    const here = at === "settings/" ? "settings/page" : at, place = places.find((x) => x[3].some((y) => y[0] === here)) ?? places[0], to = (key: string) => { const [t, x = ""] = key.split("/") as [WsTab, string?]; go(t, x); };
    const groups: { label?: string; items: MenuItem[] }[] = all ? [{ label: "clubs", items: [{ key: "all", label: "all my clubs", icon: "layers" as const, onPress: () => {} }, ...clubs.map((k) => ({ key: k.id, label: k.name, n: k.needs ? 1 : 0, onPress: () => { markSwipeOpen(); router.replace(`/org/workspace/${k.id}` as never); } }))] }]
      : [{ items: places.map(([key, label, icon, parts]) => ({ key, label, icon, n: key === "home" ? waiting : undefined, onPress: () => to(parts[0][0]) })) }];
    const on = all ? "all" : place[0];
    return (
      <Screen full="pop" scroll={false} width={0}>
        <SideMenu on={on} max={820} head={head} groups={groups}>
          {all ? <MenuTitle>all my clubs</MenuTitle> : (
            <Row gap={18} style={{ minHeight: 38, paddingRight: 30, flexWrap: "wrap" }}>{place[3].map(([key, label]) => <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected: key === here }} onPress={() => to(key)}><T size={20} weight="display" color={key === here ? c.ink : c.muted}>{label}</T></Pressable>)}
              <Row gap={4} style={{ marginLeft: "auto" }}><Pressable accessibilityRole="button" accessibilityLabel="Search this club" onPress={() => setFind(true)} style={(st) => ({ width: 36, height: 36, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", backgroundColor: st.pressed || (st as { hovered?: boolean }).hovered ? c.soft : "transparent" })}><Icon name="search" size={17} color={c.ink} /></Pressable><Button small icon="plus" label="add" onPress={quick} /></Row></Row>)}
          {all ? <AllClubs data={mine.data} loading={mine.isLoading} again={again} /> : section}
        </SideMenu>
        {sheets}
      </Screen>);
  }
  return (
    <Screen titleNode={head} right={right}>
      {all ? <AllClubs data={mine.data} loading={mine.isLoading} again={again} /> : (
        <>
          <TabRow tab={tab} onPick={(t) => go(t)} dot={waiting ? "inbox" : undefined} />
          {subs.length > 1 ? <Segmented look="tabs" options={subs.map(([k, l]) => [k, k === "" && tab === "inbox" && waiting ? `${l} · ${waiting}` : l] as [string, string])} value={sub} onChange={setSub} /> : null}
          {tab === "settings" ? (sub ? <Pressable accessibilityRole="button" accessibilityLabel="Back to settings" hitSlop={8} onPress={() => setSub("")} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", height: 30, opacity: pressed ? 0.6 : 1 })}><Icon name="back" size={15} color={c.muted2} /><T size={14} weight="bold" color={c.muted2}>settings</T><T size={14} weight="bold">· {sub === "welcome" ? "welcome note" : sub === "apps" ? "applications" : sub}</T></Pressable> : <T size={19} weight="display">settings</T>) : null}
          {section}
        </>
      )}
      {sheets}
    </Screen>
  );
}

// ---------- small shared pieces ----------
/** everything that's set once and left alone. what you do every week is in the tabs */
function Settings({ o, word, pick }: { o: string; word: string; pick: (sub: string) => void }) {
  const c = useColors();
  const rows: [string, IconName, string, () => void][] = [
    ["page", "globe", "edit it, link in bio, goal", () => pick("page")],
    ["channels", "hash", "add, rename, rooms", () => pick("channels")],
    ["welcome note", "edit", "what new members see first", () => pick("welcome")],
    ["applications", "layers", "rounds and who applied", () => pick("apps")],
    [`${word} challenge`, "flag", "start one for members", () => router.push(`/challenge/new?org=${o}` as never)],
  ];
  return <Box>{rows.map(([t, icon, sub, go], i) => <View key={t} style={{ paddingHorizontal: 14, borderTopWidth: i ? 1 : 0, borderTopColor: c.div }}><Line icon={icon} title={t} sub={sub} onPress={go} right={<Icon name="chevron" size={13} color={c.muted} />} /></View>)}</Box>;
}
function TabRow({ tab, onPick, dot }: { tab: WsTab; onPick: (t: WsTab) => void; /** a tab with something waiting */ dot?: WsTab }) {
  const c = useColors();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ref = useRef<any>(null);
  useEffect(() => { ref.current?.scrollTo({ x: tab === "settings" ? 0 : Math.max(0, WS_TABS.indexOf(tab) * 78 - 110), animated: true }); }, [tab]);
  return (
    <ScrollView ref={ref} horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, flexGrow: 0, borderBottomWidth: 1, borderBottomColor: c.div }} contentContainerStyle={{ paddingHorizontal: 10 }}>
      {WS_TABS.map((t) => (
        <Pressable key={t} accessibilityRole="tab" accessibilityState={{ selected: tab === t }} onPress={() => onPick(t)} style={{ height: 42, paddingHorizontal: 12, flexDirection: "row", gap: 5, alignItems: "center", justifyContent: "center", borderBottomWidth: 2, borderBottomColor: tab === t ? c.ink : "transparent", marginBottom: -1 }}>
          <T size={14.5} weight={tab === t ? "black" : "bold"} color={tab === t ? c.ink : c.muted2}>{t}</T>
          {dot === t ? <View accessibilityLabel="something waiting" style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: c.rose }} /> : null}
        </Pressable>
      ))}
    </ScrollView>
  );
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
      <View style={{ width: size - 9, height: size - 9, borderRadius: size / 2, backgroundColor: c.card, alignItems: "center", justifyContent: "center" }}><T size={11.5} weight="black">{Math.round(pct * 100)}%</T></View>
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
function TaskRow({ t, onToggle, onPress, first, showClub }: { t: ws.WsTask; onToggle: () => void; onPress?: () => void; first?: boolean; showClub?: boolean }) {
  const c = useColors();
  const late = !t.done && !!t.due_on && t.due_on < iso(new Date());
  return (
    <Pressable onPress={onPress} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12, paddingVertical: 11, borderTopWidth: first ? 0 : 1, borderTopColor: c.div, opacity: pressed ? 0.8 : 1 })}>
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: t.done }} accessibilityLabel={`Done: ${t.title}`} hitSlop={10} onPress={onToggle} style={{ width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: t.done ? c.ink : c.grey2, backgroundColor: t.done ? c.ink : "transparent", alignItems: "center", justifyContent: "center" }}>
        {t.done ? <Icon name="check" size={14} color={c.bg} stroke={3} /> : null}
      </Pressable>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T size={15} weight="bold" asis lines={2} color={t.done ? c.muted2 : c.ink} style={t.done ? { textDecorationLine: "line-through" } : undefined}>{t.title}</T>
        <T size={12.5} asis lines={1} color={late ? c.roseInk : c.muted2}>{[showClub ? t.club : null, t.done ? null : dayWord(t.due_on), t.event, t.owner && !t.mine ? t.owner : null].filter(Boolean).join(" · ")}</T>
      </View>
      {t.owner ? <Avatar name={t.owner} path={t.owner_path} id={t.owner_id ?? undefined} size={24} /> : null}
    </Pressable>
  );
}

// ---------- home: the dashboard ----------
function Home({ o, d, loading, go, open, again, waiting }: { waiting: number; o: string; d?: ws.WsHome; loading: boolean; go: (t: WsTab, sub?: string) => void; open: (a: Add, f?: { event_id?: string }) => void; again: () => void }) {
  const c = useColors();
  const toast = useToast();
  const [busy, setBusy] = useState("");
  if (loading || !d) return <Loading />;
  const t = d.today;
  const run = async (key: string, f: () => Promise<unknown>, said: string) => { setBusy(key); try { await f(); toast(said); again(); } catch (e) { toast(friendlyError(e)); } finally { setBusy(""); } };
  const ev = d.event, m = d.money, a = d.announcement, s = d.stats, due = t.tasks_due;
  // one row each, and nothing says a number the row next to it doesn't
  const needs = ([
    due ? ["tasks", due, `${due === 1 ? "task" : "tasks"} due${d.tasks.overdue_n ? ` · ${d.tasks.overdue_n} late` : ""}${d.tasks.mine_n ? ` · ${d.tasks.mine_n} yours` : ""}`, () => go("tasks")] : d.tasks.mine_n ? ["tasks", d.tasks.mine_n, `${d.tasks.mine_n === 1 ? "task" : "tasks"} of yours, none due yet`, () => go("tasks")] : null,
    t.unpaid ? ["dues", t.unpaid, `unpaid ${m.dues?.title?.toLowerCase() ?? "dues"}`, () => go("money", "dues"), ["remind them", () => { void run("dues", () => api.duesRemind(m.dues!.id), "reminded"); }]] : null,
    t.requests ? ["req", t.requests, `${t.requests === 1 ? "expense" : "expenses"} to approve`, () => go("money")] : null,
    waiting ? ["ask", waiting, `${waiting === 1 ? "question" : "questions"} to answer`, () => go("inbox")] : null,
    t.content_due ? ["post", t.content_due, `${t.content_due === 1 ? "post" : "posts"} to make`, () => go("calendar")] : null,
    t.rsvp_closes ? ["rsvp", 0, `${t.rsvp_closes.title} sign-ups close ${when(t.rsvp_closes.at).split(" ")[0]}`, () => go("events")] : null,
  ] as ([string, number, string, () => void, [string, () => void]?] | null)[]).filter((x): x is [string, number, string, () => void, [string, () => void]?] => !!x);
  return (
    <>
      {needs.length ? <Box>{needs.map(([key, n, label, to, act], i) => (
        <Pressable key={key} accessibilityRole="button" onPress={to} style={(st) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52, paddingHorizontal: 14, borderTopWidth: i ? 1 : 0, borderTopColor: c.div, backgroundColor: st.pressed || (st as { hovered?: boolean }).hovered ? c.soft : "transparent" })}>
          {n ? <T size={22} weight="display" style={{ minWidth: 30 }}>{n}</T> : <Icon name="clock" size={18} color={c.ink} />}<T size={15} weight="bold" asis lines={1} style={{ flex: 1 }}>{label}</T>
          {act ? <Button small kind="soft" label={act[0]} loading={busy === key} onPress={act[1]} /> : <Icon name="chevron" size={12} color={c.muted} />}
        </Pressable>))}</Box> : <T size={17} weight="display">all caught up</T>}
      <Deck min={300}>
        {ev ? <Tile label="next event" big={ev.title} ring={ev.check_total ? ev.check_done / ev.check_total : undefined} line={`${when(ev.starts_at)} · ${ev.going}${ev.capacity ? ` of ${ev.capacity}` : ""} going`} action={ev.check_total ? undefined : "checklist"} onAction={() => go("events")} onPress={() => go("events")} /> : null}
        {d.last_event ? <Tile label="last event" big={`${d.last_event.came} came`} line={`${d.last_event.title} · ${d.last_event.going} said going${d.last_event.stars ? ` · ★ ${d.last_event.stars}` : ""}`} onPress={() => go("events")} /> : null}
        <Tile label="people" big={String(d.members.total)} line={[d.members.new_week ? `${d.members.new_week} new this week` : null, d.members.inactive ? `${d.members.inactive} haven't been lately` : null].filter(Boolean).join(" · ") || undefined} action="invite" onAction={() => go("members", "roles")} onPress={() => go("members")} />
        {m.dues || m.income || m.expense ? <Tile label="money left" big={usd(m.left)} line={m.dues ? `${m.dues.paid} of ${m.dues.paid + m.dues.unpaid} paid dues` : undefined} onPress={() => go("money")} /> : null}
        {a ? <Tile label="latest announcement" big={a.title} line={[a.of ? `seen by ${a.seen} of ${a.of}` : null, when(a.at)].filter(Boolean).join(" · ")} action={a.pinned ? "unpin" : "pin"} loading={busy === "pin"} onAction={() => run("pin", () => ws.wsPin(o, a.pinned ? null : a.id), a.pinned ? "unpinned" : "pinned to the top of the club")} onPress={() => router.push(`/post/${a.id}` as never)} /> : null}
        {d.poll ? <Tile label="open poll" big={d.poll.question} line={`${d.poll.voters} voted${d.poll.closes_at ? ` · closes ${when(d.poll.closes_at)}` : ""}`} onPress={() => router.push(`/chat/${d.poll!.thread_id}` as never)} /> : null}
        {d.content ? <Tile label="next to post" big={d.content.title} line={`${d.content.kind} · ${dayWord(d.content.due_on)}`} action="posted" loading={busy === "post"} onAction={() => run("post", () => ws.wsContentSave(o, { id: d.content!.id, posted: true }), "marked posted")} onPress={() => go("calendar")} /> : null}
      </Deck>
      {/* what isn't there yet is a word to press, not a card saying so */}
      <Row gap={18} style={{ flexWrap: "wrap", rowGap: 8 }}>{([[!ev, "event", "event"], [!d.tasks.open_n, "task", "task"], [!a, "announcement", "announcement"], [!d.poll, "poll", "poll"], [!d.content, "post to plan", "content"]] as [boolean, string, Add][]).filter((x) => x[0]).map(([, label, k]) => <Pressable key={k} accessibilityRole="button" accessibilityLabel={`Add ${label}`} hitSlop={6} onPress={() => open(k)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 6, height: 30, opacity: pressed ? 0.6 : 1 })}><Icon name="plus" size={13} color={c.muted2} stroke={2.6} /><T size={14.5} weight="bold" color={c.muted2}>{label}</T></Pressable>)}</Row>
      <Head right={<T size={13} weight="bold" color={c.roseInk} onPress={async () => { try { const x = await ws.wsExport(o); await saveFile(`${d.org.name.replace(/[^A-Za-z0-9]+/g, "-")}-semester.csv`, (["members", "dues", "budget", "attendance"] as const).map((k) => `${k}\n${ws.toCsv(x[k])}`).join("\n\n")); } catch (e) { toast(friendlyError(e)); } }}>export</T>}>this semester</Head>
      <Box>
        <Row gap={0} style={{ paddingVertical: 12 }}>
          {([[String(s.members), "members"], [String(s.events), "events"], [String(s.avg_came), "avg came"], [usd(s.income), "in"], [usd(s.expense), "out"]] as [string, string][]).map(([n, l]) => (
            <View key={l} style={{ flex: 1, alignItems: "center", gap: 1 }}><T size={16} weight="display" asis>{n}</T><T size={11.5} color={c.muted2}>{l}</T></View>
          ))}
        </Row>
      </Box>
    </>
  );
}

// ---------- events ----------
function Events({ o, open, again }: { o: string; open: (a: Add, f?: { event_id?: string }) => void; again: () => void }) {
  const c = useColors();
  const toast = useToast();
  const q = useQuery({ queryKey: ["wsEvents", o], queryFn: () => ws.wsEvents(o) });
  const tasks = useQuery({ queryKey: ["wsTasks", o], queryFn: () => ws.wsTasks(o) });
  const tpl = useQuery({ queryKey: ["wsTemplates", o], queryFn: () => ws.wsTemplates(o), staleTime: 300_000 });
  const [openId, setOpenId] = useState<string | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  const [saveAs, setSaveAs] = useState<string | null>(null);
  const [name, setName] = useState("");
  if (q.isLoading) return <Loading />;
  const list = q.data ?? [];
  const up = list.filter((e) => !e.past), past = list.filter((e) => e.past);
  const toggle = async (t: ws.WsTask) => { try { await ws.wsTaskDone(t.id, !t.done); again(); } catch (e) { toast(friendlyError(e)); } };
  const card = (e: ws.WsEvent) => {
    const mineT = (tasks.data ?? []).filter((t) => t.event_id === e.id);
    const isOpen = openId === e.id;
    return (
      <Box key={e.id}>
        <Pressable onPress={() => setOpenId(isOpen ? null : e.id)} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 12 }}>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <T size={16} weight="black" asis lines={1}>{e.title}</T>
            <T size={13} color={c.muted2} asis lines={1}>{when(e.starts_at)}{e.location_name ? ` · ${e.location_name}` : ""}</T>
            <T size={13} weight="bold" asis lines={1}>{e.past ? `${e.came} came of ${e.going} going${e.stars ? ` · ★ ${e.stars}` : ""}` : `${e.going}${e.capacity ? ` of ${e.capacity}` : ""} going${e.capacity && e.going > e.capacity ? ` · ${e.going - e.capacity} waitlisted` : ""}${e.signups_close_at ? ` · RSVP closes ${when(e.signups_close_at)}` : ""}`}</T>
          </View>
          {e.check_total ? <Ring v={e.check_done / e.check_total} /> : null}
        </Pressable>
        {isOpen ? (
          <View style={{ borderTopWidth: 1, borderTopColor: c.div }}>
            {mineT.map((t, i) => <TaskRow key={t.id} t={t} first={i === 0} onToggle={() => toggle(t)} />)}
            <Row gap={8} style={{ padding: 12, flexWrap: "wrap", borderTopWidth: mineT.length ? 1 : 0, borderTopColor: c.div }}>
              {!e.past ? <Button small kind="soft" icon="list" label={mineT.length ? "add from a template" : "pick a checklist"} onPress={() => setPick(e.id)} /> : null}
              {!e.past ? <Button small kind="soft" icon="plus" label="task" onPress={() => open("task", { event_id: e.id })} /> : null}
              <Button small kind="soft" icon={e.past ? "people" : "check"} label={e.past ? "attendance" : "check-in and sign-ups"} onPress={() => router.push(`/event/${e.id}` as never)} />
              {!e.past ? <Button small kind="soft" icon="image" label="plan a post" onPress={() => open("content", { event_id: e.id })} /> : null}
              {mineT.length ? <Button small kind="outline" label="save as template" onPress={() => { setName(""); setSaveAs(e.id); }} /> : null}
            </Row>
          </View>
        ) : null}
      </Box>
    );
  };
  return (
    <>
      {!list.length ? <Empty quiet title="no events yet" action="new event" onAction={() => open("event")} /> : null}
      {up.length ? <Head>coming up</Head> : null}
      {up.map(card)}
      {past.length ? <Head>past · turnout</Head> : null}
      {past.map(card)}
      <Sheet open={!!pick} onClose={() => setPick(null)} title="pick a checklist" sub="each task is due the right number of days before">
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
  const toast = useToast();
  const q = useQuery({ queryKey: ["wsTasks", o], queryFn: () => ws.wsTasks(o) });
  const [who, setWho] = useState<"all" | "mine">("all");
  const [edit, setEdit] = useState<ws.WsTask | null>(null);
  if (q.isLoading) return <Loading />;
  const today = iso(new Date()), wk = plus(7);
  const list = (q.data ?? []).filter((t) => who === "all" || t.mine);
  const openT = list.filter((t) => !t.done);
  const groups: [string, ws.WsTask[]][] = [["overdue", openT.filter((t) => t.due_on && t.due_on < today)], ["this week", openT.filter((t) => t.due_on && t.due_on >= today && t.due_on <= wk)],
    ["later", openT.filter((t) => !t.due_on || t.due_on > wk)], ["done", list.filter((t) => t.done).slice(0, 12)]];
  const toggle = async (t: ws.WsTask) => { try { await ws.wsTaskDone(t.id, !t.done); again(); } catch (e) { toast(friendlyError(e)); } };
  return (
    <>
      <Chips options={[["all", "everyone's"], ["mine", "mine"]] as const} value={who} onChange={setWho} />
      {!list.length ? <Empty quiet title="no tasks" sub="tap + to add one" /> : null}
      {groups.filter(([, g]) => g.length).map(([label, g]) => (
        <View key={label} style={{ gap: 8 }}>
          <Head>{`${label} · ${g.length}`}</Head>
          <Box>{g.map((t, i) => <TaskRow key={t.id} t={t} first={i === 0} onToggle={() => toggle(t)} onPress={() => setEdit(t)} />)}</Box>
        </View>
      ))}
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
  const [one, setOne] = useState<ws.WsMember | null>(null);
  if (q.isLoading) return <Loading />;
  const all = q.data ?? [];
  const d30 = Date.now() - 30 * 86400000;
  const isActive = (m: ws.WsMember) => (m.last_seen ? new Date(m.last_seen).getTime() > d30 : new Date(m.joined_at).getTime() > d30);
  const list = all.filter((m) => f === "all" ? true : f === "active" ? isActive(m) : f === "inactive" ? !isActive(m) : f === "unpaid" ? m.paid === false : f === "new" ? new Date(m.joined_at).getTime() > d30 : m.stage === f);
  const n = (k: ws.WsStage) => all.filter((m) => m.stage === k).length;
  return (
    <>
      {/* the ladder: how far each person has come, counted from check-ins */}
      <Box>
        <Row gap={0} style={{ paddingVertical: 12 }}>
          {STAGES.map(([k, l], i) => (
            <Pressable key={k} onPress={() => setF(f === k ? "all" : k)} style={{ flex: 1, alignItems: "center", gap: 1, borderLeftWidth: i ? 1 : 0, borderLeftColor: c.div }}>
              <T size={18} weight="display" color={f === k ? c.roseInk : c.ink}>{String(n(k))}</T><T size={11.5} weight={f === k ? "black" : "body"} color={f === k ? c.roseInk : c.muted2}>{l}</T>
            </Pressable>
          ))}
        </Row>
      </Box>
      <Chips options={[["all", `all ${all.length}`], ["active", "active"], ["inactive", "inactive 30+ days"], ["unpaid", "unpaid dues"], ["new", "new this month"]] as const} value={(["all", "active", "inactive", "unpaid", "new"] as string[]).includes(f) ? (f as "all") : ("all" as const)} onChange={(k) => setF(k)} />
      <Row gap={8} style={{ flexWrap: "wrap" }}>
        <Button small kind="soft" icon="send" label={`message ${f === "all" ? "everyone" : `these ${list.length}`}`} disabled={!list.length} onPress={() => { setBody(""); setMsg(true); }} />
        <Button small kind="soft" icon="plus" label="invite or import" onPress={() => go("members", "roles")} />
      </Row>
      {!list.length ? <Empty quiet title="nobody here" /> : (
        <Box>
          {list.map((m, i) => (
            <Pressable key={m.id} onPress={() => setOne(m)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: c.div, opacity: pressed ? 0.8 : 1 })}>
              <Avatar name={m.full_name} path={m.avatar_path} id={m.id} size={38} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <T size={15} weight="bold" asis lines={1}>{m.full_name}</T>
                <T size={12.5} color={c.muted2} asis lines={1}>{[m.role === "owner" ? m.title ?? "president" : m.title ?? (m.role === "officer" ? "officer" : STAGES.find((s) => s[0] === m.stage)?.[1]), `${m.attended} ${m.attended === 1 ? "event" : "events"}`, `joined ${new Date(m.joined_at).toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase()}`].join(" · ")}</T>
              </View>
              {m.paid === false ? <T size={12} weight="black" color={c.roseInk}>unpaid</T> : m.paid ? <Icon name="check" size={15} color={c.muted2} stroke={2.6} /> : null}
            </Pressable>
          ))}
        </Box>
      )}
      <Sheet open={msg} onClose={() => setMsg(false)} title={`message ${list.length}`} sub="they each get a notification from the club"
        footer={<Button label="send" disabled={body.trim().length < 2} onPress={async () => { try { const k = await ws.wsMessage(o, list.map((m) => m.id), body); setMsg(false); toast(`sent to ${k}`); } catch (e) { toast(friendlyError(e)); } }} />}>
        <Field value={body} onChangeText={setBody} placeholder="dues are due friday" multiline maxLength={300} autoFocus style={{ minHeight: 90 }} />
      </Sheet>
      <Sheet open={!!one} onClose={() => setOne(null)} title={one?.full_name ?? ""} sub={one ? `joined ${new Date(one.joined_at).toLocaleDateString("en", { month: "short", day: "numeric", year: "numeric" }).toLowerCase()} · ${one.attended} events` : undefined}>
        {one ? (
          <View style={{ gap: 14 }}>
            <View style={{ gap: 6 }}>
              <Head>on the ladder</Head>
              <Chips options={STAGES} value={one.stage} onChange={async (k) => { try { await ws.wsSetStage(o, one.id, k); setOne({ ...one, stage: k, stage_manual: true }); again(); } catch (e) { toast(friendlyError(e)); } }} />
              {one.stage_manual ? <T size={13} weight="bold" color={c.roseInk} onPress={async () => { await ws.wsSetStage(o, one.id, ""); setOne(null); again(); }}>back to automatic</T> : null}
            </View>
            <Row gap={8} style={{ flexWrap: "wrap" }}>
              <Button small kind="soft" label="profile" onPress={() => { setOne(null); router.push(`/u/${one.id}` as never); }} />
              <Button small kind="soft" label="role and title" onPress={() => { setOne(null); go("members", "roles"); }} />
              {role === "owner" && one.role !== "owner" ? <Button small kind="outline" label="pass the club on" onPress={() => {
                const ok = Platform.OS === "web" ? window.confirm(`make ${one.full_name} president? you stay on as an officer, and everything stays with the club.`) : true;
                if (ok) ws.wsPassOn(o, one.id).then(() => { setOne(null); toast(`${one.full_name.split(" ")[0]} is president now`); again(); }).catch((e) => toast(friendlyError(e)));
              }} /> : null}
            </Row>
          </View>
        ) : null}
      </Sheet>
    </>
  );
}

// ---------- money ----------
function Money({ o, open, again, go }: { go: (t: WsTab, sub?: string) => void; o: string; open: (a: Add) => void; again: () => void }) {
  const c = useColors();
  const toast = useToast();
  const q = useQuery({ queryKey: ["wsMoney", o], queryFn: () => ws.wsMoney(o) });
  if (q.isLoading || !q.data) return <Loading />;
  const d = q.data;
  const cats = Object.entries(d.ledger.filter((l) => l.kind === "expense" && l.status !== "denied" && l.status !== "requested" && l.on_date >= d.since).reduce<Record<string, number>>((a, l) => ({ ...a, [l.category]: (a[l.category] ?? 0) + l.amount_cents }), {})).sort((a, b) => b[1] - a[1]);
  const waiting = d.ledger.filter((l) => l.status === "requested");
  const dl = async (k: "dues" | "budget" | "attendance" | "members") => { try { const x = await ws.wsExport(o); await saveFile(`${k}.csv`, ws.toCsv(x[k])); } catch (e) { toast(friendlyError(e)); } };
  return (
    <>
      <Box>
        <Row gap={0} style={{ paddingVertical: 14 }}>
          {([[usd(d.income), "in"], [usd(d.expense), "out"], [usd(d.income - d.expense), "left"]] as [string, string][]).map(([n, l], i) => (
            <View key={l} style={{ flex: 1, alignItems: "center", gap: 1, borderLeftWidth: i ? 1 : 0, borderLeftColor: c.div }}><T size={19} weight="display" asis>{n}</T><T size={11.5} color={c.muted2}>{l} this semester</T></View>
          ))}
        </Row>
      </Box>
      <Head right={<T size={13} weight="bold" color={c.roseInk} onPress={() => go("money", "dues")}>set up</T>}>dues</Head>
      {!d.dues.length ? <Empty quiet title="no dues set" action="set dues" onAction={() => go("money", "dues")} /> : (
        <Box>
          {d.dues.map((x, i) => (
            <Row key={x.id} gap={10} style={{ padding: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.div }}>
              <Pressable style={{ flex: 1, minWidth: 0 }} onPress={() => router.push(`/org/dues/${o}` as never)}>
                <T size={15} weight="bold" asis lines={1}>{x.title} · {usd(x.amount_cents)}</T>
                <T size={12.5} color={c.muted2}>{x.paid} of {x.of} paid</T>
              </Pressable>
              {x.of - x.paid > 0 ? <Button small kind="soft" label="remind unpaid" onPress={async () => { try { const k = await api.duesRemind(x.id); toast(`reminded ${k}`); } catch (e) { toast(friendlyError(e)); } }} /> : null}
            </Row>
          ))}
        </Box>
      )}
      {d.tickets.length ? <><Head>event fees</Head><Box>{d.tickets.map((t, i) => <Row key={t.event} style={{ padding: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.div }}><T size={15} weight="bold" asis lines={1} style={{ flex: 1 }}>{t.event}</T><T size={13} color={c.muted2}>{t.paid} paid · {t.owed} owed</T></Row>)}</Box></> : null}
      {waiting.length ? <Head>{`to approve · ${waiting.length}`}</Head> : null}
      {waiting.length ? (
        <Box>
          {waiting.map((l, i) => (
            <Row key={l.id} gap={8} style={{ padding: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.div }}>
              <View style={{ flex: 1, minWidth: 0 }}><T size={15} weight="bold" asis lines={1}>{usd(l.amount_cents)} · {l.note ?? l.category}</T><T size={12.5} color={c.muted2} asis>{l.paid_by} paid</T></View>
              {d.treasurer ? <><Button small kind="soft" label="no" onPress={async () => { try { await ws.wsLedgerDecide(l.id, false); again(); } catch (e) { toast(friendlyError(e)); } }} /><Button small label="approve" onPress={async () => { try { await ws.wsLedgerDecide(l.id, true); again(); } catch (e) { toast(friendlyError(e)); } }} /></> : <T size={12.5} color={c.muted2}>waiting</T>}
            </Row>
          ))}
        </Box>
      ) : null}
      <Head right={<T size={13} weight="bold" color={c.roseInk} onPress={() => open("expense")}>add</T>}>budget</Head>
      {cats.length ? <Row gap={6} style={{ flexWrap: "wrap" }}>{cats.map(([k, v]) => <View key={k} style={{ height: 30, paddingHorizontal: 10, borderRadius: rad.sm, backgroundColor: c.soft, justifyContent: "center" }}><T size={12.5} weight="bold" asis>{k} {usd(v)}</T></View>)}</Row> : null}
      {!d.ledger.length ? <Empty quiet title="nothing recorded" sub="add what came in and what went out" /> : (
        <Box>
          {d.ledger.filter((l) => l.status !== "requested").slice(0, 40).map((l, i) => (
            <Row key={l.id} gap={10} style={{ padding: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.div }}>
              {l.receipt_path ? <Image source={{ uri: publicUrl("media", l.receipt_path)! }} style={{ width: 36, height: 36, borderRadius: rad.sm }} contentFit="cover" /> : null}
              <View style={{ flex: 1, minWidth: 0 }}>
                <T size={15} weight="bold" asis lines={1}>{l.note ?? l.category}</T>
                <T size={12.5} color={c.muted2} asis lines={1}>{[l.category, dayWord(l.on_date, false), l.paid_by, l.status === "approved" ? "reimbursed" : l.status === "denied" ? "not approved" : null].filter(Boolean).join(" · ")}</T>
              </View>
              <T size={15} weight="black" color={l.kind === "income" ? c.money : c.ink} style={l.status === "denied" ? { textDecorationLine: "line-through" } : undefined}>{l.kind === "income" ? "+" : "−"}{usd(l.amount_cents)}</T>
            </Row>
          ))}
        </Box>
      )}
      <Head>export for the school</Head>
      <Row gap={8} style={{ flexWrap: "wrap" }}>
        {(["dues", "budget", "attendance", "members"] as const).map((k) => <Button key={k} small kind="soft" icon="download" label={k} onPress={() => dl(k)} />)}
      </Row>
    </>
  );
}

// ---------- notes ----------
function Notes({ o, open }: { o: string; open: (a: Add) => void }) {
  const c = useColors();
  const q = useQuery({ queryKey: ["wsNotes", o], queryFn: () => ws.wsNotes(o) });
  const [openId, setOpenId] = useState<string | null>(null);
  if (q.isLoading) return <Loading />;
  const list = q.data ?? [];
  return (
    <>
      {!list.length ? <Empty quiet title="no meeting notes yet" action="write one" onAction={() => open("note")} /> : null}
      {list.map((n) => (
        <Box key={n.id}>
          <Pressable onPress={() => setOpenId(openId === n.id ? null : n.id)} style={{ padding: 12, gap: 2 }}>
            <T size={16} weight="black" asis lines={1}>{n.title}</T>
            <T size={12.5} color={c.muted2} asis lines={1}>{[dayWord(n.held_on, false), n.kind === "handoff" ? "handoff" : null, n.attendees.length ? `${n.attendees.length} there` : null, n.actions.length ? `${n.actions.filter((a) => a.done).length}/${n.actions.length} action items done` : null].filter(Boolean).join(" · ")}</T>
          </Pressable>
          {openId === n.id ? (
            <View style={{ paddingHorizontal: 12, paddingBottom: 12, gap: 10, borderTopWidth: 1, borderTopColor: c.div, paddingTop: 10 }}>
              {n.attendees.length ? <T size={13} color={c.muted2} asis>{n.attendees.join(", ")}</T> : null}
              {n.body ? <T size={14.5} asis style={{ lineHeight: 21 }}>{n.body}</T> : null}
              {n.decisions ? <View style={{ gap: 3 }}><T size={12.5} weight="black" color={c.muted2}>decided</T><T size={14.5} asis style={{ lineHeight: 21 }}>{n.decisions}</T></View> : null}
              {n.actions.length ? <View style={{ gap: 3 }}><T size={12.5} weight="black" color={c.muted2}>action items</T>{n.actions.map((a) => <T key={a.id} size={14} asis color={a.done ? c.muted2 : c.ink} style={a.done ? { textDecorationLine: "line-through" } : undefined}>{a.title}{a.owner ? ` · ${a.owner}` : ""}{a.due_on && !a.done ? ` · ${dayWord(a.due_on)}` : ""}</T>)}</View> : null}
            </View>
          ) : null}
        </Box>
      ))}
      <Head>links and files</Head>
      <Box>
        <View style={{ paddingHorizontal: 12 }}>
          <Line icon="link" title="drive, constitution, links" sub="in the page editor" onPress={() => router.push(`/club-edit?id=${o}` as never)} />
        </View>
      </Box>
    </>
  );
}

// ---------- calendar ----------
function Calendar({ o, open, again }: { o: string; open: (a: Add) => void; again: () => void }) {
  const c = useColors();
  const toast = useToast();
  const q = useQuery({ queryKey: ["wsCalendar", o], queryFn: () => ws.wsCalendar(o) });
  const ct = useQuery({ queryKey: ["wsContent", o], queryFn: () => ws.wsContent(o) });
  const [view, setView] = useState<"all" | "content">("all");
  const today = iso(new Date());
  const days = useMemo(() => { const m = new Map<string, ws.WsCal[]>(); for (const x of (q.data ?? []).filter((x) => x.day >= today)) m.set(x.day, [...(m.get(x.day) ?? []), x]); return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(0, 40); }, [q.data, today]);
  const ICON: Record<ws.WsCal["kind"], IconName> = { event: "cal", meeting: "edit", content: "image", task: "check" };
  if (q.isLoading) return <Loading />;
  return (
    <>
      <Chips options={[["all", "everything"], ["content", "content calendar"]] as const} value={view} onChange={setView} />
      {view === "all" ? (
        <>
          {!days.length ? <Empty quiet title="nothing coming up" /> : days.map(([day, items]) => (
            <View key={day} style={{ gap: 6 }}>
              <Head>{dayWord(day, false)}</Head>
              <Box>
                {items.map((x, i) => (
                  <Pressable key={x.kind + x.id} onPress={() => (x.kind === "event" ? router.push(`/event/${x.id}` as never) : undefined)} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.div }}>
                    <Icon name={ICON[x.kind]} size={17} color={x.done ? c.muted2 : c.ink} />
                    <T size={15} weight="bold" asis lines={1} color={x.done ? c.muted2 : c.ink} style={[{ flex: 1 }, x.done ? { textDecorationLine: "line-through" } : null]}>{x.title}</T>
                    <T size={12.5} color={c.muted2}>{x.kind === "event" && x.at ? when(x.at).split(" ").slice(-1)[0] : x.kind === "content" ? "post" : x.kind}</T>
                  </Pressable>
                ))}
              </Box>
            </View>
          ))}
          <Line icon="cal" title="members can subscribe" sub="the club's events in Google or Apple Calendar, from the club page" onPress={() => router.push(`/org/${o}` as never)} />
        </>
      ) : (
        <>
          {!(ct.data ?? []).length ? <Empty quiet title="no posts planned" sub="plan the Instagram posts and flyers for each event" action="plan a post" onAction={() => open("content")} /> : (
            <Box>
              {(ct.data ?? []).map((x, i) => (
                <Row key={x.id} gap={12} style={{ padding: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.div }}>
                  <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: x.posted }} accessibilityLabel={`Posted: ${x.title}`} hitSlop={10} onPress={async () => { try { await ws.wsContentSave(o, { id: x.id, posted: !x.posted }); again(); } catch (e) { toast(friendlyError(e)); } }}
                    style={{ width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: x.posted ? c.ink : c.grey2, backgroundColor: x.posted ? c.ink : "transparent", alignItems: "center", justifyContent: "center" }}>{x.posted ? <Icon name="check" size={14} color={c.bg} stroke={3} /> : null}</Pressable>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <T size={15} weight="bold" asis lines={1} color={x.posted ? c.muted2 : c.ink}>{x.title}</T>
                    <T size={12.5} asis lines={1} color={!x.posted && x.due_on < today ? c.roseInk : c.muted2}>{[x.kind, x.posted ? "posted" : dayWord(x.due_on), x.event, x.owner].filter(Boolean).join(" · ")}</T>
                  </View>
                  <Pressable accessibilityLabel="Remove" hitSlop={8} onPress={async () => { await ws.wsContentSave(o, { id: x.id, remove: true }); again(); }}><Icon name="close" size={14} color={c.muted2} /></Pressable>
                </Row>
              ))}
            </Box>
          )}
        </>
      )}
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
  if (!data.clubs.length) return <Empty title="no clubs to run yet" sub="you'll see this once you're an officer somewhere" />;
  return (
    <>
      <Head>{`your tasks · ${data.tasks.length}`}</Head>
      {!data.tasks.length ? <Empty quiet title="nothing assigned to you" /> : <Box>{data.tasks.map((t, i) => <TaskRow key={t.id} t={t} first={i === 0} showClub onPress={() => router.push(`/org/workspace/${t.org_id}?tab=tasks` as never)} onToggle={async () => { try { await ws.wsTaskDone(t.id, true); again(); } catch (e) { toast(friendlyError(e)); } }} />)}</Box>}
      <Head>events</Head>
      {!data.events.length ? <Empty quiet title="nothing in the next month" /> : (
        <Box>
          {data.events.map((e, i) => (
            <Pressable key={e.id} onPress={() => router.push(`/org/workspace/${e.org_id}?tab=events` as never)} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.div }}>
              <View style={{ flex: 1, minWidth: 0 }}><T size={15} weight="bold" asis lines={1}>{e.title}</T><T size={12.5} color={c.muted2} asis lines={1}>{e.club} · {when(e.starts_at)} · {e.going} going</T></View>
              {e.check_total ? <Ring v={e.check_done / e.check_total} size={38} /> : null}
            </Pressable>
          ))}
        </Box>
      )}
      <Head>announcements</Head>
      {!data.announcements.length ? <Empty quiet title="none lately" /> : (
        <Box>
          {data.announcements.map((a, i) => (
            <Pressable key={a.id} onPress={() => router.push(`/post/${a.id}` as never)} style={{ padding: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.div }}>
              <T size={15} weight="bold" asis lines={1}>{a.title}</T><T size={12.5} color={c.muted2} asis lines={1}>{a.club} · seen by {a.seen} of {a.of} · {when(a.at)}</T>
            </Pressable>
          ))}
        </Box>
      )}
    </>
  );
}
