import { useAsking } from "@/components/FriendsHome";
import { openFriends } from "@/lib/friendsPop";
import { MaybeShade, Shade, shaded } from "@/lib/shade";
import { createPortal } from "react-dom";
import { useWide } from "@/lib/wide";
import { ChatBeside, SIDE_FROM } from "@/components/ChatBeside";
import { useUnlocks } from "@/hooks/unlocks";
import { ChanIcon } from "@/components/ChanIcon";
import { YourTasks, useTasksNeedYou } from "@/components/YourTasks";
import { interestIcon } from "@/lib/interestIcons";
import { useClosedTasks } from "@/lib/taskClosed";
import { gooseKind } from "@/components/GooseNote";
import { keyboardNow } from "@/lib/keyboardNow";
import { tight, chanName } from "@/lib/format";
import { patchCache } from "@/lib/queryClient";
import { found } from "@/lib/fold";
import { polished, pol, polishedInk, picked as pk, fadeEdge } from "@/lib/frost";
import { MaybeKnow } from "@/components/MaybeKnow";
import { Tag } from "@/components/Tag";
import { NewChat } from "@/components/NewChat";
import { duckSticker } from "@/lib/duck";
import ChatPage from "../chat/[id]";
import BoardPage from "../board/[id]";
import { onOpenSpace } from "@/lib/openSpace";
import { PeekCtx } from "@/lib/peek";
import { taskPay } from "@/lib/taskFlow";
import { useSwiping } from "@/components/gestures";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router, useFocusEffect, useLocalSearchParams, usePathname } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Animated, Easing, Platform, Pressable, ScrollView, Share, TextInput, View, useWindowDimensions, type GestureResponderEvent } from "react-native";
import { Icon, type IconName } from "@/components/Icon";
import { StepBar } from "@/components/StepBar";
import { OrgPane } from "@/components/OrgPane";
import { SpacePane, isSpaceKey } from "@/components/SpacePane";
import { SearchPanel, type SearchSection } from "@/components/SearchPanel";
import { RAIL_ZOOM, RailItem, RailOrgs, useOrgOrder, SlimRail } from "@/components/Rail";
import { ChannelSheet, type ChannelLite } from "@/components/ChannelSheet";
import { CategorySheet } from "@/components/CategorySheet";
import { HoldSheet } from "@/components/HoldSheet";
import { useBoardNew } from "@/lib/boardSeen";
import { SpacesSheet } from "@/components/SpacesSheet";
import { Avatar, BOUNCE, Button, Empty, GroupAvatar, Loading, Row, Sheet, SpaceAvatar, T, TabIn, useToast, Logo } from "@/components/ui";
import { useNicknames, useNotifications, useActiveTasks, useFeed, useFriendLocations, usePins, useChatFolders, useClassSpace, useFriends, useMe, useMyOrgs, useOrgLive, useThreads, useCampus, useSchool } from "@/hooks/data";
import * as api from "@/lib/api";
import { useAsksWaiting } from "@/components/Asks";
import { useGamesMyTurn } from "@/components/Games";
import { ago, firstName } from "@/lib/format";
import { friendlyError } from "@/lib/supabase";
import { placed } from "@/lib/places";
import { useLive, whereText } from "@/lib/live";
import { doerView, posterView, segments } from "@/lib/taskFlow";
import { navGone, onNavScroll, onTabReset } from "@/lib/nav";
import { MapPane } from "../map";
import { MAP_ON_CAMPUS } from "@/lib/flags";
import { useDrop, swallowRelease } from "@/components/gestures";
import { LiftMenu } from "@/components/LiftMenu";
import { Flip } from "@/components/Motion";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { fonts, useColors, rad, fx } from "@/lib/theme";

// a channel nobody has written in for a month (never the main chat): marked "quiet" so dead ones are easy to spot and tidy
const quietChan = (t: api.ThreadRow) => !!t.org_id && !!t.name && t.name !== "general" && !t.unread && Date.now() - new Date(t.last_message_at).getTime() > 30 * 864e5;


/** An org's column: the banner stays put and the list under it scrolls (and bounces at its ends like any list).
 *  For an hour on Dec 21 the whole column also scrolled once the list ran out; Ethan only wanted the stretch-and-
 *  bounce, not real scrolling of the banner, so that was taken back out. Off, it is just its children. */
function TwoStage({ on, head, children }: { on: boolean; head: React.ReactNode; children: React.ReactNode }) {
  return on ? <>{head}{children}</> : <>{children}</>;
}

