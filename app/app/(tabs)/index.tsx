import { RAIL_W, useWide } from "@/lib/wide";
import { FEED_W, HomeSides, HomeTint, sideRoom } from "@/components/HomeSides";
import { useUnlocks } from "@/hooks/unlocks";
import { LiftMenu } from "@/components/LiftMenu";
import { Tag } from "@/components/Tag";
import { signalsNow, trackItem } from "@/lib/signals";
import { cardFill, polished, pol, softPane, softGloss, matte } from "@/lib/frost";
import { HideSwap } from "@/components/HideSwap";
import { LINES, POSES } from "@/lib/duck";
import { tap } from "@/lib/haptics";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Dimensions, FlatList, Platform, Pressable, RefreshControl, TextInput, View, useWindowDimensions } from "react-native";
import { usePull } from "@/components/gestures";
import { Image } from "expo-image";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { CalendarSheet, type CalEvent } from "@/components/CalendarSheet";
import { ReportSheet } from "@/components/ReportSheet";
import { ShareSheet, type Shareable } from "@/components/ShareSheet";
import { OrgPeekHost, peekOrg } from "@/components/OrgPeek";
import { OrgBanner } from "@/components/OrgBanner";
import { RateThumbs } from "@/components/RateThumbs";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PhotoWeekSheet, PotwPair, PotwDone } from "@/components/PhotoWeekSheet";
import { FundBoostCard } from "@/components/FundBoostCard";
import { useChallengeToday } from "@/components/Things";
import { CheckInCard, EventCard, PostCard, TaskCard, TasteCard, UpdateCard, FromRally, taskBigness, ListingCard, DateCard } from "@/components/FeedCards";
import { useHereQuiet } from "@/hooks/useHereQuiet";
import { TodayCard, TodayStrip } from "@/components/TodayStrip";
import { ShoutoutCard } from "@/components/ShoutoutCard";
import { NewPlaceCard } from "@/components/NewPlaceCard";
import { useBellCount } from "@/components/YouPanel";
import { GradTile, HUES, hueFor } from "@/components/GradTile";
import { DrawField } from "@/components/DrawField";
import { PlanSheet } from "@/components/Plans";
import { usePocket } from "@/components/OutOfPocket";
import { PickTally } from "@/components/DropTally";
import { DropCardHost, dropPrompt } from "@/components/DropCard";
import { GoalCard, PulseCard, WelcomeCard, useHomeCards, useHomeLook, useLiveGoal } from "@/components/HomeExtras";
import { FULL_WIDTH_FEED } from "@/lib/look";

// the edge-to-edge trial (src/lib/look.ts): a feed row with no side gap and a thin line under it. on the web it also
// squares off whatever wide rounded shell the card inside has (cards build their own corners in a dozen places, so
// this measures instead of editing each one; that is what keeps the trial a one-line switch)
function EdgeRow({ children, index, bg, line }: { children: React.ReactNode; index: number; bg: string; line: string }) {
  const ref = useRef<import("react").ComponentRef<typeof View>>(null);
  useEffect(() => {
    if (Platform.OS !== "web") return;
    const el = ref.current as unknown as HTMLElement | null;
    if (!el?.querySelectorAll) return;
    const square = () => {
      const W = el.getBoundingClientRect().width;
      for (const n of Array.from(el.querySelectorAll("div")) as HTMLElement[]) {
        const r = parseFloat(getComputedStyle(n).borderTopLeftRadius) || 0;
        if (r >= 8 && r < 100 && n.getBoundingClientRect().width >= W - 40) { n.style.borderRadius = "0px"; n.style.borderLeftWidth = "0px"; n.style.borderRightWidth = "0px"; }
      }
    };
    square();
    const t = setTimeout(square, 600);   // once more after the card has finished laying out
    return () => clearTimeout(t);
  });
  return <View ref={ref} style={{ backgroundColor: bg, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: line, marginBottom: 8, position: "relative", zIndex: 1000 - index }}>{children}</View>;
}
import { DealCheckCard, useDealCheck } from "@/components/DealCheck";
import { DropNotesRow, type DropFriend } from "@/components/DropNotes";
import { Icon } from "@/components/Icon";
import { useFreeNowCard } from "@/components/FreeNow";
import { ActionList, Button, Sheet, Appear, Avatar, Pop, gooseScene, gooseSceneKey, Card, Empty, Hero, HeroSheet, Logo, Loading, Nudge, Row, SectionHead, T, TabIn, useToast, Bounce, useCanModerate, useFirstDuck, PillSwitch, Faces } from "@/components/ui";
import { useAction, usePhotoOfWeek, useDailyDrop, useFeed, useFriendLocations, useMe, useMyOrgs, useMyWeek, usePins, useSchool, useIsAdmin } from "@/hooks/data";
import * as api from "@/lib/api";
import { MUSIC_HINT, isMusicLink } from "@/lib/music";
import { firstName, when, shortName, swapSoon, agoSaid } from "@/lib/format";
import { TownFeed } from "@/components/Local";
import { useScope } from "@/lib/scope";
import { SpaceMenu } from "@/components/SpaceMenu";
import Svg, { Path } from "react-native-svg";
import { AdminTag, CommunityTitle } from "@/components/CommunityTitle";
import { quoteFor } from "@/lib/quotes";
import { PIN_STOPS } from "@/lib/pins";
import { friendlyError, publicUrl, supabase } from "@/lib/supabase";
import { navHide, onNavScroll, onStatusTap, onTabReset } from "@/lib/nav";
import { fonts, useColors, rad, fx } from "@/lib/theme";
import { dollars } from "@/lib/taskFlow";


// the goose rides in the first time home is shown, then just sits there
/** "tomorrow: killington 7am, a plan at 9" (or your next few saved things): one line on home that opens your calendar. */
function ComingUpCard() {
  const c = useColors();
  const week = useMyWeek();
  const now = new Date(), t0 = new Date(now); t0.setHours(24, 0, 0, 0); const t1 = new Date(t0.getTime() + 864e5);
  const items = (week.data ?? []) as api.WeekItem[];
  const tmr = items.filter((i) => { const t = new Date(i.at).getTime(); return t >= t0.getTime() && t < t1.getTime(); });
  const later = items.filter((i) => new Date(i.at).getTime() >= t1.getTime()).slice(0, 3);
  const list = tmr.length ? tmr : later;
  if (!list.length) return null;
  const time = (iso: string) => new Date(iso).toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" }).replace(":00", "").replace(" ", "").toLowerCase();
  const day = (iso: string) => new Date(iso).toLocaleDateString("en", { weekday: "short" }).toLowerCase();
  return (
    <TodayCard tint={c.soft} onPress={() => router.push("/calendar" as never)}
      thumb={<View style={{ width: 42, height: 42, borderRadius: rad.md, backgroundColor: c.denimSoft, alignItems: "center", justifyContent: "center" }}><Icon name="cal" size={19} color={c.denim} /></View>}
      kicker={tmr.length ? `tomorrow · ${tmr.length} thing${tmr.length === 1 ? "" : "s"}` : "coming up"}
      title={list.slice(0, 2).map((i) => `${i.title} ${tmr.length ? time(i.at) : day(i.at)}`).join(" · ")}
      sub={list.length > 2 ? `+${list.length - 2} more · see your calendar` : "see your calendar"} />
  );
}

// the small line over the question on the daily drop and photo of the week: what it is and how long is left, as one
// quiet line of words (it was a pill, a clock and a count side by side, which read as three things, Dec 20)
function CardKicker({ label, left }: { label: string; left: string }) {
  const c = useColors();
  // the same small line the "something to do" card has: rally's little square, its name, then what this is
  return (
    <Row gap={6} style={{ alignSelf: "stretch" }}>
      <FromRally />
      <T size={12.5} color={c.muted2} asis lines={1} style={{ flex: 1 }}>· {label} · {left}</T>
    </Row>
  );
}

// set when you finish voting on photo of the week in this visit (see potwFinished)
let votedThisVisit = false;

