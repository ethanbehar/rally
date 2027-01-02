import { CAMPUS_COL, CampusMenu } from "@/components/CampusFrame";
import { CampusGlance } from "@/components/CampusGlance";
import { openFriends } from "@/lib/friendsPop";
import { SimButton, SimCard, SimLoop, useCampusSim } from "@/components/CampusSim";
import { column, useWide } from "@/lib/wide";
import { isHelp } from "@/lib/bookKinds";
import { useUnlocks } from "@/hooks/unlocks";
import { Tag } from "@/components/Tag";
import { keyboardNow } from "@/lib/keyboardNow";
import { pol, polished, cardFill } from "@/lib/frost";
import { OrgListCard } from "@/components/OrgListCard";
import { rankBy, scorer, signals } from "@/lib/signals";
import { LINES } from "@/lib/duck";
import { TraditionsList } from "../traditions";
import { searchInterests } from "@/lib/interests";
import { found } from "@/lib/fold";
import { Image } from "expo-image";
import { swapSoon } from "@/lib/format";
import { LocalExplore } from "@/components/Local";
import { WentHost, WentNudge, coverOf } from "@/components/Activities";
import { QuestBanner } from "@/components/Quests";
import { openCheckIn, useScope } from "@/lib/scope";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { FreshSheet } from "@/components/CampusSheets";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, FlatList, Platform, Pressable, ScrollView, TextInput, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { LinearGradient } from "expo-linear-gradient";
import { TaskCard } from "@/components/FeedCards";
import { Icon, type IconName } from "@/components/Icon";
import { OrgBanner } from "@/components/OrgBanner";
import { Appear, Avatar, BANNERS, Button, Empty, Logo, Row, Bounce, T, TabIn, BannerBack } from "@/components/ui";
import { useListings, useDeals, useFeed, useOrgs, useSchool, useServices, useSuggestions, useMyOrgs, useMe } from "@/hooks/data";
import { when } from "@/lib/format";
import { publicUrl } from "@/lib/supabase";
import * as api from "@/lib/api";
import { dollars, taskPay } from "@/lib/taskFlow";
import { useQuery } from "@tanstack/react-query";
import { navGone, navHide, onCampusSearch, onNavScroll, onStatusTap, onTabReset, setCampusInCat } from "@/lib/nav";
import { MAP_ON_CAMPUS } from "@/lib/flags";
import { SearchPanel, type SearchFrom, type SearchSection } from "@/components/SearchPanel";
import { useDrop } from "@/components/gestures";
import { ThingsCatalog } from "@/components/Things";
import { TownOverview } from "@/components/TownOverview";
import { finds } from "@/lib/format";
import { CatBanner, TOWN_TABS, goCat, nextCat, useCampusCats } from "@/components/CampusCats";
import { MapPane } from "../map";
import { heroGradient, shadow, useColors, rad, fx } from "@/lib/theme";

type Seg = "home" | "activities" | "events" | "places" | "orgs" | "tasks" | "people";
// swiping left inside a section walks through these and round again; swiping right closes the section
const CAT_PLACES = (city?: string | null) => "around " + (city ?? "town").split(",")[0].toLowerCase();

/** Is this time on the day that's `d` days from today? */
const sameDay = (iso: string, d: number) => { const a = new Date(iso), b = new Date(Date.now() + d * 864e5); return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); };

/** The school's wall of marks, as a widget beside orgs: how many marks, and a way to add yours. */


const talentPic = (p: string) => (/^https?:/.test(p) ? p : publicUrl("media", p)!);
const cream = fx.cream;
const SH = { textShadowColor: "rgba(20,14,10,0.45)", textShadowRadius: 6, textShadowOffset: { width: 0, height: 1 } };
const FILL = { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 } as const;
const WASH: [string, string, string][] = [[fx.washSlate, fx.washSage, fx.washTan], [fx.washMint, fx.washStone, fx.washClay], [fx.washLav, fx.washMist, fx.washOlive], ["#B79A8E", "#A3A79B", fx.washTeal]];