/** the small map beside your friends has none of its buttons */
const BARE_MAP = new Animated.Value(0);
export default function Social() {
  const base = useColors(), c = useWide() ? shaded(base, "panel") : base;   // the list is a step deeper than the chat beside it
  const toast = useToast();
  const me = useMe();
  const threads = useThreads();
  // chats with an ask waiting on me get a small "ask" mark in the list
  const askIn = new Set((useAsksWaiting().data ?? []).map((a) => a.thread_id));
  const turnIn = new Set(useGamesMyTurn().data ?? []);
  const turnMark = <View style={{ height: 18, paddingHorizontal: 6, borderRadius: 5, backgroundColor: c.blueInk, justifyContent: "center" }}><T size={10.5} weight="black" color={c.bg}>your turn</T></View>;
  const askMark = <View style={{ height: 18, paddingHorizontal: 6, borderRadius: 5, backgroundColor: c.alert, justifyContent: "center" }}><T size={10.5} weight="black" color={c.bg}>ask</T></View>;
  const insets = useSafeAreaInsets();
  const swiping = useSwiping();   // a row under the finger stops looking pressed once the page starts sliding
  const { height: winH } = useWindowDimensions();
  // pulled down, the card leaves the screen and the map behind it takes over; the tab bar slides away with it
  const [mapOpen, setMapOpen] = useState(false);
  const [pulled, setPulled] = useState(false);   // the card has started coming down: the map's time labels come back
  const FULL = (winH || 800) - (Math.max(insets.top - 12, 6) + 122) + 40;
  const gone = (to: number) => Animated.timing(navGone, { toValue: to, duration: 320, useNativeDriver: false }).start();
  // the card comes down from its top stretch (the search line, the handle, the banner or "messages"); a pull that
  // starts on the chats below is only the list reaching its top
  const drop = useDrop(FULL, () => { setMapOpen(true); gone(1); }, () => { setMapOpen(false); gone(0); }, 190);
  useEffect(() => { const id = drop.y.addListener(({ value }) => setPulled((p) => (value > 16) === p ? p : value > 16)); return () => drop.y.removeListener(id); }, [drop.y]);
  useEffect(() => () => navGone.setValue(0), []);
  const dropRef = useRef(drop); dropRef.current = drop;
  useFocusEffect(useCallback(() => () => { if (dropRef.current.down) dropRef.current.raise(); navGone.setValue(0); }, []));

  // tapping social again: back to messages at the top, search cleared, menus shut
  const chatList = useRef<any>(null);
  const scrolledRef = useRef(false);
  useFocusEffect(useCallback(() => {
    // tapping social again: scrolled down, back to the top first; already at the top, back to messages
    onTabReset(() => {
      setQ(""); setOpenFolder(null); setMenuFor(null); setPicker(false); setReqOpen(false); setOutOpen(false); setRunOpen(false);
      if (dropRef.current.down) { dropRef.current.raise(); return; }
      if (scrolledRef.current) { chatList.current?.scrollToOffset({ offset: 0, animated: true }); return; }
      setSpace(null);
    });
    return () => onTabReset(null);
  }, []));
  const tasks = useActiveTasks();
  const friends = useFriends();
  const [q, setQ] = useState("");
  const qcSocial = useQueryClient();
  const [picker, setPicker] = useState(false);
  // the incoming class: current students can help as guides
  const inc = useQuery({ queryKey: ["incomingSpace"], queryFn: api.incomingSpace });
  const [guideOpen, setGuideOpen] = useState(false);
  const [guideHidden, setGuideHidden] = useState(true);
  useEffect(() => { AsyncStorage.getItem("rally.guide.hide").then((v) => setGuideHidden(v === "1")).catch(() => setGuideHidden(false)); }, []);
  const incYY = inc.data ? "'" + String(inc.data.year).slice(2) : "";
  const [proj, setProj] = useState<{ name: string; people: string[]; orgs: string[] } | null>(null);
  const [space, setSpace] = useState<string | null>(null);
  // a link straight into your class space (the class chip on a profile): /social?space=class
  const jump = useLocalSearchParams<{ space?: string }>().space;
  useEffect(() => { if (jump === "class") { setSpace("@class"); router.setParams({ space: undefined } as never); } }, [jump]);
  // joining an org lands you in it here
  useEffect(() => { onOpenSpace((id) => { setSpace(id); setQ(""); }); return () => onOpenSpace(null); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  // the chat you opened last stays highlighted in the list, the way Discord marks the channel you're in
  // where you last were in each space (messages, or an org's channel or board): it's highlighted, and swiping in
  // goes back there. an org you haven't been into yet points at its first channel, like Discord
  const [lastIn, setLastIn] = useState<Record<string, string>>({});
  useEffect(() => { AsyncStorage.getItem("rally.lastIn").then((v) => v && setLastIn(JSON.parse(v))).catch(() => {}); }, []);
  const remember = (key: string, dest: string) => setLastIn((m) => { const n = { ...m, [key]: dest }; AsyncStorage.setItem("rally.lastIn", JSON.stringify(n)).catch(() => {}); return n; });
  // on a computer a chat opens beside the list, the way Discord does it (Jan 1); on a phone it's its own page
  const wide = useWide();
  const [beside, setBeside] = useState<{ space: string; id: string } | null>(null);
  const openChat = (id: string) => { remember(space ?? "dm", id); if (wide) setBeside({ space: space ?? "dm", id }); else router.push(`/chat/${id}`); };
  const asking = useAsking();
  const openPane2 = (what: "friends") => { remember("dm", what); setBeside({ space: "dm", id: what }); };
  const openBoard = (orgId: string) => { remember(orgId, "board"); if (wide) setBeside({ space: orgId, id: "board" }); else router.push(`/board/${orgId}` as never); };
  const openPane = (o: string, what: "photos" | "events") => { if (wide) { remember(o, what); setBeside({ space: o, id: what }); } else router.push(`/org/photos/${o}` as never); };
  // 0 on messages (the full strip of map shows above the card), 1 inside an org (the card rides up over most of it)
  const TUCK = 60;
  const tuck = useRef(new Animated.Value(0)).current;
  // inside an org the card rises straight away (a smooth glide, the only thing that animates on a switch) to give the channels the room (the org has its own search, so the top
  // search line folds away); back on messages it settles down again
  // switching between messages and an org (or one org to another): the list fades up from very slightly see-through.
  // no movement; barely there, so the change doesn't snap (Dec 11)
  const switchIn = useRef(new Animated.Value(0)).current;
  const lastSpace = useRef(space);
  useEffect(() => {
    if (lastSpace.current === space) return; lastSpace.current = space;
    switchIn.setValue(1);
    Animated.timing(switchIn, { toValue: 0, duration: 160, easing: Easing.out(Easing.quad), useNativeDriver: false }).start();
  }, [space, switchIn]);
  const [tucked, setTucked] = useState(false);
  useEffect(() => { setTucked(!!space); }, [space]);
  useEffect(() => { const up = !!(tucked && space);
    // into an org: a smooth glide up. back to messages: a touch quicker, moving straight away and settling softly
    Animated.timing(tuck, { toValue: up ? 1 : 0, duration: up ? 300 : 230, easing: up ? Easing.inOut(Easing.cubic) : Easing.out(Easing.cubic), useNativeDriver: false }).start(); }, [tucked, space, tuck]);
  const [reqOpen, setReqOpen] = useState(false);
  const [outOpen, setOutOpen] = useState(false);
  const [under, setUnder] = useState(false);   // chats have scrolled under the pinned title
  const [runOpen, setRunOpen] = useState(false);
  const [railAdd, setRailAdd] = useState(false);
  const myApps = useQuery({ queryKey: ["myApplications"], queryFn: () => api.myApplications(), staleTime: 60000 });
  const [spacesOpen, setSpacesOpen] = useState(false);
  const [waved, setWaved] = useState<Record<string, boolean>>({});
  const folders = useChatFolders();
  const [openFolder, setOpenFolder] = useState<string | null>(null);
  // another community: nothing stays open from the one you left
  const schoolNow = useSchool().data?.id ?? null, schoolWas = useRef(schoolNow);
  useEffect(() => { if (!schoolNow || schoolWas.current === schoolNow) return; const first = !schoolWas.current; schoolWas.current = schoolNow; if (first) return; setSpace(null); setBeside(null); setOpenFolder(null); setQ(""); }, [schoolNow]);   // eslint-disable-line react-hooks/exhaustive-deps
  const [menuFor, setMenuFor] = useState<api.ThreadRow | null>(null);
  const [folderFor, setFolderFor] = useState<api.ThreadRow | null>(null);
  const [menuMuted, setMenuMuted] = useState(false);
  useEffect(() => { setMenuMuted(false); if (menuFor) api.chatMuted(menuFor.id).then(setMenuMuted).catch(() => {}); }, [menuFor]);
  const [newFolder, setNewFolder] = useState("");   // null = messages, otherwise an org's channels
  const orgs = useMyOrgs();
  // your orgs in the order you've dragged them into, and the strip holds still while one is being moved
  const orgLive = useOrgLive();
  const [orgList, setOrgOrder] = useOrgOrder(((orgs.data ?? []) as any[]).filter((m) => m?.org));
  const [railLock, setRailLock] = useState(false);
  const [chanFor, setChanFor] = useState<ChannelLite | null>(null);
  const run = ((orgs.data ?? []) as any[]).filter((m) => !!m.title || (m.role && m.role !== "member"));
  const needYou = useTasksNeedYou(run.length > 0);
  const cls = useClassSpace();
  const locs = useFriendLocations();
  const out = useLive(locs.data as any[] | undefined) as any[];
  // what else is on the map behind the chats: today's events, open paid tasks and live pins
  const pins = usePins();
  const feedQ = useFeed();
  const campus = useCampus();
  const feedItems = (feedQ.data ?? []) as any[];
  const mapEvents = feedItems.filter((i) => i.type === "event" && new Date(i.event.starts_at).getTime() > Date.now() - 2 * 3600e3 && new Date(i.event.starts_at).getTime() < Date.now() + 36 * 3600e3).map((i) => placed(i.event, i.event.location_name)).filter((e) => e.lat && e.lng).slice(0, 8);
  const mapTasks = feedItems.filter((i) => i.type === "task").map((i) => placed(i.task, i.task.location_name, i.task.from_name)).filter((t) => t.lat && t.lng).slice(0, 8);
  const bandMid = Math.round((Math.max(insets.top - 12, 6) + 122) / 2) + 14;
  const fit = (() => {
    const pts = [...out.slice(0, 8), ...mapEvents, ...mapTasks, ...((pins.data ?? []) as any[]).slice(0, 10)].filter((p) => p.lat && p.lng).map((p) => [p.lat as number, p.lng as number]);
    if (!pts.length) return { key: "none:" + campus.lat, region: { latitude: campus.lat, longitude: campus.lng, latitudeDelta: campus.span, longitudeDelta: campus.span } };
    const la = pts.map((p) => p[0]), lo = pts.map((p) => p[1]);
    const latSpan = Math.max(...la) - Math.min(...la), lngSpan = Math.max(...lo) - Math.min(...lo);
    // the strip is wide and short, so the height of the spread decides the zoom far more than its width
    const d = Math.max(lngSpan * 1.9, latSpan * 4.6, 0.005);
    const region = { latitude: (Math.max(...la) + Math.min(...la)) / 2, longitude: (Math.max(...lo) + Math.min(...lo)) / 2, latitudeDelta: d, longitudeDelta: d };
    return { key: `${region.latitude.toFixed(4)},${region.longitude.toFixed(4)},${d.toFixed(4)}`, region };
  })();

  const myId = me.data?.id;
  const nicks = useNicknames();
  // the chats you are most likely to open have their messages fetched ahead of time, so a chat opens with its
  // messages already there instead of drawing empty and then filling in (the "flash", Dec 22)
  const warmed = useRef<Set<string>>(new Set()), warmQc = useQueryClient();
  useEffect(() => {
    const top = (threads.data ?? []).filter((t) => t.kind !== "task").slice(0, 8);
    // the class board too: it opens with its notes already there
    if (!warmed.current.has("@board")) { warmed.current.add("@board"); void warmQc.prefetchQuery({ queryKey: ["spacePosts"], queryFn: api.spacePosts, staleTime: 30_000 }); void warmQc.prefetchQuery({ queryKey: ["classmates"], queryFn: api.classmates, staleTime: 60_000 }); }
    for (const t of top) { if (warmed.current.has(t.id)) continue; warmed.current.add(t.id); void warmQc.prefetchQuery({ queryKey: ["messages", t.id], queryFn: () => api.messages(t.id), staleTime: 30_000 }); }
  }, [threads.data]);   // eslint-disable-line react-hooks/exhaustive-deps
  // a confirmed task keeps its chat here until you press "done" on it (Dec 22); it used to vanish the moment it was confirmed
  const justDone = useQuery({ queryKey: ["justDoneTasks"], queryFn: api.myJustDoneTasks, refetchInterval: 60_000, enabled: !!myId });
  const closedTasks = useClosedTasks();
  const live = [...(tasks.data ?? []).filter((t) => t.status !== "open"), ...(justDone.data ?? []).filter((t) => !closedTasks.includes(t.id))];
  // a chat that began as a question about a task steps out of the inbox once it has gone quiet and is no longer
  // needed: a day after the task went to someone else (or closed), or a week with no reply while it's still open.
  // friends' chats never hide, and a new message brings it straight back.
  const quietAsk = (t: api.ThreadRow) => {
    if (t.kind !== "dm" || !t.about || !friends.data) return false;
    const other = t.members.find((m) => m.user.id !== myId)?.user.id;
    if (!other || friends.data.some((f) => f.id === other)) return false;
    const idle = Date.now() - new Date(t.last_message_at).getTime(), asker = t.about.poster_id === myId ? other : myId;
    if (t.about.status === "open") return idle > 7 * 86400e3;
    return t.about.claimer_id !== asker && idle > 86400e3;
  };
  const peopleOn = useUnlocks().on("people");   // interest chats and class boards come with "your people"
  const all = (threads.data ?? []).filter((t) => t.kind !== "task" && !quietAsk(t)).filter((t) => peopleOn || t.category !== "interest");
  const hasHome = all.some((t) => t.home_id);
  const clsId = cls.data ?? null;
  const unreadIn = (orgId: string | null) => all.filter((t) => t.unread && !!t.last && t.id !== clsId && !isRequest(t) && (orgId ? t.org_id === orgId : !t.org_id && !t.home_id)).length;
  // orgs: a number only for @mentions of you; otherwise just the little bar for something new since you last
  // looked, and opening the org counts as looking (the channels inside still show which ones are new)
  const notes = useNotifications();
  const mentionThreads = ((notes.data ?? []) as any[]).filter((n) => n.kind === "mention" && !n.read_at).map((n) => String(n.link ?? "").replace("/chat/", ""));
  const mentionsIn = (orgId: string) => all.filter((t) => t.org_id === orgId && mentionThreads.includes(t.id)).length;
  const [seenOrg, setSeenOrg] = useState<Record<string, string>>({});
  const [seenLoaded, setSeenLoaded] = useState(false);
  useEffect(() => { AsyncStorage.getItem("rally.orgSeen").then((v) => { if (v) setSeenOrg(JSON.parse(v)); setSeenLoaded(true); }).catch(() => setSeenLoaded(true)); }, []);
  const lookAt = (orgId: string) => setSeenOrg((m) => { const n = { ...m, [orgId]: new Date().toISOString() }; AsyncStorage.setItem("rally.orgSeen", JSON.stringify(n)).catch(() => {}); return n; });
  useEffect(() => { if (space) lookAt(space); }, [space, all.length]);   // eslint-disable-line react-hooks/exhaustive-deps
  const boardNewIn = useBoardNew();
  // orgs you haven't opened in two weeks (and that have nothing for you) tuck under "N more" at the bottom of the
  // strip. if that's every org, nothing tucks: the strip just shows them all
  const [moreOpen, setMoreOpen] = useState(false);
  const STALE = 14 * 864e5;
  // tucked even if the org is busy posting: losing interest is exactly when the list gets long. only a mention of
  // you brings one back out on its own
  const isStale = (id: string) => !!seenOrg[id] && Date.now() - new Date(seenOrg[id]).getTime() > STALE && !mentionsIn(id) && space !== id;
  // an org you've joined but never opened starts its clock now, so it can tuck in two weeks too
  useEffect(() => {
    const ids = ((orgs.data ?? []) as any[]).map((m) => m.org?.id).filter((x) => x && !seenOrg[x]);
    if (seenLoaded && ids.length) setSeenOrg((m) => { const n = { ...m }; for (const x of ids) if (!n[x]) n[x] = new Date().toISOString(); AsyncStorage.setItem("rally.orgSeen", JSON.stringify(n)).catch(() => {}); return n; });
  }, [orgs.data, seenLoaded]);   // eslint-disable-line react-hooks/exhaustive-deps
  // the red dot on an org is for new board posts; chatter alone shows nothing (the channels inside go bold)
  const newIn = (orgId: string) => boardNewIn(orgId) > 0;
  // a first message from someone you don't know (the server decides who that is) waits here until you answer it
  const isRequest = (t: api.ThreadRow) => t.kind === "dm" && !!t.request;
  const requests = all.filter(isRequest);
  const waiting = all.filter((t) => t.kind === "dm" && t.pending && !!t.last);   // ones i sent that they haven't accepted
  const folderOf = (t: api.ThreadRow) => (folders.data ?? {})[t.id] ?? null;
  // only folders that hold a chat you can see here: the others belong to another community
  const folderNames = [...new Set((threads.data ?? []).map((t) => (folders.data ?? {})[t.id]))].filter((f): f is string => typeof f === "string" && !!f.trim()).sort();   // a chat with no folder isn't a folder
  // like iMessage, a conversation shows up once something has been said in it (channels always do)
  // interest groups are ordinary chats in your list now, with a small star by the name (Dec 21: they only lived
  // behind the rail's star, and once the chips went there was no obvious way to them). the star on the rail still
  // gathers them
  const rows = all.filter((t) => t.id !== clsId && !t.photos && !t.home_id && !isRequest(t) && (!!t.last || !!t.org_id || !!t.project || t.category === "interest")).filter((t) => (space || q.trim() || !openFolder ? true : openFolder === "@unread" ? !!t.unread : openFolder === "@groups" ? t.kind === "group" : folderOf(t) === openFolder)).filter((t) => (space ? t.org_id === space : !t.org_id)).filter((t) => {
    if (!q.trim()) return true;
    const label = t.name ?? t.members.map((m) => m.user.full_name).join(" ");
    return found(label, q);
  }).sort((a, b) => (space && !isSpaceKey(space) ? (a.position ?? 0) - (b.position ?? 0) || Number(b.name === "general") - Number(a.name === "general") || (a.name ?? "").localeCompare(b.name ?? "") : 0));
  // a space you haven't been into yet points at its main channel, the way an org points at its first
  // what a space opens on, once it has said (its channels aren't always among your chats: a hall's, an area's)
  const [firstIn, setFirstIn] = useState<Record<string, string>>({});
  const spaceDefault = (k: string | null) => k === "@class" ? clsId
    : k === "@inc" ? inc.data?.channels?.[0]?.id ?? null
    : k === "@home" ? (all.filter((t) => t.home_id).sort((a, b) => Number(b.name === "general") - Number(a.name === "general"))[0]?.id ?? null)
    : k === "@int" ? (all.filter((t) => t.category === "interest").sort((a, b) => +new Date(b.last_message_at) - +new Date(a.last_message_at))[0]?.id ?? null) : null;
  const here = () => { const k = space ?? "dm"; const d = lastIn[k]; if (isSpaceKey(space)) return d ?? spaceDefault(space) ?? firstIn[space] ?? null; if (d === "friends" && !space && wide) return d; if (d === "board" || ((d === "photos" || d === "events") && wide) || (d && !!space && all.some((t) => t.id === d && t.project)) || (d && rows.some((r) => r.id === d))) return d; return rows[0]?.id ?? (space ? "board" : null); };   // an org with no chats yet opens on its board
  const lastOpen = space || wide ? here() : lastIn.dm && rows.some((r) => r.id === lastIn.dm) ? lastIn.dm : null;
  const peekId = (() => { const d = here(); return d && d !== "friends" && d !== "board" && d !== "photos" && d !== "events" ? d : null; })();
  const peekMsgs = useQuery({ queryKey: ["messages", peekId], queryFn: () => api.messages(peekId!), enabled: !!peekId, staleTime: 30_000 });

  const titleOf = (t: api.ThreadRow) => {
    if (t.name) return t.name;
    const others = t.members.filter((m) => m.user.id !== myId).map((m) => nicks.data?.[m.user.id] ?? m.user.full_name);   // your nickname for them, if you gave one
    return others.join(", ") || "you";
  };
  const avatarOf = (t: api.ThreadRow) => t.members.find((m) => m.user.id !== myId)?.user;
  const preview = (t: api.ThreadRow) => {
    const m = t.last;
    if (!m) return "say hi";
    if (m.kind === "system") return m.body ?? "";
    // the wording depends on who is reading: what you did reads "you waved", "you sent a photo"; what they did reads
    // "waved at you", "sent a photo" (Dec 22)
    const mine = !!myId && m.sender_id === myId;
    const you = (x: string) => (mine ? `you ${x}` : x);
    const g = gooseKind(m.body);
    if (g === "wave") return mine ? "you waved" : "waved at you";
    const tm = m.body?.match(/^\[\[timer:(stop|[^|\]]+)(?:\|(\d+))?\]\]$/);
    if (tm) return you(tm[1] === "stop" ? "stopped the timer" : `started a ${tm[2] ?? 25} min timer`);
    // just the message, like a text thread: no name in front, yours or anyone's
    if (m.deleted_at && (m.meta)?.unsent) return you("unsent a message");
    // a sticker reads as the words on it
    const st = m.body?.match(/^\[\[(?:duck:)?([^\]]{1,24})\]\]$/)?.[1];
    if (st) return duckSticker(m.body)?.[1] ?? st;
    // something from rally sent into the chat reads as what it is, not as its title or a web address
    if (m.kind === "share" || (m.meta)?.event_id) return you("sent an event");
    const shared = m.body?.match(/https:\/\/[^\s/]+\/(?:[a-z0-9-]+\/[a-z0-9-]+\/)?(e|event|task|post)\/[0-9a-z-]+/i)?.[1]?.toLowerCase();
    if (shared) { const note = m.body!.replace(/https:\/\/\S+/, "").trim(); return note && !note.startsWith("\u200b") ? note : you(shared === "task" ? "sent a task" : shared === "post" ? "sent a post" : "sent an event"); }
    return m.kind === "photo" ? you("sent a photo") : m.body ?? "";
  };

  const startWith = async (id: string) => {
    setPicker(false);
    try { const t = await api.startDm(id); openChat(t); } catch (e) { toast(friendlyError(e)); }
  };

  const spaceOrg = (orgs.data ?? []).map((m: any) => m.org).find((o: any) => o.id === space);
  // you left the org you were looking at (here or from its page): back to messages, not a pane for a club you're not in
  // an org that's missing from the list may simply be newer than the list (you just made or joined it): look once
  // more before deciding you're not in it
  const lookedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!space || isSpaceKey(space) || !orgs.data || orgs.isFetching || spaceOrg) return;
    if (lookedFor.current !== space) { lookedFor.current = space; orgs.refetch(); return; }
    setSpace(null);
  }, [space, orgs.data, orgs.isFetching, spaceOrg]);   // eslint-disable-line react-hooks/exhaustive-deps
  // an org's channels under their categories, like Discord: channels with no category first (under "channels"),
  // then each category's header and, unless you've folded it away, its channels
  type CatRow = { cat: string; n: number; unread: boolean };
  type HeadRow = { head: string; n: number };
  const [shut, setShut] = useState<Record<string, string[]>>({});
  const [chShut, setChShut] = useState(false);   // the org's "channels" folded away
  useEffect(() => { AsyncStorage.getItem("rally.catShut").then((v) => v && setShut(JSON.parse(v))).catch(() => {}); }, []);
  const toggleCat = (org: string, k: string) => setShut((m) => { const cur = m[org] ?? []; const n = { ...m, [org]: cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k] }; AsyncStorage.setItem("rally.catShut", JSON.stringify(n)).catch(() => {}); return n; });
  // the main list, like Messages: pinned chats ride up top as big faces, then whatever's unread under its own little
  // header, then everything else. headers only show when both halves have something in them
  const mainList = !space && !q.trim() && !openFolder;
  const inbox = all.filter((t) => t.id !== clsId && !t.home_id && !t.org_id && !isRequest(t) && !!t.last);
  const smart = ([["@groups", "groups", inbox.filter((t) => t.kind === "group").length]] as [string, string, number][]).filter((x) => x[2] > 0 && inbox.length >= 6);

  // hold a chat and drag it (Dec 22): up onto "pin to the top", or onto a folder. hold without moving still opens the menu
  const [drag, setDrag] = useState<{ t: api.ThreadRow; x: number; y: number; over: string | null } | null>(null);
  const held = useRef<{ t: api.ThreadRow; x: number; y: number; moved: boolean; menu?: boolean } | null>(null);
  const dropAt = (x: number, y: number): string | null => {
    if (Platform.OS !== "web" || typeof document === "undefined") return null;
    const el = document.elementFromPoint(x, y) as HTMLElement | null;
    return (el?.closest("[data-drop]") as HTMLElement | null)?.dataset.drop ?? null;
  };
  const dragRow = (t: api.ThreadRow) => ({
    onTouchStart: (e: GestureResponderEvent) => { const p = e.nativeEvent.touches[0]; held.current = null; startAt.current = { x: p.pageX, y: p.pageY }; },
    onTouchMove: (e: GestureResponderEvent) => {
      const h = held.current; if (!h || h.t.id !== t.id) return;
      const p = e.nativeEvent.touches[0];
      if (!h.moved && Math.hypot(p.pageX - h.x, p.pageY - h.y) < 10) return;
      if (h.menu) { h.menu = false; setMenuFor(null); }   // you started moving it: the menu gets out of the way
      h.moved = true; setDrag({ t, x: p.pageX, y: p.pageY, over: dropAt(p.pageX, p.pageY - 34) });
    },
    onTouchEnd: async (e: GestureResponderEvent) => {
      const h = held.current; held.current = null; holdPage(false); if (menuWait.current) clearTimeout(menuWait.current); if (!h || h.t.id !== t.id) return;
      if (!h.moved) { setDrag(null); if (!h.menu) { setNewFolder(""); setMenuFor(t); } return; }
      const p = e.nativeEvent.changedTouches[0], to = dropAt(p.pageX, p.pageY - 34);
      setDrag(null);
      if (!to) return;
      try {
        if (to === "@pin" || to === "@unpin") { const pin = to === "@pin"; const undo = patchCache<api.ThreadRow[]>(["threads"], (ts) => ts.map((x) => (x.id === t.id ? { ...x, pinned: pin } : x))); try { await api.setChatPinned(t.id, pin); toast(pin ? "pinned" : "unpinned"); } catch (er) { undo(); throw er; } }
        else if (to === "@out") { await api.setChatFolder(t.id, null); folders.refetch(); toast("out of its folder"); }
        else { await api.setChatFolder(t.id, to); folders.refetch(); toast(`in "${to}"`); }
      } catch (er) { toast(friendlyError(er)); }
    },
    onTouchCancel: () => { held.current = null; holdPage(false); if (menuWait.current) clearTimeout(menuWait.current); setDrag(null); },
  });
  const startAt = useRef({ x: 0, y: 0 });
  const lift = (t: api.ThreadRow) => { swallowRelease(); if (t.kind === "org_channel" || Platform.OS !== "web") { setNewFolder(""); setMenuFor(t); return; } held.current = { t, ...startAt.current, moved: false }; holdPage(true);
    // it only becomes a drag once your finger actually moves (Dec 22). hold still a moment longer and the menu opens
    if (menuWait.current) clearTimeout(menuWait.current);
    menuWait.current = setTimeout(() => { const h = held.current; if (h && h.t.id === t.id && !h.moved) { h.menu = true; setNewFolder(""); setMenuFor(t); } }, 260);
  };
  const menuWait = useRef<ReturnType<typeof setTimeout> | null>(null);
  // while a chat is held the page behind must not scroll with your finger
  const stopScroll = useRef((e: Event) => { if (e.cancelable) e.preventDefault(); }).current;
  const holdPage = (on: boolean) => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    if (on) document.addEventListener("touchmove", stopScroll, { passive: false }); else document.removeEventListener("touchmove", stopScroll);
  };
  // one list (Dec 20): pinned chats just come first, with a small pin by the name. the row of big pinned faces, the
  // interest chips and the task row made three different things above your chats
  const pinnedRows: api.ThreadRow[] = [];
  const listRows: (api.ThreadRow | CatRow | HeadRow)[] = (() => {
    if (mainList) {
      const pins = rows.filter((t) => t.pinned), rest = rows.filter((t) => !t.pinned);
      const unread = rest.filter((t) => t.unread), read = rest.filter((t) => !t.unread);
      if (pins.length || !unread.length || !read.length) return [...pins, ...unread, ...read];
      return [{ head: "unread", n: unread.length }, ...unread, { head: "chats", n: read.length }, ...read];
    }
    if (!space || isSpaceKey(space) || q.trim()) return rows;
    const cats = [...((spaceOrg?.channel_categories ?? []) as string[])];
    for (const t of rows) if (t.category && !cats.includes(t.category)) cats.push(t.category);
    const out: (api.ThreadRow | CatRow)[] = rows.filter((t) => !t.category && (!chShut || t.id === lastOpen));
    for (const k of cats) {
      const inK = rows.filter((t) => t.category === k);
      out.push({ cat: k, n: inK.length, unread: inK.some((t) => t.unread) });
      // folded away, a channel still shows if it's the one you're in (Discord does the same)
      out.push(...((shut[space] ?? []).includes(k) ? inK.filter((t) => t.id === lastOpen) : inK));
    }
    return out;
  })();
  const [catFor, setCatFor] = useState<string | null>(null);
  const [catTop, setCatTop] = useState(false);
  const myRole = ((orgs.data ?? []) as any[]).find((m) => m.org?.id === space)?.role as string | undefined;
  const officerHere = !!myRole && myRole !== "member";
  const railItem = (key: string, on: boolean, n: number, onPress: () => void, ...rest: [(() => void) | undefined, React.ReactNode, string] | [React.ReactNode, string]) => {
    const [onHold, child, label] = rest.length === 3 ? rest : [undefined, rest[0], rest[1]];
    return <RailItem key={key} on={on} n={n} onPress={onPress} onHold={onHold ? () => { swallowRelease(); onHold(); } : undefined} label={label}>{child}</RailItem>;
  };
  const [spaceHold, setSpaceHold] = useState<null | "@class" | "@inc" | "@home" | "@int">(null);
  // an org you've applied to: holding it does something too, like every other one on the rail
  const [appHold, setAppHold] = useState<null | { cycle: string; org: string; name: string }>(null);
  const [taskHold, setTaskHold] = useState<null | { id: string; title: string; who: string }>(null);
  const glassBox = { backgroundColor: "rgba(255,253,246,0.6)", borderRadius: rad.md, shadowColor: fx.shadow, shadowOpacity: 0.12, shadowRadius: 20, shadowOffset: { width: 0, height: 6 }, ...(Platform.OS === "web" ? ({ backdropFilter: "blur(18px) saturate(1.4)", WebkitBackdropFilter: "blur(18px) saturate(1.4)" } as object) : {}) } as const;
  const shortName = (n: string) => { const [a, ...r] = n.trim().split(/\s+/); return r.length ? `${a} ${r[r.length - 1][0]}` : a; };

  // the search panel: friends, recent chats and your orgs while it's empty; chats, people and orgs as you type
  const [finding, setFinding] = useState(false);
  const barRef = useRef<import("react").ComponentRef<typeof View>>(null);
  const [from, setFrom] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const chatRow = (t: api.ThreadRow) => {
    const org = t.org_id ? (orgs.data ?? []).map((m: any) => m.org).find((o: any) => o.id === t.org_id) : null;
    const who = avatarOf(t);
    return { key: "c" + t.id, title: org ? chanName(t.name) : titleOf(t), sub: org ? org.name : t.last ? preview(t) : null,
      avatar: org ? { name: org.name, path: org.logo_path, square: true, bg: org.color } : t.kind === "dm" && who ? { name: who.full_name, path: who.avatar_path } : { name: titleOf(t), square: true },
      onPress: () => openChat(t.id) };
  };
  const friendRow = (f: { id: string; full_name: string; avatar_path: string | null }) => ({ key: "f" + f.id, title: f.full_name, sub: "message", avatar: { name: f.full_name, path: f.avatar_path }, onPress: () => startWith(f.id) });
  const orgItem = (o: any) => ({ key: "o" + o.id, title: o.name, sub: "open in social", avatar: { name: o.name, path: o.logo_path, square: true, bg: o.color }, onPress: () => setSpace(o.id) });
  const myOrgList = (orgs.data ?? []).map((m: any) => m.org).filter(Boolean);
  const byRecent = [...all].filter((t) => !isRequest(t) && (!!t.last || !!t.org_id)).sort((a, b) => b.last_message_at.localeCompare(a.last_message_at));
  const has = (t: string, ...xs: (string | null | undefined)[]) => xs.some((x) => !!x && found(x, t));
  const suggest: SearchSection[] = [
    { title: "friends", faces: true, items: (friends.data ?? []).slice(0, 14).map(friendRow) },
    { title: "recent chats", items: byRecent.slice(0, 5).map(chatRow) },
    { title: "your orgs", items: myOrgList.slice(0, 6).map(orgItem) },
  ];
  const results = (q2: string): SearchSection[] => [
    { title: "chats", items: byRecent.filter((t) => has(q2, titleOf(t), t.name, ...t.members.map((m) => m.user.full_name))).slice(0, 8).map(chatRow) },
    { title: "people", items: (friends.data ?? []).filter((f) => has(q2, f.full_name)).slice(0, 6).map(friendRow) },
    { title: "orgs", items: myOrgList.filter((o: any) => has(q2, o.name, o.category)).slice(0, 6).map(orgItem) },
  ];
  // the clubs you run: a few logos and a dropdown. in the search bar on a phone, beside the title on a computer
  const runChip = run.length ? (
              <Pressable accessibilityLabel="Orgs you run" onPress={() => setRunOpen(true)} hitSlop={6} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 3, height: 32, paddingHorizontal: 4, borderRadius: rad.sm, backgroundColor: pressed && !swiping ? c.press : "transparent" })}>
                {run.slice(0, 3).map((m: any, i: number) => <View key={m.org.id} style={{ marginLeft: i ? -12 : 0, borderRadius: rad.sm, borderWidth: 1.5, borderColor: c.card, zIndex: 3 - i }}><Avatar name={m.org.name} path={m.org.logo_path} id={m.org.id} size={24} square bg={m.org.color} /></View>)}
                {run.length > 3 ? <T size={11.5} weight="black" color={c.muted2} style={{ marginLeft: 2 }}>+{run.length - 3}</T> : null}
                {needYou ? <View accessibilityLabel="a task needs you" style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.alert, marginLeft: 3 }} /> : null}
                <View style={{ transform: [{ rotate: "90deg" }], marginLeft: 1 }}><Icon name="chevron" size={11} color={c.muted2} stroke={2.6} /></View>
              </Pressable>
            ) : null;
  const fullW = useWindowDimensions().width;