export default function Home() {
  const c = useColors();
  const canMod = useCanModerate();   // a mod removes (marked) instead of reporting to themselves
  const toast = useToast();
  const firstDuck = useFirstDuck();
  const feed = useFeed();
  const pins = usePins();
  const locs = useFriendLocations();
  const school = useSchool();
  const week = useMyWeek();
  const me = useMe();
  const myOrgs = useMyOrgs();
  const follows = useQuery({ queryKey: ["myFollows", me.data?.id], enabled: !!me.data?.id, queryFn: async () => (((await supabase.from("org_follows").select("org_id").eq("user_id", me.data!.id)).data ?? []) as { org_id: string }[]).map((r) => r.org_id) });
  const drop = useDailyDrop();
  dropPrompt.now = drop.data?.prompt ?? dropPrompt.now;
  // the answer nobody else gave gets the credit (only once enough people have answered for it to mean something)
  const rarity = useQuery({ queryKey: ["dropRarity", drop.data?.mine ?? ""], queryFn: api.dropRarity, enabled: !!drop.data?.mine, staleTime: 5 * 60_000 });
  const hereQ = useHereQuiet();
  const bellN = useBellCount();
  const shouts = useQuery({ queryKey: ["shoutouts"], queryFn: api.shoutoutsList });
  const [dropText, setDropText] = useState("");
  const dropInput = useRef<import("react").ComponentRef<typeof TextInput>>(null);   // tapping a friend's sealed answer jumps here
  const insets = useSafeAreaInsets();
  const [answered, setAnswered] = useState<Record<string, boolean>>({});
  const [tasteDone, setTasteDone] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [gradDone, setGradDone] = useState(false);
  const [pulling, setPulling] = useState(false);   // the spinner is only for a pull you made, never a quiet background check
  const qc = useQueryClient();
  const town = useScope() === "town";   // the town side: same page, the town's banner and feed
  const isAdmin = useIsAdmin();
  // saving shows at once; the server catches up behind it, and it flips back only if that fails
  // the feed isn't refetched after a save: the card updates where it is, so it doesn't jump away under your thumb (Dec 11)
  const saveRun = useAction(async (id: string, next: "saved" | null) => (next ? api.rsvp(id, next) : api.unsave(id)), [["myWeek"]]);
  const sizeKept = useRef(new Map<string, boolean>());   // event id → drawn small, as first decided
  const save = { mutate: ([id, next]: [string, "saved" | null]) => {
    qc.cancelQueries({ queryKey: ["feed"] });
    const before = qc.getQueryData(["feed"]);
    qc.setQueryData(["feed"], (old: any) => Array.isArray(old) ? old.map((i: any) => i.type === "event" && i.event.id === id && (i.mine ?? null) !== next ? { ...i, mine: next, total: Math.max(0, (i.total ?? 0) + (next ? 1 : -1)) } : i) : old);
    saveRun.mutate([id, next], { onError: (er) => { qc.setQueryData(["feed"], before); toast(friendlyError(er)); } });
  } };

  // pulling for new stuff is also when "what you've seen" is read again: what you scrolled past sinks under the line
  const pull = usePull(() => { api.refreshSeen(); return Promise.all([feed.refetch(), pins.refetch(), week.refetch()]); }, 96);
  // something counts as seen once most of it has sat on screen for a moment
  const viewCfg = useRef({ itemVisiblePercentThreshold: 55, minimumViewTime: 700 }).current;
  const onViewable = useRef(({ viewableItems }: { viewableItems: { item: RowItem }[] }) => {
    for (const v of viewableItems) { const i = v.item; if (i && (i.type === "event" || i.type === "task" || i.type === "post" || i.type === "date")) api.markSeen(api.seenKey(i)); }
  }).current;
  const scrollY = useRef(new Animated.Value(0)).current;
  const [menu, setMenu] = useState<{ kind: "event" | "task" | "post"; id: string; title: string; link: string; event?: CalEvent; owner?: { key: string; name: string; userId?: string }; /** theirs to change */ mine?: boolean } | null>(null);
  const [hidden, setHidden] = useState<Record<string, boolean>>({});
  // things you hid stay hidden the next time you open the app
  useEffect(() => { AsyncStorage.getItem("rally.hidden").then((v) => v && setHidden(JSON.parse(v))).catch(() => {}); }, []);
  // hid this session: the card folds into a "hidden · undo" row where it was, instead of vanishing
  const [justHid, setJustHid] = useState<Record<string, boolean>>({});
  const hidKey = (k: string) => k.replace(/^(event|task|post)/, "$1:");
  const hide = (key: string) => { const next = { ...hidden, [key]: true }; setHidden(next); setJustHid((j) => ({ ...j, [key]: true })); AsyncStorage.setItem("rally.hidden", JSON.stringify(next)).catch(() => {}); trackItem(hidKey(key), "hide"); };
  const unhide = (key: string) => { const next = { ...hidden }; delete next[key]; setHidden(next); AsyncStorage.setItem("rally.hidden", JSON.stringify(next)).catch(() => {}); trackItem(hidKey(key), "unhide"); };
  // people and orgs you muted: their posts stay out of your feed on this phone
  const [muted, setMuted] = useState<Record<string, string>>({});
  useEffect(() => { AsyncStorage.getItem("rally.muted").then((v) => v && setMuted(JSON.parse(v))).catch(() => {}); }, []);
  const mute = (key: string, name: string) => { const next = { ...muted, [key]: name }; setMuted(next); AsyncStorage.setItem("rally.muted", JSON.stringify(next)).catch(() => {}); };
  const ownerOf = (i: api.FeedItem): { key: string; name: string; userId?: string } | undefined => {
    if (i.type === "event") { const e = i.event; return e.org_id ? { key: "org:" + e.org_id, name: e.org?.name ?? "this org" } : e.host_user_id ? { key: "user:" + e.host_user_id, name: firstName(e.host?.full_name) || "this person", userId: e.host_user_id } : undefined; }
    if (i.type === "task") { const t = i.task; return { key: "user:" + t.poster_id, name: firstName(t.poster?.full_name) || "this person", userId: t.poster_id }; }
    if (i.type === "post") { const p = i.post; return p.org?.id ? { key: "org:" + p.org.id, name: p.org.name } : p.author?.id ? { key: "user:" + p.author.id, name: firstName(p.author.full_name), userId: p.author.id } : undefined; }
    return undefined;
  };
  const [cal, setCal] = useState<CalEvent | null>(null);
  const [sharing, setSharing] = useState<Shareable | null>(null);
  const [rep, setRep] = useState<{ type: "event" | "task" | "post"; id: string } | null>(null);
  const list = useRef<import("react").ComponentRef<typeof FlatList<any>>>(null);
  const toTop = () => { heldAt.current = null; list.current?.scrollToOffset({ offset: 0, animated: true }); };
  useFocusEffect(useCallback(() => { onStatusTap(toTop); return () => onStatusTap(null); }, []));
  useFocusEffect(useCallback(() => { onTabReset(() => { setSpaceOpen(false); setMenu(null); setPhotoOpen(false); toTop(); }); return () => onTabReset(null); }, []));
  // "new posts" pill: something landed at the top while you were reading further down
  const topKey = useRef<string | null>(null);
  const depth = useRef(0);
  // holding a card opens its menu over the feed. on a phone, closing it could leave the feed somewhere else (the
  // page under the sheet gets nudged), so the feed goes back to exactly where it was when the menu opened
  const heldAt = useRef<number | null>(null);
  useEffect(() => {
    if (menu) { if (heldAt.current === null) heldAt.current = depth.current; return; }
    const y = heldAt.current; heldAt.current = null;
    if (y === null) return;
    const back = () => { if (Math.abs(depth.current - y) > 4) list.current?.scrollToOffset({ offset: y, animated: false }); };
    const ts = [0, 120, 320].map((ms) => setTimeout(back, ms));
    return () => ts.forEach(clearTimeout);
  }, [menu]);
  const [fresh, setFresh] = useState(false);
  const [spaceOpen, setSpaceOpen] = useState(false);
  const [sort, setSortRaw] = useState<"you" | "clubs" | "tasks">("you");
  const picked = useRef(false);
  const setSort = (v: "you" | "clubs" | "tasks") => { picked.current = true; setSortRaw(v); };
  useEffect(() => { if (!picked.current && (school.data)?.focus === "clubs" && ((myOrgs.data ?? []) as unknown[]).length >= 2) setSortRaw("clubs"); }, [school.data, myOrgs.data]);   // everything picked for you, or only what your own clubs are putting on
  const unlocks = useUnlocks();
  const tasksOn = unlocks.on("tasks");
  const items = (feed.data ?? []).filter((i) => tasksOn || i.type !== "task").filter((i) => { const o = ownerOf(i); return !o || !muted[o.key] || (i.type === "task" && i.task.poster_id === me.data?.id); }).filter((i) => { const k = i.type + ("event" in i ? i.event.id : "task" in i ? i.task.id : "post" in i ? i.post.id : ""); return !hidden[k] || justHid[k]; }).filter((i) => !(i.type === "update" && hidden["event" + (i).update.event_id]));
  // "still going?" for saved events starting within 12 hours
  const checkins = useMemo(() => items.filter((i): i is Extract<api.FeedItem, { type: "event" }> =>
    i.type === "event" && i.mine === "saved" && !answered[i.event.id] &&
    new Date(i.event.starts_at).getTime() - Date.now() < 12 * 3600e3 && new Date(i.event.starts_at).getTime() > Date.now()), [items, answered]);
  const firstKey = items[0] ? items[0].type + ("event" in items[0] ? items[0].event.id : "task" in items[0] ? items[0].task.id : "post" in items[0] ? items[0].post.id : "") : null;
  useEffect(() => {
    if (!firstKey) return;
    if (topKey.current && topKey.current !== firstKey && depth.current > 400) setFresh(true);
    topKey.current = firstKey;
  }, [firstKey]);
  // the bell is for things that need you (a friend request, your task was claimed, an event you saved changed).
  // unread chats already show on the social tab, so they aren't counted here a second time.

  // "something to do": friends out + live pins nearby
  const todo = [
    ...(locs.data ?? []).slice(0, 2).map((l: any) => ({ key: "f" + l.user_id, title: l.to_name && l.arrive_at && new Date(l.arrive_at).getTime() > Date.now() ? `${firstName(l.user?.full_name)} is heading to ${l.to_name}` : `${firstName(l.user?.full_name)} is at ${l.place_name ?? l.to_name ?? "campus"}`, sub: `${agoSaid(l.updated_at)}`, avatar: l.user, onPress: () => router.push("/map") })),
    ...(pins.data ?? []).slice(0, 3).map((p) => {
      const stop = PIN_STOPS.find((s) => s.key === (p.kind === "lost" || p.kind === "found" ? "lf" : p.kind))!;
      return { key: "p" + p.id, title: p.body, sub: `${stop.label}${p.location_name ? " · " + p.location_name : ""}${p.expires_at ? " · gone in ~" + Math.max(1, Math.round((new Date(p.expires_at).getTime() - Date.now()) / 60000)) + " min" : ""}`, icon: stop, onPress: () => router.push(`/map?pin=${p.id}`) };
    }),
  ].slice(0, 4);

  // the banner is the photo of the week, with whoever took it credited; until there is one, the school's own banner
  const potw = usePhotoOfWeek();
  const pair = useQuery({ queryKey: ["potwPair"], queryFn: api.potwPair, staleTime: 5 * 60_000 });
  // what the banner shows, in order: a drawing week's field while it's up, the photo of the week, one of the
  // school's own photos (a different one each day), and last the goose out in the season
  const look = useHomeLook();
  const dweek = look.data?.week?.showing ? look.data.week : null;
  const field = useQuery({ queryKey: ["drawField", dweek?.id], queryFn: () => api.drawField(dweek!.id), enabled: !!dweek, staleTime: 2 * 60_000 });
  const showField = !!dweek && (field.data?.length ?? 0) >= 3;
  const ownPhotos = look.data?.banners ?? [];
  const todays = ownPhotos.length ? ownPhotos[Math.floor(Date.now() / 86_400_000) % ownPhotos.length] : null;
  const covers = potw.data?.image_path ? [potw.data.image_path] : todays ? [todays.path] : school.data?.banner_path ? [school.data.banner_path] : [];
  const heroCover = covers[0];
  const sceneSwap = look.data?.art?.[gooseSceneKey()];
  const wide = useWide();
  const { width: fullW } = useWindowDimensions();
  const area = fullW - RAIL_W;
  const under = wide ? "transparent" : c.bg;   // on a computer the background shows through between cards, so its colour can change
  const room = wide ? sideRoom(area) : 0;   // on a computer: the feed in the middle, a few notes either side of its top
  const winW = wide ? FEED_W : Dimensions.get("window").width;
  const BAN = wide ? 236 : 290;
  const hasGoal = !!useLiveGoal();
  const funds = useQuery({ queryKey: ["funds", "live"], queryFn: api.fundsLive, staleTime: 5 * 60_000 });
  const hasFund = !!(funds.data ?? []).some((x) => x.boosted && x.org);
  const homeCards = useHomeCards(school.data?.short_name ?? school.data?.name);
  const challengeCards = useChallengeToday();
  const freeNow = useFreeNowCard();
  const [planning, setPlanning] = useState(false);
  const pocket = usePocket();   // a secret: ten quick taps on the goose in the corner
  // how many are going together to each event on screen, for the line on its card
  const evIds = useMemo(() => items.filter((i) => i.type === "event").map((i: any) => i.event.id as string).slice(0, 40), [items]);
  const pods = useQuery({ queryKey: ["podCounts", evIds.join(",")], queryFn: () => api.podCounts(evIds), enabled: evIds.length > 0, staleTime: 2 * 60_000 });
  const hosting = (week.data ?? []).filter((w) => w.kind === "hosting").slice(0, 2).map((h) => {
    const it = items.find((i) => i.type === "event" && i.event.id === h.id) as Extract<api.FeedItem, { type: "event" }> | undefined;
    return { ...h, going: it?.total ?? 0 };
  });
  const taskItems = items.filter((i): i is Extract<api.FeedItem, { type: "task" }> => i.type === "task" && i.task.poster_id !== me.data?.id);
  const firstTaskId = (items.find((i) => i.type === "task"))?.task?.id as string | undefined;
  const taskTotal = taskItems.reduce((a, i) => a + i.task.pay_cents, 0), taskCount = taskItems.length;

  // the daily drop: one question for everyone, today. a soft lavender card with the question in big type; answer it
  // and friends' answers appear as little speech lines under it
  const hoursLeft = 24 - new Date().getHours();
  const postDrop = async (body: string) => { if (drop.data?.kind === "song" && !isMusicLink(body)) { toast(`paste ${MUSIC_HINT}`); return; } try { await api.answerDrop(body); setDropText(""); drop.refetch(); } catch (e) { toast(friendlyError(e)); } };
  const dropParts = drop.data ? (() => {
    const d = drop.data!;
    const who = d.friends.filter((f) => f.user) as DropFriend[];
    const me_ = me.data;
    const st = d.potw?.status ?? null;
    const photoDay = d.kind === "photo", voteDay = d.kind === "vote";
    const answered = photoDay ? !!st?.entered : !!d.mine;
    const mineNote: DropFriend | null = d.mine && me_ ? { user_id: me_.id, body: d.mine, user: { id: me_.id, full_name: me_.full_name, avatar_path: me_.avatar_path ?? null } } : null;
    const pairs = (pair.data ?? []) as { id: string; image_path: string }[];
    const votePicker = pairs.length === 2 ? <PotwPair pair={pairs} onDone={() => { votedThisVisit = true; pair.refetch(); drop.refetch(); }} height={voteDay ? 150 : 120} />
      : (st?.my_votes ?? 0) > 0 ? <Appear><PotwDone votes={st?.my_votes ?? 0} /></Appear> : <T size={13} weight="bold" color={c.muted2}>not enough photos to vote on yet</T>;
    // friday and sunday: the day's question, plus a line about photo of the week
    // voted on everything in an earlier visit: the card has done its job and leaves the feed. the "done" tick only
    // stays for the visit you voted in, so it never vanishes under your thumb
    const potwFinished = pair.isFetched && pairs.length !== 2 && (st?.my_votes ?? 0) > 0 && !votedThisVisit;
    const potwLine = !photoDay && !voteDay && d.theme && st ? (
      st.open && !st.entered ? (
        <Pressable onPress={() => setPhotoOpen(true)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, opacity: pressed ? 0.8 : 1 })}>
          <View style={{ width: 32, height: 32, borderRadius: rad.sm, backgroundColor: c.pinkLight, alignItems: "center", justifyContent: "center" }}><Icon name="camera" size={15} color={c.ink} /></View>
          <View style={{ flex: 1, minWidth: 0, gap: 6 }}><CardKicker label="photo of the week" left={`${hoursLeft}h left`} /><T size={20} weight="display" asis lines={2} style={{ lineHeight: 25 }}>{d.theme}</T></View>
          <Icon name="chevron" size={12} color={c.muted2} />
        </Pressable>
      ) : st.voting && (pairs.length === 2 || (st.my_votes ?? 0) > 0) ? (
        // once you've voted the card stays where it is and says so (Dec 20: it used to vanish, and the feed jumped)
        // always open: the two photos to pick between are just there, no "vote" button to find first (Dec 20)
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <View style={{ width: 32, height: 32, borderRadius: rad.sm, backgroundColor: c.blue, alignItems: "center", justifyContent: "center" }}><Icon name="polaroid" size={15} color={c.ink} /></View>
            <View style={{ flex: 1, minWidth: 0, gap: 6 }}><CardKicker label="photo of the week" left={`${hoursLeft}h left`} /><T size={20} weight="display" asis lines={2} style={{ lineHeight: 25 }}>{d.theme}</T></View>
          </View>
          {votePicker}
        </View>
      ) : null
    ) : null;
    // waiting on your answer to a question (not the photo days): the card dresses up to be tapped
    const ask = !answered && !photoDay && !voteDay;
    // a drawing week that's taking drawings right now (set by rally's team; it has its own page at /draw)
    const drawOpen = look.data?.week?.open ? look.data.week : null;
    // who's answered, as faces and a count, instead of a sentence about them (Dec 20: the card had too many words)
    const dropFaces = who.length ? (
      <Row gap={6}>
        <Faces names={who.map((f) => f.user.full_name)} paths={who.map((f) => f.user.avatar_path ?? null)} size={24} />
        {who.length > 3 ? <T size={12.5} weight="bold" color={c.muted2}>+{who.length - 3}</T> : null}
      </Row>
    ) : null;
    // the week's creative thing is its own card, further down the feed than the question (Dec 20: they sat on top of
    // each other and read as one thing). a drawing week if one is open, otherwise photo of the week
    const week = drawOpen ? (
          <Pressable accessibilityRole="button" onPress={() => router.push("/draw" as never)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: rad.lg, ...cardFill(c), opacity: pressed ? 0.85 : 1 })}>
            <View style={{ width: 40, height: 40, borderRadius: rad.md, backgroundColor: c.pinkLight, alignItems: "center", justifyContent: "center", transform: [{ rotate: "-4deg" }] }}><Icon name="palette" size={19} color={c.ink} /></View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <T size={12} weight="bold" color={c.muted2}>drawing of the week{drawOpen.n ? ` · ${drawOpen.n} in` : ""}</T>
              <T size={15.5} weight="bold" asis lines={1}>{drawOpen.prompt}</T>
            </View>
            <T size={13.5} weight="black" color={c.roseInk}>{drawOpen.mine ? "see them" : "draw"}</T>
          </Pressable>
        ) : potwLine && !potwFinished ? <View style={{ padding: 14, paddingVertical: 18, borderRadius: rad.lg, ...cardFill(c) }}>{potwLine}</View> : null;
    return { week, card: (
      // a plain card like the rest of the feed, the duck small in the corner
      <View>
        {/* not answered yet: the card wears a warm wash and the question sits in the middle with its answers right
            under it, so it asks to be tapped. once you've answered it goes back to a plain card. (Dec 20) */}
        <View style={{ borderRadius: rad.lg, ...cardFill(c), borderWidth: 1, padding: 14, gap: 10 }}>
          {/* the warm, centred look stays after you've answered and on the photo days too (Dec 20: it only showed
              while the question was unanswered, so the card changed character once you tapped) */}
          <Pressable onPress={() => router.push("/drop")} style={{ gap: 6 }}>
            <CardKicker label={photoDay || voteDay ? "photo of the week" : "daily drop"} left={photoDay ? "till fri" : voteDay ? "till sun" : `${hoursLeft}h left`} />
            <T size={20} weight="display" asis style={{ lineHeight: 25, marginTop: 2 }}>{d.prompt}</T>
            {voteDay && d.theme ? <T size={13} color={c.muted2} asis>{d.theme}</T> : null}
          </Pressable>
          {voteDay ? votePicker : d.kind === "pick" && d.options ? (
            <PickTally options={d.options} tally={d.tally} mine={d.mine} friends={d.friends} onPick={postDrop} onOpen={() => router.push("/drop")} compact />
          ) : null}
          {voteDay ? null : photoDay ? (
            answered ? (
              <Row gap={10}><View style={{ flex: 1 }}>{who.length ? dropFaces : <T size={13} weight="bold" color={c.muted2}>you're in</T>}</View><Pressable onPress={() => setPhotoOpen(true)} hitSlop={6}><T size={13} weight="black" color={c.muted2}>swap it</T></Pressable></Row>
            ) : (
              <>
                {dropFaces}
                <Pressable onPress={() => setPhotoOpen(true)} style={({ pressed }) => ({ height: 44, borderRadius: rad.md, ...pol(c, c.ink), flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, opacity: pressed ? 0.8 : 1 })}>
                  <Icon name="polaroid" size={17} color={c.bg} /><T size={15} weight="bold" color={c.bg}>pick a photo</T>
                </Pressable>
              </>
            )
          ) : d.mine ? (
            <>
              {d.kind === "pick" ? null : <DropNotesRow friends={who} mine={mineNote} empty="no friends yet · yours is the first note" />}
              <Pressable onPress={() => router.push("/drop")} hitSlop={6} style={{ flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 4 }}>
                {(() => {
                  const r = rarity.data; if (!r || r.total < 4) return null;
                  const line = r.same <= 1 ? "one of a kind · nobody else said that" : r.same / r.total <= 0.2 ? `rare answer · only ${r.same} of ${r.total} said that` : null;
                  return line ? <T size={13} weight="black" color={c.roseInk} asis lines={1} style={{ flex: 1 }}>{line}</T> : null;
                })()}
                <T size={13} weight="bold" color={c.muted2}>see everyone</T><Icon name="chevron" size={11} color={c.muted2} />
              </Pressable>
            </>
          ) : (
            <>
              {dropFaces ? <View style={{ alignItems: "center" }}>{dropFaces}</View> : null}
              {d.kind === "pick" ? null : d.kind === "scale" ? (
                <Row gap={4}>{Array.from({ length: 10 }, (_, i) => i + 1).map((n) => <Pressable key={n} accessibilityLabel={`${n} out of 10`} onPress={() => postDrop(String(n))} style={({ pressed }) => ({ flex: 1, height: 40, borderRadius: rad.sm, ...pol(c, pressed ? c.ink : c.soft), alignItems: "center", justifyContent: "center" })}>{({ pressed }) => <T size={14} weight="black" color={pressed ? c.bg : c.ink}>{n}</T>}</Pressable>)}</Row>
              ) : (
                // type right here, in the same rounded box as on the drop page
                <View style={{ flexDirection: "row", alignItems: "center", minHeight: 50, borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1.5, borderColor: c.grey1, paddingLeft: 14, paddingRight: 5 }}>
                  <TextInput ref={dropInput} maxFontSizeMultiplier={1.3} value={dropText} onChangeText={setDropText} placeholder={d.kind === "song" ? "paste a song link" : "be as specific as you like"} placeholderTextColor={c.ph} maxLength={200} onSubmitEditing={() => dropText.trim() && postDrop(dropText.trim())} style={{ flex: 1, minWidth: 0, fontSize: 16, color: c.ink, fontFamily: fonts.body, outlineStyle: "none" } as object} />
                  <Pressable accessibilityLabel="Post your answer" disabled={!dropText.trim()} onPress={() => postDrop(dropText.trim())} style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", ...pol(c, dropText.trim() ? c.ink : c.soft), opacity: pressed ? 0.8 : 1 })}>
                    <Icon name="arrow" size={16} color={dropText.trim() ? c.bg : c.muted2} />
                  </Pressable>
                </View>
              )}
            </>
          )}
        </View>
      </View>
    ) };
  })() : null;
  const dropCard = dropParts?.card ?? null, weekCard = dropParts?.week ?? null;
  // after something you went to: one tap, no stars. it goes to the host as totals and steers what the feed shows you
  const toRate = useQuery({ queryKey: ["eventToRate"], queryFn: api.eventToRate, staleTime: 10 * 60_000 });
  // liked it: the card turns into a quick note to the host, posted as a comment on the event where others can agree
  const [afterRate, setAfterRate] = useState<{ id: string; title: string; host: string | null; loved: boolean } | null>(null);
  const [note, setNote] = useState("");
  const rate = async (score: 0 | 1 | 2 | 3) => {
    const ev = toRate.data; if (!ev) return;
    if (score >= 2) { setNote(""); setAfterRate({ id: ev.id, title: ev.title, host: ev.host, loved: score === 3 }); }
    qc.setQueryData(["eventToRate"], null);
    try { await api.howWasIt(ev.id, score); if (score === 1) toast("thanks · that helps"); toRate.refetch(); qc.invalidateQueries({ queryKey: ["event", ev.id, "myRating"] }); } catch (e) { toast(friendlyError(e)); }
  };
  const sendNote = async (body: string) => {
    const a = afterRate; if (!a || !body.trim()) return;
    setAfterRate(null);
    try { await api.addComment("event", a.id, body.trim()); toast(`posted on ${a.title}`); } catch (e) { toast(friendlyError(e)); }
  };
  // after a good rating: one slim card in the strip; the quick notes and the box open in a popup
  const [noteOpen, setNoteOpen] = useState(false);
  const noteCard = afterRate ? (
    <TodayCard tint={c.pinkLight} thumb={<Icon name="heart" size={17} color={c.pinkInk} />} title={afterRate.loved ? "glad you loved it" : "glad it was good"} sub={`say something to ${afterRate.host ?? "the host"}?`}
      onPress={() => setNoteOpen(true)} onClose={() => setAfterRate(null)} actions={[{ label: "say hi", main: true, onPress: () => setNoteOpen(true) }]} />
  ) : null;
  const noteSheet = (
    <Sheet open={noteOpen && !!afterRate} onClose={() => setNoteOpen(false)} title={`say something to ${afterRate?.host ?? "the host"}`} sub={afterRate?.title}>
      <View style={{ gap: 10 }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {(afterRate?.loved ? ["do it again!!", "so fun", "thanks for hosting"] : ["thanks for hosting", "would come again"]).map((q) => (
            <Pressable key={q} onPress={() => { setNoteOpen(false); sendNote(q); }} style={({ pressed }) => ({ height: 34, paddingHorizontal: 13, borderRadius: rad.sm, justifyContent: "center", ...pol(c, pressed ? c.line : c.soft), transform: [{ scale: pressed ? 0.985 : 1 }] })}><T size={13.5} weight="bold">{q}</T></Pressable>
          ))}
        </View>
        <Row gap={8} style={{ height: 44, paddingLeft: 14, paddingRight: 5, borderRadius: rad.md, ...pol(c, c.soft)}}>
          <TextInput maxFontSizeMultiplier={1.3} value={note} onChangeText={setNote} placeholder="or write your own" placeholderTextColor={c.ph} maxLength={300} onSubmitEditing={() => { setNoteOpen(false); sendNote(note); }} returnKeyType="send" style={{ flex: 1, fontSize: 15, color: c.ink, fontFamily: fonts.body }} />
          <Pressable accessibilityLabel="Post" disabled={!note.trim()} onPress={() => { setNoteOpen(false); sendNote(note); }} style={{ width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: note.trim() ? c.tanInk : "transparent" }}><Icon name="arrow" size={16} color={note.trim() ? c.bg : c.faint} stroke={2.3} /></Pressable>
        </Row>
      </View>
    </Sheet>
  );
  // what you went to, small (it's a look back, not a new event to go to), then one tap. hold it for more
  const [rateMenu, setRateMenu] = useState(false);
  const dealCheck = useDealCheck();
  // moderators get the notes about their own school (a milestone is close, or reached); errors stay with admins
  const teamRole = useQuery({ queryKey: ["myRole"], queryFn: api.myRole, staleTime: 600_000 });
  const alert = useQuery({ queryKey: ["adminAlert"], queryFn: api.adminAlert, enabled: !!isAdmin.data || teamRole.data === "mod", refetchInterval: 5 * 60_000 });
  const rateCard = noteCard ?? (toRate.data ? (() => {
    const ev = toRate.data!;
    const day = ev.starts_at ? new Date(ev.starts_at).toLocaleDateString("en", { weekday: "long" }).toLowerCase() : "";
    return (
      <Bounce scale={0.99} onPress={() => router.push(`/event/${ev.id}`)} onLongPress={() => { tap(); setRateMenu(true); }} style={{ paddingVertical: 11, paddingHorizontal: 10, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, justifyContent: "center" }}>
        <Row gap={9}>
          <View style={{ width: 42, height: 42, borderRadius: rad.md, overflow: "hidden", ...pol(c, c.soft)}}>
            {ev.cover_path ? <Image source={{ uri: publicUrl("media", ev.cover_path)! }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" /> : <OrgBanner org={ev.org ?? null} />}
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <T size={14.5} weight="black" asis lines={1} style={{ lineHeight: 18 }}>{ev.title}</T>
            <T size={12} color={c.muted2} asis lines={1} style={{ lineHeight: 16 }}>how was it? · you went{day ? ` ${day}` : ""}</T>
          </View>
          {/* the three ducks, small, at the end of the line */}
          <RateThumbs key={ev.id} small onRate={(s2) => rate(s2)} />
          <Pressable accessibilityLabel="Skip" hitSlop={10} onPress={() => rate(0)} style={{ alignSelf: "flex-start" }}><Icon name="close" size={13} color={c.muted} /></Pressable>
        </Row>
      </Bounce>
    );
  })() : null);
  const todoCard = todo.length ? (
  <Card>
    <View style={{ gap: 4 }}>
      <FromRally />
      <SectionHead title="something to do" action="see all" onAction={() => router.push("/map")} />
    </View>
    {todo.map((t) => (
      <Pressable key={t.key} onPress={t.onPress} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 6, marginHorizontal: -8, paddingHorizontal: 8, borderRadius: rad.md, backgroundColor: pressed ? c.press : "transparent" })}>
        {"avatar" in t && t.avatar ? <Avatar name={t.avatar.full_name} path={t.avatar.avatar_path} id={t.avatar.id} size={40} /> : (
          <View style={{ width: 40, height: 40, borderRadius: rad.md, backgroundColor: (c as any)[(t as any).icon.color] as string, alignItems: "center", justifyContent: "center" }}><Icon d={(t as any).icon.icon} size={18} /></View>
        )}
        <View style={{ flex: 1 }}>
          <T size={14.5} weight="black" asis lines={1}>{t.title}</T>
          <T size={12.5} color={c.muted2} asis lines={1}>{t.sub}</T>
        </View>
        <Icon name="chevron" size={14} color={c.muted} />
      </Pressable>
    ))}
  </Card>
) : null;
  // the prototype threads these two between posts instead of stacking them above the feed
  type RowItem = api.FeedItem | { type: "shout"; s: api.Shoutout } | { type: "todo" } | { type: "drop" } | { type: "week" } | { type: "taste" } | { type: "rate" } | { type: "clubsQuiet" } | { type: "tasksQuiet" } | { type: "goal" } | { type: "fund" };
  // the orgs you're in (clubs, greek, official ones alike) and the ones you only follow
  // the orgs you help run: only their officers get "edit" on an org's event (it used to go by who made the row)
  const officerOf = new Set(((myOrgs.data ?? []) as any[]).filter((m) => m.role === "owner" || m.role === "officer").map((m) => m.org?.id ?? m.org_id).filter(Boolean) as string[]);
  const clubIds = new Set([...((myOrgs.data ?? []) as any[]).map((m) => m.org?.id ?? m.org_id), ...(follows.data ?? [])].filter(Boolean));
  const fromMyClubs = (i: api.FeedItem) => (i.type === "event" ? clubIds.has((i.event).org_id) : i.type === "post" ? clubIds.has(i.post.org?.id ?? i.post.org_id) : i.type === "update" ? clubIds.has(i.update.event?.org?.id) : false);
  // my orgs with nothing new: say so in one line, then carry on with the rest of campus rather than an empty page
  const mine_ = sort === "clubs" ? (items as api.FeedItem[]).filter(fromMyClubs) : [];
  // tasks: only the paid tasks people have posted, so there's one place on home to look for work
  const tasksOnly = sort === "tasks" ? (items as api.FeedItem[]).filter((i) => i.type === "task") : [];
  const rows: RowItem[] = sort === "tasks" ? (tasksOnly.length || !feed.data ? tasksOnly : [{ type: "tasksQuiet" } as RowItem]) : sort === "clubs" ? (mine_.length || !items.length ? mine_ : [{ type: "clubsQuiet" } as RowItem, ...items]) : [...items];
  if (sort === "you" && todoCard) rows.splice(Math.min(1, rows.length), 0, { type: "todo" });
  if (sort === "you" && dropCard) rows.splice(Math.min(4, rows.length), 0, { type: "drop" });
  // a good few posts later, so the two don't sit together
  if (sort === "you" && weekCard) rows.splice(Math.min(11, rows.length), 0, { type: "week" });
  // a school-wide goal is something going on, not something waiting on you, so it lives in the feed, not "today"
  if (sort === "you" && hasGoal) rows.splice(Math.min(2, rows.length), 0, { type: "goal" });
  // a club fundraiser a mod boosted: one card in the feed among everything else, from the club, not a banner over home
  if (sort === "you" && hasFund && !town) rows.splice(Math.min(5, rows.length), 0, { type: "fund" });
  if (sort === "you" && me.data && !(me.data.interests ?? []).length && !tasteDone && rows.length > 2) rows.splice(3, 0, { type: "taste" });
  // shoutouts (posted from the post menu): the newest two from the last five days, spread down the feed
  if (sort === "you") (shouts.data ?? []).filter((x) => Date.now() - new Date(x.created_at).getTime() < 5 * 864e5).slice(0, 2)
    .forEach((x, n) => rows.splice(Math.min(n ? 11 : 6, rows.length), 0, { type: "shout", s: x }));
  // nothing goes on the page until the feed itself is here: no extra cards, no "all caught up", then everything at once
  const shown: RowItem[] = feed.data ? rows : [];
  // the line at the very bottom is picked once and kept while you're on home, so pulling past the end or a refresh
  // doesn't swap it under you
  const [endQuote] = useState(() => quoteFor("caught-up"));
  // one big task card per screenful: the first task that qualifies (close and soon), then none for the next six rows
  // two sizes of photo event: the full poster for what's getting attention or matters to you (trending, friends on
  // it, yours, today or tomorrow, lots saved, an org you're in or follow); a shorter photo for the rest, and only
  // once the feed has five or more photo events (a short feed keeps every poster)
  const compactEv = new Set<string>();
  {
    const photoEv = shown.filter((r) => r.type === "event" && "event" in r && r.event.cover_path) as Extract<api.FeedItem, { type: "event" }>[];
    if (photoEv.length >= 5) {
      const s = signalsNow();
      for (const r of photoEv) {
        const e = r.event, soon = new Date(e.starts_at).getTime() - Date.now() < 36 * 3600e3;
        const matters = r.trending || r.saved.length > 0 || !!r.mine || soon || r.total >= 10 || (e.org_id && (s.orgs[e.org_id] ?? 0) >= 5);
        // decided once per event and kept (Dec 22): saving a small card made it "matter", so its picture jumped to
        // full height under your thumb and pushed the feed down, then shrank again on unsave
        if (!sizeKept.current.has(e.id)) sizeKept.current.set(e.id, !matters);
        if (sizeKept.current.get(e.id)) compactEv.add(e.id);
      }
    }
  }
  const bigTasks = new Set<string>();
  { let last = -99; shown.forEach((r, i) => { if (r.type === "task" && "task" in r && i - last >= 6 && taskBigness(r.task, me.data?.id, hereQ).big) { bigTasks.add(r.task.id); last = i; } }); }
  // a dot on the swap and photo-of-the-week buttons until you've opened each one once
  const [fresh2, setFresh2] = useState<{ swap: boolean; photo: boolean }>({ swap: false, photo: false });
  useEffect(() => { AsyncStorage.getItem("rally.seenButtons").then((v) => { const d = v ? JSON.parse(v) : {}; setFresh2({ swap: !d.swap, photo: !d.photo }); }).catch(() => setFresh2({ swap: true, photo: true })); }, []);
  const seen = (k: "swap" | "photo") => { if (!fresh2[k]) return; const next = { ...fresh2, [k]: false }; setFresh2(next); AsyncStorage.setItem("rally.seenButtons", JSON.stringify({ swap: !next.swap, photo: !next.photo })).catch(() => {}); };
  // the bell opens one panel: what needs you, what you have out, then the rest. a number only for what's waiting on
  // you (a request to answer, a task to check); plain news is just a dot
  const bell = (ink: boolean) => (
    <Pressable accessibilityLabel={bellN.need ? `You, ${bellN.need} waiting on you` : "You: notifications and what you have out"} onPress={() => router.push("/notifications")} hitSlop={10} style={{ padding: 6, marginRight: -6 }}>
      <Nudge on={!!bellN.need}><Icon name="bell" size={25} color={ink ? c.ink : fx.cream} /></Nudge>
      {bellN.need ? (
        <View style={{ position: "absolute", top: -1, right: -3, minWidth: 19, height: 19, paddingHorizontal: 5, borderRadius: 10, backgroundColor: c.alert, borderWidth: 2, borderColor: ink ? c.bg : fx.cream, alignItems: "center", justifyContent: "center" }}><T size={10.5} weight="semi" color={fx.cream} style={{ lineHeight: 12 }}>{bellN.need > 9 ? "9+" : bellN.need}</T></View>
      ) : bellN.dot ? <View style={{ position: "absolute", top: 1, right: 1, width: 10, height: 10, borderRadius: 5, backgroundColor: c.rose, borderWidth: 2, borderColor: ink ? c.bg : fx.cream }} /> : null}
    </Pressable>
  );
  // the photo: fixed behind everything, it only grows a little while you pull
  const heroArt = (
    <>
      {/* the photo grows from its top edge as far as you pull, so the sheet never slides off the bottom of it */}
      <Animated.View style={[{ transform: [{ scale: pull.y.interpolate({ inputRange: [0, 260], outputRange: [1, 1.9], extrapolate: "clamp" }) }] }, { transformOrigin: "top" } as object]}>
      <Hero height={BAN} photo={town ? (Platform.OS === "web" ? "/demo/street.jpg" : "https://rallyu.app/demo/street.jpg") : showField ? null : publicUrl("media", heroCover) ?? (sceneSwap ? publicUrl("media", sceneSwap) : null) ?? gooseScene()}
        background={!town && showField ? <DrawField marks={field.data ?? []} scene={dweek!.scene} width={winW} height={BAN + insets.top} floor={112} ceil={insets.top + 64} /> : undefined}>
      </Hero>
      </Animated.View>
      {pocket.card}
      {/* on a photo, the duck rides in along the bottom once (the drawn scenes already have their duck) */}
      {/* the duck rides on the + button now (and flies off when you post), not on the banner */}
      {!town && showField ? (
        <Pressable hitSlop={8} accessibilityLabel={`${dweek!.prompt}: see every drawing`} onPress={() => router.push(`/draw?week=${dweek!.id}` as never)} style={{ position: "absolute", right: 12, top: insets.top + 54, height: 28, paddingHorizontal: 10, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: "rgba(255,253,246,0.85)" }}>
          <Icon name="edit" size={11} color={c.ink} /><T size={11.5} weight="bold" asis lines={1}>{dweek!.prompt}</T>
        </Pressable>
      ) : null}
      {!town && !showField && !potw.data?.image_path && todays?.credit ? (
        <View accessibilityLabel={todays.credit} style={{ position: "absolute", right: 14, top: insets.top + 160, flexDirection: "row", alignItems: "center", gap: 4, opacity: 0.9 }}>
          <Icon name="polaroid" size={10} color={fx.cream} />
          <T size={11} weight="bold" color={fx.cream} asis lines={1} style={{ textShadowColor: "rgba(20,14,10,0.7)", textShadowRadius: 4, textShadowOffset: { width: 0, height: 1 } }}>{todays.credit}</T>
        </View>
      ) : null}
      {/* whose photo it is: pinned to the photo just under where the card's top edge rests, so it's tucked behind the
          card until you pull the card down */}
      {town ? <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(214,140,60,0.42)" }} /> : null}
      {!town && !showField && potw.data?.image_path ? (
        // whose photo it is: small and quiet in the corner of the picture, always in view (it's there every day, so it shouldn't shout)
        <View accessibilityLabel={`Photo by ${potw.data.org_name ?? (shortName(potw.data.author_name) || "a student")}`} style={{ position: "absolute", right: 14, top: insets.top + 160, flexDirection: "row", alignItems: "center", gap: 4, opacity: 0.9 }}>
          <Icon name="polaroid" size={10} color={fx.cream} />
          <T size={11} weight="bold" color={fx.cream} asis lines={1} style={{ textShadowColor: "rgba(20,14,10,0.7)", textShadowRadius: 4, textShadowOffset: { width: 0, height: 1 } }}>{potw.data.org_name ?? (shortName(potw.data.author_name) || "a student")}</T>
        </View>
      ) : null}
    </>
  );
  // fixed behind the page, which slides up over it. gone by the time the cards (see-through on a computer, so the
  // background's colour shows between them) reach it
  // it's cut off at the top edge of the page coming up over it, so nothing of it shows between the cards further down
  const sheetAt = BAN - 104 + insets.top, cut = scrollY.interpolate({ inputRange: [0, 40, 4000], outputRange: [0, 340, 4300], extrapolateLeft: "clamp" });
  const fixedHero = (
    <Animated.View pointerEvents="none" style={[{ position: "absolute", height: sheetAt + 328, overflow: "hidden", opacity: scrollY.interpolate({ inputRange: [0, sheetAt + 40, sheetAt + 60], outputRange: [1, 1, 0], extrapolate: "clamp" }), transform: [{ translateY: Animated.multiply(cut, -1) }] }, { top: 0, left: 0, right: 0 }]}>
      <Animated.View style={{ transform: [{ translateY: cut }] }}>{heroArt}</Animated.View>
      {/* by the time the page reaches the top the photo is paper too: its rounded corners had slivers of photo in them */}
      <Animated.View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: c.bg, opacity: scrollY.interpolate({ inputRange: [sheetAt - 44, sheetAt - 20], outputRange: [0, 1], extrapolate: "clamp" }) }} />
    </Animated.View>
  );
  // on a computer the photo is part of the page instead: it holds still while the page comes up over it, and the browser itself
  // cuts it off at the page's top edge. moved by hand it was a frame late on a quick scroll, and showed between the cards
  const heldHero = (
    <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, height: (BAN + 16) * 2, clipPath: `inset(0 0 ${BAN + 16}px 0)` } as object}>
      <View style={{ position: "sticky", top: 16, marginTop: 16, height: BAN, borderRadius: rad.lg, overflow: "hidden" } as object}>{heroArt}</View>
    </View>
  );
  // the title bar: fixed at the top, turns to frosted paper once the sheet slides under it, and tucks away with the tab bar
  // over the photo it's cream. it's gone before the page coming up gets to it, and back in ink once the page has passed: in between
  // the two used to cross over a strip of photo, as a grey smear
  const edge = BAN - 104 + insets.top, bare = scrollY.interpolate({ inputRange: [edge - 100, edge - 62], outputRange: [1, 0], extrapolate: "clamp" });
  const frost = scrollY.interpolate({ inputRange: [edge - 8, edge + 24], outputRange: [0, 1], extrapolate: "clamp" });
  // the title stays while it's still over the photo; it only tucks away with the tab bar once the feed is under it
  const hideTitle = Animated.multiply(navHide, scrollY.interpolate({ inputRange: [edge - 60, edge], outputRange: [0, 1], extrapolate: "clamp" }));
  const titleBar = (
    <Animated.View pointerEvents="box-none" style={{ position: "absolute", top: 0, left: 0, right: 0, zIndex: 6, opacity: hideTitle.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }), transform: [{ translateY: hideTitle.interpolate({ inputRange: [0, 1], outputRange: [0, -30] }) }] }}>
      {/* once the feed is under the header, a soft cream wash keeps the logo and bell readable over whatever card is passing */}
      <Animated.View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, height: Math.max(insets.top - 12, 6) + 86, opacity: frost }}>
        <LinearGradient colors={[c.bg, c.bg, "rgba(250,246,238,0)"]} locations={[0, 0.55, 1]} style={{ flex: 1 }} />
      </Animated.View>
      <View pointerEvents="box-none" style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingTop: Math.max(insets.top - 12, 6), paddingHorizontal: 16, paddingBottom: 14 }}>
        <Animated.View style={{ opacity: Animated.add(bare, frost) }}><Pressable accessibilityLabel="Back to top" onPress={() => { toTop(); pocket.tap(); }}><Logo height={42} /></Pressable></Animated.View>
        <Pressable accessibilityLabel="Back to top" onPress={toTop} style={{ flex: 1 }}>
          <Animated.View style={{ opacity: bare }}><T size={30} weight="display" color={fx.cream} style={{ textShadowColor: "rgba(60,40,30,0.3)", textShadowRadius: 6, textShadowOffset: { width: 0, height: 1 } }}>rally</T></Animated.View>
          <Animated.View style={{ position: "absolute", opacity: frost }}><T size={30} weight="display" style={{ textShadowColor: "rgba(255,253,246,0.95)", textShadowRadius: 10, textShadowOffset: { width: 0, height: 0 } }}>rally</T></Animated.View>
        </Pressable>
        {school.data && school.data.home === false ? <View style={{ marginLeft: -4 }}><AdminTag /></View> : null}
        <View>
          <Animated.View style={{ opacity: bare }}>{bell(false)}</Animated.View>
          <Animated.View pointerEvents="none" style={{ position: "absolute", opacity: frost }}>{bell(true)}</Animated.View>
        </View>
      </View>
    </Animated.View>
  );
  const header = (
    <View style={{ zIndex: 2 }}>
      {room && !town ? <HomeSides room={room} hold={BAN} events={items.flatMap((i) => (i.type === "event" ? [{ id: i.event.id, title: i.event.title, at: i.event.starts_at, cover: i.event.cover_path, where: i.event.location_name }] : []))} /> : null}
      {wide ? heldHero : null}
      {/* a window onto the photo of the week behind, with whose it is */}
      <View style={{ height: wide ? BAN + 16 : BAN - 104 + insets.top }} />
      <HeroSheet glass style={{ paddingHorizontal: 8, ...(wide ? { shadowOpacity: 0, backgroundColor: `var(--home, ${c.bg})`, backdropFilter: "none", WebkitBackdropFilter: "none", transitionProperty: "background-color", transitionDuration: "220ms" } as object : null) }}>
        {/* a plain little handle, like every sheet in the app (the frosted capsule read as too polished, the tape as
            too much: Dec 20) */}
        <View pointerEvents="none" style={{ alignItems: "center", marginTop: -4, marginBottom: 2 }}><View style={{ width: 38, height: 5, borderRadius: 3, backgroundColor: c.grey1 }} /></View>
        {me.data?.incoming ? (
          <Pressable onPress={() => router.push("/class")} style={({ pressed }) => ({ margin: 6, padding: 16, borderRadius: rad.xl, ...cardFill(c), opacity: pressed ? 0.8 : 1, gap: 6 })}>
            <T size={20} weight="display">welcome to the class of '{String(me.data.class_year ?? "").slice(2)}</T>
            <T size={14} color={c.blueInk}>meet your class and ask current students anything. the rest of campus opens when your school email works.</T>
            <T size={14} weight="black">open your class space ›</T>
          </Pressable>
        ) : null}
        <Row gap={7} style={{ paddingHorizontal: 6, height: 40 }}>
          {school.data ? <CommunityTitle icon="cap" name={school.data?.short_name ?? ""} color={(school.data)?.color} canSwitch={!!isAdmin.data} admin={!!school.data && school.data.home === false} onPress={() => setSpaceOpen(!spaceOpen)} label="Switch community"  /> : <View style={{ height: 40, flex: 1 }} />}
          <View style={{ flex: 1 }} />
          {/* swap: the app's pink running into its blue, corner to corner. photo of the week: quiet, in the same tint as
              the switch beside it, so the two don't compete */}
          {/* the header's buttons sit in one soft bar (Dec 22), not three loose circles */}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 2, paddingHorizontal: 4, height: 40, borderRadius: rad.md, backgroundColor: town ? "transparent" : c.soft }}>
          {/* heading somewhere? ask friends along. it lives here, by the swap, not as a row on the feed */}
          {town ? null : <Pressable accessibilityLabel="Make a plan" onPress={() => router.push("/compose?kind=plan" as never)} hitSlop={6} style={({ pressed }) => ({ width: 34, height: 34, borderRadius: 17, backgroundColor: pressed ? c.press : "transparent", alignItems: "center", justifyContent: "center", transform: [{ scale: pressed ? 0.985 : 1 }] })}><Icon name="rocket" size={17} color={c.ink} /></Pressable>}
          {town || !unlocks.on("drop") ? null : <View style={{ width: 1, height: 16, backgroundColor: c.line, opacity: 0.7 }} />}
          {/* photo of the week: always one tap away up here, not only from its card in the feed (Dec 22) */}
          {town || !unlocks.on("drop") ? null : <Pressable accessibilityLabel="Send in a photo of the week" onPress={() => setPhotoOpen(true)} hitSlop={6} style={({ pressed }) => ({ width: 34, height: 34, borderRadius: 17, backgroundColor: pressed ? c.press : "transparent", alignItems: "center", justifyContent: "center", transform: [{ scale: pressed ? 0.985 : 1 }] })}><Icon name="polaroid" size={17} color={c.ink} /></Pressable>}
          {/* the swap button only shows in season: six weeks before move-out and move-in until each ends */}
          {town || !swapSoon() || !unlocks.on("tasks") ? null : <View style={{ width: 1, height: 16, backgroundColor: c.line, opacity: 0.7 }} />}
          {town || !swapSoon() || !unlocks.on("tasks") ? null : ([
            { k: "swap" as const, label: "Move-out swap", icon: "box" as const, bg: "transparent", ink: HUES.pink.ink, grad: HUES.pink.grad as readonly string[] | null, ring: null as string | null, wave: false, go: () => router.push("/swap") },
          ]).map((b) => (
            <Pressable key={b.k} accessibilityLabel={b.label} onPress={() => { seen(b.k); b.go(); }} style={({ pressed }) => ({ width: 34, height: 34, borderRadius: 17, ...softGloss(c), ...(b.ring ? { borderWidth: 3, borderColor: b.ring } : null), alignItems: "center", justifyContent: "center", transform: [{ scale: pressed ? 0.985 : 1 }] })}>
              {b.wave ? (
                // a little blue wave rolling in at the bottom right: the beach, like the swap page's postcard
                <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, borderRadius: 17, overflow: "hidden" }}>
                  <Svg width={34} height={34} viewBox="0 0 34 34"><Path d="M12 34 C15 28 18 30 21 26 C24 22 27 25 30 20 C32 17 34 18 34 18 L34 34 Z" fill={c.blue} /></Svg>
                </View>
              ) : null}
              {b.grad ? <LinearGradient colors={b.grad as unknown as [string, string]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, borderRadius: 17 }} /> : null}
              {/* in its own layer, so the gradient (drawn absolutely) never covers it */}
              <View><Icon name={b.icon} size={b.ring ? 15 : 17} color={b.ink} /></View>
              {fresh2[b.k] ? <View style={{ position: "absolute", top: -2, right: -2, zIndex: 2, width: 11, height: 11, borderRadius: 6, backgroundColor: c.rose, borderWidth: 2, borderColor: c.bg }} /> : null}
            </Pressable>
          ))}
          </View>
        </Row>
        {/* for you / my orgs sits where the word "today" used to, right over the today card (Dec 22) */}
        <View style={{ flexDirection: "row", width: 164, paddingHorizontal: 6, marginTop: -2 }}>
          {/* a slider you can drag, but barely drawn: a faint pill behind the picked one (Dec 22) */}
          <PillSwitch subtle round grow size={14.5} height={29} options={[["you", "for you"], ["clubs", "my orgs"]] as const} value={sort as "you" | "clubs"} onChange={(k) => { setSort(k); toTop(); }} />
        </View>
        {/* everything waiting on you today, as one card you slide through, so the feed starts higher */}
        {/* admins only: many people are hitting errors right now */}
        {alert.data ? (
          <Pressable accessibilityRole="button" onPress={() => { const k = (alert.data as any).kind, m = /\/org\/manage\/([0-9a-f-]{36})/.exec(alert.data!.body ?? ""); router.push(((alert.data as any).link ?? (k === "owner" && m ? `/org/${m[1]}` : k === "milestone" ? "/admin?tab=milestones" : "/admin?tab=errors")) as never); }} style={{ marginHorizontal: 4, flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: rad.md, backgroundColor: c.pinkTint, borderWidth: 1, borderColor: c.roseInk }}>
            <Icon name={(alert.data as any).kind === "milestone" ? "star" : "flag"} size={16} color={c.roseInk} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <T size={14} weight="black" color={c.roseInk}>{alert.data.title}</T>
              {alert.data.body ? <T size={12.5} color={c.muted2} asis lines={1}>{alert.data.body.replace(/ · \/org\/manage\/[0-9a-f-]{36}/, " · tap to open it")}</T> : null}
            </View>
            <Pressable accessibilityLabel="Dismiss" hitSlop={10} onPress={async () => { const id = alert.data!.id; qc.setQueryData(["adminAlert"], null); try { await api.clearAdminAlert(id); } catch { /* shows again */ } }}><Icon name="close" size={13} color={c.roseInk} /></Pressable>
          </Pressable>
        ) : null}
        {/* a place just added that you'd likely care about: at most once a week, picked by the server */}
        <NewPlaceCard />
        <PlanSheet open={planning} onClose={() => setPlanning(false)} />
        <DropCardHost />
        {freeNow.sheet}
        {/* yours first (what you're hosting, what you're going to, asks and plans waiting on you), then what's coming up
            tomorrow, then the fun extras; at most five, so it doesn't crowd out the feed (Dec 12) */}
        <TodayStrip who={me.data ? { name: (me.data as { full_name?: string }).full_name ?? "you", path: (me.data as { avatar_path?: string | null }).avatar_path } : undefined} counts={town ? [] : [
          { n: (homeCards as any[]).filter((k) => String(k?.key ?? "").startsWith("plan")).length, label: "plans" },
          { n: hosting.length + checkins.filter((i) => !hosting.some((h) => h.id === i.event.id)).length, label: "events" },
          { n: (homeCards as any[]).filter((k) => String(k?.key ?? "").startsWith("ask")).length, label: "asks" },
        ]}>
          {(town ? [] : hosting).map((h) => (
          <TodayCard key={h.key} onPress={() => router.push(`/event/${h.id}`)} tint={c.soft} at={(h as any).starts_at ?? (h as any).at ?? null} cover={h.cover ? publicUrl("media", h.cover) : null}
            thumb={h.cover ? <Image source={{ uri: publicUrl("media", h.cover)! }} style={{ width: 42, height: 42 }} contentFit="cover" /> : <GradTile hue={hueFor(h.id)} size={42} radius={rad.md} icon="cal" iconSize={19} />}
            kicker="you're hosting" title={h.title} sub={h.going ? `${h.going} going so far` : "nobody's said they're going yet"} />
        ))}
          {(town ? [] : checkins).filter((i) => !hosting.some((h) => h.id === i.event.id)).map((i) => (
          <CheckInCard key={i.event.id} e={i.event} onMenu={() => setMenu({ kind: "event", id: i.event.id, title: i.event.title, link: `/event/${i.event.id}`, event: i.event, owner: ownerOf(i) })} onAnswer={async (going) => {
            // an event with sign-ups or a ticket goes through its own page, where the form or the payment is
            if (going && (i.event.signup_required || (i.event.ticket_cents ?? 0) > 0)) { router.push(`/event/${i.event.id}`); return; }
            setAnswered({ ...answered, [i.event.id]: true });
            try { await api.rsvp(i.event.id, going ? "going" : "not_going"); if (going) firstDuck("going"); else toast("got it · we'll let them know"); feed.refetch(); qc.invalidateQueries({ queryKey: ["event", i.event.id] }); } catch (e) { toast(friendlyError(e)); }
          }} />
        ))}
          {homeCards}
          {town ? null : <ComingUpCard />}
          {town ? null : freeNow.card}
          {town ? null : challengeCards}
          {(() => {
          const p = me.data as any;
          if (!p || town || p.role !== "student" || !p.class_year || p.incoming || ["away", "graduating"].includes(p.grad_status) || gradDone) return null;
          const now = new Date(), y = now.getFullYear();
          const since = now >= new Date(y, 7, 15) ? new Date(y, 7, 15) : now >= new Date(y, 0, 15) ? new Date(y, 0, 15) : new Date(y - 1, 7, 15);
          if (p.grad_checked_at && new Date(p.grad_checked_at) >= since) return null;
          // they told us this term already: they joined since it started (and picked a year then), or changed it since
          if (new Date(p.created_at) >= since || Date.now() - new Date(p.created_at).getTime() < 30 * 864e5) return null;
          const term = `${p.grad_month === 12 ? "december" : "may"} ${p.class_year}`;
          return (
            <TodayCard tint={c.soft} thumb={<Icon name="cap" size={20} color={c.ink} />} kicker="graduation check-in" title={`still finishing in ${term}?`} sub="so the right things show up for you"
              actions={[{ label: "change", onPress: () => router.push("/graduating" as never) }, { label: "yep", icon: "check", main: true, onPress: async () => { setGradDone(true); try { await api.myGraduation("confirm"); qc.invalidateQueries({ queryKey: ["me"] }); } catch { /* asks again next time */ } } }]} />
          );
        })()}
          {town ? null : rateCard}
          {!town && dealCheck.data ? <DealCheckCard deal={dealCheck.data} onDone={() => qc.setQueryData(["dealToCheck"], null)} /> : null}
        </TodayStrip>
        <View style={{ marginTop: 4, marginHorizontal: 4 }}><WelcomeCard strip /></View>
        {town ? null : <View style={{ marginVertical: 8, marginHorizontal: 6 }}><PulseCard strip school={school.data?.short_name ?? school.data?.name} /></View>}
      </HeroSheet>
    </View>
  );

  // one feed card, drawn the same way in the feed and lifted into the press-and-hold menu (Dec 12)
  const renderFeedCard = (item: any, index: number): React.ReactNode => {
            const hk = item.type + ("event" in item ? item.event.id : "task" in item ? item.task.id : "post" in item ? item.post.id : "");
            return <HideSwap hidden={!!hidden[hk]} onUndo={() => unhide(hk)}>
            {item.type === "tasksQuiet" ? (
              <View style={{ paddingVertical: 18, gap: 12, alignItems: "center" }}>
                <T size={16} weight="black" center>no open tasks right now</T>
                <T size={13} color={c.muted2} center>need a hand with something? post it and name what you'll pay</T>
                <Button small label="post a task" icon="plus" onPress={() => router.push("/compose?kind=task" as never)} />
              </View>
            ) : item.type === "clubsQuiet" ? (
              <View style={{ paddingVertical: 6, gap: 10 }}>
                <Row gap={10}>
                  <View style={{ flex: 1 }}>
                    <T size={15} weight="black">{clubIds.size ? "nothing new from your orgs" : "you're not in any orgs yet"}</T>
                    <T size={12.5} color={c.muted2}>{clubIds.size ? "here's what's on around campus meanwhile" : "join a few, or follow them, and their events land here"}</T>
                  </View>
                  {clubIds.size ? null : <Pressable accessibilityRole="button" onPress={() => router.push(`/campus?seg=orgs&t=${Date.now()}`)} style={{ height: 34, paddingHorizontal: 13, borderRadius: rad.sm, ...pol(c, c.ink), justifyContent: "center" }}><T size={13} weight="bold" color={c.bg}>find orgs</T></Pressable>}
                </Row>
                <View style={{ height: 1, backgroundColor: c.div }} />
              </View>
            ) : item.type === "shout" ? <ShoutoutCard s={(item as { s: api.Shoutout }).s} /> : item.type === "rate" ? rateCard : item.type === "todo" ? todoCard : item.type === "drop" ? dropCard : item.type === "week" ? weekCard : item.type === "goal" ? <GoalCard feed /> : item.type === "fund" ? <FundBoostCard /> :
             item.type === "taste" ? <TasteCard onDone={async (picked) => { setTasteDone(true); try { await api.updateMe({ interests: picked }); qc.invalidateQueries({ queryKey: ["me"] }); toast("got it · your feed will lean that way"); } catch (e) { toast(friendlyError(e)); } }} /> :
             item.type === "caught" ? (
               <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8, paddingHorizontal: 6 }}>
                 <View style={{ flex: 1, height: 1, backgroundColor: c.line }} />
                 <View style={{ alignItems: "center" }}><T size={13.5} weight="black">you're caught up</T><T size={12} color={c.muted2}>below is what you've already seen</T></View>
                 <View style={{ flex: 1, height: 1, backgroundColor: c.line }} />
               </View>
             ) :
             item.type === "event" ? <EventCard pod={pods.data?.[item.event.id]} compact={compactEv.has(item.event.id)} item={item} onShare={() => setSharing({ title: item.event.title, link: `/event/${item.event.id}` })} onMenu={() => setMenu({ kind: "event", id: item.event.id, title: item.event.title, link: `/event/${item.event.id}`, event: item.event, owner: ownerOf(item), mine: !!me.data && ((item.event).org_id ? officerOf.has((item.event).org_id as string) : ((item.event).created_by === me.data.id || (item.event).host_user_id === me.data.id)) })} onSave={(e, next) => save.mutate([e.id, next])} /> :
             item.type === "task" ? <View style={{ gap: 10 }}>
               {item.task.id === firstTaskId && taskCount && sort === "tasks" ? (
                 <T size={13} weight="bold" color={c.muted2} style={{ paddingHorizontal: 4 }}>{taskCount} open {taskCount === 1 ? "task" : "tasks"} · <T size={13} weight="black" color={c.money}>{dollars(taskTotal)}</T> up for grabs</T>
               ) : item.task.id === firstTaskId && taskCount ? (
                 <Pressable accessibilityLabel="See all paid tasks, one card at a time" onPress={() => router.push("/task-cards" as never)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 66, paddingVertical: 4, paddingLeft: 14, paddingRight: 10, borderRadius: rad.md, borderWidth: 1, borderColor: c.div, backgroundColor: pressed ? c.press : c.card })}>
                   <T size={26} weight="display" color={c.money}>{dollars(taskTotal)}</T>
                   <View style={{ flex: 1 }}><T size={14.5} weight="bold">in paid tasks near you</T><T size={12.5} color={c.muted2}>{taskCount} open</T></View>
                   <View style={{ width: 34, height: 34, borderRadius: 17, ...pol(c, c.soft), alignItems: "center", justifyContent: "center" }}><Icon name="chevron" size={14} color={c.ink} /></View>
                 </Pressable>
               ) : null}
               <TaskCard task={item.task} bigOK={bigTasks.has(item.task.id)} onShare={() => setSharing({ title: item.task.title, link: `/task/${item.task.id}` })} onMenu={() => setMenu({ kind: "task", id: item.task.id, title: item.task.title, link: `/task/${item.task.id}`, owner: item.task.poster_id === me.data?.id ? undefined : ownerOf(item), mine: item.task.poster_id === me.data?.id && item.task.status === "open" })} />
             </View> :
             item.type === "post" ? <PostCard post={item.post} talk={item.talk} onShare={() => setSharing({ title: item.post.title ?? "this post", link: `/post/${item.post.id}` })} onMenu={() => setMenu({ kind: "post", id: item.post.id, title: item.post.title ?? "this post", link: `/post/${item.post.id}`, owner: ownerOf(item), mine: !!me.data && item.post.author_id === me.data.id })} /> :
             item.type === "date" ? <DateCard event={item.event} date={item.date} /> :
             item.type === "listing" ? <ListingCard l={item.listing} /> :
             // an update is about an event, so holding it gives that event's menu
             <UpdateCard update={item.update} onMenu={item.update.event ? () => { const ev = item.update.event; setMenu({ kind: "event", id: item.update.event_id, title: ev.title, link: `/event/${item.update.event_id}`, event: ev, owner: ev.org_id ? { key: "org:" + ev.org_id, name: ev.org?.name ?? "this org" } : undefined }); } : undefined} />}
          </HideSwap>; };
  return (
    <TabIn style={{ backgroundColor: c.bg }} next={() => router.navigate("/social")} nextTab prev={null}>
      {wide ? <HomeTint y={scrollY} at={BAN} /> : null}
      <View style={{ flex: 1 }} {...pull.touch}>
      {wide ? null : fixedHero}
      {pull.note}
      <Animated.View style={{ flex: 1, transform: [{ translateY: pull.shift }] }}>
      <FlatList
        ref={list}
        style={pull.listStyle}
        // the feed is at most a few dozen cards: render them all ahead of time, so scrolling to the bottom never
        // shows the list's blank placeholder space for cards it hasn't drawn yet
        initialNumToRender={60} maxToRenderPerBatch={30} windowSize={61}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: false, listener: (e: any) => { pull.onScroll(e); onNavScroll(e); depth.current = e.nativeEvent.contentOffset.y; if (depth.current < 200 && fresh) setFresh(false); } })}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        contentContainerStyle={wide ? { width: "100%", maxWidth: FEED_W, alignSelf: "center" } : undefined}
        data={town ? [] : shown}
        viewabilityConfig={viewCfg} onViewableItemsChanged={onViewable}
        keyExtractor={(i) => i.type + ":" + ("date" in i ? i.date.id : "event" in i ? i.event.id : "task" in i ? i.task.id : "post" in i ? i.post.id : "update" in i ? i.update.id : "s" in i ? i.s.id : "")}
        ListFooterComponent={
          <View style={{ backgroundColor: under, paddingHorizontal: 14, paddingBottom: 130, gap: 12 }}>
            {/* after the last card (or instead of one, on a quiet day): pass along what you've heard */}
            {/* stays put while the feed refreshes (it used to vanish for a moment and come back with a new quote, Dec 11) */}
            {!town && shown.length ? (
              // the duck pokes in sideways from the card's right edge, its neck running off the side
              <View style={{ gap: 4, paddingVertical: 18, paddingLeft: 16, paddingRight: 96, borderRadius: rad.md, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, overflow: "hidden" }}>
                {(() => { const q = endQuote; return (<>
                  {/* "get this bread" comes with the duck eating its toast */}
                  <Image source={q === "get this bread." ? POSES.toast : POSES.flat} style={q === "get this bread." ? { position: "absolute", right: 4, bottom: -6, width: 96, height: 96 } : { position: "absolute", right: -1, top: "50%", marginTop: -46, width: 92, height: 92 }} contentFit="contain" />
                  {/* the line itself is the title (Dec 22): no "you're all caught up" over it, no quote marks */}
                  <T size={16} weight="bold" asis>{q}</T>
                </>); })()}
                <Pressable onPress={toTop} style={({ pressed }) => ({ alignSelf: "flex-start", marginTop: 8, height: 34, paddingHorizontal: 13, borderRadius: rad.sm, justifyContent: "center", opacity: pressed ? 0.8 : 1, ...polished(c) })}><T size={13} weight="bold">back to the top</T></Pressable>
              </View>
            ) : null}
          </View>
        }
        ListHeaderComponent={header}
        // the empty page is solid all the way down: the banner photo behind the list must not show through
        ListEmptyComponent={<View style={{ backgroundColor: c.bg, minHeight: town || feed.isLoading ? 900 : 0 }}>{town ? <TownFeed /> : feed.isLoading ? <View style={{ backgroundColor: c.bg }}><Loading kind="posts" /></View> : sort === "clubs" ? (clubIds.size ? <Empty duck="flat" says={LINES.emptyFeed} title="nothing new from your orgs" sub="when one you're in or get updates from posts an event or an update, it shows here" /> : <Empty title="you're not in any orgs yet" sub="join a few, or get updates from them, and what they put on shows up here" action="find orgs" icon="search" onAction={() => router.push(`/campus?seg=orgs&t=${Date.now()}` as never)} />) : <Empty duck="flat" says={LINES.emptyFeed} title="it's quiet so far" sub="post an event or a task to get things going" action="post something" icon="plus" onAction={() => router.push("/compose" as never)} />}</View>}
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={() => { setPulling(true); Promise.all([feed.refetch(), pins.refetch(), week.refetch()]).finally(() => setPulling(false)); }} tintColor={c.rose} />}
        renderItem={({ item, index }) => (
          // each row sits above the one after it, so a card's soft shadow isn't cut off square by the next row's
          // cream background (that cut showed as square corners under every card, Dec 11)
          FULL_WIDTH_FEED
            // the edge-to-edge trial (src/lib/look.ts): no side gap, square corners, a thin line between posts
            ? <EdgeRow index={index} bg={under} line={c.div}><Appear delay={Math.min(index, 5) * 70}>{renderFeedCard(item, index)}</Appear></EdgeRow>
            : <View style={{ backgroundColor: under, paddingHorizontal: 14, paddingBottom: 10, position: "relative", zIndex: 1000 - index }}><Appear delay={Math.min(index, 5) * 70}>{renderFeedCard(item, index)}</Appear></View>
        )}
      />
      </Animated.View>
      {wide ? null : titleBar}
      {/* a computer: the bell is on the strip with the pages */}
      {wide && school.data && school.data.home === false ? <View style={{ position: "absolute", top: 18, right: 22, zIndex: 6 }}><AdminTag /></View> : null}
      <PhotoWeekSheet open={photoOpen} onClose={() => setPhotoOpen(false)} theme={drop.data?.theme ?? (drop.data)?.potw?.status?.theme} onSent={() => { drop.refetch(); qc.invalidateQueries({ queryKey: ["potwStatus"] }); }} />
      {fresh ? (
        <Pop style={{ position: "absolute", top: insets.top + 50, left: 0, right: 0, alignItems: "center", zIndex: 7 }}>
          {/* quiet: a small cream chip just under the title bar, not a dark button over the feed */}
          <Pressable accessibilityLabel="Show new posts" hitSlop={8} onPress={() => { setFresh(false); toTop(); }} style={({ pressed }) => ({ height: 28, paddingHorizontal: 12, borderRadius: rad.sm, backgroundColor: "rgba(255,251,242,0.94)", borderWidth: 1, borderColor: c.div, flexDirection: "row", alignItems: "center", gap: 6, transform: [{ scale: pressed ? 0.985 : 1 }], shadowColor: fx.shadow, shadowOpacity: 0.1, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } })}>
            <View style={{ transform: [{ rotate: "-90deg" }] }}><Icon name="chevron" size={10} color={c.muted2} stroke={2.6} /></View>
            <T size={12} weight="bold" color={c.muted2}>new posts</T>
          </Pressable>
        </Pop>
      ) : null}
      </View>
      {/* switch schools (or over to the town community), dropping from the school name like the prototype */}
      <SpaceMenu open={spaceOpen} onClose={() => setSpaceOpen(false)} />
      {/* hold a card for the same menu the prototype opens */}
      <Sheet open={rateMenu && !!toRate.data} onClose={() => setRateMenu(false)} title={toRate.data?.title}>
        <ActionList items={[
          { label: "open the event", icon: "open", onPress: () => { setRateMenu(false); router.push(`/event/${toRate.data!.id}`); } },
          { label: "add photos to the recap", icon: "camera", onPress: () => { setRateMenu(false); router.push(`/recap/${toRate.data!.id}`); } },
          ...(toRate.data?.org ? [{ label: `see ${toRate.data.org.name}`, icon: "people" as const, onPress: () => { const o = toRate.data!.org!; setRateMenu(false); peekOrg({ id: o.id, name: o.name, logo_path: o.logo_path, color: o.color }); } }] : []),
          { label: "don't ask again", icon: "close", onPress: () => { setRateMenu(false); rate(0); } },
        ]} />
      </Sheet>
      {/* press and hold (or the dots): the post lifts out and its actions sit under it, like on an iPhone (Dec 12) */}
      <LiftMenu open={!!menu} onClose={() => setMenu(null)}
        preview={menu ? (() => { const it = (feed.data ?? []).find((x: any) => (x.event?.id ?? x.post?.id ?? x.task?.id ?? x.listing?.id) === menu.id); return it ? renderFeedCard(it, 0) : null; })() : null}
        onOpen={() => { if (menu) router.push(menu.link as never); }}
        items={menu ? [

          // no "open" row: tapping the lifted card opens it (Dec 22) 
          ...(menu.mine ? [{ label: "edit", icon: "edit" as const, onPress: () => { const m = menu; setMenu(null); router.push({ pathname: "/edit", params: { kind: m.kind, id: m.id } } as never); } }] : []),
          { label: "send to friends", icon: "send", onPress: () => { const m = menu; setMenu(null); setSharing({ title: m.title, link: m.link }); } },
          ...(menu.event ? [{ label: "add to calendar", icon: "cal" as const, onPress: () => { const m = menu; setMenu(null); setCal(m.event!); } }] : []),
          { label: "not interested", icon: "eyeOff", onPress: () => { hide(menu.kind + menu.id); setMenu(null); } },
                ] : []}
        more={menu ? [

          // the heavier things, kept off the first menu
          { label: canMod ? "remove · mods only" : "report", icon: canMod ? "trash" : "flag", danger: true, onPress: () => { const m = menu; setMenu(null); setRep({ type: m.kind, id: m.id }); } },
          ...(menu.owner?.userId ? [{ label: `block ${menu.owner.name}`, icon: "close" as const, danger: true, onPress: async () => { const o = menu.owner!; setMenu(null); try { await api.blockUser(o.userId!); feed.refetch(); toast("blocked · they can't see you or message you"); } catch (e) { toast(friendlyError(e)); } } }] : []),
        ] : []} />
      <ShareSheet item={sharing} onClose={() => setSharing(null)} />
      <OrgPeekHost />
      <CalendarSheet event={cal} onClose={() => setCal(null)} />
      <ReportSheet target={rep} onClose={() => setRep(null)} />
      {noteSheet}
    </TabIn>
  );
}

export { when };