export default function Campus() {
  const c = useColors();
  const town = useScope() === "town";
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ seg?: Seg; t?: string; town?: "places" | "things" | "traditions" }>();
  const [segIn, setSeg] = useState<Seg>(params.seg ?? "home");
  // a link here from another tab ("find an org") opens its section even though this page is already up; `t` makes
  // the same link work a second time
  useEffect(() => { if (params.seg) setSeg(params.seg); }, [params.seg, params.t]);
  // and the address follows the page: leaving a category (back, a swipe) clears it from the address, so a redraw or a
  // return to this tab can't read the old one and open it again
  useEffect(() => {
    if ((params.seg ?? "home") === segIn) return;
    router.setParams({ seg: segIn === "home" ? undefined : segIn, t: undefined } as never);
  }, [segIn]);   // eslint-disable-line react-hooks/exhaustive-deps
  const [q, setQ] = useState("");
  const [finding, setFinding] = useState(false);
  const [freshAt, setFreshAt] = useState<number | null>(null);
  const [menu, setMenu] = useState(false);
  const [hotStart, setHotStart] = useState(0);
  const hotRef = useRef<import("react").ComponentRef<typeof ScrollView>>(null);
  const [orgCat, setOrgCat] = useState("all");
  // the org catalog: its own search box, and an order
  const [orgQ, setOrgQ] = useState("");
  const [orgSort, setOrgSort] = useState<"active" | "big" | "az" | "new">("active");
  const [sortOpen, setSortOpen] = useState(false);
  // what you do in rally (opens, saves, follows, who you interact with) and what's trending: orders search and lists here
  const sig = useQuery({ queryKey: ["signals"], queryFn: () => signals(), staleTime: 10 * 60_000 });
  const sc = scorer(sig.data ?? undefined);
  const friendsIn = useQuery({ queryKey: ["friendsInOrgs"], queryFn: api.friendsInOrgs, staleTime: 300_000 });
  const boardOn = useQuery({ queryKey: ["feature", "orgboard"], queryFn: () => api.featureOn("orgboard"), staleTime: 600_000 });
  const mineOrgs = useMyOrgs();
  const meQ = useMe();
  const [evDay, setEvDay] = useState<number | null>(null);   // events: a day of the coming week (0 = today), or everything
  const feed = useFeed();
  const orgs = useOrgs();
  const people = useSuggestions();
  const topPlace = useQuery({ queryKey: ["housing", "places", "top", ""], queryFn: () => api.housingPlaces("top", ""), staleTime: 10 * 60_000, select: (l) => l.find((p) => p.stats.n > 0) ?? null });
  const opps = useQuery({ queryKey: ["opportunities"], queryFn: api.opportunities, staleTime: 5 * 60_000 });
  const school = useSchool();
  const local = useQuery({ queryKey: ["localPlaces"], queryFn: api.localPlaces });
  const acts = useQuery({ queryKey: ["activities"], queryFn: api.activities });
  const campusOn = useUnlocks().on("campus");   // traditions come with "the whole campus"
  const [townView, setTownView] = useState<"all" | "places" | "things" | "traditions">("all");   // "all": a shelf of each part on one page
  useEffect(() => { if (params.town) setTownView(params.town); }, [params.town, params.t]);
  const [pageX, setPageX] = useState<Animated.Value | null>(null);   // how far a category page is dragged aside
  const services = useServices();
  const talent_ = useQuery({ queryKey: ["creators", null], queryFn: () => api.creatorsList(null), staleTime: 60_000 });
  const helpSv = (services.data ?? []).filter((x) => x.category !== "photo" && x.category !== "music");
  const talent = (talent_.data ?? []).filter((x) => !isHelp(x.kind));
  const deals = useDeals();
  // which optional pages have anything in them here: empty ones stay out of the menu and search until they do
  const pages = useQuery({ queryKey: ["pageCounts"], queryFn: api.pageCounts, staleTime: 10 * 60_000 });
  const searchRef = useRef<import("react").ComponentRef<typeof TextInput>>(null);
  useFocusEffect(useCallback(() => { onStatusTap(() => pageRef.current?.scrollTo({ y: 0, animated: true })); return () => onStatusTap(null); }, []));
  useFocusEffect(useCallback(() => {
    onTabReset(() => { setSeg("home"); setQ(""); setMenu(false); setHotStart(0); setFreshAt(null); searchRef.current?.blur(); requestAnimationFrame(() => pageRef.current?.scrollTo({ y: 0, animated: true })); });
    return () => onTabReset(null);
  }, []));
  // the last few things you searched, kept on this phone
  const [recent, setRecent] = useState<string[]>([]);
  const pageY = useRef(new Animated.Value(0)).current;   // pulled past the top, the banner stretches to fill the gap
  // ---- the map lives behind this tab (see flags.ts): a strip of it shows above the campus card; pulled down, the
  // card leaves the screen, the map takes over and the tab bar slides away with it ----
  const { height: winH, width: winW } = useWindowDimensions();
  const wideWin = useWide();
  const CARD_TOP = Math.max(insets.top - 12, 6) + 118;
  const MAP_FULL = (winH || 800) - CARD_TOP + 40;
  const [mapOpen, setMapOpen] = useState(false);
  const gone = (to: number) => Animated.timing(navGone, { toValue: to, duration: 320, useNativeDriver: false }).start();
  const drop = useDrop(MAP_FULL, () => { setMapOpen(true); gone(1); }, () => { setMapOpen(false); gone(0); });
  const dropRef = useRef(drop); dropRef.current = drop;
  useFocusEffect(useCallback(() => () => { if (MAP_ON_CAMPUS && dropRef.current.down) { dropRef.current.raise(); navGone.setValue(0); } }, []));
  const bandMid = Math.round(CARD_TOP / 2) + 14;
  useEffect(() => { AsyncStorage.getItem("rally.searches").then((v) => v && setRecent(JSON.parse(v))).catch(() => {}); }, []);
  const pageRef = useRef<import("react").ComponentRef<typeof ScrollView>>(null);
  useEffect(() => { onCampusSearch(() => { setFrom(null); (keyboardNow(), setFinding(true)); }); return () => onCampusSearch(null); }, []);
  const match = (s?: string | null) => found(s, q);

  const data = useMemo(() => {
    const seg = segIn === "home" ? "events" : segIn;
    const items = feed.data ?? [];
    if (seg === "events") { const r = items.filter((i) => i.type === "event").map((i: any) => i.event).filter((e: any) => match(e.title) || match(e.location_name) || match(e.org?.name)).sort((a: any, b: any) => a.starts_at.localeCompare(b.starts_at)); return q.trim() ? rankBy(r, (e: any) => sc.org(e.org_id) + sc.trending(`event:${e.id}`) + 0.5 * sc.person(e.host_user_id)) : r; }
    if (seg === "tasks") return items.filter((i) => i.type === "task").map((i: any) => i.task).filter((t: any) => match(t.title));
    if (seg === "orgs") {
      // the order is for you: orgs your friends are in first, then ones that fit what you said you're into, then the
      // biggest. searching puts it back in a-z
      const fin = friendsIn.data ?? {}, likes = ((meQ.data)?.interests ?? []) as string[];
      const fits = (o: any) => likes.some((k) => `${o.category ?? ""} ${o.name} ${o.tagline ?? ""}`.toLowerCase().includes(String(k).toLowerCase()));
      // plus what you've been opening and saving: an org whose events you keep looking at moves up
      const score = (o: any) => (fin[o.id]?.length ?? 0) * 100 + (fits(o) ? 40 : 0) + 30 * sc.orgFit(o) + Math.min(30, Number(o.members?.[0]?.count ?? 0));
      const rows = (orgs.data ?? []).filter((o) => match(o.name) || match(o.category) || match(o.tagline));
      return q.trim() ? rankBy(rows, (o: any) => sc.orgFit(o)) : [...rows].sort((a: any, b: any) => score(b) - score(a) || a.name.localeCompare(b.name));
    }
    if (seg === "activities") return [];
    return (people.data ?? []).filter((p: any) => match(p.full_name) || match(p.major));
  }, [segIn, q, feed.data, orgs.data, people.data, friendsIn.data, meQ.data]);
  const seg = segIn; // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setCampusInCat(segIn !== "home"); }, [segIn]);
  useEffect(() => () => setCampusInCat(false), []);

  const items = feed.data ?? [];
  const trending = items.filter((i: any) => i.type === "event" && i.total >= 2 && new Date(i.event.starts_at).getTime() > Date.now()).sort((x: any, y: any) => y.total - x.total).slice(0, 3);
  const events = items.filter((i) => i.type === "event").map((i: any) => i.event).sort((x: any, y: any) => x.starts_at.localeCompare(y.starts_at));
  const tasks = items.filter((i) => i.type === "task").map((i: any) => i.task);
  const weekAgo = Date.now() - 7 * 864e5;
  const fresh = [
    ...(orgs.data ?? []).filter((o) => new Date(o.created_at).getTime() > weekAgo).map((o) => ({ key: "o" + o.id, tag: "org", title: o.name, go: `/org/${o.id}`, photo: publicUrl("media", ((o).page as api.OrgPage | null)?.banner_path) })),
    ...events.filter((e: any) => new Date(e.created_at).getTime() > weekAgo).map((e: any) => ({ key: "e" + e.id, tag: "new", title: e.title, go: `/event/${e.id}`, photo: publicUrl("media", e.cover_path) })),
    ...(services.data ?? []).slice(0, 4).map((x) => ({ key: "s" + x.id, tag: x.category, title: x.title, go: `/service/${x.id}` })),
  ].slice(0, 10) as { key: string; tag: string; title: string; go: string; photo?: string | null }[];
  const banner = school.data?.banner_path ?? null;
  const showHome = seg === "home" && !q.trim();
  const listSeg: Exclude<Seg, "home"> = seg === "home" ? "events" : seg;
  const cats = useCampusCats(CAT_PLACES(school.data?.city));
  const CAT: Record<Exclude<Seg, "home">, { title: string; sub: string; action: string; icon: any; act: () => void }> = {
    activities: { title: "activities", sub: "things to do around here", action: "your list", icon: "save", act: () => router.push("/list") },
    events: { title: "events", sub: "what's on this week", action: "post one", icon: "plus", act: () => router.push("/compose?kind=event" as never) },
    places: { title: CAT_PLACES(school.data?.city), sub: "places, and things to do at them", action: "add one", icon: "plus", act: () => router.push("/compose?kind=list&what=place" as never) },
    orgs: { title: "orgs", sub: "clubs, chapters and groups on rally", action: "start an org", icon: "plus", act: () => router.push("/org/new") },
    tasks: { title: "tasks", sub: "get paid to help out", action: "post a task", icon: "plus", act: () => router.push("/compose?kind=task" as never) },
    people: { title: "people", sub: "find classmates", action: "invite", icon: "addfriend", act: () => router.push("/you") },
  };
  // student groups (anyone can join, no officers needed) get their own chip so they're easy to find
  const hasGroups = (orgs.data ?? []).some((o: any) => o.student_group && o.listed !== false);
  const orgCats = [...new Set((orgs.data ?? []).map((o) => o.category).filter(Boolean))].slice(0, 12) as string[];
  type Hot = { id: string; title: string; sub?: string; tag?: string; photo: string | null; go: string; wash: number; n?: number; logo?: { name: string; path?: string | null; bg?: string | null; id: string } };
  // the same "trending" list drives the swipeable tile on the hub and the carousel at the top of the expanded page
  const hotFor = (key: Exclude<Seg, "home">): Hot[] =>
    key === "events" ? items.filter((i: any) => i.type === "event" && new Date(i.event.starts_at).getTime() > Date.now() - 3 * 3600e3).sort((x: any, y: any) => ((y.total ?? 0) + (y.trending ? 50 : 0)) - ((x.total ?? 0) + (x.trending ? 50 : 0)) || x.event.starts_at.localeCompare(y.event.starts_at)).slice(0, 6)
      .map((i: any, k) => ({ id: i.event.id, title: i.event.title, sub: [i.event.location_name, when(i.event.starts_at)].filter(Boolean).join(" · "), tag: i.total ? `${i.total} going` : i.event.org?.name, photo: publicUrl("media", i.event.cover_path), go: `/event/${i.event.id}`, wash: k % 4, n: i.total ?? 0 }))
    : key === "orgs" ? [...(orgs.data ?? [])].sort((x: any, y: any) => (Number(y.members?.[0]?.count ?? 0) + (friendsIn.data?.[y.id]?.length ?? 0) * 5 + (y.page?.banner_path ? 3 : 0)) - (Number(x.members?.[0]?.count ?? 0) + (friendsIn.data?.[x.id]?.length ?? 0) * 5 + (x.page?.banner_path ? 3 : 0)) || y.created_at.localeCompare(x.created_at)).slice(0, 6)
      .map((o: any, k) => ({ id: o.id, title: o.name, sub: [o.tagline ?? o.category, `${Number(o.members?.[0]?.count ?? 0)} members`].filter(Boolean).join(" · "), tag: o.category, photo: publicUrl("media", o.page?.banner_path), go: `/org/${o.id}`, wash: k % 4, logo: { name: o.name, path: o.logo_path, bg: o.color, id: o.id } }))
    : key === "tasks" ? [...tasks].sort((x: any, y: any) => y.pay_cents - x.pay_cents).slice(0, 6)
      .map((t: any, k) => ({ id: t.id, title: t.title, sub: [t.due_at ? when(t.due_at) : null, t.location_name ?? t.from_name].filter(Boolean).join(" · "), tag: taskPay(t), photo: null, go: `/task/${t.id}`, wash: k % 4 }))
    : key === "activities" ? (acts.data ?? []).filter((a) => coverOf(a)).slice(0, 6)
      .map((a, k) => ({ id: a.id, title: a.label, sub: [a.place, a.area].filter(Boolean).join(" · "), tag: a.went ? `${a.went} went` : undefined, photo: coverOf(a), go: "", wash: k % 4, n: a.up }))
    : key === "places" ? [...(local.data ?? [])].filter((pl) => pl.image_path && pl.category !== "other").sort((x, y) => (y.likes + y.went) - (x.likes + x.went)).slice(0, 6)
      .map((pl, k) => ({ id: pl.id, title: pl.name, sub: [pl.kind ?? pl.category, pl.area].filter(Boolean).join(" · "), tag: pl.went ? `${pl.went} went` : undefined, photo: publicUrl("media", pl.image_path), go: "", wash: k % 4, n: pl.likes }))
    : [];
  const hot = hotFor(listSeg);
  const openAt = (key: Exclude<Seg, "home">, i: number) => { setHotStart(i); setSeg(key); };

  /** The strip across the top of every tile: name, how many, and a chevron. */
  // widgets, like a phone home screen: all the same size, two to a row, nearly square
  // a soft shadow under the strip's words so they read on any photo sliding under them
  /** A photo tile you can swipe through: the trending few, then an arrow to see them all. Tapping one opens the
   *  expanded page with that one up first. */
  /** A paper tile: its own content under the strip. */
  const sublets = useListings("sublet");
  const greeks = (orgs.data ?? []).filter((o) => o.kind === "greek").slice(0, 6);
  const greekIds = new Set((orgs.data ?? []).filter((o) => o.kind === "greek").map((o) => o.id));
  const rush = items.filter((i: any) => i.type === "event" && greekIds.has(i.event?.org_id) && /rush|recruit|bid day|bid night/i.test(i.event?.title ?? "")
    && new Date(i.event.starts_at).getTime() > Date.now() - 3 * 864e5 && new Date(i.event.starts_at).getTime() < Date.now() + 21 * 864e5);
  // what's new this week, for the little pink "2 new" on each tile
  const wk = Date.now() - 7 * 864e5;
  const newer = (xs: { created_at: string }[] | undefined) => (xs ?? []).filter((x) => new Date(x.created_at).getTime() > wk).length;
  const lords = useQuery({ queryKey: ["landlords"], queryFn: api.landlords });
  const short = (n?: string | null) => { const [a, b] = (n ?? "").split(" "); return b ? `${a} ${b[0]}` : a ?? ""; };

  // the search page grows out of the bar that was tapped
  const barRef = useRef<import("react").ComponentRef<typeof View>>(null);
  const [from, setFrom] = useState<SearchFrom | null>(null);
  const openSearch = () => { const b = barRef.current; if (!b?.measureInWindow) { setFrom(null); (keyboardNow(), setFinding(true)); return; } b.measureInWindow((x, y, w, h) => { setFrom({ x, y, w, h }); (keyboardNow(), setFinding(true)); }); };
  const searchBar = (
    <View style={{ gap: 8 }}>
    <View ref={barRef} style={{ height: 48, borderRadius: rad.md, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, backgroundColor: c.glassBar, shadowColor: fx.shadowDeep, shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 2 }, ...(Platform.OS === "web" ? ({ backdropFilter: "blur(14px)", WebkitBackdropFilter: "blur(14px)" } as object) : {}) }}>
      <Icon name="search" size={18} color={c.muted2} />
      <Pressable accessibilityRole="search" accessibilityLabel="Search campus" onPress={openSearch} style={{ flex: 1, height: 48, justifyContent: "center" }}>
        <T size={16} color={c.ph} lines={1}>search events, orgs, places</T>
      </Pressable>
      <Pressable accessibilityLabel="Open the map" onPress={() => (MAP_ON_CAMPUS ? drop.lower() : router.push("/map"))} hitSlop={6} style={{ marginLeft: 6 }}><Icon name="map" size={19} color={c.ink} /></Pressable>
    </View>
    </View>
  );
  // the search panel: suggestions while it's empty, grouped results as you type
  const has = (t: string, ...xs: (string | null | undefined)[]) => xs.some((x) => !!x && found(x, t));
  const evRow = (e: any) => ({ key: "e" + e.id, title: e.title, sub: [when(e.starts_at), e.location_name].filter(Boolean).join(" · "), photo: e.cover_path ? publicUrl("media", e.cover_path) : null, icon: "cal" as const, onPress: () => router.push(`/event/${e.id}`) });
  const orgRow = (o: any) => ({ key: "o" + o.id, title: o.name, sub: o.tagline ?? o.category, avatar: { name: o.name, path: o.logo_path, square: true, bg: o.color }, onPress: () => router.push(`/org/${o.id}`) });
  const personRow = (p: any) => ({ key: "p" + p.id, title: p.full_name, sub: p.major ?? null, avatar: { name: p.full_name, path: p.avatar_path }, onPress: () => router.push(`/u/${p.id}`) });
  const upcoming = events.filter((e: any) => new Date(e.starts_at).getTime() > Date.now() - 3 * 36e5);
  const placesAll = (Array.isArray(local.data) ? local.data : []) as api.LocalPlace[];
  const suggest: SearchSection[] = [
    { title: "browse", chips: true, items: ([["events", "cal", "events"], ["orgs", "people", "orgs"], ["places", "pin", "around " + (school.data?.city ?? "town").split(",")[0].toLowerCase()], ["tasks", "check", "tasks"], ["people", "social", "people"] ] as const).map(([k, icon, label]) => ({ key: "b" + k, title: label, icon, onPress: () => { setHotStart(0); setSeg(k as Seg); } })) },
    { title: "people you may know", faces: true, items: (people.data ?? []).slice(0, 12).map(personRow) },
    { title: "trending this week", items: (trending.length ? trending.map((i: any) => i.event) : upcoming.slice(0, 3)).map(evRow) },
    { title: "orgs to check out", items: rankBy((orgs.data ?? []).filter((o: any) => o.listed !== false && !sc.org(o.id)), (o: any) => sc.cat(o.category)).slice(0, 4).map(orgRow) },
  ];
  const evFit = (e: any) => 1.5 * sc.org(e.org_id) + sc.person(e.host_user_id) + sc.trending(`event:${e.id}`) + 0.5 * Math.min(2, sc.friends(`event:${e.id}`)) + 0.5 * sc.cat(e.org?.category);
  const results = (t: string): SearchSection[] => [
    // the smaller pages: found by searching for them rather than a row of links nobody taps
    { title: "pages", items: (([["study spots", "/study", "cap"], ["opportunities", "/opportunities", "star"], ["find people", "#people", "people"], ["move-out swap", "/market?kind=item", "box"], ["start an org", "/org/new", "plus"], ["campus guide", "/guide", "map"]] as const)
      .filter(([l]) => !pages.data || !({ "study spots": !pages.data.study, opportunities: !pages.data.opportunities, "move-out swap": (pages.data.items ?? 0) < 8 && !swapSoon() } as Record<string, boolean>)[l])
      .filter(([l]) => l.includes(t.trim().toLowerCase()) || t.trim().length > 2 && l.split(" ").some((w) => w.startsWith(t.trim().toLowerCase())))
      .map(([l, to, icon]) => ({ key: "p" + l, title: l, sub: "", icon: icon as IconName, onPress: () => (to === "#people" ? setSeg("people") : router.push(to as never)) }))) },
    { title: "interests", items: searchInterests(t).slice(0, 3).map((x) => ({ key: "i" + x, title: x, sub: "people into it, and its board", icon: "star" as const, onPress: () => router.push(`/interest/${encodeURIComponent(x)}` as never) })) },
    { title: "events", items: rankBy(upcoming.filter((e: any) => has(t, e.title, e.location_name, e.org?.name)), evFit).slice(0, 6).map(evRow) },
    { title: "orgs", items: rankBy((orgs.data ?? []).filter((o: any) => has(t, o.name, o.category, o.tagline)), (o: any) => sc.orgFit(o)).slice(0, 6).map(orgRow) },
    { title: "people", items: rankBy((people.data ?? []).filter((p: any) => has(t, p.full_name, p.major)), (p: any) => sc.person(p.id)).slice(0, 6).map(personRow) },
    { title: "places", items: placesAll.filter((x) => has(t, x.name, x.category, x.area, ...(x.tags ?? []))).slice(0, 5).map((x) => ({ key: "l" + x.id, title: x.name, sub: [x.category, x.area].filter(Boolean).join(" · "), photo: (x.cover?.path ?? x.image_path) ? publicUrl("media", x.cover?.path ?? x.image_path) : null, icon: "pin" as const, onPress: () => { setHotStart(0); setSeg("places"); } })) },
    { title: "tasks", items: rankBy(tasks.filter((x: any) => has(t, x.title)), (x: any) => sc.person(x.poster_id)).slice(0, 4).map((x: any) => ({ key: "t" + x.id, title: x.title, sub: x.location_name ?? null, icon: "check" as const, onPress: () => router.push(`/task/${x.id}`) })) },
    { title: "services", items: (services.data ?? []).filter((x) => has(t, x.title, x.category)).slice(0, 4).map((x) => ({ key: "s" + x.id, title: x.title, sub: x.provider?.full_name ?? x.category, icon: "star" as const, onPress: () => router.push(`/service/${x.id}`) })) },
  ];
  const townName = "around " + (school.data?.city ?? "town").split(",")[0].toLowerCase();
  const media = (p?: string | null) => publicUrl("media", p ?? null);
  const hotOrgs = hotFor("orgs").map((h) => (orgs.data ?? []).find((o) => o.id === h.id)), listedOrgs = (orgs.data ?? []).filter((o: any) => o.listed !== false).sort((x: any, y: any) => Number(!!y.page?.banner_path) - Number(!!x.page?.banner_path) || Number(y.members?.[0]?.count ?? 0) - Number(x.members?.[0]?.count ?? 0));
  const rows: Row3[] = [
    { title: "events", n: upcoming.length, all: () => setSeg("events"), live: true, post: () => CAT.events.act(), none: "nothing on yet", pics: [...upcoming].sort((x: any, y: any) => Number(!!y.cover_path) - Number(!!x.cover_path)).slice(0, 8).sort((x: any, y: any) => x.starts_at.localeCompare(y.starts_at)).map((e: any) => ({ id: e.id, name: e.title, sub: when(e.starts_at), img: media(e.cover_path), big: String(new Date(e.starts_at).getDate()), face: e.org ? { path: e.org.logo_path, name: e.org.name, square: true, bg: e.org.color } : undefined, go: () => router.push(`/event/${e.id}`) })) },
    { title: "orgs", n: (orgs.data ?? []).length, fresh: newer(orgs.data), all: () => setSeg("orgs"), post: () => CAT.orgs.act(), none: "none yet", pics: [...hotOrgs, ...listedOrgs].filter((o: any, i, l) => o && l.findIndex((x: any) => x?.id === o.id) === i).slice(0, 8).map((o: any) => ({ id: o.id, name: o.name, sub: o.category, img: media(o.page?.banner_path), face: { path: o.logo_path, square: true, bg: o.color }, back: o.page?.banner_path ? undefined : <OrgBanner org={o} banner={null} />, go: () => router.push(`/org/${o.id}`) })) },
    { title: townName, n: local.data?.length ?? 0, fresh: newer(deals.data), all: () => setSeg("places"), post: () => CAT.places.act(), none: "none yet", pics: hotFor("places").slice(0, 8).map((h) => { const p = (local.data ?? []).find((x) => x.id === h.id); return { id: h.id, name: h.title, sub: p?.acts?.[0]?.label ?? p?.area ?? "", img: h.photo, go: () => (h.go ? router.push(h.go as never) : setSeg("places")) }; }) },
    { title: "tasks", n: tasks.length, all: () => setSeg("tasks"), live: true, post: () => CAT.tasks.act(), none: "nothing to do yet", pics: [...tasks].sort((x: any, y: any) => y.pay_cents - x.pay_cents).slice(0, 8).map((t: any) => ({ id: t.id, name: t.title, sub: t.location_name ?? "", img: media(t.photo_path ?? null), big: taskPay(t), tint: c.denim, go: () => router.push(`/task/${t.id}`) })) },
    { title: "services", n: helpSv.length, fresh: newer(helpSv as any), all: () => router.push("/services" as never), post: () => router.push("/compose?kind=list&what=service" as never), none: "none yet", pics: helpSv.slice(0, 8).map((x: any) => ({ id: x.id, name: x.title, sub: `${short(x.provider?.full_name)}${x.price_cents ? ` · ${dollars(x.price_cents)}` : ""}`, img: media(x.photo_paths?.[0]), face: { path: x.provider?.avatar_path, name: x.provider?.full_name }, go: () => router.push(`/service/${x.id}` as never) })) },
    ...(talent.length ? [{ title: "creators", n: talent.length, all: () => router.push("/talent" as never), none: "", pics: talent.slice(0, 8).map((x) => ({ id: x.id, name: short(x.full_name), sub: api.doesLabel(x), img: x.cover ? talentPic(x.cover) : null, face: { path: x.avatar_path, name: x.full_name }, go: () => router.push(`/c/${x.handle}` as never) })) }] : []),
  ];
  // what's on each card: something just posted or the one people like most, whichever is ahead. being new is worth a few people and
  // wears off over four days, so a card moves on by itself and a real hit still holds its place
  const WHY: Record<string, string> = { events: "trending", orgs: "trending", [townName]: "most liked", tasks: "pays the most" };
  const going = Object.fromEntries(items.filter((i: any) => i.type === "event").map((i: any) => [i.event.id, (i.total ?? 0) + (i.trending ? 4 : 0)])), byId = (l: any[] | undefined) => Object.fromEntries((l ?? []).map((x) => [x.id, x]));
  const SCORE: Record<string, [Record<string, any>, (x: any) => number]> = { events: [byId(upcoming), (e) => going[e.id] ?? 0], orgs: [byId(orgs.data), (o) => Number(o.members?.[0]?.count ?? 0) / 4 + (friendsIn.data?.[o.id]?.length ?? 0)], tasks: [byId(tasks), (t) => t.pay_cents / 1000], housing: [byId(sublets.data), () => 0], services: [byId(helpSv), () => 0] };
  for (const r of rows) {
    r.why = WHY[r.title]; const s = SCORE[r.title]; if (!s || !r.pics.length) continue;
    const isNew = (x: any) => (x?.created_at ? 6 * Math.max(0, 1 - (Date.now() - new Date(x.created_at).getTime()) / (4 * 864e5)) : 0), worth = (p: { id: string }) => { const x = s[0][p.id]; return x ? s[1](x) + isNew(x) : -1; };
    const top = [...r.pics].sort((a, b) => worth(b) - worth(a))[0], x = s[0][top.id]; r.pics = [top, ...r.pics.filter((p) => p.id !== top.id)];
    r.heat = Math.min(12, worth(top)) + Math.min(6, r.pics.filter((p) => isNew(s[0][p.id]) > 0).length);
    if (x && isNew(x) > s[1](x)) r.why = "new"; else if (r.title === "tasks" && top.id !== [...tasks].sort((a: any, b: any) => b.pay_cents - a.pay_cents)[0]?.id) r.why = undefined;
  }
  // the best thing in each of the three busiest categories. a picture counts for a little
  const ONE: Record<string, string> = { events: "event", orgs: "org", [townName]: "place", tasks: "task", services: "service", creators: "creator" };
  const picks: Pick3[] = rows.filter((r) => r.pics.length).map((r) => ({ pic: r.pics[0], tag: [r.why, ONE[r.title]].filter(Boolean).join(" · "), by: (r.heat ?? 0) + (r.pics[0].img ? 3 : 0) })).sort((a, b) => b.by - a.by).slice(0, 3);
  const filled = (live: boolean) => rows.filter((r) => !!r.live === live && r.pics.length), bare = (live: boolean) => rows.filter((r) => !!r.live === live && !r.pics.length);
  const sim = useCampusSim();
  const bannerArt = (
    <>
            <LinearGradient {...({ dataSet: { strip: heroGradient[1] } } as object)} colors={heroGradient as unknown as [string, string, string]} start={{ x: 0, y: 0.2 }} end={{ x: 1, y: 0.8 }} style={FILL} />
            {sim ? <SimLoop small /> : <Image source={publicUrl("media", banner) ? { uri: publicUrl("media", banner)! } : BANNERS.campus} style={FILL} contentFit="cover" />}
            <LinearGradient colors={["rgba(30,20,15,0.34)", "rgba(250,246,238,0)", c.bg]} locations={[0, 0.4, 0.8]} style={FILL} />
    </>);
  // a computer shows them side by side: each in its own equal space, and the last row isn't stretched
  const cols = !wideWin ? 1 : listSeg === "tasks" ? 2 : 3, cell = (node: React.ReactElement) => (cols > 1 ? <View style={{ width: `calc((100% - ${14 * (cols - 1)}px) / ${cols})` as unknown as number }}>{node}</View> : node);
  const titleBlock = (
    <Row gap={10}>
      {wideWin ? null : <Logo height={42} />}
      <View>
        <T size={30} weight="display" color={cream} style={{ textShadowColor: "rgba(60,40,30,0.3)", textShadowRadius: 6, textShadowOffset: { width: 0, height: 1 } }}>campus</T>
        <T size={12} weight="regular" color="rgba(255,253,246,0.85)" style={{ lineHeight: 14 }}>everything at {(school.data?.short_name ?? "your school").toLowerCase()}</T>
      </View>
    </Row>
  );

  /** "trending this week": big cards across the top of every category, the same as on deals */
  // small cards: a glance at what's hot, two and a bit on screen, so the full list starts right under it
  const TREND_W = wideWin ? 236 : Math.round(Math.min(winW, 560) * 0.42);
  const trendRow = (<View style={{ gap: 10, marginBottom: 4 }}>
            <Row gap={6}><Icon name="star" size={14} color={c.roseInk} /><T size={15} weight="black">trending this week</T></Row>
            <ScrollView ref={hotRef} key={listSeg} horizontal showsHorizontalScrollIndicator={false} snapToInterval={TREND_W + 10} decelerationRate="fast" onLayout={() => { if (hotStart) setTimeout(() => hotRef.current?.scrollTo({ x: hotStart * (TREND_W + 10), animated: false }), 0); }} contentOffset={{ x: hotStart * (TREND_W + 10), y: 0 }} style={{ marginHorizontal: -12 }} contentContainerStyle={{ paddingHorizontal: 12, gap: 10 }}>
              {hot.map((h) => (
                <Bounce key={h.id} label={h.title} scale={0.98} onPress={() => h.go && router.push(h.go as never)} style={{ width: TREND_W, height: 168, borderRadius: rad.lg, overflow: "hidden", backgroundColor: c.map }}>
                  <LinearGradient colors={WASH[h.wash]} start={{ x: 0, y: 0 }} end={{ x: 0.7, y: 1 }} style={FILL} />
                  {h.photo ? <Image source={{ uri: h.photo }} style={FILL} contentFit="cover" transition={250} /> : null}
                  <LinearGradient colors={["rgba(20,14,10,0)", "rgba(20,14,10,0)", "rgba(20,14,10,0.7)"]} locations={[0, 0.45, 1]} style={FILL} />
                  <View style={{ position: "absolute", top: 12, left: 12, flexDirection: "row", gap: 6 }}><Tag bg={"rgba(20,14,10,0.55)"} fg={cream}>#{hot.indexOf(h) + 1}</Tag></View>
                  {h.tag ? <Tag bg={"rgba(255,253,246,0.9)"} fg={fx.ink} style={{ position: "absolute", top: 12, left: 50 }}>{h.tag}</Tag> : null}
                  <View style={{ position: "absolute", left: 14, right: 14, bottom: 14, gap: 4 }}>
                    {h.logo ? <View style={{ alignSelf: "flex-start", marginBottom: 2, borderRadius: rad.md, borderWidth: 2, borderColor: cream }}><Avatar name={h.logo.name} path={h.logo.path} id={h.logo.id} size={30} square bg={h.logo.bg ?? undefined} /></View> : null}
                    <T size={16} weight="display" color={cream} asis lines={2} style={{ lineHeight: 19 }}>{h.title}</T>
                    {h.sub ? <T size={11.5} weight="semi" color={cream} asis lines={1} style={{ opacity: 0.92 }}>{h.sub}</T> : null}
                  </View>
                </Bounce>
              ))}
            </ScrollView>
            {listSeg === "activities" ? null : <T size={15} weight="black" style={{ marginTop: 6 }}>all {CAT[listSeg].title}</T>}
          </View>
  );
  const myOrgIds = new Set(((mineOrgs.data ?? []) as any[]).map((m) => m.org?.id));
  /** the org catalog's list: the type picked, what's typed in its search, in the order picked */
  const orgList = (all: any[]) => {
    const t = orgQ.trim().toLowerCase();
    let l = orgCat === "all" ? all : all.filter((o) => (orgCat === "groups" ? o.student_group : orgCat === "greek" ? o.kind === "greek" || o.category === "greek" : o.category === orgCat));
    if (t) {
      l = l.filter((o) => finds(t, o.name, o.tagline, o.category, o.about, ...(o.tags ?? [])));
    }
    const members = (o: any) => Number(o.members?.[0]?.count ?? 0);
    if (orgSort === "big") l = [...l].sort((a, b) => members(b) - members(a));
    else if (orgSort === "az") l = [...l].sort((a, b) => a.name.localeCompare(b.name));
    else if (orgSort === "new") l = [...l].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    // when searching, the one you typed the name of comes first, then names that start with it, then the rest
    if (t) { const rank = (o: any) => { const n = String(o.name).toLowerCase(); return n === t ? 0 : n.startsWith(t) ? 1 : n.includes(t) ? 2 : 3; }; l = [...l].sort((a, b) => rank(a) - rank(b)); }
    return l;
  };
  const SORTS: [typeof orgSort, string][] = [["active", "for you"], ["big", "biggest"], ["az", "a–z"], ["new", "newest"]];
  // the org catalog's search and pickers live in the banner, frosted over its picture
  const orgTools = (
    <View style={{ paddingBottom: wideWin ? 0 : 6 }}>
      <View style={{ marginHorizontal: wideWin ? 0 : 12, flexDirection: "row", gap: 8 }}>
        <View style={{ flex: 1, height: 42, borderRadius: rad.md, backgroundColor: "rgba(255,253,246,0.94)", flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, ...shadow.card }}>
          <Icon name="search" size={16} color={c.ink} />
          <TextInput value={orgQ} onChangeText={setOrgQ} placeholder={`search ${(orgs.data ?? []).length} orgs`} placeholderTextColor="#8A7F74" accessibilityLabel="Search orgs" style={{ flex: 1, minWidth: 0, height: 42, fontSize: 15, color: "#2A211B" }} />
          {orgQ ? <Pressable accessibilityLabel="Clear" hitSlop={8} onPress={() => setOrgQ("")} style={{ width: 20, height: 20, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(42,33,27,0.12)" }}><Icon name="close" size={10} color="#2A211B" stroke={2.6} /></Pressable> : null}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={`Order: ${SORTS.find((x) => x[0] === orgSort)?.[1]}`} onPress={() => setSortOpen((o) => !o)}
          style={({ pressed }) => ({ height: 42, paddingHorizontal: 13, borderRadius: rad.md, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: wideWin ? c.card : sortOpen ? "#FFFDF6" : "rgba(255,253,246,0.24)", borderWidth: 1, borderColor: wideWin ? c.edge : "rgba(255,253,246,0.5)", opacity: pressed ? 0.8 : 1 })}>
          <Icon name="list" size={13} color={wideWin ? c.ink : sortOpen ? "#2A211B" : fx.cream} /><T size={13} weight="bold" color={wideWin ? c.ink : sortOpen ? "#2A211B" : fx.cream}>{SORTS.find((x) => x[0] === orgSort)?.[1]}</T>
        </Pressable>
      </View>
    </View>
  );
  const sortMenu = sortOpen ? (
    <View style={{ position: "absolute", zIndex: 30, right: wideWin ? 16 : 12, top: wideWin ? 112 : insets.top + 116 + 54, width: 170, padding: 6, borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, ...shadow.lift }}>
      {SORTS.map(([k, label]) => (
        <Pressable key={k} onPress={() => { setOrgSort(k); setSortOpen(false); }} style={({ pressed }) => ({ height: 38, paddingHorizontal: 10, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: pressed ? c.press : "transparent" })}>
          <T size={14} weight={orgSort === k ? "black" : "semi"}>{label}</T>{orgSort === k ? <Icon name="check" size={14} color={c.ink} stroke={2.6} /> : null}
        </Pressable>
      ))}
    </View>
  ) : null;
  if (town) return (
    <TabIn style={{ backgroundColor: c.bg }} next={() => router.navigate("/you")} prev={() => router.navigate("/social")} nextTab prevTab>
      <LocalExplore top={Math.max(insets.top - 12, 6)} />
    </TabIn>
  );
  return (
    <WentHost>
    <>
    <SearchPanel open={finding} onClose={() => setFinding(false)} placeholder="search events, orgs, people, places" store="rally.searches" suggest={suggest} results={results} from={from} />
    <TabIn style={{ backgroundColor: c.bg }} swipeOff={MAP_ON_CAMPUS && mapOpen}
      next={seg === "home" ? () => router.navigate("/you") : () => { const n = nextCat(cats, seg); if (n.seg) setSeg(n.seg); else goCat(n, false); }}
      prev={seg === "home" ? () => router.navigate("/social") : () => { setSeg("home"); setQ(""); setMenu(false); setHotStart(0); }} nextTab={seg === "home"} prevTab={seg === "home"} follow={seg !== "home"} page={seg} onX={setPageX}>
      {/* kept mounted under the category pages too, so coming back to campus never reloads the map */}
      {MAP_ON_CAMPUS ? (
          // the real map is the whole background. at rest it hangs so its middle sits in the strip above the card;
          // as the card is pulled down it settles into place and its controls fade in. one map all the way.
          <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: c.map, overflow: "hidden" }}>
            <Animated.View style={{ flex: 1, transform: [{ translateY: drop.y.interpolate({ inputRange: [0, MAP_FULL], outputRange: [bandMid - (winH || 800) / 2, 0] }) }] }}>
              <MapPane embedded open={mapOpen} reveal={drop.y.interpolate({ inputRange: [0, MAP_FULL * 0.55, MAP_FULL], outputRange: [0, 0, 1] })} onClose={() => drop.raise()} onBackDrag={drop.drag} onBackEnd={(close) => drop.settle(close)} />
            </Animated.View>
            <Animated.View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, height: 190, opacity: drop.y.interpolate({ inputRange: [0, MAP_FULL * 0.5], outputRange: [1, 0], extrapolate: "clamp" }) }}>
              <LinearGradient colors={["rgba(30,20,15,0.42)", "rgba(30,20,15,0)"]} style={{ flex: 1 }} />
            </Animated.View>
            {!mapOpen ? <Pressable accessibilityLabel="Open the map" onPress={() => drop.lower()} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} /> : null}
          </View>
      ) : null}
      {showHome && MAP_ON_CAMPUS ? (
        // the title rides on the strip of map, and fades as the card is pulled down
        <Animated.View pointerEvents="none" style={{ position: "absolute", top: Math.max(insets.top - 12, 6), left: 16, right: 16, zIndex: 6, opacity: drop.y.interpolate({ inputRange: [0, MAP_FULL * 0.35], outputRange: [1, 0], extrapolate: "clamp" }) }}>{titleBlock}</Animated.View>
      ) : showHome && !wideWin ? <Animated.View pointerEvents="box-none" style={{ position: "absolute", top: Math.max(insets.top - 12, 6), left: 16, right: 16, zIndex: 6, opacity: Animated.multiply(navHide.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }), pageY.interpolate({ inputRange: [36, 84], outputRange: [1, 0], extrapolate: "clamp" })), transform: [{ translateY: navHide.interpolate({ inputRange: [0, 1], outputRange: [0, -30] }) }] }}>{titleBlock}</Animated.View> : null}
      {/* campus home stays underneath a category page, so dragging the category away shows it */}
      <Animated.View pointerEvents={showHome ? "auto" : "none"} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, opacity: showHome ? 1 : pageX ? pageX.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: "clamp" }) : 0 }}>
      {(
        <>
        {MAP_ON_CAMPUS || wideWin ? null : <Animated.View pointerEvents="none" style={[FILL, { opacity: pageY.interpolate({ inputRange: [-1, 0], outputRange: [1, 0], extrapolate: "clamp" }) }]}><BannerBack y={pageY} h={186 + insets.top} pin>{bannerArt}</BannerBack></Animated.View>}
        <Animated.View {...(MAP_ON_CAMPUS ? drop.touch : {})} style={MAP_ON_CAMPUS ? { position: "absolute", left: 0, right: 0, top: CARD_TOP, bottom: 0, transform: [{ translateY: drop.y }], borderTopLeftRadius: rad.xl, borderTopRightRadius: rad.xl, backgroundColor: c.bg, overflow: "hidden", shadowColor: fx.shadow, shadowOpacity: 0.14, shadowRadius: 24, shadowOffset: { width: 0, height: -8 } } : { flex: 1 }}>
        {MAP_ON_CAMPUS ? <View pointerEvents="none" style={{ alignItems: "center", paddingTop: 8, paddingBottom: 2 }}><View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: "rgba(78,68,64,0.22)" }} /></View> : null}
        <ScrollView ref={pageRef} showsVerticalScrollIndicator={false} onScroll={(e) => { onNavScroll(e); pageY.setValue(e.nativeEvent.contentOffset.y); if (MAP_ON_CAMPUS) drop.onScroll(e); }} scrollEventThrottle={16} contentContainerStyle={[{ paddingBottom: 130 }, wideWin ? { width: "100%", maxWidth: 1240, alignSelf: "center", paddingHorizontal: 18, paddingTop: 12 } : null]}>
          {MAP_ON_CAMPUS || wideWin ? null : <Animated.View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, height: 186 + insets.top, overflow: "hidden", opacity: pageY.interpolate({ inputRange: [-1, 0], outputRange: [0, 1], extrapolate: "clamp" }) }}>{bannerArt}</Animated.View>}
          {wideWin ? null : <View style={MAP_ON_CAMPUS ? { paddingTop: 6, paddingHorizontal: 14 } : { paddingTop: Math.max(insets.top - 12, 6), paddingHorizontal: 16 }}>
            {MAP_ON_CAMPUS ? null : <><View style={{ height: 42 }} /><View style={{ height: 31 }} /></>}
            {searchBar}
          </View>}
          <View style={{ paddingHorizontal: 14, paddingTop: 14, gap: wideWin ? 20 : 16 }}>
          {/* a computer: the photo is a picture with the title and the search on it, this month's quest beside it at the same
              height, then everything else three across */}
          {wideWin ? (
            <Row gap={18} style={{ alignItems: "stretch", height: 156 }}>
              <View style={{ flex: 2, borderRadius: rad.lg, overflow: "hidden", padding: 16, justifyContent: "space-between" }}>
                {sim ? <SimLoop /> : <Image source={publicUrl("media", banner) ? { uri: publicUrl("media", banner)! } : BANNERS.campus} style={FILL} contentFit="cover" />}
                <LinearGradient colors={["rgba(30,20,15,0.55)", "rgba(30,20,15,0.12)", "rgba(30,20,15,0.3)"]} style={FILL} />
                <Row style={{ justifyContent: "space-between", alignItems: "flex-start" }}>{titleBlock}<SimButton /></Row>{searchBar}
              </View>
              <View {...({ dataSet: { fold: "1" } } as object)} style={{ flex: 1 }}><QuestBanner style={{ height: 156 }} /></View>
            </Row>
          ) : null}
          <WentNudge style={{ marginBottom: 2 }} />
          {wideWin ? null : <QuestBanner tall />}
          {wideWin ? null : <SimCard tall />}
          {/* rush season only: chapters are orgs the rest of the year (orgs › greek) */}
          {rush.length ? (
            <Appear delay={240} style={wideWin ? { width: "100%" } as object : undefined}><Pressable accessibilityRole="button" onPress={() => router.push("/greek" as never)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: rad.lg, backgroundColor: c.lav, opacity: pressed ? 0.8 : 1 })}>
              <View style={{ flexDirection: "row" }}>{greeks.slice(0, 3).map((g, i) => <View key={g.id} style={{ marginLeft: i ? -10 : 0, borderRadius: Math.round(34 * 0.28) + 2, borderWidth: 2, borderColor: c.lav }}><Avatar name={g.name} path={g.logo_path} id={g.id} size={34} square bg={g.color} /></View>)}</View>
              <View style={{ flex: 1 }}>
                <T size={16} weight="black">rush is on</T>
                <T size={12.5} weight="bold" color={c.muted2} asis lines={1}>{rush.length} rush {rush.length === 1 ? "event" : "events"} coming up · the schedule, chapters and the quiz</T>
              </View>
              <Icon name="chevron" size={13} color={c.ink} />
            </Pressable></Appear>
          ) : null}
          {wideWin ? <Bento wide rows={[...filled(true), ...filled(false)]} /> : <>
            {/* a phone: a way straight to each category, the three best things right now, then every category in the same order every time (Jan 2) */}
            <PickRow rows={rows} />
            <Featured picks={picks} />
            <View style={{ gap: 12 }}>{rows.filter((r) => r.pics.length).map((r) => { const shown = picks.some((p) => p.pic.id === r.pics[0].id) && r.pics.length > 1; return <View key={r.title} style={{ height: 190, flexDirection: "row" }}><CatCard row={shown ? { ...r, why: undefined, pics: r.pics.slice(1) } : r} big wide={false} /></View>; })}</View>
          </>}
          <BareRows rows={[...bare(true), ...bare(false)]} />
          <CampusGlance wide={wideWin} />
          {/* a footer, not a button: quiet, at the very bottom */}
          
          </View>
        </ScrollView>
        </Animated.View>
        </>
      )}
      </Animated.View>
      {showHome ? null : (
      <Animated.View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: c.bg, shadowColor: fx.shadow, shadowOpacity: 0.16, shadowRadius: 18, shadowOffset: { width: -6, height: 0 }, opacity: (pageX as (Animated.Value & { fade?: Animated.Value }) | null)?.fade ?? 1, transform: [{ translateX: pageX ?? 0 }] }}>
      {/* a plain page like deals: back, the title (tap to switch category), its action. the search bar only while searching */}
      <View style={{ flex: 1, flexDirection: "row", backgroundColor: c.bg }}>{wideWin ? <CampusMenu inTab current={listSeg === "activities" ? "places" : listSeg} places={CAT_PLACES(school.data?.city)} /> : null}<View style={{ flex: 1, minWidth: 0 }}>
      <View style={[{ flex: 1, minWidth: 0, backgroundColor: c.bg }, column(wideWin, CAMPUS_COL)]}>
      <View style={{ zIndex: 5 }}>
        {(() => {
          // the banner: the top thing in this category as its picture, and a few live numbers
          const now = Date.now(), wk = now + 7 * 864e5, today = new Date().toDateString();
          const stats = listSeg === "events" ? [`${events.filter((e: any) => new Date(e.starts_at).getTime() < wk && new Date(e.starts_at).getTime() > now - 3 * 3600e3).length} this week`, `${events.filter((e: any) => new Date(e.starts_at).toDateString() === today).length} today`]
            : listSeg === "places" || listSeg === "activities" ? [`${(local.data ?? []).length} places`, `${(acts.data ?? []).length} things to do`]
            : listSeg === "orgs" ? [`${(orgs.data ?? []).length} orgs`, ...(hasGroups ? [`${(orgs.data ?? []).filter((o: any) => o.student_group).length} open groups`] : [])]
            : listSeg === "people" ? [`${(people.data ?? []).length} people you might know`] : [];
          return (
            <CatBanner current={listSeg === "activities" ? "places" : listSeg} places={CAT_PLACES(school.data?.city)} sub={CAT[listSeg].sub} photo={hotFor(listSeg)[0]?.photo ?? null} stats={stats}
              action={{ label: CAT[listSeg].action, icon: CAT[listSeg].icon, onPress: CAT[listSeg].act }}
              onBack={() => { setSeg("home"); setQ(""); setMenu(false); setHotStart(0); }}
              onPick={(k) => { setHotStart(0); goCat(k, false); }}
              // around town's three pages sit on the banner like a website's nav
              tabs={listSeg === "places" || listSeg === "activities" ? { options: (campusOn ? TOWN_TABS : TOWN_TABS.filter((t) => t[0] !== "traditions")) as typeof TOWN_TABS,
                value: townView === "traditions" ? "traditions" : listSeg === "activities" || townView === "things" ? "things" : townView === "all" ? "all" : "places",
                onChange: (v) => { if (v === "deals") { router.push("/deals" as never); return; } setTownView(v as typeof townView); if (listSeg === "activities") setSeg("places"); } }
                : listSeg === "orgs" && !q.trim() ? { options: [["all", "all"], ...[...(hasGroups ? ["groups"] : []), ...(greekIds.size ? ["greek"] : []), ...orgCats.filter((k) => k !== "greek" && k !== "all")].map((k) => [k, k] as [string, string]), ...(boardOn.data ? [["#board", "most active"] as [string, string]] : [])], value: orgCat, onChange: (v: string) => { if (v === "#board") router.push("/org-board" as never); else setOrgCat(v); } } as never : undefined}
              tools={listSeg === "orgs" && !q.trim() ? orgTools : undefined} toolsH={listSeg === "orgs" && !q.trim() ? 50 : 0} />
          );
        })()}
        {q.trim() ? <View style={{ marginTop: 10, paddingHorizontal: 12 }}>{searchBar}</View> : null}
        {listSeg === "orgs" ? sortMenu : null}
      </View>
      {listSeg === "places" || listSeg === "activities" ? (
        // around town: the places, or the things to do at them (what used to be its own activities page)
        <View style={{ flex: 1 }}>
          <View style={{ paddingHorizontal: 12, paddingTop: 2, paddingBottom: 10 }}>
            {/* the other two halves of "around town": what you want to do, and where you've been */}
            <Row gap={8} style={{ marginTop: 10 }}>
              <Pressable accessibilityRole="button" onPress={() => router.push("/list")} style={({ pressed }) => ({ flex: 1, height: 38, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, ...pol(c, pressed ? c.line : c.soft)})}><Icon name="save" size={14} color={c.ink} /><T size={13} weight="bold">my list</T></Pressable>
              <Pressable accessibilityRole="button" onPress={() => router.push("/passport")} style={({ pressed }) => ({ flex: 1, height: 38, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, ...pol(c, pressed ? c.line : c.soft)})}><Icon name="check" size={14} color={c.ink} /><T size={13} weight="bold">been</T></Pressable>
              {/* checking in moved here from the header, which is now "add one" like every category */}
              <Pressable accessibilityRole="button" onPress={() => openCheckIn()} style={({ pressed }) => ({ flex: 1, height: 38, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, ...pol(c, pressed ? c.line : c.soft)})}><Icon name="pin" size={14} color={c.ink} /><T size={13} weight="bold">i went</T></Pressable>
            </Row>
          </View>
          {townView === "all" && listSeg !== "activities" ? <TownOverview places={local.data ?? []} things={acts.data ?? []} deals={deals.data ?? []} onSee={(t) => (t === "deals" ? router.push("/deals" as never) : setTownView(t))} />
          : townView === "traditions" && campusOn ? <TraditionsList /> : listSeg === "activities" || townView === "things"
            ? <ThingsCatalog />
            : <LocalExplore top={12} header={hot.length ? <View style={{ paddingHorizontal: 12 }}>{trendRow}</View> : null} />}
        </View>
      ) : (
      <FlatList
        key={listSeg + cols} numColumns={cols} columnWrapperStyle={cols > 1 ? { gap: 14 } : undefined}
        data={(listSeg === "events" && evDay !== null ? (data as any[]).filter((e) => sameDay(e.starts_at, evDay))
          : listSeg === "orgs" ? [...(orgList(data as any[]).length ? orgList(data as any[]) : [{ id: "__none" }])] : data) as any[]}
        keyExtractor={(x) => x.id}
        contentContainerStyle={{ padding: wideWin ? 16 : 12, gap: wideWin ? 14 : 10, paddingBottom: 120 }}
        onScrollBeginDrag={() => { setMenu(false); setSortOpen(false); }}
        ListHeaderComponent={listSeg === "events" ? (
          // "what's on thursday night?": the coming week, a day at a time
          <View style={{ gap: 10 }}>
            <View style={{ flexDirection: "row", gap: 5 }}>
              {[null, 0, 1, 2, 3, 4, 5, 6].map((d) => {
                const on = evDay === d, day = d === null ? null : new Date(Date.now() + d * 864e5);
                const n = d === null ? 0 : (data as any[]).filter((e) => sameDay(e.starts_at, d)).length;
                return (
                  <Pressable key={String(d)} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={day ? day.toLocaleDateString("en", { weekday: "long" }) : "All upcoming"} onPress={() => setEvDay(d)}
                    style={{ flex: 1, height: 52, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", gap: 1, backgroundColor: on ? c.ink : c.card, borderWidth: 1, borderColor: on ? c.ink : c.div }}>
                    <T size={11} weight="bold" color={on ? c.bg : c.muted2}>{day ? (d === 0 ? "today" : day.toLocaleDateString("en", { weekday: "short" })) : "all"}</T>
                    {day ? <T size={14} weight="black" color={on ? c.bg : c.ink}>{day.getDate()}</T> : <Icon name="cal" size={14} color={on ? c.bg : c.ink} />}
                    {n ? <View style={{ position: "absolute", bottom: 4, width: 4, height: 4, borderRadius: 2, backgroundColor: on ? c.bg : c.rose }} /> : null}
                  </Pressable>
                );
              })}
            </View>
            {evDay === null && hot.length && !q.trim() ? trendRow : null}
          </View>
        ) : hot.length && !q.trim() ? trendRow : undefined}
        ListEmptyComponent={listSeg === "events" && evDay !== null
          ? <Empty title={`nothing on ${evDay === 0 ? "today" : new Date(Date.now() + evDay * 864e5).toLocaleDateString("en", { weekday: "long" }).toLowerCase()} yet`} duck={evDay === 0 ? "bed" : "plain"} says={evDay === 0 ? LINES.noEventsTonight : undefined} sub="be the one who makes the plan" action="post an event" icon="plus" onAction={() => router.push("/compose?kind=event" as never)} />
          : <Empty duck="flat" says={LINES.emptyFeed} title="nothing here yet" />}
        renderItem={({ item }) => cell(
          listSeg === "tasks" ? <TaskCard task={item} bigOK={false} /> :
          listSeg === "events" ? (
            <EventTile e={item} tile={cols > 1} />
          ) : listSeg === "orgs" ? (
            item.id === "__none" ? <T size={14} color={c.muted2} center style={{ paddingVertical: 30 }}>{orgQ ? `no org matches "${orgQ}"` : "nothing in this one yet"}</T> : <OrgListCard org={item} friends={friendsIn.data?.[item.id]} mine={myOrgIds.has(item.id)} />
          ) : (
            <Pressable onPress={() => router.push(`/u/${item.id}`)} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 10, borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
              <Avatar name={item.full_name} path={item.avatar_path} id={item.id} size={44} />
              <View style={{ flex: 1 }}>
                <T size={15} weight="black" asis>{item.full_name}</T>
                <T size={12.5} color={c.muted2}>{[item.class_year ? `class of '${String(item.class_year).slice(2)}` : null, item.major].filter(Boolean).join(" · ")}</T>
              </View>
            </Pressable>
          ))
        }
      />
      )}
      </View></View></View>
      </Animated.View>
      )}
      <FreshSheet items={fresh} at={freshAt} onClose={() => setFreshAt(null)} />
    </TabIn>
    </>
    </WentHost>
  );
}