const pathNow = usePathname(), lit = !wide || pathNow === "/social";   // nothing here is lit while you're on another page
  const spaceTiles = <>
      {cls.data && peopleOn ? railItem("cls", lit && space === "@class", all.filter((t) => t.id === cls.data && t.unread).length, () => setSpace("@class"), () => setSpaceHold("@class"),
        <SpaceAvatar bg={c.blue} label={me.data?.class_year ? "'" + String(me.data.class_year).slice(2) : "yr"} />, "Your class") : null}
      {inc.data && !inc.data.incoming && (inc.data.guide || !guideHidden) ? railItem("inc", lit && space === "@inc", inc.data.channels.filter((x) => x.unread).length, () => (inc.data!.guide ? setSpace("@inc") : setGuideOpen(true)), inc.data.guide ? () => setSpaceHold("@inc") : undefined,
        <View style={{ width: 50, height: 50 }}>
          <SpaceAvatar bg={c.coral} label={incYY} />
          {!inc.data.guide ? (
            // the + drawn as two bars, so it sits dead centre in its circle
            <View style={{ position: "absolute", right: -4, bottom: -4, width: 18, height: 18, borderRadius: 9, backgroundColor: c.blueInk, borderWidth: 2, borderColor: c.warm, alignItems: "center", justifyContent: "center" }}>
              <View style={{ position: "absolute", width: 6, height: 1.8, borderRadius: 1, backgroundColor: fx.cream }} />
              <View style={{ position: "absolute", width: 1.8, height: 6, borderRadius: 1, backgroundColor: fx.cream }} />
            </View>
          ) : null}
        </View>, `Class of ${incYY}, incoming students`) : null}
      {/* your interests: one tile, and inside it a chat for each (everyone at school into it) */}
      {peopleOn && ((me.data)?.interests ?? []).length ? railItem("int", lit && space === "@int", all.filter((t) => t.category === "interest" && t.unread).length, () => setSpace("@int"), () => setSpaceHold("@int"),
        <SpaceAvatar bg={c.butter} icon="star" />, "Your interests") : null}
      {railItem("home", lit && space === "@home", all.filter((t) => t.home_id && t.unread).length, () => setSpace("@home"), () => setSpaceHold("@home"),
        <SpaceAvatar bg={hasHome ? c.blue : c.soft} icon="home" faded={!hasHome} />, "Where you live")}
  </>;
  const orgRail = (
    <ScrollView scrollEnabled={!railLock} style={[{ width: wide ? 68 : 64, flexGrow: 0 }, wide ? { borderRightWidth: 1, borderRightColor: c.div } : null, fadeEdge("y", 16)]} alwaysBounceVertical bounces overScrollMode="always" contentContainerStyle={[{ alignItems: "center", gap: 8, paddingTop: 12, paddingBottom: wide ? 24 : 96 }, wide ? ({ zoom: RAIL_ZOOM } as object) : null, BOUNCE]} showsVerticalScrollIndicator={false}>
      {railItem("msgs", lit && space === null, unreadIn(null), () => { setSpace(null); setQ(""); }, <View style={{ width: 50, height: 50, borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, alignItems: "center", justifyContent: "center" }}><Icon name="chat" size={21} color={c.ink} /></View>, "Messages")}
      {/* a faint line under messages: your chats above, everything you're part of below */}
      <View style={{ width: 34, height: 1, backgroundColor: "rgba(78,68,64,0.12)", marginVertical: 3 }} />
      {/* unread chats with people ride at the top of the strip, like Discord's DMs, then a thin line */}
      {(() => {
        const dms = all.filter((t) => t.unread && !!t.last && (t.kind === "dm" || t.kind === "group") && !t.org_id && !t.home_id && !isRequest(t) && t.id !== clsId).sort((a, b) => b.last_message_at.localeCompare(a.last_message_at)).slice(0, 5);
        if (!dms.length || wide) return null;   // on a computer your chats are right there in the list
        return (
          <>
            {dms.map((t) => {
              const who = avatarOf(t);
              return (
                <RailItem key={"u" + t.id} round on={false} n={1} label={`Unread from ${titleOf(t)}`} onPress={() => openChat(t.id)}>
                  {t.kind === "group" ? <GroupAvatar people={t.members.filter((m) => m.user.id !== myId).map((m) => m.user)} size={50} /> : <Avatar name={titleOf(t)} path={who?.avatar_path} size={50} />}
                </RailItem>
              );
            })}
            <View style={{ width: 34, height: 1, backgroundColor: "rgba(78,68,64,0.12)", marginVertical: 3 }} />
          </>
        );
      })()}
      {spaceTiles}
      {(() => {
        const allO = orgList.map((m: any) => m.org);
        const stale = allO.filter((o: any) => isStale(o.id));
        const tuck = stale.length && stale.length < allO.length;
        const flat = tuck && !moreOpen ? allO.filter((o: any) => !isStale(o.id)) : allO;
        // committees sit right under their parent org (UPAC, then Cinema, Comedy...), joined by a short line,
        // so a family of orgs reads as one group in the strip. the parent keeps the place you gave it
        const kids = (id: string) => flat.filter((o: any) => o.parent_id === id);
        const shown = flat.filter((o: any) => !(o.parent_id && flat.some((x: any) => x.id === o.parent_id))).flatMap((o: any) => [o, ...kids(o.id)]);
        return (
          <>
      <RailOrgs orgs={shown} live={(id) => { const l = orgLive.data?.[id]; return l ? (l.now ? "now" : "soon") : null; }} active={lit ? space : null} unread={mentionsIn} dot={newIn} onOpen={(id) => setSpace(id)} onLock={setRailLock} onOrder={(ids) => setOrgOrder([...ids, ...orgList.map((m: any) => m.org.id).filter((x: string) => !ids.includes(x))])} refCode={(me.data)?.ref_code}
        onRead={async (id) => { try { await Promise.all(all.filter((t) => t.org_id === id && t.unread).map((t) => api.markRead(t.id))); } catch (e) { toast(friendlyError(e)); } threads.refetch(); }} />
      {/* clubs you've applied to sit under your clubs until you hear back: faded, with where you are on them */}
      {(myApps.data ?? []).filter((x) => x.status === "active").map((x) => railItem("app" + x.id, false, 0, () => router.push(`/apply/${x.cycle_id}` as never), () => setAppHold({ cycle: x.cycle_id, org: x.org_id, name: x.org_name }),
        <View style={{ width: 50, height: 50 }}>
          <View style={{ opacity: 0.55 }}><Avatar name={x.org_name} path={x.logo_path} id={x.org_id} size={50} square bg={x.color} /></View>
          <View style={{ position: "absolute", right: -4, bottom: -4, width: 20, height: 20, borderRadius: 10, backgroundColor: x.round_kind === "interview" ? c.pinkLight : c.butter, borderWidth: 2, borderColor: c.warm, alignItems: "center", justifyContent: "center" }}>
            <Icon name={x.round_kind === "interview" ? "cal" : "clock"} size={10} color={x.round_kind === "interview" ? c.pinkLightInk : c.butterInk} stroke={2.6} />
          </View>
        </View>, `Applied to ${x.org_name} · ${x.round_title}`))}
      {tuck ? (
        <Pressable accessibilityLabel={moreOpen ? "Show fewer orgs" : `${stale.length} more orgs`} onPress={() => setMoreOpen(!moreOpen)} style={({ pressed }) => ({ alignItems: "center", gap: 1, paddingVertical: 4, opacity: pressed ? 0.8 : 1 })}>
          <View style={{ transform: [{ rotate: moreOpen ? "-90deg" : "90deg" }] }}><Icon name="chevron" size={13} color={c.muted2} stroke={2.6} /></View>
          <T size={12} weight="bold" color={c.muted2}>{moreOpen ? "less" : `${stale.length} more`}</T>
        </Pressable>
      ) : null}
          </>
        );
      })()}
      {<RailItem on={false} n={0} label="Add an org or chat" onPress={() => setTimeout(() => setRailAdd(true), 170)}>
        <View style={{ width: 50, height: 50, borderRadius: rad.md, borderWidth: 1.5, borderColor: c.dimPink, alignItems: "center", justifyContent: "center" }}><Icon name="plus" size={20} color={c.ink} stroke={2} /></View>
      </RailItem>}
    </ScrollView>
  );
  return (
    <>
    <ChannelSheet channel={chanFor} onClose={() => setChanFor(null)} />
    <HoldSheet open={!!taskHold} onClose={() => setTaskHold(null)} title={taskHold?.title ?? ""} sub={taskHold?.who ? `with ${taskHold.who}` : undefined} groups={[[
      { label: "open the task chat", icon: "chat", onPress: () => taskHold && router.push(`/task/${taskHold.id}` as never) },
      { label: "see your tasks", icon: "dollar", onPress: () => router.push("/history" as never) },
    ]]} />
    <HoldSheet open={!!appHold} onClose={() => setAppHold(null)} title={appHold?.name ?? ""} sub="you've applied · waiting to hear back" groups={[[
      { label: "see my application", icon: "open", onPress: () => appHold && router.push(`/apply/${appHold.cycle}` as never) },
      { label: "org page", icon: "people", onPress: () => appHold && router.push(`/org/${appHold.org}` as never) },
    ]]} />
    {(() => {
      // holding a space on the strip: read it all, open its full page, and its own one-off (move, step out)
      const k = spaceHold;
      const inK = all.filter((t) => (k === "@class" ? t.id === clsId : k === "@home" ? !!t.home_id : k === "@int" ? t.category === "interest" : k === "@inc" ? (inc.data?.channels ?? []).some((x) => x.id === t.id) : false));
      const unreadK = inK.filter((t) => t.unread);
      const yr = me.data?.class_year;
      const title = k === "@class" ? (yr ? `class of ${yr}` : "your class") : k === "@inc" ? `class of ${inc.data?.year ?? ""}` : k === "@int" ? "interests" : "where you live";
      const pic = k === "@int" ? <SpaceAvatar icon="star" size={44} /> : k === "@home" ? <SpaceAvatar icon="home" size={44} /> : <SpaceAvatar label={k === "@class" ? (yr ? "'" + String(yr).slice(2) : "yr") : incYY} size={44} />;
      const markAll = async () => { try { await Promise.all(unreadK.map((t) => api.markRead(t.id))); threads.refetch(); toast("all caught up"); } catch (e) { toast(friendlyError(e)); } };
      return (
        <HoldSheet open={!!k} onClose={() => setSpaceHold(null)} title={title} pic={pic} sub={`${inK.length} channel${inK.length === 1 ? "" : "s"}`} groups={[
          [{ label: "open it here", icon: "chat", onPress: () => setSpace(k) }, { label: k === "@int" ? "edit your interests" : "page", icon: k === "@int" ? "open" : "globe", onPress: () => router.push((k === "@class" ? "/class" : k === "@inc" ? "/class?incoming=1" : k === "@int" ? "/account" : "/home-space") as never) }],
          unreadK.length ? [{ label: "mark all as read", icon: "eye", onPress: markAll }] : [],
          k === "@home" ? [{ label: "change where you live", icon: "home", onPress: () => router.push("/home-space") }]
            : k === "@inc" ? [{ label: "stop being a guide", icon: "close", danger: true, onPress: async () => { try { await api.leaveGuide(); inc.refetch(); if (space === "@inc") setSpace(null); toast("you've stepped out · thanks for helping"); } catch (e) { toast(friendlyError(e)); } } }]
            : [],
        ]} />
      );
    })()}
    <CategorySheet org={catFor || catTop ? spaceOrg ?? null : null} cat={catFor} top={catTop} officer={officerHere} onNewProject={space ? () => setProj({ name: "", people: [], orgs: [space] }) : undefined}
      channels={rows.filter((t) => (catTop ? !t.category : t.category === catFor))}
      closed={catFor ? (shut[space ?? ""] ?? []).includes(catFor) : undefined}
      onToggle={catFor && space ? () => toggleCat(space, catFor) : undefined}
      onClose={() => { setCatFor(null); setCatTop(false); }} />
    <SearchPanel open={finding} onClose={() => setFinding(false)} placeholder="search chats, friends, orgs" store="rally.socialSearches" suggest={suggest} results={results} from={from} />
    <View style={{ flex: 1, flexDirection: "row" }}>
    <View style={wide ? { width: 408, borderRightWidth: 1, borderRightColor: c.div, overflow: "hidden" } : { flex: 1 }}>
    <MaybeShade on={wide}>
    <TabIn style={{ backgroundColor: c.bg }} swipeOff={mapOpen} prev={() => router.navigate("/")} prevTab next={() => { const d = here(); if (!d || d === "friends") return; remember(space ?? "dm", d); if (d === "board" && space) router.push(`/board/${space}?via=swipe` as never); else router.push(`/chat/${d}?via=swipe` as never); }}
      peek={(() => {
        // what the swipe opens follows the finger in: the chat itself, drawn for real, so letting go changes nothing
        const d = here(); if (!d || d === "friends") return null;
        if (d !== "board") return <PeekCtx.Provider value={{ params: { id: d, via: "swipe" } }}><ChatPage /></PeekCtx.Provider>;
        if (space && !isSpaceKey(space)) return <PeekCtx.Provider value={{ params: { id: space, via: "swipe" } }}><BoardPage /></PeekCtx.Provider>;   // the board itself, posts and all
        const t = d === "board" ? null : all.find((x) => x.id === d);
        const org = space && !isSpaceKey(space) ? spaceOrg : null;
        const isDm = !!t && !t.org_id && !t.home_id && t.kind === "dm";
        const name = d === "board" ? "board" : d === clsId ? "class chat" : t ? (t.org_id || t.home_id ? chanName(t.name) : titleOf(t)) : (inc.data?.channels ?? []).find((x) => x.id === d)?.name ?? "chat";
        return (
          <View style={{ flex: 1, backgroundColor: c.bg }}>
            <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 12, paddingBottom: 10, flexDirection: "row", alignItems: "center", gap: 10, borderBottomWidth: 1, borderBottomColor: c.div }}>
              <Icon name="back" size={18} color={c.ink} />
              {isDm ? <Avatar name={name} path={avatarOf(t!)?.avatar_path} size={32} /> : null}
              <View style={{ flex: 1, minWidth: 0 }}>
                <T size={17} weight="black" asis lines={1}>{isDm || !t?.org_id && d !== "board" ? name : (d === "board" ? "board" : "# " + name)}</T>
                {org ? <T size={12} color={c.muted2} asis lines={1}>{tight(org.name)}</T> : null}
              </View>
            </View>
            {/* the latest messages, from the copy already loaded, so the chat is there as it slides in */}
            <View style={{ flex: 1, justifyContent: "flex-end", paddingHorizontal: 14, paddingBottom: 8, overflow: "hidden" }}>
              {d !== "board" ? ((peekMsgs.data ?? []) as api.Message[]).filter((m) => m.kind !== "system").slice(-9).map((m, i, arr) => {
                const first = i === 0 || arr[i - 1].sender_id !== m.sender_id;
                const who = t?.members.find((x) => x.user.id === m.sender_id)?.user;
                return (
                  <View key={m.id} style={{ flexDirection: "row", gap: 12, marginTop: first ? 12 : 2 }}>
                    {first ? <Avatar name={who?.full_name ?? "someone"} path={who?.avatar_path} id={who?.id} size={38} /> : <View style={{ width: 38 }} />}
                    <View style={{ flex: 1, gap: 2 }}>
                      {first ? <T size={15} weight="bold" asis lines={1}>{who?.full_name ?? "someone"}</T> : null}
                      <T size={15} asis lines={3}>{m.kind === "photo" ? "photo" : api.plainMentions(m.body ?? "", (t?.members ?? []).map((x) => x.user))}</T>
                    </View>
                  </View>
                );
              }) : null}
            </View>
            <View style={{ marginHorizontal: 10, marginBottom: Math.max(insets.bottom, 10) + 4, height: 56, borderRadius: rad.lg, backgroundColor: c.soft }} />
          </View>
        );
      })()}>
      {/* the real map is the whole background. at rest it is hung so its middle sits in the strip above the chats,
          a little zoomed out; as the card is pulled down it settles into place and its controls fade in. it is the
          same map all the way, so nothing reloads or jumps. */}
      {wide ? (
        // beside an open chat the strip of map was just a dark box: a title, and the map one click away
        <Row gap={8} style={{ height: 68, paddingLeft: 18, paddingRight: 12 }}>
          <T size={26} weight="display" style={{ flex: 1 }}>social</T>
          {runChip}
          <Pressable accessibilityRole="button" accessibilityLabel={out.length ? `Map, ${out.length} friends out now` : "Map"} onPress={() => router.push("/map")} style={(st) => ({ flexDirection: "row", alignItems: "center", gap: 7, height: 36, paddingHorizontal: 12, borderRadius: rad.sm, backgroundColor: st.pressed || (st as { hovered?: boolean }).hovered ? c.press : c.soft })}><Icon name="map" size={16} color={c.ink} /><T size={13.5} weight="bold">{out.length ? `${out.length} out` : "map"}</T></Pressable>
        </Row>
      ) : MAP_ON_CAMPUS ? (
        // no map here any more (it's behind the campus tab): a plain header, with one line saying who's out.
        // tapping the line opens the map.
        <View style={{ paddingTop: Math.max(insets.top - 12, 6), paddingHorizontal: 16 }}>
          <Row gap={10} style={{ height: 50 }}>
            <Logo height={42} />
            <T size={30} weight="display" style={{ flex: 1 }}>social</T>
          </Row>
          <Pressable accessibilityLabel={out.length ? `${out.length} friends out now. Open the map` : "Open the map"} onPress={() => router.push("/map")} hitSlop={6} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 8, height: 34, marginTop: 4, opacity: pressed ? 0.8 : 1 })}>
            {out.length ? <View style={{ flexDirection: "row" }}>{out.slice(0, 3).map((l, i) => <View key={l.user_id} style={{ marginLeft: i ? -8 : 0, borderRadius: rad.md, borderWidth: 2, borderColor: c.bg }}><Avatar name={l.user?.full_name ?? ""} path={l.user?.avatar_path} id={l.user?.id} size={24} /></View>)}</View> : <Icon name="pin" size={15} color={c.muted2} />}
            <T size={13.5} weight="semi" color={c.muted2} asis lines={1} style={{ flex: 1 }}>{out.length ? `${out.length} ${out.length === 1 ? "friend" : "friends"} out · ${(out[0].user?.full_name ?? "").split(" ")[0]} ${whereText(out[0])}` : peopleOn ? "nobody's out right now · see the map" : "see what's on the map"}</T>
            <Icon name="chevron" size={12} color={c.muted} />
          </Pressable>
          {/* regular spots: who else says they're always where you are. it's about your people, so it lives here */}
          <Pressable accessibilityRole="button" accessibilityLabel="Regular spots" onPress={() => router.push("/regulars" as never)} hitSlop={6} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 36, opacity: pressed ? 0.8 : 1 })}>
            <Icon name="pin" size={14} color={c.muted2} />
            <T size={13.5} weight="semi" color={c.muted2} style={{ flex: 1 }}>regular spots · see who else is always where you are</T>
            <Icon name="chevron" size={12} color={c.muted} />
          </Pressable>
        </View>
      ) : (<>
      <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: c.map, overflow: "hidden" }}>
        <Animated.View style={{ flex: 1, transform: [{ translateY: drop.y.interpolate({ inputRange: [0, FULL], outputRange: [bandMid - (winH || 800) / 2, 0] }) }] }}>
          <MapPane embedded open={mapOpen} times={mapOpen || pulled} reveal={drop.y.interpolate({ inputRange: [0, FULL * 0.55, FULL], outputRange: [0, 0, 1] })} onClose={() => drop.raise()} onBackDrag={drop.drag} onBackEnd={(close) => drop.settle(close)} />
        </Animated.View>
        <Animated.View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, height: 190, opacity: drop.y.interpolate({ inputRange: [0, FULL * 0.5], outputRange: [1, 0], extrapolate: "clamp" }) }}>
          <LinearGradient colors={["rgba(30,20,15,0.42)", "rgba(30,20,15,0)"]} style={{ flex: 1 }} />
        </Animated.View>
        {!mapOpen ? <Pressable accessibilityLabel="Open the map" onPress={() => drop.lower()} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} /> : null}
      </View>
      <Animated.View pointerEvents={mapOpen ? "none" : "box-none"} style={{ paddingTop: Math.max(insets.top - 12, 6), paddingHorizontal: 16, opacity: drop.y.interpolate({ inputRange: [0, FULL * 0.35], outputRange: [1, 0], extrapolate: "clamp" }) }}>
        <View pointerEvents="box-none">
          {/* inside an org the strip of map shrinks to just the title, so the org's chats get the room: the line under
              the title fades as the card slides up over it */}
          <View pointerEvents="none" style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <Logo height={42} />
            <View style={{ flex: 1 }}>
              <T size={30} weight="display" color={fx.cream} style={{ textShadowColor: "rgba(60,40,30,0.3)", textShadowRadius: 6, textShadowOffset: { width: 0, height: 1 } }}>social</T>
              <Animated.View style={{ opacity: tuck.interpolate({ inputRange: [0, 0.6], outputRange: [1, 0], extrapolate: "clamp" }) }}><T size={13} weight="semi" color={fx.cream} style={{ opacity: 0.95, textShadowColor: "rgba(60,40,30,0.3)", textShadowRadius: 4 }}>friends, chats and orgs</T></Animated.View>
            </View>
          </View>
          <Pressable accessibilityLabel={`${out.length} friends out now`} disabled={!out.length} onPress={() => setOutOpen(true)} hitSlop={8} style={({ pressed }) => ({ position: "absolute", top: 9, right: 0, flexDirection: "row", alignItems: "center", gap: 5, height: 26, paddingHorizontal: 8, borderRadius: rad.sm, backgroundColor: "rgba(30,20,15,0.32)", opacity: pressed ? 0.8 : 1 })}>
            <Icon name="people" size={12} color="rgba(255,253,246,0.85)" />
            <T size={11.5} weight="bold" color="rgba(255,253,246,0.92)">{out.length}</T>
          </Pressable>
          <View style={{ height: 36 }} />
        </View>
      </Animated.View>
      </>)}
      {/* search + the chats card move as one piece: pull them down to see the map, push them back up to return */}
      <Animated.View {...(MAP_ON_CAMPUS || wide ? {} : drop.touch)} style={{ position: "absolute", left: 0, right: 0, top: wide ? 68 : MAP_ON_CAMPUS ? Math.max(insets.top - 12, 6) + 100 : tuck.interpolate({ inputRange: [0, 1], outputRange: [Math.max(insets.top - 12, 6) + 122, Math.max(insets.top - 12, 6) + 122 - TUCK] }), bottom: 0,
        // pulled down for the map, the card still has to leave the screen completely, however high it started
        transform: [{ translateY: MAP_ON_CAMPUS || wide ? 0 : Animated.add(drop.y, Animated.multiply(tuck.interpolate({ inputRange: [0, 1], outputRange: [0, TUCK] }), drop.y.interpolate({ inputRange: [0, FULL], outputRange: [0, 1], extrapolate: "clamp" }))) }] }}>
        {/* inside an org the search line folds away and the card takes its place */}
        {/* inside an org with room on the right, the search is up there. on your messages it never moves */}
        <Animated.View pointerEvents={space && tucked ? "none" : "auto"} style={wide && fullW >= SIDE_FROM && !!space ? { display: "none" } : MAP_ON_CAMPUS ? undefined : { height: tuck.interpolate({ inputRange: [0, 1], outputRange: [54, 0] }), opacity: tuck.interpolate({ inputRange: [0, 0.5], outputRange: [1, 0], extrapolate: "clamp" }), overflow: "hidden" }}>
        <Row gap={8} style={{ paddingHorizontal: 12, marginBottom: 12 }}>
          <View ref={barRef} style={[glassBox, { flex: 1, height: 42, flexDirection: "row", alignItems: "center", gap: 9, paddingLeft: 12, paddingRight: run.length ? 6 : 12 }]}>
            <Icon name="search" size={15} color={c.muted2} stroke={2.2} />
            <Pressable accessibilityRole="search" accessibilityLabel="Search chats, friends and orgs" onPress={() => { const b = barRef.current; if (!b?.measureInWindow) { (keyboardNow(), setFinding(true)); return; } b.measureInWindow((x, y, w, h) => { setFrom({ x, y, w, h }); (keyboardNow(), setFinding(true)); }); }} style={{ flex: 1, minWidth: 0, height: 42, justifyContent: "center" }}><T size={16} color={c.ph} lines={1}>search</T></Pressable>
            {wide ? null : runChip}
          </View>
          {space ? <Pressable accessibilityLabel="New message" onPress={() => setPicker(true)} style={({ pressed }) => [glassBox, { width: 42, height: 42, alignItems: "center", justifyContent: "center", transform: [{ scale: pressed ? 0.985 : 1 }] }]}><Icon name="compose" size={20} color={c.ink} /></Pressable> : null}
        </Row>
        </Animated.View>
      <View style={{ flex: 1, flexDirection: "row", borderTopLeftRadius: wide ? 0 : rad.xl, borderTopRightRadius: wide ? 0 : rad.xl, borderTopWidth: wide ? 1 : 0, borderTopColor: c.div, backgroundColor: c.warm, overflow: "hidden", shadowColor: fx.shadow, shadowOpacity: wide ? 0 : 0.12, shadowRadius: 24, shadowOffset: { width: 0, height: -8 } }}>
        {/* a grab bar: the card can be pulled down to the map behind it, and this is the hint that it can */}
        <View pointerEvents="none" style={{ position: "absolute", top: 7, left: 64, right: 0, alignItems: "center", zIndex: 30, elevation: 30, opacity: wide ? 0 : 1 }}>
          <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: space ? "rgba(255,253,246,0.62)" : "rgba(60,40,30,0.22)" }} />
        </View>
        {/* your orgs have a column of their own, on a phone and on a computer */}
        {orgRail}
        {/* the title stays put while the chats scroll under it */}
        {/* safari forgets a rounded corner on anything that scrolls inside it; the mask makes it keep clipping to the curve */}
        <View style={[{ flex: 1, marginTop: space ? 0 : 6, backgroundColor: c.bg, borderTopLeftRadius: rad.lg, overflow: "hidden" }, Platform.OS === "web" ? ({ WebkitMaskImage: "-webkit-radial-gradient(white, black)", isolation: "isolate" } as object) : null]}>
        {space ? null : (
          <Row style={{ paddingHorizontal: 10, height: 48, backgroundColor: c.bg, zIndex: 2, borderBottomWidth: 1, borderBottomColor: under ? c.div : "transparent" }}>
            <T size={18} weight="black" asis style={{ flex: 1, letterSpacing: 0.2 }} lines={1}>messages</T>
            <Pressable accessibilityLabel="New message" hitSlop={6} onPress={() => setPicker(true)} style={({ pressed }) => ({ width: 36, height: 36, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.8 : 1 })}><Icon name="compose" size={23} color={c.ink} /></Pressable>
          </Row>
        )}
        {/* a computer: your friends are the first thing in messages, and open beside it */}
        {wide && !space ? (() => { const on = lastOpen === "friends" || !lastOpen, n = (asking.data ?? []).length; return (
          <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => openPane2("friends")} style={(st) => ({ flexDirection: "row", alignItems: "center", gap: 12, height: 44, marginHorizontal: 8, marginTop: 6, paddingHorizontal: 12, borderRadius: rad.md, backgroundColor: on ? c.edge : st.pressed || (st as { hovered?: boolean }).hovered ? c.soft : "transparent" })}>
            <Icon name="people" size={19} color={c.ink} /><T size={15.5} weight="bold" style={{ flex: 1 }}>friends</T>{n ? <View style={{ minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10, backgroundColor: c.alert, alignItems: "center", justifyContent: "center" }}><T size={11} weight="black" color={fx.cream}>{n}</T></View> : null}
          </Pressable>); })() : null}
        {/* an org's banner stays put; its search, projects and channels scroll under it (Dec 21) */}
        <TwoStage on={!!space && !isSpaceKey(space)} head={space && !isSpaceKey(space) ? <View style={{ paddingLeft: 8, paddingRight: 12, paddingTop: 4 }}><OrgPane orgId={space} part="head" onChannelsHold={() => { swallowRelease(); setCatTop(true); }} onNewProject={() => setProj({ name: "", people: [], orgs: [space] })} /></View> : null}>
        <Animated.FlatList
          ref={chatList}
          style={{ flex: 1, opacity: switchIn.interpolate({ inputRange: [0, 1], outputRange: [1, 0.82] }) as unknown as number }}
          data={listRows as any[]}
          keyExtractor={(t: any) => ("cat" in t ? "cat:" + t.cat : "head" in t ? "head:" + t.head : t.id)}
          showsVerticalScrollIndicator {...({ dataSet: { bars: "1" } } as object)}
          onScroll={(e) => { drop.onScroll(e); onNavScroll(e, true); const y = e.nativeEvent.contentOffset.y; scrolledRef.current = y > 40; const n = e.nativeEvent; const u = y > 2 && (n.contentSize?.height ?? 1e9) > (n.layoutMeasurement?.height ?? 0) + 6; if (u !== under) setUnder(u);  }}
          scrollEventThrottle={16}
          contentContainerStyle={{ padding: 4, paddingLeft: space ? 8 : 4, paddingRight: space ? 12 : 4, paddingBottom: 76, ...BOUNCE }}
          // people you may know sits under your chats now (Dec 22), not above them: the top of messages is only messages
          ListFooterComponent={space && !isSpaceKey(space) ? <OrgPane orgId={space} part="foot" /> : !space && !q.trim() && !openFolder ? <View style={{ paddingTop: 14 }}><MaybeKnow pad={12} /></View> : undefined}
          ListHeaderComponent={<View>
            {isSpaceKey(space) ? <SpacePane space={space} selected={lastOpen} onFirst={(id) => setFirstIn((m) => (m[space] === id ? m : { ...m, [space]: id }))} onOpen={openChat} onGuide={() => setGuideOpen(true)} onHoldHeader={() => setSpaceHold(space)} onHoldChannel={(ch) => setChanFor({ id: ch.id, name: ch.name, org_id: null, unread: ch.unread })} />
              : space ? <OrgPane orgId={space} part="body" q={q} onQ={setQ} photosOn={lastOpen === "photos"} onPhotos={() => openPane(space, "photos")} onEvents={wide ? () => openPane(space, "events") : undefined} onChat={openChat} chatOn={lastOpen} boardOn={lastOpen === "board"} onBoard={() => openBoard(space)} onChannelsHold={() => { swallowRelease(); setCatTop(true); }} onChannelsFold={setChShut} onNewProject={() => setProj({ name: "", people: [], orgs: [space] })} /> : null}
            {!space && !q.trim() && openFolder ? (
              <Pressable onPress={() => setOpenFolder(null)} style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 10, paddingVertical: 8 }}>
                <Icon name="back" size={15} color={c.muted2} /><T size={14} weight="black" color={c.muted2}>all messages</T><T size={14} weight="black" asis style={{ flex: 1 }}>  {openFolder === "@unread" ? "unread" : openFolder === "@groups" ? "groups" : openFolder}</T>
              </Pressable>
            ) : null}
            {pinnedRows.length ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: pinnedRows.length < 4 ? "flex-start" : "space-between", gap: pinnedRows.length < 4 ? 14 : 0, rowGap: 10, paddingHorizontal: 12, paddingTop: 6, paddingBottom: 10 }}>
                {pinnedRows.map((t) => {
                  const pav = avatarOf(t);
                  return (
                    <Pressable key={t.id} accessibilityLabel={`${titleOf(t)}, pinned${t.unread ? ", unread" : ""}`} onPress={() => openChat(t.id)} onLongPress={() => lift(t)} delayLongPress={200} {...dragRow(t)} style={({ pressed }) => ({ width: 74, alignItems: "center", gap: 5, opacity: pressed && !swiping ? 0.7 : 1 })}>
                      <View>
                        {t.kind === "group" && !(t).class_year ? <GroupAvatar people={t.members.filter((m) => m.user.id !== myId).map((m) => m.user)} size={62} /> : <Avatar name={titleOf(t)} path={t.kind === "dm" ? pav?.avatar_path : null} id={t.kind === "dm" ? pav?.id : undefined} size={62} />}
                        {t.unread ? <View style={{ position: "absolute", top: 0, right: 0, width: 16, height: 16, borderRadius: 8, backgroundColor: c.alert, borderWidth: 2.5, borderColor: c.bg }} /> : null}
                      </View>
                      <T size={12.5} weight={t.unread ? "black" : "semi"} asis lines={1} center>{t.kind === "dm" ? firstName(titleOf(t)) : titleOf(t)}</T>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
            {/* people you may know: here, with your friends and chats, and only on the main list */}
            {/* projects, folders and interests: one slim row of chips above the chats, so your chats come first (Dec 11) */}
            {/* dragging a chat (Dec 22): a space opens here, where pinned chats live, to drop it into; folders below take
                it too. nothing pops up over the list any more */}
            {drag && !space && !q.trim() && !openFolder ? (
              <View style={{ paddingHorizontal: 10, paddingTop: 6, gap: 6 }}>
                {([[drag.t.pinned ? "@unpin" : "@pin", drag.t.pinned ? "drop here to unpin" : "drop here to pin"], ...(folderOf(drag.t) ? [["@out", "drop here to take it out of its folder"]] : [])] as [string, string][]).map(([k, label]) => (
                  <View key={k} {...({ dataSet: { drop: k } } as object)} style={{ height: 56, borderRadius: rad.md, borderWidth: 1.5, borderStyle: "dashed", borderColor: drag.over === k ? c.ink : c.line, backgroundColor: drag.over === k ? c.soft : "transparent", alignItems: "center", justifyContent: "center" }}>
                    <T size={13.5} weight="bold" color={drag.over === k ? c.ink : c.muted2}>{label}</T>
                  </View>
                ))}
              </View>
            ) : null}
            {!space && !q.trim() && !openFolder && (folderNames.length || smart.length) ? (
              <View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={fadeEdge("right")} contentContainerStyle={{ gap: 6, paddingLeft: 10, paddingRight: 30, paddingVertical: 6, alignItems: "center" }}>
                  {smart.map(([k, label, n]) => (
                    <Pressable key={k} onPress={() => setOpenFolder(k)} style={({ pressed }) => ({ height: 30, paddingHorizontal: 10, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 5, ...polished(c), opacity: pressed ? 0.8 : 1 })}>
                      <T size={13} weight="bold" asis>{label} {n}</T>
                    </Pressable>
                  ))}
                  {folderNames.map((f) => {
                    const inside = all.filter((t) => folderOf(t) === f);
                    return (
                      <Pressable key={f} {...({ dataSet: { drop: f } } as object)} onPress={() => setOpenFolder(f)} style={({ pressed }) => ({ height: drag ? 40 : 30, paddingHorizontal: drag ? 14 : 10, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 5, ...polished(c), ...(drag?.over === f ? { backgroundColor: c.ink } : null), opacity: pressed ? 0.8 : 1 })}>
                        <Icon name="folder" size={13} color={drag?.over === f ? c.bg : c.ink} /><T size={13} weight="bold" color={drag?.over === f ? c.bg : c.ink} asis>{f} {inside.length}</T>
                        {inside.some((t) => t.unread) ? <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: c.alert }} /> : null}
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            ) : null}
            {!space && (requests.length || waiting.length) ? (
              <Pressable onPress={() => setReqOpen(true)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 11, padding: 10, borderRadius: rad.md, backgroundColor: pressed && !swiping ? c.press : "transparent" })}>
                <View style={{ width: 43, height: 43, borderRadius: 22, ...pol(c, c.soft), alignItems: "center", justifyContent: "center" }}><Icon name="chat" size={19} color={c.muted2} /></View>
                <View style={{ flex: 1 }}>
                  <T size={14.5} weight="black">message requests</T>
                  <T size={13} color={c.muted2} asis lines={1}>{requests.length ? <>{firstName(requests[0].members.find((m) => m.user.id !== myId)?.user.full_name)}{requests.length > 1 ? ` and ${requests.length - 1} other${requests.length > 2 ? "s" : ""}` : ""} want{requests.length > 1 ? "" : "s"} to message you</> : `${waiting.length} you sent ${waiting.length === 1 ? "hasn't" : "haven't"} been answered`}</T>
                </View>
                {requests.length ? <View style={{ minWidth: 22, height: 22, borderRadius: 11, backgroundColor: c.alert, alignItems: "center", justifyContent: "center", paddingHorizontal: 5 }}><T size={11.5} weight="black" color={fx.cream}>{requests.length}</T></View> : null}
              </Pressable>
            ) : null}
            {!space && live.length ? (

          <View style={{ gap: 2, marginBottom: 6 }}>
            {live.map((t) => {
              const doer = t.claimer_id === myId;
              const other = doer ? t.poster : t.claimer;
              const v = doer ? doerView(t.kind, t.status, t.step, firstName(other?.full_name), taskPay(t)) : posterView(t.kind, t.status, t.step, firstName(other?.full_name), taskPay(t));
              const needs = !doer && t.status === "review";
              return (
                <Pressable key={t.id} onPress={() => router.push(`/task/${t.id}`)} onLongPress={() => { swallowRelease(); setTaskHold({ id: t.id, title: t.title, who: other?.full_name ?? "" }); }} delayLongPress={200} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 11, padding: 10, borderRadius: rad.md, backgroundColor: pressed && !swiping ? c.press : "transparent" })}>
                  <View>
                    <Avatar name={other?.full_name ?? "?"} path={other?.avatar_path} id={other?.id} size={43} />
                    <View style={{ position: "absolute", right: -3, bottom: -3, width: 19, height: 19, borderRadius: 10, borderWidth: 2, borderColor: c.bg, backgroundColor: c.money, alignItems: "center", justifyContent: "center" }}><T size={10} weight="black" color={fx.cream}>$</T></View>
                  </View>
                  <View style={{ flex: 1, gap: 3 }}>
                    <Row gap={6}><T size={14} weight="black" asis lines={1} style={{ flex: 1 }}>{t.title}</T><T size={13} weight="black" color={c.money}>{taskPay(t)}</T></Row>
                    <T size={12.5} weight="bold" asis color={needs ? c.roseInk : c.ink} lines={1}>{v.status}</T>
                    <StepBar segs={segments(t.kind, t.status, t.step)} labels={false} height={3} />
                  </View>
                </Pressable>
              );
            })}
          </View>
            ) : null}
          </View>}
          ListEmptyComponent={threads.isLoading ? <Loading kind="chats" /> : q.trim() || (openFolder && !space) ? <Empty quiet title={q.trim() ? "no chats match" : "nothing in this folder"} /> : (space ? (isSpaceKey(space) ? <View /> /* a class or interest space draws its own channels above; the list under it is meant to be empty */ : <T size={12.5} color={c.muted2} style={{ paddingHorizontal: 12, paddingTop: 8 }}>no chat channels yet{officerHere ? " · add one from the org's tools" : ""}</T>) : (
            <View style={{ gap: 10, paddingTop: 18, paddingHorizontal: 6 }}>
              <View style={{ alignItems: "center", gap: 3, marginBottom: 6 }}>
                <T size={16} weight="bold">no chats yet</T>
                <T size={13.5} color={c.muted2} center>start one, or jump into a space you're already in</T>
              </View>
              <Button label="message a friend" onPress={() => setPicker(true)} />
              {cls.data && peopleOn ? <Button kind="soft" label={me.data?.class_year ? `class of '${String(me.data.class_year).slice(2)} chat` : "your class chat"} onPress={() => router.push("/class")} /> : null}
              {((orgs.data ?? []) as any[]).slice(0, 3).map((m) => (
                <Pressable key={m.org.id} onPress={() => setSpace(m.org.id)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, height: 52, paddingHorizontal: 10, borderRadius: rad.md, ...pol(c, pressed && !swiping ? c.press : c.soft)})}>
                  <Avatar name={m.org.name} path={m.org.logo_path} id={m.org.id} size={34} bg={m.org.color} />
                  <T size={15} weight="bold" asis lines={1} style={{ flex: 1 }}>{m.org.name}</T>
                  <T size={13} weight="bold" color={c.muted2}>channels</T>
                </Pressable>
              ))}
              <Button kind="outline" label="find friends" onPress={() => openFriends()} />
            </View>
          ))}
        renderItem={({ item, index }: { item: any; index: number }) => {
          if ("head" in item) {
            const h = item as HeadRow;
            return (
              <Row gap={6} style={{ marginTop: h.head === "unread" ? 2 : 12, marginBottom: 2, paddingHorizontal: 14, height: 24 }}>
                <T size={12.5} weight="black" color={c.muted2}>{h.head}</T>
                {h.head === "unread" ? <Tag tone="matters">{String(h.n)}</Tag> : null}
              </Row>
            );
          }
          if ("cat" in item) {
            // a category header: tap to fold it away (the arrow turns), hold for its options
            const k = (item as CatRow).cat, closed = (shut[space ?? ""] ?? []).includes(k);
            return (
              <Pressable accessibilityRole="button" accessibilityLabel={`${k}, ${closed ? "folded" : "open"}`} onPress={() => toggleCat(space!, k)} onLongPress={() => { swallowRelease(); setCatFor(k); }} delayLongPress={200}
                style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 5, marginTop: 10, marginHorizontal: 2, paddingLeft: 8, paddingRight: 12, height: 30, borderRadius: rad.sm, backgroundColor: pressed && !swiping ? c.press : "transparent" })}>
                <T size={13.5} weight="bold" color={closed && (item as CatRow).unread ? c.ink : c.muted2} asis lines={1}>{k}</T>
                <View style={{ transform: [{ rotate: closed ? "0deg" : "90deg" }] }}><Icon name="chevron" size={10} color={c.muted2} stroke={2.6} /></View>
              </Pressable>
            );
          }
          const t = item as api.ThreadRow;
          const av = avatarOf(t);
          if (space) {
            const on = lastOpen === t.id;
            return (
              <Pressable onPress={() => openChat(t.id)} onLongPress={() => { swallowRelease(); setChanFor({ id: t.id, name: t.name, org_id: t.org_id, officers_only: t.officers_only, unread: t.unread, category: t.category ?? null, forum: t.forum }); }} delayLongPress={200} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 8, height: 40, marginHorizontal: 2, paddingHorizontal: 8, borderRadius: rad.sm, backgroundColor: on ? c.card : pressed && !swiping ? c.press : "transparent" })}>
                <ChanIcon name={t.forum ? "chat" : "hash"} on={on || !!t.unread} />
                <T size={16} weight={on || t.unread ? "bold" : "semi"} color={on || t.unread ? c.ink : c.muted2} asis lines={1} style={{ flex: 1 }}>{chanName(t.name)}</T>
                {t.muted ? <Icon name="bellOff" size={12} color={c.muted} /> : null}
                {quietChan(t) ? <T size={11.5} color={c.muted}>quiet</T> : null}
                {(t).officers_only ? <Icon name="lock" size={12} color={c.muted} /> : null}
                {askIn.has(t.id) ? askMark : null}
              </Pressable>
            );
          }
          const on = lastOpen === t.id;
          return (
            <Flip id={t.id} at={index} group="chats">
            <Pressable onPress={() => openChat(t.id)} onLongPress={() => lift(t)} delayLongPress={200} {...dragRow(t)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, height: 61, marginHorizontal: 4, paddingHorizontal: 8, borderRadius: rad.md, backgroundColor: on ? c.card : pressed && !swiping ? c.press : "transparent" })}>
              {/* 61 tall with a 44 face (Dec 20: 64/46 read a little fat, 56/40 too thin). project rows above are the same size */}
              {t.kind === "group" && !(t).class_year ? <GroupAvatar people={t.members.filter((m) => m.user.id !== myId).map((m) => m.user)} size={44} /> : <Avatar name={titleOf(t)} path={t.kind === "dm" ? av?.avatar_path : null} size={44} />}
              {t.project ? <View pointerEvents="none" style={{ position: "absolute", left: 38, bottom: 8, width: 18, height: 18, borderRadius: 9, backgroundColor: c.ink, borderWidth: 2, borderColor: c.bg, alignItems: "center", justifyContent: "center" }}><Icon name="link" size={9} color={c.bg} /></View> : null}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Row gap={6}>
                  {t.category === "interest" ? <View style={{ marginRight: -2 }}><Icon name="star" size={12} color={c.muted2} /></View> : null}
                  <T size={15} weight={t.unread ? "black" : "semi"} color={c.ink} asis lines={1} style={{ flex: 1 }}>{t.kind === "org_channel" ? "# " + titleOf(t) : t.kind === "dm" ? shortName(titleOf(t)) : titleOf(t)}</T>
                  {/* pinned: a filled pushpin right before the time, the same size and colour as the time */}
                  {t.muted ? <Icon name="bellOff" size={12} stroke={1.6} color={c.faint} /> : null}
                  {t.pinned ? <View style={{ marginRight: -3 }}><Icon name="pushpin" size={12} stroke={1.6} solid color={t.unread ? c.muted2 : c.faint} /></View> : null}
                  <T size={11.5} weight={t.unread ? "bold" : "regular"} color={t.unread ? c.muted2 : c.faint}>{ago(t.last_message_at)}</T>
                </Row>
                <Row gap={6}>
                  <T size={13.5} weight="regular" asis lines={1} color={c.muted2} style={{ flex: 1, marginTop: 1 }}>{preview(t)}</T>
                  {askIn.has(t.id) ? askMark : turnIn.has(t.id) ? turnMark : t.unread ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.alert }} /> : null}
                </Row>
              </View>
            </Pressable>
            </Flip>
          );
        }}
        />
        </TwoStage>
        </View>
      </View>
        {drop.down ? <Pressable accessibilityLabel="Bring the chats back up" onPress={drop.raise} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} /> : null}
      </Animated.View>
      {/* press and hold a chat: it lifts out like a post does on home, with what you can do under it (Dec 20: was a
          sheet from the bottom). folders need a text box, so "move to a folder" opens the small sheet below */}
      {drag ? (
        <View pointerEvents="box-none" style={[{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, zIndex: 60 }, Platform.OS === "web" ? ({ position: "fixed" } as object) : null]}>
          <View pointerEvents="none" style={{ position: "absolute", left: Math.max(8, Math.min(drag.x - 110, 160)), top: drag.y - 34 - 24, width: 220, height: 48, paddingHorizontal: 12, borderRadius: rad.md, flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, shadowColor: "#3A2A1C", shadowOpacity: 0.28, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, transform: [{ rotate: "-1.5deg" }] }}>
            <Icon name="chat" size={16} color={c.muted2} /><T size={15} weight="bold" asis lines={1} style={{ flex: 1 }}>{titleOf(drag.t)}</T>
          </View>
        </View>
      ) : null}
      <LiftMenu open={!!menuFor && !folderFor} onClose={() => setMenuFor(null)} onOpen={menuFor ? () => openChat(menuFor.id) : undefined}
        preview={menuFor ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 11, padding: 12, backgroundColor: c.card }}>
            {menuFor.kind === "group" && !(menuFor).class_year ? <GroupAvatar people={menuFor.members.filter((m) => m.user.id !== myId).map((m) => m.user)} size={44} /> : <Avatar name={titleOf(menuFor)} path={menuFor.kind === "dm" ? avatarOf(menuFor)?.avatar_path : null} size={44} />}
            <View style={{ flex: 1, minWidth: 0 }}>
              <T size={16} weight="bold" asis lines={1}>{titleOf(menuFor)}</T>
              <T size={13.5} asis lines={2} color={c.muted2}>{preview(menuFor)}</T>
            </View>
          </View>
        ) : null}
        items={menuFor ? [

              ...(menuFor.kind !== "org_channel" ? [{ label: menuFor.pinned ? "unpin" : "pin", icon: "pushpin" as const, onPress: async () => { const t = menuFor; setMenuFor(null); const undo = patchCache<api.ThreadRow[]>(["threads"], (ts) => ts.map((x) => (x.id === t.id ? { ...x, pinned: !t.pinned } : x))); try { await api.setChatPinned(t.id, !t.pinned); } catch (e) { undo(); toast(friendlyError(e)); } } }] : []),
              menuFor.unread
                ? { label: "read", icon: "check" as const, onPress: async () => { const t = menuFor; setMenuFor(null); try { await api.markRead(t.id); threads.refetch(); } catch (e) { toast(friendlyError(e)); } } }
                : { label: "unread", icon: "unread" as const, onPress: async () => { const t = menuFor; setMenuFor(null); try { await api.markUnread(t.id); threads.refetch(); } catch (e) { toast(friendlyError(e)); } } },
              { label: menuMuted ? "unmute" : "mute", icon: (menuMuted ? "bell" : "bellOff") as "bell", onPress: async () => { const t = menuFor; setMenuFor(null); const undo = patchCache<api.ThreadRow[]>(["threads"], (ts) => ts.map((x) => (x.id === t.id ? { ...x, muted: !menuMuted } : x))); try { await api.setChatMuted(t.id, !menuMuted); qcSocial.invalidateQueries({ queryKey: ["thread", t.id, "muted"] }); } catch (e) { undo(); toast(friendlyError(e)); } } },
              ...(menuFor.kind === "dm" ? [] : [{ label: "copy link", icon: "link" as const, onPress: async () => { const url = `https://${process.env.EXPO_PUBLIC_DOMAIN}/chat/${menuFor.id}`; setMenuFor(null); try { if (Platform.OS === "web") { await navigator.clipboard.writeText(url); toast("link copied"); } else await Share.share({ message: url }); } catch { toast("couldn't copy the link"); } } }] ),
              ...(menuFor.kind !== "org_channel" ? [{ label: "move", right: folderOf(menuFor) ?? undefined, icon: "folder" as const, onPress: () => { setFolderFor(menuFor); } }] : []),
        ] : []} />
      <Sheet open={!!folderFor} onClose={() => { setFolderFor(null); setMenuFor(null); }} title={folderFor ? titleOf(folderFor) : ""} sub="only you see your folders">
        {folderFor ? (
          <>
            <T size={13} weight="black" color={c.muted2}>folder</T>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {folderNames.map((f) => {
                const on = folderOf(folderFor) === f;
                return <Pressable key={f} onPress={async () => { try { await api.setChatFolder(folderFor.id, on ? null : f); folders.refetch(); setMenuFor(null); } catch (e) { toast(friendlyError(e)); } }} style={{ minHeight: 40, paddingHorizontal: 14, borderRadius: rad.xl, justifyContent: "center", ...pol(c, on ? c.ink : c.soft)}}><T size={13.5} weight="bold" color={on ? c.bg : c.ink} asis>{f}</T></Pressable>;
              })}
            </View>
            <Row>
              <View style={{ flex: 1, height: 46, borderRadius: rad.md, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, justifyContent: "center", paddingHorizontal: 12 }}>
                <TextInput maxFontSizeMultiplier={1.3} value={newFolder} onChangeText={setNewFolder} placeholder="new folder name" placeholderTextColor={c.ph} maxLength={24} style={{ fontSize: 16, color: c.ink, fontFamily: fonts.body }} />
              </View>
              <Button small label="add" disabled={!newFolder.trim()} onPress={async () => { try { await api.setChatFolder(folderFor.id, newFolder.trim().toLowerCase()); folders.refetch(); setMenuFor(null); } catch (e) { toast(friendlyError(e)); } }} />
            </Row>
            {folderOf(folderFor) ? <T size={13} weight="black" color={c.muted2} onPress={async () => { try { await api.setChatFolder(folderFor.id, null); folders.refetch(); setMenuFor(null); } catch (e) { toast(friendlyError(e)); } }}>take it out of {folderOf(folderFor)}</T> : null}
          </>
        ) : null}
      </Sheet>
      <Sheet open={railAdd} onClose={() => setRailAdd(false)}>
        <View>
          {([
            ["new group chat", "people", () => setPicker(true)],
            ["join an interest group", "star", () => router.push("/account?at=interests" as never)],
            ["find or start an org", "search", () => router.push(`/campus?seg=orgs&t=${Date.now()}`)],
          ] as [string, any, () => void][]).map(([label, icon, run], i) => (
            <Pressable key={label} onPress={() => { setRailAdd(false); setTimeout(run, 220); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 64, paddingHorizontal: 4, borderTopWidth: i ? 1 : 0, borderTopColor: c.div, backgroundColor: pressed && !swiping ? c.press : "transparent" })}>
              <View style={{ width: 46, height: 46, borderRadius: rad.md, ...pol(c, c.soft), alignItems: "center", justifyContent: "center" }}><Icon name={icon} size={20} color={c.ink} /></View>
              <T size={16.5} weight="semi" style={{ flex: 1 }}>{label}</T>
              <Icon name="chevron" size={13} color={c.muted} />
            </Pressable>
          ))}
        </View>
      </Sheet>
      <SpacesSheet open={spacesOpen} onClose={() => setSpacesOpen(false)} onOpenOrg={(id) => setSpace(id)} />
      <Sheet open={runOpen} onClose={() => setRunOpen(false)} title="orgs you run">
        <YourTasks onGo={() => setRunOpen(false)} />
        {run.map((m: any) => {
          const go = (path: string) => { setRunOpen(false); router.push(path as never); };
          const tile = { flex: 1, alignItems: "center", gap: 4, paddingVertical: 8, borderRadius: rad.sm, borderWidth: 1, borderColor: c.div } as const;
          return (
            <View key={m.org.id} style={{ gap: 10, padding: 12, borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card }}>
              <Pressable onPress={() => go(`/org/${m.org.id}`)} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <Avatar name={m.org.name} path={m.org.logo_path} id={m.org.id} size={44} square bg={m.org.color} />
                <View style={{ flex: 1 }}><T size={15} weight="black" asis lines={1}>{m.org.name}</T><T size={12} color={c.roseInk} asis>{m.title ?? m.role}</T></View>
                <Icon name="chevron" size={14} color={c.muted} />
              </Pressable>
              <Row gap={6}>
                <Pressable onPress={() => go(`/org/workspace/${m.org.id}`)} style={tile}><Icon name="clipboard" size={18} color={c.ink} /><T size={11} weight="bold">dashboard</T></Pressable>
                <Pressable onPress={() => go(`/org/workspace/${m.org.id}?tab=inbox&sub=announce`)} style={tile}><Icon name="megaphone" size={17} color={c.ink} /><T size={11} weight="bold">announce</T></Pressable>
                <Pressable onPress={() => go(`/org/workspace/${m.org.id}?tab=events&sub=attendance`)} style={tile}><Icon name="qr" size={17} color={c.ink} /><T size={11} weight="bold">check-in</T></Pressable>
                <Pressable onPress={() => go(`/org/workspace/${m.org.id}?tab=members`)} style={tile}><Icon name="people" size={17} color={c.ink} /><T size={11} weight="bold">people</T></Pressable>
              </Row>
            </View>
          );
        })}
      </Sheet>
      <Sheet open={outOpen} onClose={() => setOutOpen(false)} title="out now" sub="friends sharing where they are">
        {out.map((l) => (
          <View key={l.user_id} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Pressable onPress={() => { setOutOpen(false); router.push(`/u/${l.user_id}`); }}><Avatar name={l.user?.full_name ?? ""} path={l.user?.avatar_path} id={l.user?.id} size={46} /></Pressable>
            <View style={{ flex: 1 }}>
              <T size={15} weight="bold" asis lines={1}>{l.user?.full_name}</T>
              <T size={12.5} color={c.muted2} asis lines={1}>{whereText(l)} · {ago(l.updated_at)} ago</T>
            </View>
            <Pressable accessibilityLabel={`Wave at ${l.user?.full_name}`} disabled={!!waved[l.user_id]} onPress={async () => { setWaved({ ...waved, [l.user_id]: true }); try { await api.sendMessage(await api.startDm(l.user_id), "waved at you"); toast("waved"); } catch (e) { toast(friendlyError(e)); } }} style={{ height: 34, paddingHorizontal: 13, borderRadius: rad.sm, justifyContent: "center", ...pol(c, waved[l.user_id] ? c.soft : c.pink)}}><T size={13} weight="bold" color={waved[l.user_id] ? c.muted2 : c.pinkInk}>{waved[l.user_id] ? "waved" : "wave"}</T></Pressable>
            <Pressable accessibilityLabel={`Message ${l.user?.full_name}`} onPress={async () => { try { const t = await api.startDm(l.user_id); setOutOpen(false); openChat(t); } catch (e) { toast(friendlyError(e)); } }} style={{ width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", ...pol(c, c.soft)}}><Icon name="dm" size={16} color={c.ink} /></Pressable>
          </View>
        ))}
        <Pressable onPress={() => { setOutOpen(false); drop.lower(); }} style={{ height: 44, borderRadius: rad.md, ...pol(c, c.ink), alignItems: "center", justifyContent: "center" }}><T size={14.5} weight="bold" color={c.bg}>see them on the map</T></Pressable>
      </Sheet>
      <Sheet open={reqOpen} onClose={() => setReqOpen(false)} title="message requests" sub="people you aren't friends with yet · replying moves the chat to messages">
        {requests.map((t) => {
          const u = t.members.find((m) => m.user.id !== myId)?.user;
          if (!u) return null;
          return (
            <View key={t.id} style={{ gap: 8, padding: 12, borderRadius: rad.md, backgroundColor: c.card }}>
              <Pressable onPress={() => { setReqOpen(false); router.push(`/u/${u.id}`); }}><Row><Avatar name={u.full_name} path={u.avatar_path} id={u.id} size={38} /><View style={{ flex: 1 }}><T size={15} weight="bold" asis>{u.full_name}</T><T size={13} color={c.muted2} asis lines={2}>{t.last?.kind === "photo" ? "sent a photo" : t.last?.body}</T></View></Row></Pressable>
              <Row>
                <Button small kind="outline" label="block" style={{ flex: 1 }} onPress={async () => { try { await api.blockUser(u.id); threads.refetch(); toast("blocked"); } catch (e) { toast(friendlyError(e)); } }} />
                <Button small kind="outline" label="delete" style={{ flex: 1 }} onPress={async () => { try { await api.declineRequest(t.id); threads.refetch(); toast("request deleted · they aren't told"); } catch (e) { toast(friendlyError(e)); } }} />
                <Button small label="accept" style={{ flex: 1 }} onPress={async () => { try { await api.acceptRequest(t.id); threads.refetch(); setReqOpen(false); openChat(t.id); } catch (e) { toast(friendlyError(e)); } }} />
              </Row>
            </View>
          );
        })}
        {!requests.length ? <T size={14} color={c.muted2}>no requests</T> : null}
        {waiting.length ? (
          <View style={{ gap: 6 }}>
            <T size={13} weight="bold" color={c.muted2}>sent · waiting on them</T>
            {waiting.map((t) => {
              const u = t.members.find((m) => m.user.id !== myId)?.user;
              if (!u) return null;
              return (
                <Pressable key={t.id} onPress={() => { setReqOpen(false); openChat(t.id); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderRadius: rad.md, backgroundColor: pressed && !swiping ? c.press : c.card })}>
                  <Avatar name={u.full_name} path={u.avatar_path} id={u.id} size={34} />
                  <View style={{ flex: 1 }}><T size={14.5} weight="bold" asis lines={1}>{u.full_name}</T><T size={12.5} color={c.muted2} asis lines={1}>{t.last?.body ?? "sent"}</T></View>
                  <T size={12} weight="bold" color={c.muted2}>not answered</T>
                </Pressable>
              );
            })}
          </View>
        ) : null}
      </Sheet>
      <Sheet open={picker} onClose={() => setPicker(false)} title="new message">
        {picker ? <NewChat onDone={() => setPicker(false)} /> : null}
        <Button kind="soft" icon="link" label="a project linked to your orgs" onPress={() => { setPicker(false); setProj({ name: "", people: [], orgs: [] }); }} />
        <Button kind="soft" label="friends and requests" onPress={() => { setPicker(false); openFriends(); }} />
      </Sheet>
      <Sheet open={guideOpen} onClose={() => setGuideOpen(false)}>
        <View style={{ gap: 12 }}>
          <SpaceAvatar bg={c.coral} label={incYY} size={56} />
          <T size={24} weight="display">help the class of {incYY}</T>
          <T size={14} color={c.muted2}>incoming students get a class chat. guides answer questions in #ask-upperclassmen. no dms, no schedule.</T>
          <View style={{ padding: 14, borderRadius: rad.lg, backgroundColor: c.card, gap: 8 }}>
            <Row gap={6} style={{ flexWrap: "wrap" }}><T size={14}>· you show up with a</T><View style={{ paddingHorizontal: 8, height: 22, borderRadius: 11, backgroundColor: c.blue, justifyContent: "center" }}><T size={12} weight="black" color={c.blueInk}>guide{me.data?.class_year ? " · '" + String(me.data.class_year).slice(2) : ""}</T></View><T size={14}>tag</T></Row>
            <T size={14}>· incoming students see your first name and year</T>
            <T size={14}>· you're thanked and step out after the first week of their classes</T>
            <T size={14}>· mute it or leave anytime from the {incYY} icon</T>
          </View>
          <Button kind="blue" label="join as a guide" onPress={async () => { try { const t = await api.joinAsGuide(); setGuideOpen(false); inc.refetch(); threads.refetch(); openChat(t); } catch (e) { toast(friendlyError(e)); } }} />
          <T size={14} weight="bold" color={c.muted2} center onPress={() => { setGuideOpen(false); setGuideHidden(true); AsyncStorage.setItem("rally.guide.hide", "1").catch(() => {}); }}>not now</T>
          <T size={12} color={c.muted2} center>not now hides the {incYY} icon. you can turn it back on anytime in settings.</T>
        </View>
      </Sheet>
      <Sheet open={!!proj} onClose={() => setProj(null)} title="new project" sub="a chat for getting one thing done. link your orgs and their members can find it and join.">
        {proj ? (
          <>
            <View style={{ height: 48, borderRadius: rad.md, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, justifyContent: "center", paddingHorizontal: 12 }}>
              <TextInput maxFontSizeMultiplier={1.3} value={proj.name} onChangeText={(v) => setProj({ ...proj, name: v.slice(0, 60) })} placeholder="what's it for? · e.g. spring fest leads" placeholderTextColor={c.ph} style={{ fontSize: 16, color: c.ink, fontFamily: fonts.body }} />
            </View>
            {(orgs.data ?? []).length ? <T size={13} weight="black" color={c.muted2}>link orgs · optional</T> : null}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {((orgs.data ?? []) as any[]).map((m) => { const on = proj.orgs.includes(m.org.id); return (
                <Pressable key={m.org.id} onPress={() => setProj({ ...proj, orgs: on ? proj.orgs.filter((x) => x !== m.org.id) : [...proj.orgs, m.org.id] })} style={{ flexDirection: "row", alignItems: "center", gap: 6, height: 36, paddingLeft: 4, paddingRight: 11, borderRadius: rad.md, ...pk(c, !!(on))}}>
                  <Avatar name={m.org.name} path={m.org.logo_path} id={m.org.id} size={26} square bg={m.org.color} /><T size={13} weight="bold" asis color={on ? c.bg : c.ink}>{m.org.name}</T>
                </Pressable>
              ); })}
            </View>
            <T size={13} weight="black" color={c.muted2}>add people</T>
            {(friends.data ?? []).map((f) => { const on = proj.people.includes(f.id); return (
              <Pressable key={f.id} onPress={() => setProj({ ...proj, people: on ? proj.people.filter((x) => x !== f.id) : [...proj.people, f.id] })} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 5 }}>
                <Avatar name={f.full_name} path={f.avatar_path} id={f.id} size={36} />
                <T size={15} weight="bold" asis style={{ flex: 1 }}>{f.full_name}</T>
                <View style={{ width: 24, height: 24, borderRadius: 12, ...(on ? polishedInk(c) : polished(c)), alignItems: "center", justifyContent: "center" }}>{on ? <Icon name="check" size={12} color={c.bg} stroke={3} /> : null}</View>
              </Pressable>
            ); })}
            <Button label="start the project" disabled={proj.name.trim().length < 2} onPress={async () => { try { const t = await api.createProject(proj.name.trim(), proj.people, proj.orgs); setProj(null); threads.refetch(); openChat(t); } catch (e) { toast(friendlyError(e)); } }} />
          </>
        ) : null}
      </Sheet>
    </TabIn>
    </MaybeShade>
    </View>
    {wide ? <ChatBeside map={<MapPane embedded open={false} times={false} reveal={BARE_MAP} />} onChat={openChat} onSearch={(from) => { setFrom(from); setFinding(true); }} person={space ? null : (() => { const t = all.find((x) => x.id === (beside?.space === "dm" ? beside.id : here())); return t?.kind === "dm" ? t.members.find((m) => m.user.id !== myId)?.user.id ?? null : null; })()} ready={threads.isFetched} space={space} id={beside?.space === (space ?? "dm") ? beside.id : here()} channel={all.find((t) => t.id === (beside?.space === (space ?? "dm") ? beside.id : here())) ?? null} people={space && !isSpaceKey(space) ? undefined : all.find((t) => t.id === (beside?.space === (space ?? "dm") ? beside.id : here()) && t.kind === "group")?.members.map((m) => m.user)} /> : null}
    </View>
    </>
  );
}