/** Pages through a few photo cards inside a tile. The last page is an arrow to the full list. */

/** The open arrow on a tile's top strip: a small round button, cream on a photo, soft on paper. */

/** The org directory's tile: four logos in a frosted square, the way a folder of apps looks, trending ones first. */
/** three across on a computer, in pairs on a phone */
const Tiles = ({ wide, children }: { wide: boolean; children: React.ReactNode }) => (wide ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 18 }}>{children}</View> : <>{children}</>);
const Pair = ({ wide, delay, children }: { wide: boolean; delay: number; children: React.ReactNode }) => (wide ? <>{children}</> : <Appear delay={delay}><Row gap={12} style={{ alignItems: "stretch", marginTop: -2 }}>{children}</Row></Appear>);

/** an event among others: its picture first. a card on a computer, a row on a phone */
function EventTile({ e, tile }: { e: any; tile: boolean }) {
  const c = useColors(), pic = publicUrl("media", e.cover_path), d = new Date(e.starts_at), where = e.location_name ? " · " + e.location_name : "";
  const date = (light: boolean, big: number) => <View style={{ alignItems: "center" }}><T size={big * 0.62} weight="black" color={light ? cream : c.roseInk} style={light ? SH : undefined}>{d.toLocaleString("en", { month: "short" })}</T><T size={big} weight="display" color={light ? cream : c.ink} style={{ lineHeight: big * 1.05, ...(light ? SH : null) }}>{d.getDate()}</T></View>;
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push(`/event/${e.id}`)} style={(st) => ({ flexDirection: tile ? "column" : "row", alignItems: tile ? "stretch" : "center", gap: tile ? 0 : 12, padding: tile ? 0 : 8, overflow: "hidden", borderRadius: rad.lg, backgroundColor: st.pressed || (st as { hovered?: boolean }).hovered ? c.soft : c.card, borderWidth: 1, borderColor: c.div })}>
      <View style={{ width: tile ? "100%" : 64, height: tile ? 150 : 64, borderRadius: tile ? 0 : rad.md, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: c.soft }}>
        {pic ? <Image source={{ uri: pic }} style={FILL} contentFit="cover" transition={200} /> : tile ? <LinearGradient colors={WASH[d.getDate() % 4]} start={{ x: 0, y: 0 }} end={{ x: 0.7, y: 1 }} style={FILL} /> : null}
        {tile ? pic ? null : date(true, 40) : pic ? <><View style={[FILL, { backgroundColor: "rgba(20,14,10,0.28)" }]} />{date(true, 21)}</> : date(false, 21)}
      </View>
      <View style={tile ? { padding: 12, gap: 2 } : { flex: 1, minWidth: 0, gap: 1 }}>
        <T size={15.5} weight="black" asis lines={1}>{e.title}</T>
        <T size={13} color={c.muted2} asis lines={1}>{when(e.starts_at)}{where}</T>
        {tile && e.org?.name ? <T size={13} color={c.muted2} asis lines={1}>{e.org.name}</T> : null}
      </View>
    </Pressable>);
}
type Pic3 = { id: string; name: string; sub: string; img?: string | null; /** with no picture: a number or a price, large */ big?: string; /** or whose it is */ face?: { path?: string | null; name?: string; square?: boolean; bg?: string }; icon?: IconName; tint?: string; /** drawn behind it when there's no picture */ back?: React.ReactNode; go: () => void };
type Row3 = { title: string; n: number; fresh?: number; /** it's happening now, so it goes above the things to browse */ live?: boolean; all: () => void; post?: () => void; /** why the one on its card is the one on its card */ why?: string; /** how much is going on in it: what its card leads with, and what's been added this week */ heat?: number; none: string; pics: Pic3[] };
/** A category as one card: the top thing in it, as its picture. The card opens the category; the words at the bottom open that one. */
function CatCard({ row, big, wide }: { row: Row3; big?: boolean; wide: boolean }) {
  const c = useColors(), p = row.pics[0], n = row.title.length, nameSize = big ? (wide ? 24 : 21) : 17;
  return (
    <View style={{ flex: 1, minWidth: 0, borderRadius: rad.lg, overflow: "hidden", backgroundColor: p.tint ?? c.wheatSoft }}>
      {p.img ? <Image source={{ uri: p.img }} style={FILL} contentFit="cover" transition={250} /> : p.back ? <View style={FILL}>{p.back}</View> : p.tint ? null : <LinearGradient colors={WASH[n % 4]} start={{ x: 0, y: 0 }} end={{ x: 0.7, y: 1 }} style={FILL} />}
      {!p.img && !p.back && (p.big || p.icon) ? <View pointerEvents="none" style={[FILL, big || !wide ? { alignItems: "center", justifyContent: "center", paddingBottom: big ? (wide ? 0 : 52) : 26 } : { alignItems: "flex-end", paddingTop: wide ? 34 : 30, paddingRight: wide ? 16 : 11 }]}>{p.big ? <T size={big ? (wide ? 64 : 46) : wide ? 34 : 44} weight="display" color={cream} asis style={SH}>{p.big}</T> : <Icon name={p.icon!} size={big ? 52 : wide ? 24 : 38} color={cream} />}</View> : null}
      {/* a photo needs more shade behind the words than a plain color does */}
      <LinearGradient pointerEvents="none" colors={p.img ? [wide ? "rgba(24,16,11,0.5)" : "rgba(24,16,11,0.66)", "rgba(24,16,11,0.04)", "rgba(24,16,11,0.74)"] : ["rgba(24,16,11,0.16)", "rgba(24,16,11,0.12)", "rgba(24,16,11,0.5)"]} locations={[0, 0.42, 1]} style={FILL} />
      <Pressable accessibilityRole="button" accessibilityLabel={`All ${row.title}`} onPress={row.all} style={(st) => [FILL, { padding: wide ? 16 : 14, backgroundColor: st.pressed || (st as { hovered?: boolean }).hovered ? "rgba(255,253,246,0.07)" : "transparent" }]}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}><T size={big ? (wide ? 22 : 20) : 18} weight="black" color={cream} lines={1} style={{ flexShrink: 1, ...SH }}>{row.title}</T><T size={wide ? 14 : 15} weight={wide ? "semi" : "bold"} color={cream} style={{ opacity: wide ? 0.85 : 1, ...SH }}>{row.n || ""}</T><View style={{ flex: 1 }} /><Icon name="chevron" size={wide ? 11 : 14} color={cream} stroke={2.6} /></View>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`${p.name}, ${p.sub}`} onPress={p.go} style={({ pressed }) => ({ position: "absolute", left: 0, right: 0, bottom: 0, padding: wide ? 16 : 14, flexDirection: "row", alignItems: "center", gap: 11, opacity: pressed ? 0.8 : 1 })}>
        {p.face ? <Avatar name={p.face.name ?? p.name} path={p.face.path} id={p.id} size={big ? 48 : 36} square={p.face.square} bg={p.face.bg} /> : null}
        <View style={{ flex: 1, minWidth: 0 }}>
          <T size={nameSize} weight="bold" asis lines={big || !wide ? 2 : 1} color={cream} style={{ lineHeight: Math.round(nameSize * 1.2), ...SH }}>{p.name}</T>
          <T size={big && wide ? 14.5 : wide ? 12.5 : 13.5} asis lines={1} color={cream} style={{ opacity: 0.9, ...SH }}>{[row.why, p.sub].filter(Boolean).join(" · ")}</T>
        </View>
      </Pressable>
    </View>);
}
type Pick3 = { pic: Pic3; tag: string; by: number };
const PICK_ICON: Record<string, IconName> = { events: "cal", orgs: "people", tasks: "check", services: "tool", creators: "music" };
/** Straight to a category. */
function PickRow({ rows }: { rows: Row3[] }) {
  const c = useColors();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
      {rows.map((r) => <Pressable key={r.title} accessibilityRole="link" accessibilityLabel={`All ${r.title}`} onPress={r.all} style={({ pressed }) => ({ height: 40, paddingHorizontal: 13, borderRadius: rad.md, flexDirection: "row", alignItems: "center", gap: 7, borderWidth: 1, borderColor: c.div, backgroundColor: pressed ? c.press : c.card })}><Icon name={PICK_ICON[r.title] ?? "pin"} size={14} color={c.muted2} /><T size={14.5} weight="bold">{r.title}</T></Pressable>)}
    </ScrollView>);
}
/** Up to three things worth opening, one at a time. It never moves by itself. */
function Featured({ picks }: { picks: Pick3[] }) {
  const c = useColors(), [w, setW] = useState(0), [at, setAt] = useState(0), GAP = 12, which = picks.map((p) => p.pic.id).join();
  useEffect(() => setAt(0), [which]);
  if (!picks.length) return null;
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ gap: 10 }}>
      {/* made again when what's in it changes, or it stays beside whichever one it was on and opens on the second */}
      <ScrollView key={which} horizontal pagingEnabled showsHorizontalScrollIndicator={false} scrollEventThrottle={32} onScroll={(e) => { const n = Math.round(e.nativeEvent.contentOffset.x / Math.max(1, w + GAP)); if (n !== at) setAt(Math.max(0, Math.min(picks.length - 1, n))); }} style={{ marginRight: -GAP }}>
        {picks.map(({ pic: p, tag }) => (
          <View key={p.id} style={{ width: (w || 350) + GAP, paddingRight: GAP }}>
            <Pressable accessibilityRole="button" accessibilityLabel={`${tag}: ${p.name}`} onPress={p.go} style={({ pressed }) => ({ height: 236, borderRadius: rad.lg, overflow: "hidden", backgroundColor: p.tint ?? c.wheatSoft, opacity: pressed ? 0.88 : 1 })}>
              {p.img ? <Image source={{ uri: p.img }} style={FILL} contentFit="cover" /> : p.back ? <View style={FILL}>{p.back}</View> : p.tint ? null : <LinearGradient colors={WASH[p.name.length % 4]} start={{ x: 0, y: 0 }} end={{ x: 0.7, y: 1 }} style={FILL} />}
              {!p.img && !p.back && p.big ? <View style={[FILL, { alignItems: "center", justifyContent: "center" }]}><T size={64} weight="display" color={cream} asis style={SH}>{p.big}</T></View> : null}
              <LinearGradient pointerEvents="none" colors={["rgba(24,16,11,0.3)", "rgba(24,16,11,0.02)", "rgba(24,16,11,0.76)"]} locations={[0, 0.42, 1]} style={FILL} />
              <T size={13} weight="bold" color={cream} style={{ position: "absolute", left: 14, top: 13, opacity: 0.95, ...SH }}>{tag}</T>
              <View style={{ position: "absolute", left: 14, right: 14, bottom: 14, flexDirection: "row", alignItems: "center", gap: 11 }}>
                {p.face ? <Avatar name={p.face.name ?? p.name} path={p.face.path} id={p.id} size={48} square={p.face.square} bg={p.face.bg} /> : null}
                <View style={{ flex: 1, minWidth: 0 }}><T size={23} weight="bold" asis lines={2} color={cream} style={{ lineHeight: 28, ...SH }}>{p.name}</T>{p.sub ? <T size={14} asis lines={1} color={cream} style={{ opacity: 0.92, ...SH }}>{p.sub}</T> : null}</View>
              </View>
            </Pressable>
          </View>))}
      </ScrollView>
      {picks.length > 1 ? <View accessibilityLabel={`${at + 1} of ${picks.length}`} style={{ flexDirection: "row", justifyContent: "center", gap: 6 }}>{picks.map((p, n) => <View key={p.pic.id} style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: n === at ? c.ink : c.line }} />)}</View> : null}
    </View>);
}
/** On a computer: every category keeps its spot, in pairs, one over the
 *  other, and whichever has more going on (something new, something a lot of people are into) is the tall one; with nothing between them
 *  they take turns, so the columns never line up. */
function Bento({ rows, wide }: { rows: Row3[]; wide: boolean }) {
  const gap = wide ? 16 : 12, tall = 224, low = 132, per = 3;
  const pairs: Row3[][] = []; for (let i = 0; i < rows.length; i += 2) pairs.push(rows.slice(i, i + 2));
  const lines: Row3[][][] = []; for (let i = 0; i < pairs.length; i += per) lines.push(pairs.slice(i, i + per));
  return <View style={{ gap }}>{lines.map((line, l) => <View key={l} style={{ flexDirection: "row", gap }}>{line.map((pair, n) => {
    const d = pair.length > 1 ? (pair[0].heat ?? 0) - (pair[1].heat ?? 0) : 0, first = Math.abs(d) > 1 ? d > 0 : (n + l) % 2 === 0;
    return <View key={pair[0].title} style={{ flex: 1, minWidth: 0, gap }}>{pair.map((r, k) => { const big = pair.length === 1 || (k === 0) === first; return <View key={r.title} style={{ height: pair.length === 1 ? (line.length > 1 ? tall + low + gap : low + 30) : big ? tall : low, flexDirection: "row" }}><CatCard row={r} big={big} wide={wide} /></View>; })}</View>; })}</View>)}</View>;
}
/** Categories with nothing in them: one line each, with the way to add the first. */
function BareRows({ rows }: { rows: Row3[] }) {
  const c = useColors();
  if (!rows.length) return null;
  return (
    <View>
      {rows.map((r, i) => (
        <View key={r.title} style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 50, borderTopWidth: i ? 1 : 0, borderTopColor: c.div }}>
          <Pressable accessibilityRole="button" accessibilityLabel={`All ${r.title}`} onPress={r.all} style={({ pressed }) => ({ flex: 1, minHeight: 44, flexDirection: "row", alignItems: "center", gap: 7, opacity: pressed ? 0.7 : 1 })}>
            <T size={16} weight="black">{r.title}</T><T size={14} color={c.muted2} lines={1}>· {r.none}</T>
          </Pressable>
          <Button small kind="soft" icon="plus" label="post" onPress={r.post ?? r.all} />
        </View>))}
    </View>);
}
