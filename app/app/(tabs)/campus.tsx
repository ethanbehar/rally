import { OrgListCard } from "@/components/OrgListCard";
import { rankBy, scorer, signals } from "@/lib/signals";
import { LINES } from "@/lib/duck";
import { TraditionsList } from "../traditions";
import { searchInterests } from "@/lib/interests";
import { found } from "@/lib/fold";
import { useHomeLook } from "@/components/HomeExtras";
import { Image } from "expo-image";
import { shortName, swapSoon } from "@/lib/format";
import { LocalExplore } from "@/components/Local";
import { WentHost, WentNudge, coverOf } from "@/components/Activities";
import { QuestBanner } from "@/components/Quests";
import { openCheckIn, useScope } from "@/lib/scope";
import { track } from "@/lib/track";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { FreshSheet } from "@/components/CampusSheets";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, FlatList, Platform, Pressable, ScrollView, TextInput, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { LinearGradient } from "expo-linear-gradient";
import { TaskCard } from "@/components/FeedCards";
import { Icon, type IconName } from "@/components/Icon";
import { Appear, Avatar, BANNERS, Button, Empty, Hero, Logo, Row, Bounce, Segmented, T, TabIn, useToast, stretchUp, BannerBack } from "@/components/ui";
import { useListings, useDeals, useFeed, useOrgs, usePhotoOfWeek, useSchool, useServices, useSuggestions, useMyOrgs, useMe } from "@/hooks/data";
import { when } from "@/lib/format";
import { friendlyError, publicUrl, uploadImage } from "@/lib/supabase";
import * as ImagePicker from "expo-image-picker";
import * as api from "@/lib/api";
import { dollars, taskPay } from "@/lib/taskFlow";
import { useQuery } from "@tanstack/react-query";
import { navGone, navHide, onCampusSearch, onNavScroll, onStatusTap, onTabReset, setCampusInCat } from "@/lib/nav";
import { MAP_ON_CAMPUS } from "@/lib/flags";
import { SearchPanel, type SearchFrom, type SearchSection } from "@/components/SearchPanel";
import { useDrop } from "@/components/gestures";
import { ThingsCatalog } from "@/components/Things";
import { CatBanner, TOWN_TABS, goCat, nextCat, useCampusCats } from "@/components/CampusCats";
import { MapPane } from "../map";
import { fonts, heroGradient, shadow, useColors, rad, fx } from "@/lib/theme";

type Seg = "home" | "activities" | "events" | "places" | "orgs" | "tasks" | "people";
// swiping left inside a section walks through these and round again; swiping right closes the section
const CAT_PLACES = (city?: string | null) => "around " + (city ?? "town").split(",")[0].toLowerCase();
const SUBS = ["events", "places", "orgs", "people"] as const;   // tasks have their own tile further down

/** Is this time on the day that's `d` days from today? */
const sameDay = (iso: string, d: number) => { const a = new Date(iso), b = new Date(Date.now() + d * 864e5); return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); };

/** The school's wall of marks, as a widget beside orgs: how many marks, and a way to add yours. */
function WallTile({ height }: { height: number }) {
  const c = useColors();
  const look = useHomeLook();
  const n = look.data?.wall_n ?? 0;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="The wall" onPress={() => router.push("/wall" as never)}
      style={({ pressed }) => ({ height, borderRadius: rad.lg, padding: 12, paddingTop: 9, justifyContent: "space-between", backgroundColor: c.card, borderWidth: 1, borderColor: c.div, opacity: pressed ? 0.9 : 1 })}>
      <Row gap={7}>
        <View style={{ width: 22, height: 22, borderRadius: 7, alignItems: "center", justifyContent: "center", backgroundColor: c.soft }}><Icon name="edit" size={12} color={c.ink} /></View>
        <T size={14} weight="black">the wall</T>
        <View style={{ flex: 1 }} />
        <Icon name="chevron" size={12} color={c.muted2} stroke={2.6} />
      </Row>
      <View style={{ gap: 1 }}>
        <T size={40} weight="display" style={{ lineHeight: 42 }}>{n}</T>
        <T size={13} weight="bold" color={c.muted2}>{n === 1 ? "drawing" : "drawings"} from people here</T>
      </View>
      <View style={{ height: 36, borderRadius: rad.sm, borderWidth: 1, borderColor: c.line, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 6 }}>
        <Icon name="edit" size={13} color={c.ink} /><T size={13.5} weight="bold">{look.data?.wall ? "see it" : "draw yours"}</T>
      </View>
    </Pressable>
  );
}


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
  const hotRef = useRef<ScrollView>(null);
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
  const dealPage = (i: number) => { const d = (deals.data ?? [])[i]; const code = d?.redeem && !/student id|^\s*(show )?id\s*$/i.test(d.redeem) ? d.redeem : null; return (
                // a plain card like the tiles beside it: the deal big, where it is, and a code if there is one
                <View style={{ flex: 1, paddingHorizontal: 12, paddingTop: d?.image_path ? 100 : 42, paddingBottom: 12 }}>
                  {publicUrl("media", d?.image_path) ? <Image source={{ uri: publicUrl("media", d!.image_path)! }} style={{ position: "absolute", top: 0, left: 0, right: 0, height: 92 }} contentFit="cover" transition={200} /> : null}
                  {d ? (
                    <>
                      <View style={{ flex: 1, justifyContent: "center", gap: 4 }}>
                        <T size={26} weight="display" color={c.roseInk} asis lines={2} style={{ letterSpacing: -0.4, lineHeight: 28 }}>{d.title}</T>
                        <T size={14} weight="black" color={c.ink} asis lines={1}>{d.business}</T>
                      </View>
                      {code ? (
                        <View style={{ alignSelf: "flex-start", height: 26, paddingHorizontal: 9, borderRadius: rad.sm, justifyContent: "center", backgroundColor: c.pinkTint }}><T size={12} weight="black" color={c.roseInk} asis lines={1}>code {code}</T></View>
                      ) : (
                        <Row gap={4}><Icon name="pin" size={12} color={c.muted2} /><T size={12} color={c.muted2} asis lines={1} style={{ flex: 1 }}>{d.location_name ?? "near campus"}</T></Row>
                      )}
                    </>
                  ) : <T size={13} weight="bold" color={c.muted2}>student deals from local spots show up here</T>}
                </View>
              );
  };
  const opps = useQuery({ queryKey: ["opportunities"], queryFn: api.opportunities, staleTime: 5 * 60_000 });
  const school = useSchool();
  const local = useQuery({ queryKey: ["localPlaces"], queryFn: api.localPlaces });
  const passport = useQuery({ queryKey: ["passport"], queryFn: () => api.passport() });
  const acts = useQuery({ queryKey: ["activities"], queryFn: api.activities });
  const [townView, setTownView] = useState<"places" | "things" | "traditions">("places");
  useEffect(() => { if (params.town) setTownView(params.town); }, [params.town, params.t]);
  const [pageX, setPageX] = useState<Animated.Value | null>(null);   // how far a category page is dragged aside
  const services = useServices();
  const deals = useDeals();
  // which optional pages have anything in them here: empty ones stay out of the menu and search until they do
  const pages = useQuery({ queryKey: ["pageCounts"], queryFn: api.pageCounts, staleTime: 10 * 60_000 });
  const potw = usePhotoOfWeek();
  const searchRef = useRef<TextInput>(null);
  useFocusEffect(useCallback(() => { onStatusTap(() => pageRef.current?.scrollTo({ y: 0, animated: true })); return () => onStatusTap(null); }, []));
  useFocusEffect(useCallback(() => {
    onTabReset(() => { setSeg("home"); setQ(""); setMenu(false); setHotStart(0); setFreshAt(null); searchRef.current?.blur(); requestAnimationFrame(() => pageRef.current?.scrollTo({ y: 0, animated: true })); });
    return () => onTabReset(null);
  }, []));
  const toast = useToast();
  const [submitting, setSubmitting] = useState(false);
  const submitPhoto = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.85 });
    if (r.canceled) return;
    setSubmitting(true);
    try { const path = await uploadImage("media", r.assets[0].uri, "potw"); await api.submitPhoto(path, ""); toast("you're in · voting opens friday"); }
    catch (e) { toast(friendlyError(e)); } finally { setSubmitting(false); }
  };
  // the last few things you searched, kept on this phone
  const [recent, setRecent] = useState<string[]>([]);
  const pageY = useRef(new Animated.Value(0)).current;   // pulled past the top, the banner stretches to fill the gap
  // ---- the map lives behind this tab (see flags.ts): a strip of it shows above the campus card; pulled down, the
  // card leaves the screen, the map takes over and the tab bar slides away with it ----
  const { height: winH, width: winW } = useWindowDimensions();
  const CARD_TOP = Math.max(insets.top - 12, 6) + 118;
  const MAP_FULL = (winH || 800) - CARD_TOP + 40;
  const [mapOpen, setMapOpen] = useState(false);
  const gone = (to: number) => Animated.timing(navGone, { toValue: to, duration: 320, useNativeDriver: false }).start();
  const drop = useDrop(MAP_FULL, () => { setMapOpen(true); gone(1); }, () => { setMapOpen(false); gone(0); });
  const dropRef = useRef(drop); dropRef.current = drop;
  useFocusEffect(useCallback(() => () => { if (MAP_ON_CAMPUS && dropRef.current.down) { dropRef.current.raise(); navGone.setValue(0); } }, []));
  const bandMid = Math.round(CARD_TOP / 2) + 14;
  useEffect(() => { AsyncStorage.getItem("rally.searches").then((v) => v && setRecent(JSON.parse(v))).catch(() => {}); }, []);
  const keep = (list: string[]) => { setRecent(list); AsyncStorage.setItem("rally.searches", JSON.stringify(list)).catch(() => {}); };
  const remember = () => { const t = q.trim().toLowerCase(); if (t.length > 1 && t !== recent[0]) track("search", { q: t.slice(0, 60) }); if (t.length > 1) keep([t, ...recent.filter((r) => r !== t)].slice(0, 6)); };
  const pageRef = useRef<ScrollView>(null);
  useEffect(() => { onCampusSearch(() => { setFrom(null); setFinding(true); }); return () => onCampusSearch(null); }, []);
  const match = (s?: string | null) => found(s, q);

  const data = useMemo(() => {
    const seg = segIn === "home" ? "events" : segIn;
    const items = feed.data ?? [];
    if (seg === "events") { const r = items.filter((i) => i.type === "event").map((i: any) => i.event).filter((e: any) => match(e.title) || match(e.location_name) || match(e.org?.name)).sort((a: any, b: any) => a.starts_at.localeCompare(b.starts_at)); return q.trim() ? rankBy(r, (e: any) => sc.org(e.org_id) + sc.trending(`event:${e.id}`) + 0.5 * sc.person(e.host_user_id)) : r; }
    if (seg === "tasks") return items.filter((i) => i.type === "task").map((i: any) => i.task).filter((t: any) => match(t.title));
    if (seg === "orgs") {
      // the order is for you: orgs your friends are in first, then ones that fit what you said you're into, then the
      // biggest. searching puts it back in a-z
      const fin = friendsIn.data ?? {}, likes = ((meQ.data as any)?.interests ?? []) as string[];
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
  const wishTop = useQuery({ queryKey: ["wishes", "top"], queryFn: () => api.wishes("top"), staleTime: 5 * 60_000 });
  const weekAgo = Date.now() - 7 * 864e5;
  const fresh = [
    ...(orgs.data ?? []).filter((o) => new Date(o.created_at).getTime() > weekAgo).map((o) => ({ key: "o" + o.id, tag: "org", title: o.name, go: `/org/${o.id}`, photo: publicUrl("media", ((o as any).page as api.OrgPage | null)?.banner_path) })),
    ...events.filter((e: any) => new Date(e.created_at).getTime() > weekAgo).map((e: any) => ({ key: "e" + e.id, tag: "new", title: e.title, go: `/event/${e.id}`, photo: publicUrl("media", e.cover_path) })),
    ...(services.data ?? []).slice(0, 4).map((x) => ({ key: "s" + x.id, tag: x.category, title: x.title, go: `/service/${x.id}` })),
  ].slice(0, 10) as { key: string; tag: string; title: string; go: string; photo?: string | null }[];
  const banner = school.data?.banner_path ?? null;
  const showHome = seg === "home" && !q.trim();
  const listSeg: Exclude<Seg, "home"> = seg === "home" ? "events" : seg;
  const hotW = Math.min(360, (typeof window !== "undefined" && (window as any).innerWidth ? (window as any).innerWidth : 390) - 44);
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
  const WASH: [string, string, string][] = [[fx.washSlate, fx.washSage, fx.washTan], [fx.washMint, fx.washStone, fx.washClay], [fx.washLav, fx.washMist, fx.washOlive], ["#B79A8E", "#A3A79B", fx.washTeal]];

  const FILL = { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 } as const;
  const cream = fx.cream;
  /** The strip across the top of every tile: name, how many, and a chevron. */
  const tileHead = (title: string, count: number, light: boolean, fresh?: number) => (
    <Row gap={6} style={{ height: 34, paddingHorizontal: 10 }}>
      <T size={14} weight="black" color={light ? cream : c.ink}>{title}</T>
      {count ? <T size={12.5} weight="semi" color={light ? "rgba(255,253,246,0.85)" : c.muted2}>{count}</T> : null}
      {fresh ? <View style={{ paddingHorizontal: 6, height: 18, borderRadius: 6, backgroundColor: c.alert, justifyContent: "center" }}><T size={10.5} weight="black" color={cream} style={{ lineHeight: 13 }}>{fresh} new</T></View> : null}
      <View style={{ flex: 1 }} />
      <OpenDot light={light} />
    </Row>
  );
  // widgets, like a phone home screen: all the same size, two to a row, nearly square
  const TILE = { height: Math.round(((Math.min(winW, 560) - 36) / 2) * 1.08), borderRadius: rad.lg, overflow: "hidden" } as const;
  // a soft shadow under the strip's words so they read on any photo sliding under them
  const SH = { textShadowColor: "rgba(20,14,10,0.45)", textShadowRadius: 6, textShadowOffset: { width: 0, height: 1 } };
  const go = (key: Exclude<Seg, "home"> | "services") => (key === "services" ? router.push("/services") : setSeg(key));
  /** A photo tile you can swipe through: the trending few, then an arrow to see them all. Tapping one opens the
   *  expanded page with that one up first. */
  const photoTile = (key: Exclude<Seg, "home">, title: string, count: number, list: Hot[], empty: string) => (
    <View key={key} style={{ flex: 1 }}>
      <SwipeTile list={list} empty={empty} height={TILE.height} head={() => headN(title, count, true)} wash={WASH} onOpen={(i) => (key === "places" ? setSeg("places") : openAt(key, i))} />
    </View>
  );
  /** A paper tile: its own content under the strip. */
  const cardTile = (key: Exclude<Seg, "home"> | "services", title: string, count: number, body: React.ReactNode) => (
    <View key={key} style={{ flex: 1 }}><Bounce label={title} scale={0.97} onPress={() => go(key)} style={{ ...TILE, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
      {body}
    </Bounce></View>
  );
  const org0 = hotFor("orgs")[0] ? (orgs.data ?? []).find((o) => o.id === hotFor("orgs")[0].id) : undefined;
  const org0Banner = publicUrl("media", ((org0 as any)?.page as api.OrgPage | undefined)?.banner_path);
  const sublets = useListings("sublet");
  const sub0 = (sublets.data ?? [])[0];
  const greeks = (orgs.data ?? []).filter((o) => o.kind === "greek").slice(0, 6);
  const greekIds = new Set((orgs.data ?? []).filter((o) => o.kind === "greek").map((o) => o.id));
  const rush = items.filter((i: any) => i.type === "event" && greekIds.has(i.event?.org_id) && /rush|recruit|bid day|bid night/i.test(i.event?.title ?? "")
    && new Date(i.event.starts_at).getTime() > Date.now() - 3 * 864e5 && new Date(i.event.starts_at).getTime() < Date.now() + 21 * 864e5);
  /** A tile's top strip with which one of the trending few you're on. */
  // a tile's top line, like a feed card's "from" line: the category's icon in a small chip, its name, how many, what's
  // new, and the way in. on a photo it's cream; on paper it's ink
  const iconFor = (t: string): IconName => (t.startsWith("around") ? "pin" : t === "deals" ? "star" : t === "orgs" ? "people" : t === "housing" ? "home" : t === "services" ? "tool" : t === "events" ? "cal" : t === "opportunities" ? "cap" : t === "people" ? "smile" : "compass");
  const headN = (title: string, count: number, light: boolean, _i?: number, _n?: number, fresh = 0) => (
    <Row gap={7} style={{ height: 40, paddingHorizontal: 11 }}>
      <View style={{ width: 22, height: 22, borderRadius: 7, alignItems: "center", justifyContent: "center", backgroundColor: light ? "rgba(255,253,246,0.9)" : c.soft }}><Icon name={iconFor(title)} size={12} color={c.ink} /></View>
      <T size={14} weight="black" color={light ? cream : c.ink} style={light ? SH : undefined} lines={1}>{title}</T>
      {count ? <T size={12.5} weight="semi" color={light ? "rgba(255,253,246,0.85)" : c.muted2} style={light ? SH : undefined}>{count}</T> : null}
      {fresh ? <View style={{ paddingHorizontal: 6, height: 18, borderRadius: 6, backgroundColor: fx.roseDusk, justifyContent: "center" }}><T size={10.5} weight="black" color={cream} style={{ lineHeight: 13 }}>{fresh} new</T></View> : null}
      <View style={{ flex: 1 }} />
      <Icon name="chevron" size={12} color={light ? cream : c.muted2} stroke={2.6} />
    </Row>
  );
  const svc0 = (services.data ?? [])[0];
  // what's new this week, for the little pink "2 new" on each tile
  const wk = Date.now() - 7 * 864e5;
  const newer = (xs: { created_at: string }[] | undefined) => (xs ?? []).filter((x) => new Date(x.created_at).getTime() > wk).length;
  const lords = useQuery({ queryKey: ["landlords"], queryFn: api.landlords });
  const short = (n?: string | null) => { const [a, b] = (n ?? "").split(" "); return b ? `${a} ${b[0]}.` : a ?? ""; };
  const nextOf = (orgId: string) => items.filter((x: any) => x.type === "event" && x.event.org?.id === orgId && new Date(x.event.starts_at).getTime() > Date.now()).map((x: any) => x.event).sort((a: any, b: any) => a.starts_at.localeCompare(b.starts_at))[0];
  const deal0 = (deals.data ?? [])[0];

  // the search page grows out of the bar that was tapped
  const barRef = useRef<View>(null);
  const [from, setFrom] = useState<SearchFrom | null>(null);
  const openSearch = () => { const b = barRef.current; if (!b?.measureInWindow) { setFrom(null); setFinding(true); return; } b.measureInWindow((x, y, w, h) => { setFrom({ x, y, w, h }); setFinding(true); }); };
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
      .filter(([l]) => !pages.data || !({ "study spots": !pages.data.study, opportunities: !pages.data.opportunities, "move-out swap": !pages.data.items && !swapSoon() } as Record<string, boolean>)[l])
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
  const titleBlock = (
    <Row gap={10}>
      <Logo height={42} />
      <View>
        <T size={30} weight="display" color={cream} style={{ textShadowColor: "rgba(60,40,30,0.3)", textShadowRadius: 6, textShadowOffset: { width: 0, height: 1 } }}>campus</T>
        <T size={12} weight="regular" color="rgba(255,253,246,0.85)" style={{ lineHeight: 14 }}>everything at {(school.data?.short_name ?? "your school").toLowerCase()}</T>
      </View>
    </Row>
  );

  /** "trending this week": big cards across the top of every category, the same as on deals */
  // small cards: a glance at what's hot, two and a bit on screen, so the full list starts right under it
  const TREND_W = Math.round(Math.min(winW, 560) * 0.42);
  const trendRow = (<View style={{ gap: 10, marginBottom: 4 }}>
            <Row gap={6}><Icon name="star" size={14} color={c.roseInk} /><T size={15} weight="black">trending this week</T></Row>
            <ScrollView ref={hotRef} key={listSeg} horizontal showsHorizontalScrollIndicator={false} snapToInterval={TREND_W + 10} decelerationRate="fast" onLayout={() => { if (hotStart) setTimeout(() => hotRef.current?.scrollTo({ x: hotStart * (TREND_W + 10), animated: false }), 0); }} contentOffset={{ x: hotStart * (TREND_W + 10), y: 0 }} style={{ marginHorizontal: -12 }} contentContainerStyle={{ paddingHorizontal: 12, gap: 10 }}>
              {hot.map((h) => (
                <Bounce key={h.id} label={h.title} scale={0.98} onPress={() => h.go && router.push(h.go as never)} style={{ width: TREND_W, height: 168, borderRadius: rad.lg, overflow: "hidden", backgroundColor: c.map }}>
                  <LinearGradient colors={WASH[h.wash]} start={{ x: 0, y: 0 }} end={{ x: 0.7, y: 1 }} style={FILL} />
                  {h.photo ? <Image source={{ uri: h.photo }} style={FILL} contentFit="cover" transition={250} /> : null}
                  <LinearGradient colors={["rgba(20,14,10,0)", "rgba(20,14,10,0)", "rgba(20,14,10,0.7)"]} locations={[0, 0.45, 1]} style={FILL} />
                  <View style={{ position: "absolute", top: 12, left: 12, flexDirection: "row", gap: 6 }}><View style={{ height: 24, paddingHorizontal: 8, borderRadius: rad.sm, backgroundColor: "rgba(20,14,10,0.55)", justifyContent: "center" }}><T size={12} weight="black" color={cream}>#{hot.indexOf(h) + 1}</T></View></View>
                  {h.tag ? <View style={{ position: "absolute", top: 12, left: 50, height: 24, paddingHorizontal: 9, borderRadius: rad.sm, backgroundColor: "rgba(255,253,246,0.9)", justifyContent: "center" }}><T size={12} weight="black" color={fx.ink}>{h.tag}</T></View> : null}
                  <View style={{ position: "absolute", left: 14, right: 14, bottom: 14, gap: 4 }}>
                    {h.logo ? <View style={{ alignSelf: "flex-start", marginBottom: 2, borderRadius: 10, borderWidth: 2, borderColor: cream }}><Avatar name={h.logo.name} path={h.logo.path} id={h.logo.id} size={30} square bg={h.logo.bg ?? undefined} /></View> : null}
                    <T size={16} weight="display" color={cream} asis lines={2} style={{ lineHeight: 19 }}>{h.title}</T>
                    {h.sub ? <T size={11.5} weight="semi" color={cream} asis lines={1} style={{ opacity: 0.92 }}>{h.sub}</T> : null}
                  </View>
                </Bounce>
              ))}
            </ScrollView>
            {listSeg === "activities" ? null : <T size={15} weight="black" style={{ marginTop: 6 }}>all {CAT[listSeg].title}</T>}
          </View>
  );
  const hasCats = orgCats.length > 1 || hasGroups || !!greekIds.size;
  const myOrgIds = new Set(((mineOrgs.data ?? []) as any[]).map((m) => m.org?.id));
  /** the org catalog's list: the type picked, what's typed in its search, in the order picked */
  const orgList = (all: any[]) => {
    const t = orgQ.trim().toLowerCase();
    let l = orgCat === "all" ? all : all.filter((o) => (orgCat === "groups" ? o.student_group : orgCat === "greek" ? o.kind === "greek" || o.category === "greek" : o.category === orgCat));
    if (t) l = l.filter((o) => `${o.name} ${o.tagline ?? ""} ${o.category ?? ""} ${o.about ?? ""}`.toLowerCase().includes(t));
    const members = (o: any) => Number(o.members?.[0]?.count ?? 0);
    if (orgSort === "big") l = [...l].sort((a, b) => members(b) - members(a));
    else if (orgSort === "az") l = [...l].sort((a, b) => a.name.localeCompare(b.name));
    else if (orgSort === "new") l = [...l].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    return l;
  };
  const SORTS: [typeof orgSort, string][] = [["active", "for you"], ["big", "biggest"], ["az", "a–z"], ["new", "newest"]];
  // the org catalog's search and pickers live in the banner, frosted over its picture
  const orgTools = (
    <View style={{ gap: 8, paddingBottom: 4 }}>
      <View style={{ marginHorizontal: 12, flexDirection: "row", gap: 8 }}>
        <View style={{ flex: 1, height: 42, borderRadius: 21, backgroundColor: "rgba(255,253,246,0.94)", flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, ...shadow.card }}>
          <Icon name="search" size={16} color={c.ink} />
          <TextInput value={orgQ} onChangeText={setOrgQ} placeholder={`search ${(orgs.data ?? []).length} orgs`} placeholderTextColor="#8A7F74" accessibilityLabel="Search orgs" style={{ flex: 1, minWidth: 0, height: 42, fontSize: 15, color: "#2A211B" }} />
          {orgQ ? <Pressable accessibilityLabel="Clear" hitSlop={8} onPress={() => setOrgQ("")} style={{ width: 20, height: 20, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(42,33,27,0.12)" }}><Icon name="close" size={10} color="#2A211B" stroke={2.6} /></Pressable> : null}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={`Order: ${SORTS.find((x) => x[0] === orgSort)?.[1]}`} onPress={() => setSortOpen((o) => !o)}
          style={({ pressed }) => ({ height: 42, paddingHorizontal: 13, borderRadius: 21, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: sortOpen ? "#FFFDF6" : "rgba(255,253,246,0.24)", borderWidth: 1, borderColor: "rgba(255,253,246,0.5)", opacity: pressed ? 0.85 : 1 })}>
          <Icon name="list" size={13} color={sortOpen ? "#2A211B" : "#FFFDF6"} /><T size={13} weight="bold" color={sortOpen ? "#2A211B" : "#FFFDF6"}>{SORTS.find((x) => x[0] === orgSort)?.[1]}</T>
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 12, gap: 6 }}>
        {/* this month's board, once a school has enough orgs for one */}
        {boardOn.data ? <Pressable accessibilityRole="button" accessibilityLabel="Most active orgs this month" onPress={() => router.push("/org-board" as never)} style={{ height: 30, paddingHorizontal: 11, borderRadius: 15, flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: c.butter }}><Icon name="star" size={12} color={c.butterInk} /><T size={12.5} weight="bold" color={c.butterInk}>most active</T></Pressable> : null}
        {["all", ...(hasGroups ? ["groups"] : []), ...(greekIds.size ? ["greek"] : []), ...orgCats.filter((k) => k !== "greek")].map((k) => {
          const on = orgCat === k;
          return (
            <Pressable key={k} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => setOrgCat(k)} style={{ height: 30, paddingHorizontal: 12, borderRadius: 15, justifyContent: "center", backgroundColor: on ? "#FFFDF6" : "rgba(255,253,246,0.18)", borderWidth: 1, borderColor: on ? "#FFFDF6" : "rgba(255,253,246,0.35)" }}>
              <T size={12.5} weight={on ? "black" : "bold"} color={on ? "#2A211B" : "#FFFDF6"}>{k}</T>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
  const sortMenu = sortOpen ? (
    <View style={{ position: "absolute", zIndex: 30, right: 12, top: insets.top + 116 + 54, width: 170, padding: 6, borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, ...shadow.lift }}>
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
      ) : showHome ? <Animated.View pointerEvents="box-none" style={{ position: "absolute", top: Math.max(insets.top - 12, 6), left: 16, right: 16, zIndex: 6, opacity: navHide.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }), transform: [{ translateY: navHide.interpolate({ inputRange: [0, 1], outputRange: [0, -30] }) }] }}>{titleBlock}</Animated.View> : null}
      {/* campus home stays underneath a category page, so dragging the category away shows it */}
      <Animated.View pointerEvents={showHome ? "auto" : "none"} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, opacity: showHome ? 1 : pageX ? pageX.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: "clamp" }) : 0 }}>
      {(
        <>
        {MAP_ON_CAMPUS ? null : (
        <BannerBack y={pageY} h={250 + insets.top} pin>
            <LinearGradient colors={heroGradient as unknown as [string, string, string]} start={{ x: 0, y: 0.2 }} end={{ x: 1, y: 0.8 }} style={FILL} />
            <Image source={publicUrl("media", banner) ? { uri: publicUrl("media", banner)! } : BANNERS.campus} style={FILL} contentFit="cover" />
            <LinearGradient colors={["rgba(30,20,15,0.34)", "rgba(250,246,238,0)", c.bg]} locations={[0, 0.4, 0.8]} style={FILL} />
        </BannerBack>
        )}
        <Animated.View {...(MAP_ON_CAMPUS ? drop.touch : {})} style={MAP_ON_CAMPUS ? { position: "absolute", left: 0, right: 0, top: CARD_TOP, bottom: 0, transform: [{ translateY: drop.y }], borderTopLeftRadius: rad.xl, borderTopRightRadius: rad.xl, backgroundColor: c.bg, overflow: "hidden", shadowColor: fx.shadow, shadowOpacity: 0.14, shadowRadius: 24, shadowOffset: { width: 0, height: -8 } } : { flex: 1 }}>
        {MAP_ON_CAMPUS ? <View pointerEvents="none" style={{ alignItems: "center", paddingTop: 8, paddingBottom: 2 }}><View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: "rgba(78,68,64,0.22)" }} /></View> : null}
        <ScrollView ref={pageRef} showsVerticalScrollIndicator={false} onScroll={(e) => { onNavScroll(e); pageY.setValue(e.nativeEvent.contentOffset.y); if (MAP_ON_CAMPUS) drop.onScroll(e); }} scrollEventThrottle={16} contentContainerStyle={{ paddingBottom: 130 }}>
          <View style={MAP_ON_CAMPUS ? { paddingTop: 6, paddingHorizontal: 14 } : { paddingTop: Math.max(insets.top - 12, 6), paddingHorizontal: 16 }}>
            {MAP_ON_CAMPUS ? null : <><View style={{ height: 42 }} /><View style={{ height: 31 }} /></>}
            {searchBar}
          </View>
          <View style={{ paddingHorizontal: 14, paddingTop: 14, gap: 12 }}>
          <WentNudge style={{ marginBottom: 2 }} />
          <QuestBanner />
          {/* most used first: the org directory and what's around town; deals (checked when you're heading out) last */}
          {/* every category gets a card, most used first */}
          <Appear delay={0}><Row gap={12} style={{ alignItems: "stretch", marginTop: -2 }}>
            {/* events: what's coming up, one card per event, its cover big */}
            <View style={{ flex: 1 }}><Pager n={Math.min(6, upcoming.length)} height={TILE.height} bg={c.card} border={c.div} label="Events" onOpen={(i) => (upcoming[i] ? router.push(`/event/${upcoming[i].id}` as never) : setSeg("events"))}
              head={(i) => headN("events", upcoming.length, !!upcoming[i]?.cover_path, i)}
              page={(i) => { const e: any = upcoming[i]; const cov = publicUrl("media", e?.cover_path); return (
                <View style={{ flex: 1 }}>
                  {cov ? <Image source={{ uri: cov }} style={{ position: "absolute", top: 0, left: 0, right: 0, height: "60%" }} contentFit="cover" transition={250} /> : null}
                  {cov ? <LinearGradient colors={["rgba(20,14,10,0.45)", "rgba(20,14,10,0)"]} locations={[0, 0.5]} style={{ position: "absolute", top: 0, left: 0, right: 0, height: "60%" }} /> : null}
                  <View style={{ flex: 1, justifyContent: "flex-end", padding: 11, gap: 3 }}>
                    {e ? <>
                      <View style={{ alignSelf: "flex-start", height: 22, paddingHorizontal: 8, borderRadius: 6, justifyContent: "center", backgroundColor: c.pinkTint }}><T size={11.5} weight="black" color={c.roseInk}>{when(e.starts_at)}</T></View>
                      <T size={14.5} weight="black" asis lines={2}>{e.title}</T>
                      {e.org?.name ? <T size={12} color={c.muted2} asis lines={1}>{e.org.name}</T> : null}
                    </> : <T size={13} weight="bold" color={c.muted2}>nothing on yet. post the first one</T>}
                  </View>
                </View>
              ); }} /></View>
            {/* the directory as a folder of every org's logo, like a folder on a phone's home screen; slide it for what's trending */}
            <View style={{ flex: 1 }}><Pager n={hotFor("orgs").length + 1} height={TILE.height} bg={c.card} border={c.div} label="Orgs" onOpen={(i) => (i === 0 ? setSeg("orgs") : openAt("orgs", i - 1))}
              head={(i) => headN("orgs", (orgs.data ?? []).length, i > 0, i, hotFor("orgs").length + 1, newer(orgs.data))}
              page={(j) => { if (j === 0) return <OrgFolder orgs={(orgs.data ?? []) as any[]} first={hotFor("orgs").map((h) => h.id)} />; const i = j - 1; const o: any = (orgs.data ?? []).find((x) => x.id === hotFor("orgs")[i]?.id); const ban = publicUrl("media", o?.page?.banner_path); return (
                <>
                  <View style={{ height: 88, backgroundColor: o?.color ?? c.soft }}>
                    <LinearGradient colors={WASH[(i + 1) % 4]} start={{ x: 0, y: 0 }} end={{ x: 0.7, y: 1 }} style={[FILL, { opacity: 0.85 }]} />
                    {ban ? <Image source={{ uri: ban }} style={FILL} contentFit="cover" transition={250} /> : null}
                    <LinearGradient colors={["rgba(20,14,10,0.45)", "rgba(20,14,10,0)"]} locations={[0, 0.5]} style={FILL} />
                    {o ? <View style={{ position: "absolute", right: 8, bottom: 8, paddingHorizontal: 7, height: 19, borderRadius: 5, backgroundColor: "rgba(20,14,10,0.42)", justifyContent: "center" }}><T size={11} weight="bold" color={cream} style={{ lineHeight: 13 }}>{o.category}</T></View> : null}
                  </View>
                  <View style={{ paddingHorizontal: 10, marginTop: -26, gap: 3 }}>
                    {o ? <View style={{ alignSelf: "flex-start", borderRadius: Math.round(42 * 0.28) + 3, borderWidth: 3, borderColor: c.card, backgroundColor: c.card }}><Avatar name={o.name} path={o.logo_path} id={o.id} size={42} square bg={o.color} /></View> : null}
                    <T size={14.5} weight="black" asis lines={1}>{o?.name ?? "no orgs yet"}</T>
                    {o?.tagline ? <T size={12} color={c.muted2} asis lines={2}>{o.tagline}</T> : null}
                  </View>
                  <View style={{ flex: 1 }} />
                  {o ? (() => { const m = o.members?.[0]?.count ?? 0; const nx = nextOf(o.id); return (
                    <View style={{ paddingHorizontal: 10, paddingBottom: 10, gap: 1 }}>
                      {m ? <T size={12} weight="bold" asis>{m} {m === 1 ? "member" : "members"}</T> : null}
                      {nx ? <T size={12} weight="bold" color={c.roseInk} asis lines={1}>next {when(nx.starts_at)}</T> : null}
                    </View>
                  ); })() : null}
                </>
              ); }} /></View>
          </Row></Appear>
          <Appear delay={60}><Row gap={12} style={{ alignItems: "stretch", marginTop: -2 }}>
            {/* around town is a polaroid: the photo taped in, a little sticker, the place and the thing to do there */}
            <View style={{ flex: 1 }}><Pager n={hotFor("places").length + Math.min(3, (deals.data ?? []).length)} height={TILE.height} bg={c.card} border={c.div} label="Places" onOpen={(i) => (i >= hotFor("places").length ? router.push("/deals" as never) : setSeg("places"))}
              head={(i) => headN("around " + (school.data?.city ?? "town").split(",")[0].toLowerCase(), local.data?.length ?? 0, false, i, hotFor("places").length, newer(deals.data))}
              // the town's places, then its student deals (deals are a page of around town now)
              page={(i) => { if (i >= hotFor("places").length) return dealPage(i - hotFor("places").length); const h = hotFor("places")[i]; const pl = (local.data ?? []).find((x) => x.id === h?.id); const act = pl?.acts?.[0]; return (
                <View style={{ flex: 1, paddingTop: 36, paddingHorizontal: 9, paddingBottom: 10 }}>
                  <View style={{ height: 84, backgroundColor: c.map, overflow: "visible" }}>
                    {h?.photo ? <Image source={{ uri: h.photo }} style={FILL} contentFit="cover" transition={250} /> : <LinearGradient colors={WASH[i % 4]} style={FILL} />}
                    <View style={{ position: "absolute", top: -7, left: "38%", width: 44, height: 14, backgroundColor: "rgba(246,226,160,0.85)", transform: [{ rotate: "-3deg" }] }} />
                    <View style={{ position: "absolute", top: 7, right: 7, paddingHorizontal: 7, height: 20, borderRadius: 6, backgroundColor: "#E9B978", justifyContent: "center", transform: [{ rotate: "3deg" }] }}><T size={11} weight="black" color={cream}>{(school.data?.city ?? "town").split(",")[0].toLowerCase()}</T></View>
                  </View>
                  <View style={{ paddingTop: 9, gap: 2 }}>
                    <T size={15} weight="black" asis lines={1}>{h?.title ?? "places worth going"}</T>
                    {act ? <T size={12} color={c.muted2} asis lines={1}>{act.label} <T size={12} weight="bold" color={c.muted2}>↑{act.up}</T></T> : null}
                    {pl?.area ? <T size={12} weight="bold" color="#A8743A" asis lines={1}>{pl.area}</T> : null}
                  </View>
                </View>
              ); }} /></View>
            <View style={{ flex: 1 }}><Pager n={(sublets.data ?? []).length} height={TILE.height} bg={c.card} border={c.div} label="Housing" onOpen={() => router.push("/housing" as never)}
              head={(i) => headN("housing", (sublets.data ?? []).length, !!(sublets.data ?? []).length || !!topPlace.data, i, undefined, newer(sublets.data))}
              page={(i) => { const sb = (sublets.data ?? [])[i]; return sb ? (
                <>
                  <View style={{ height: 92 }}>
                    {sb.photo_paths?.[0] ? <Image source={{ uri: publicUrl("media", sb.photo_paths[0])! }} style={FILL} contentFit="cover" transition={250} /> : <LinearGradient colors={WASH[2]} style={FILL} />}
                    <LinearGradient colors={["rgba(20,14,10,0.5)", "rgba(20,14,10,0)"]} locations={[0, 0.55]} style={FILL} />
                    {/* the price and the landlord's rating, pinned on the photo */}
                    <Row gap={5} style={{ position: "absolute", left: 7, right: 7, bottom: 7 }}>
                      <View style={{ paddingHorizontal: 8, height: 24, borderRadius: rad.sm, backgroundColor: "rgba(255,253,246,0.95)", justifyContent: "center" }}><T size={13} weight="black" color={c.ink}>{dollars(sb.price_cents)}/mo</T></View>
                      <View style={{ flex: 1 }} />
                      {(() => { const l = (lords.data ?? []).find((x) => x.id === sb.landlord_id); const st = l?.reviews ?? []; return st.length ? <View style={{ paddingHorizontal: 7, height: 22, borderRadius: rad.sm, backgroundColor: "rgba(20,14,10,0.6)", flexDirection: "row", alignItems: "center", gap: 3 }}><T size={11} weight="bold" color={cream}>landlord</T><Icon name="star" size={10} color={cream} fill={cream} /><T size={11} weight="bold" color={cream}>{(st.reduce((t, x) => t + x.stars, 0) / st.length).toFixed(1)}</T></View> : null; })()}
                    </Row>
                  </View>
                  <View style={{ flex: 1, paddingHorizontal: 11, paddingTop: 9, paddingBottom: 12, gap: 3 }}>
                    <T size={14.5} weight="black" asis lines={2}>{sb.title}</T>
                    <View style={{ flex: 1 }} />
                    <Row gap={4}><Icon name="pin" size={12} color={c.muted2} /><T size={12} color={c.muted2} asis lines={1} style={{ flex: 1 }}>{sb.location_name ?? "near campus"}</T></Row>
                  </View>
                </>
              ) : topPlace.data ? (
                // no sublets right now: the best-rated place students live, with its score on its photo
                <>
                  <View style={{ height: 92 }}>
                    {publicUrl("media", topPlace.data.photo) ? <Image source={{ uri: publicUrl("media", topPlace.data.photo)! }} style={FILL} contentFit="cover" transition={250} /> : <LinearGradient colors={WASH[2]} style={FILL} />}
                    <LinearGradient colors={["rgba(20,14,10,0.5)", "rgba(20,14,10,0)"]} locations={[0, 0.55]} style={FILL} />
                    {topPlace.data.stats.overall != null ? <View style={{ position: "absolute", left: 7, bottom: 7, flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, height: 24, borderRadius: rad.sm, backgroundColor: "rgba(255,253,246,0.95)" }}><Icon name="star" size={11} color={c.butterInk} /><T size={13} weight="black">{topPlace.data.stats.overall.toFixed(1)}</T></View> : null}
                  </View>
                  <View style={{ flex: 1, paddingHorizontal: 11, paddingTop: 9, paddingBottom: 12, gap: 3 }}>
                    <T size={11} weight="black" color={c.sageInk}>top rated</T>
                    <T size={14.5} weight="black" asis lines={2}>{topPlace.data.name ?? topPlace.data.address}</T>
                    <View style={{ flex: 1 }} />
                    <T size={12} color={c.muted2} asis lines={1}>{topPlace.data.stats.n} reviews{topPlace.data.area ? ` · ${topPlace.data.area}` : ""}</T>
                  </View>
                </>
              ) : (
                <View style={{ flex: 1, paddingHorizontal: 11, paddingBottom: 12, gap: 6, justifyContent: "flex-end" }}>
                  <Icon name="home" size={22} color={c.ink} />
                  <T size={16} weight="black">places rated by students</T>
                  <T size={12.5} color={c.muted2}>landlords scored, rent people paid, and sublets</T>
                </View>
              ); }} /></View>
          </Row></Appear>
          <Appear delay={120}><Row gap={12} style={{ alignItems: "stretch", marginTop: -2 }}>
            <View style={{ flex: 1 }}><Pager n={(services.data ?? []).length} height={TILE.height} bg={c.card} border={c.div} label="Services" onOpen={() => router.push("/services" as never)}
              head={(i) => headN("services", (services.data ?? []).length, false, i, undefined, newer(services.data as any))}
              page={(i) => { const sv = (services.data ?? [])[i]; const rv = sv?.reviews ?? []; const avg = rv.length ? rv.reduce((t, x) => t + x.stars, 0) / rv.length : null;
                const booked = (sv?.slots ?? []).filter((x) => x.booked_by).length; const open = (sv?.slots ?? []).filter((x) => !x.booked_by && new Date(x.starts_at).getTime() > Date.now()).sort((x, y) => x.starts_at.localeCompare(y.starts_at))[0]; return (
                <View style={{ flex: 1, paddingHorizontal: 11, paddingTop: 42, paddingBottom: 11, gap: 10 }}>
                  {sv ? (
                    <>
                      <Row gap={9}>
                        <Avatar name={sv.provider?.full_name ?? "?"} path={sv.provider?.avatar_path} id={sv.provider?.id} size={50} />
                        <View style={{ flex: 1 }}>
                          <T size={14.5} weight="black" asis lines={1}>{short(sv.provider?.full_name)}</T>
                          {avg ? <Row gap={3}><Icon name="star" size={11} color={fx.gold} fill={fx.gold} /><T size={12} weight="bold" color={c.muted2}>{avg.toFixed(1)}</T></Row> : <T size={12} color={c.muted2}>{sv.category}</T>}
                        </View>
                      </Row>
                      <T size={13.5} weight="bold" asis lines={2} style={{ lineHeight: 18 }}>{sv.title}</T>
                      {booked ? <T size={12} color={c.muted2}>{booked} booked</T> : null}
                      <View style={{ flex: 1 }} />
                      <View style={{ borderTopWidth: 1, borderStyle: "dashed", borderColor: c.line, paddingTop: 8, flexDirection: "row", alignItems: "baseline", gap: 4 }}>
                        <T size={18} weight="display">{sv.price_cents ? dollars(sv.price_cents) : "free"}</T>
                        {sv.price_cents ? <T size={11.5} color={c.muted2}>per session</T> : null}
                        <View style={{ flex: 1 }} />
                        {open ? <T size={11.5} weight="bold" color={c.roseInk} asis lines={1}>next {when(open.starts_at).split(" ")[0]}</T> : null}
                      </View>
                    </>
                  ) : <T size={13} weight="bold" color={c.muted2}>tutoring, photos, haircuts from students</T>}
                </View>
              ); }} /></View>
            {/* opportunities: campus jobs, research spots, internships */}
            <View style={{ flex: 1 }}><Pager n={1} height={TILE.height} bg={c.card} border={c.div} label="Opportunities" onOpen={() => router.push("/opportunities" as never)}
              head={(i) => headN("opportunities", (opps.data ?? []).length, false, i)}
              page={() => (
                <View style={{ flex: 1, paddingTop: 42, paddingHorizontal: 11, paddingBottom: 11, gap: 9 }}>
                  {(opps.data ?? []).slice(0, 3).map((o) => (
                    <View key={o.id} style={{ gap: 1 }}>
                      <T size={10.5} weight="black" color={c.blueInk}>{o.kind}</T>
                      <T size={13.5} weight="black" asis lines={1}>{o.title}</T>
                      <T size={11.5} color={c.muted2} asis lines={1}>{o.who}{o.pay ? ` · ${o.pay}` : ""}</T>
                    </View>
                  ))}
                  {!(opps.data ?? []).length ? <T size={13} weight="bold" color={c.muted2}>campus jobs, research spots and internships</T> : null}
                </View>
              )} /></View>
          </Row></Appear>
          <Appear delay={180}><Row gap={12} style={{ alignItems: "stretch", marginTop: -2 }}>
            {/* people you might know: four faces, like a little yearbook page */}
            <View style={{ flex: 1 }}><Pager n={1} height={TILE.height} bg={c.card} border={c.div} label="People" onOpen={() => setSeg("people")}
              head={(i) => headN("people", (people.data ?? []).length, false, i)}
              page={() => (
                <View style={{ flex: 1, paddingTop: 42, paddingHorizontal: 11, paddingBottom: 11, flexDirection: "row", flexWrap: "wrap", alignContent: "space-between", justifyContent: "space-between" }}>
                  {(people.data ?? []).slice(0, 4).map((pp: any) => (
                    <View key={pp.id} style={{ width: "47%", alignItems: "center", gap: 3 }}>
                      <Avatar name={pp.full_name} path={pp.avatar_path} id={pp.id} size={Math.round(TILE.height * 0.24)} />
                      <T size={12} weight="bold" asis lines={1}>{short(pp.full_name)}</T>
                    </View>
                  ))}
                  {!(people.data ?? []).length ? <T size={13} weight="bold" color={c.muted2}>find classmates and people in your orgs</T> : null}
                </View>
              )} /></View>
                      <View style={{ flex: 1 }}><WallTile height={TILE.height} /></View>
          </Row></Appear>
          <Appear delay={200}><Row gap={12} style={{ alignItems: "stretch", marginTop: -2 }}>
            {/* tasks: the best-paying open ones, so they're findable even when home has scrolled past them */}
            <View style={{ flex: 1 }}><Pager n={1} height={TILE.height} bg={c.card} border={c.div} label="Tasks" onOpen={() => setSeg("tasks")}
              head={(i) => headN("tasks", tasks.length, false, i)}
              page={() => (
                <View style={{ flex: 1, paddingTop: 42, paddingHorizontal: 11, paddingBottom: 11, gap: 9 }}>
                  {[...tasks].sort((x: any, y: any) => y.pay_cents - x.pay_cents).slice(0, 3).map((t: any) => (
                    <View key={t.id} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <View style={{ paddingHorizontal: 6, height: 20, borderRadius: 6, justifyContent: "center", backgroundColor: c.sage }}><T size={11} weight="black" color={c.sageInk}>{taskPay(t)}</T></View>
                      <T size={13} weight="black" asis lines={1} style={{ flex: 1 }}>{t.title}</T>
                    </View>
                  ))}
                  {!tasks.length ? <T size={13} weight="bold" color={c.muted2}>get paid to help out, or post something you need done</T> : null}
                </View>
              )} /></View>
            {/* the student wishlist: what people want changed here, upvoted */}
            <View style={{ flex: 1 }}><Pager n={1} height={TILE.height} bg={c.card} border={c.div} label="Wishlist" onOpen={() => router.push("/wishlist" as never)}
              head={(i) => headN("wishlist", (wishTop.data?.wishes ?? []).length, false, i)}
              page={() => (
                <View style={{ flex: 1, paddingTop: 42, paddingHorizontal: 11, paddingBottom: 11, gap: 9 }}>
                  {(wishTop.data?.wishes ?? []).slice(0, 3).map((w) => (
                    <View key={w.id} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <T size={11.5} weight="black" color={c.butterInk} style={{ minWidth: 24 }}>↑{w.votes}</T>
                      <T size={13} weight="black" asis lines={1} style={{ flex: 1 }}>{w.title}</T>
                    </View>
                  ))}
                  {!(wishTop.data?.wishes ?? []).length ? <T size={13} weight="bold" color={c.muted2}>what should change here? add it, upvote it</T> : null}
                </View>
              )} /></View>
          </Row></Appear>
          {/* rush season only: chapters are orgs the rest of the year (orgs › greek) */}
          {rush.length ? (
            <Appear delay={240}><Pressable accessibilityRole="button" onPress={() => router.push("/greek" as never)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: rad.lg, backgroundColor: c.lav, opacity: pressed ? 0.85 : 1 })}>
              <View style={{ flexDirection: "row" }}>{greeks.slice(0, 3).map((g, i) => <View key={g.id} style={{ marginLeft: i ? -10 : 0, borderRadius: Math.round(34 * 0.28) + 2, borderWidth: 2, borderColor: c.lav }}><Avatar name={g.name} path={g.logo_path} id={g.id} size={34} square bg={g.color} /></View>)}</View>
              <View style={{ flex: 1 }}>
                <T size={16} weight="black">rush is on</T>
                <T size={12.5} weight="bold" color={c.muted2} asis lines={1}>{rush.length} rush {rush.length === 1 ? "event" : "events"} coming up · the schedule, chapters and the quiz</T>
              </View>
              <Icon name="chevron" size={13} color={c.ink} />
            </Pressable></Appear>
          ) : null}
          {/* a footer, not a button: quiet, at the very bottom */}
          
          </View>
        </ScrollView>
        </Animated.View>
        </>
      )}
      </Animated.View>
      {showHome ? null : (
      <Animated.View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: c.bg, shadowColor: fx.shadow, shadowOpacity: 0.16, shadowRadius: 18, shadowOffset: { width: -6, height: 0 }, transform: [{ translateX: pageX ?? 0 }] }}>
      {/* a plain page like deals: back, the title (tap to switch category), its action. the search bar only while searching */}
      <View style={{ flex: 1, backgroundColor: c.bg }}>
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
              tabs={listSeg === "places" || listSeg === "activities" ? { options: TOWN_TABS,
                value: townView === "traditions" ? "traditions" : listSeg === "activities" || townView === "things" ? "things" : "places",
                onChange: (v) => { if (v === "deals") { router.push("/deals" as never); return; } setTownView(v as typeof townView); if (listSeg === "activities") setSeg("places"); } } : undefined}
              tools={listSeg === "orgs" && !q.trim() ? orgTools : undefined} toolsH={listSeg === "orgs" && !q.trim() ? 92 : 0} />
          );
        })()}
        {q.trim() ? <View style={{ marginTop: 10, paddingHorizontal: 12 }}>{searchBar}</View> : null}
        {listSeg === "orgs" ? sortMenu : null}
      </View>
      {listSeg === "places" || listSeg === "activities" ? (
        // around town: the places, or the things to do at them (what used to be its own activities page)
        <View style={{ flex: 1 }}>
          <View style={{ paddingHorizontal: 12, paddingTop: 2 }}>
            {/* the other two halves of "around town": what you want to do, and where you've been */}
            <Row gap={8} style={{ marginTop: 10 }}>
              <Pressable accessibilityRole="button" onPress={() => router.push("/list")} style={({ pressed }) => ({ flex: 1, height: 38, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, backgroundColor: pressed ? c.line : c.soft })}><Icon name="save" size={14} color={c.ink} /><T size={13} weight="bold">my list</T></Pressable>
              <Pressable accessibilityRole="button" onPress={() => router.push("/passport")} style={({ pressed }) => ({ flex: 1, height: 38, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, backgroundColor: pressed ? c.line : c.soft })}><Icon name="check" size={14} color={c.ink} /><T size={13} weight="bold">been</T></Pressable>
              {/* checking in moved here from the header, which is now "add one" like every category */}
              <Pressable accessibilityRole="button" onPress={() => openCheckIn()} style={({ pressed }) => ({ flex: 1, height: 38, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, backgroundColor: pressed ? c.line : c.soft })}><Icon name="pin" size={14} color={c.ink} /><T size={13} weight="bold">i went</T></Pressable>
            </Row>
          </View>
          {townView === "traditions" ? <TraditionsList /> : listSeg === "activities" || townView === "things"
            ? <ThingsCatalog />
            : <LocalExplore top={12} header={hot.length ? <View style={{ paddingHorizontal: 12 }}>{trendRow}</View> : null} />}
        </View>
      ) : (
      <FlatList
        data={(listSeg === "events" && evDay !== null ? (data as any[]).filter((e) => sameDay(e.starts_at, evDay))
          : listSeg === "orgs" ? [...(orgList(data as any[]).length ? orgList(data as any[]) : [{ id: "__none" }])] : data) as any[]}
        keyExtractor={(x) => x.id}
        contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 120 }}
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
        ) : hot.length && !q.trim() ? trendRow : null}
        ListEmptyComponent={listSeg === "events" && evDay !== null
          ? <Empty title={`nothing on ${evDay === 0 ? "today" : new Date(Date.now() + evDay * 864e5).toLocaleDateString("en", { weekday: "long" }).toLowerCase()} yet`} duck={evDay === 0 ? "bed" : "plain"} says={evDay === 0 ? LINES.noEventsTonight : undefined} sub="be the one who makes the plan" action="post an event" icon="plus" onAction={() => router.push("/compose?kind=event" as never)} />
          : <Empty duck="flat" says={LINES.emptyFeed} title="nothing here yet" />}
        renderItem={({ item }) =>
          listSeg === "tasks" ? <TaskCard task={item} bigOK={false} /> :
          listSeg === "events" ? (
            <Pressable onPress={() => router.push(`/event/${item.id}`)} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 10, borderRadius: rad.md, backgroundColor: c.card }}>
              <View style={{ width: 46, height: 50, borderRadius: rad.sm, borderWidth: 1, borderColor: c.line, alignItems: "center", justifyContent: "center" }}>
                <T size={11} weight="black" color={c.roseInk}>{new Date(item.starts_at).toLocaleString("en", { month: "short" })}</T>
                <T size={18} weight="display">{new Date(item.starts_at).getDate()}</T>
              </View>
              <View style={{ flex: 1 }}>
                <T size={15} weight="black" asis lines={1}>{item.title}</T>
                <T size={12.5} color={c.muted2} asis lines={1}>{when(item.starts_at)}{item.location_name ? " · " + item.location_name : ""}</T>
              </View>
              <Icon name="chevron" size={14} color={c.muted} />
            </Pressable>
          ) : listSeg === "orgs" ? (
            item.id === "__none" ? <T size={14} color={c.muted2} center style={{ paddingVertical: 30 }}>{orgQ ? `no org matches "${orgQ}"` : "nothing in this one yet"}</T> : <OrgListCard org={item} friends={friendsIn.data?.[item.id]} mine={myOrgIds.has(item.id)} />
          ) : (
            <Pressable onPress={() => router.push(`/u/${item.id}`)} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 10, borderRadius: rad.md, backgroundColor: c.card }}>
              <Avatar name={item.full_name} path={item.avatar_path} id={item.id} size={44} />
              <View style={{ flex: 1 }}>
                <T size={15} weight="black" asis>{item.full_name}</T>
                <T size={12.5} color={c.muted2}>{[item.class_year ? `class of '${String(item.class_year).slice(2)}` : null, item.major].filter(Boolean).join(" · ")}</T>
              </View>
            </Pressable>
          )
        }
      />
      )}
      </View>
      </Animated.View>
      )}
      <FreshSheet items={fresh} at={freshAt} onClose={() => setFreshAt(null)} />
    </TabIn>
    </>
    </WentHost>
  );
}

/** Pages through a few photo cards inside a tile. The last page is an arrow to the full list. */
function SwipeTile({ list, empty, height, head, wash, onOpen }: { list: { id: string; title: string; sub?: string; photo: string | null; wash: number; n?: number }[]; empty: string; height: number; head: (i: number) => React.ReactNode; wash: [string, string, string][]; onOpen: (i: number) => void }) {
  const c = useColors();
  const cream = fx.cream;
  const FILL = { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 } as const;
  return (
    <Pager n={list.length} height={height} bg={c.map} label={list[0]?.title ?? empty} onOpen={onOpen} head={head} page={(k) => { const h = list[k]; return (
      <>
        <LinearGradient colors={wash[(h?.wash ?? 0) % wash.length]} start={{ x: 0, y: 0 }} end={{ x: 0.7, y: 1 }} style={FILL} />
        {h?.photo ? <Image source={{ uri: h.photo }} style={FILL} contentFit="cover" transition={250} /> : null}
        <LinearGradient colors={["rgba(20,14,10,0.5)", "rgba(20,14,10,0)", "rgba(20,14,10,0)", "rgba(20,14,10,0.62)"]} locations={[0, 0.2, 0.55, 1]} style={FILL} />
        {h?.n ? (
          <View style={{ position: "absolute", left: 9, top: 40, width: 40, height: 40, borderRadius: rad.sm, backgroundColor: "rgba(255,253,246,0.94)", alignItems: "center", justifyContent: "center" }}>
            <View style={{ transform: [{ rotate: "-90deg" }] }}><Icon name="chevron" size={13} color={c.rose} stroke={2.6} /></View>
            <T size={14} weight="black" color={fx.ink} style={{ lineHeight: 15 }}>{h.n}</T>
          </View>
        ) : null}
        <View style={{ position: "absolute", left: 11, right: 11, bottom: 11, gap: 4 }}>
          <T size={18} weight="black" asis lines={2} color={cream} style={{ letterSpacing: 0.2, lineHeight: 20 }}>{h?.title ?? empty}</T>
          {h?.sub ? <T size={12} weight="semi" asis lines={1} color={cream} style={{ opacity: 0.92 }}>{h.sub}</T> : null}
        </View>
      </>
    ); }} />
  );
}

/** The open arrow on a tile's top strip: a small round button, cream on a photo, soft on paper. */
function OpenDot({ light }: { light?: boolean }) {
  const c = useColors();
  return (
    <View style={{ width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: light ? "rgba(255,253,246,0.92)" : c.soft }}>
      <Icon name="chevron" size={10} color={c.ink} stroke={2.8} />
    </View>
  );
}

/** The org directory's tile: four logos in a frosted square, the way a folder of apps looks, trending ones first. */
function OrgFolder({ orgs, first }: { orgs: any[]; first: string[] }) {
  const c = useColors();
  const [cell, setCell] = useState(0);
  const listed = orgs.filter((o) => o.listed !== false);
  const pick = [...first.map((id) => listed.find((o) => o.id === id)).filter(Boolean), ...[...listed].sort((a, b) => Number(b.members?.[0]?.count ?? 0) - Number(a.members?.[0]?.count ?? 0))]
    .filter((o, k, a) => a.findIndex((x) => x.id === o.id) === k).slice(0, 4);
  return (
    <View style={{ flex: 1, paddingTop: 40, paddingHorizontal: 11, paddingBottom: 11 }}>
      <View onLayout={(e) => setCell(Math.floor((Math.min(e.nativeEvent.layout.width, e.nativeEvent.layout.height) - 16) * 0.46))} style={{ flex: 1, borderRadius: rad.md + 4, padding: 8, backgroundColor: c.soft, flexDirection: "row", flexWrap: "wrap", alignContent: "space-between", justifyContent: "space-between" }}>
        {Array.from({ length: 4 }, (_, k) => {
          const o = pick[k];
          return (
            <View key={k} style={{ width: "46%", aspectRatio: 1, alignItems: "center", justifyContent: "center", borderRadius: 10, backgroundColor: o ? "transparent" : "rgba(78,68,64,0.06)" }}>
              {o && cell ? <Avatar name={o.name} path={o.logo_path} id={o.id} size={cell} square bg={o.color} /> : null}
            </View>
          );
        })}
      </View>
    </View>
  );
}

function Pager({ n, height, bg, border, label, head, page, onOpen }: { n: number; height: number; bg: string; border?: string; label: string; head: (i: number) => React.ReactNode; page: (i: number) => React.ReactNode; onOpen: (i: number) => void }) {
  const c = useColors();
  const [w, setW] = useState(0);
  const [at, setAt] = useState(0);
  const count = Math.min(n, 6);
  const GAP = 8;
  const PULL = 64;                    // drag this far past the last card and letting go opens the full page
  const x = useRef(new Animated.Value(0)).current;
  const lastX = Math.max(0, (count - 1) * (w + GAP));
  const pulled = useRef(false);
  const idle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const tip = x.interpolate({ inputRange: [lastX, lastX + PULL - 1, lastX + PULL], outputRange: [0, 0, 1], extrapolate: "clamp" });
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height, borderRadius: rad.lg, overflow: "hidden" }}>
      {w ? (
        <Animated.ScrollView horizontal snapToOffsets={Array.from({ length: Math.max(1, count) }, (_, k) => k * (w + GAP))} snapToEnd={false} decelerationRate="fast" disableIntervalMomentum showsHorizontalScrollIndicator={false} nestedScrollEnabled
          scrollEventThrottle={16}
          onScroll={Animated.event([{ nativeEvent: { contentOffset: { x } } }], { useNativeDriver: false, listener: (e: any) => {
            const px = e.nativeEvent.contentOffset.x; const k = Math.round(px / (w + GAP)); if (k !== at && k >= 0 && k < count) setAt(k);
            if (count > 1 && px > lastX + PULL) pulled.current = true;
            // the web has no "let go" event for a scroller: when it settles after being pulled that far, open
            if (Platform.OS === "web") { clearTimeout(idle.current); idle.current = setTimeout(() => { if (pulled.current) { pulled.current = false; onOpen(0); } }, 180); }
          } })}
          onScrollEndDrag={() => { if (pulled.current) { pulled.current = false; onOpen(0); } }}
          style={[{ flex: 1 }, Platform.OS === "web" ? ({ scrollSnapType: "x mandatory" } as object) : null]} contentContainerStyle={{ gap: GAP }}>
          {/* each trending thing is its own card; you slide from one to the next */}
          {Array.from({ length: Math.max(1, count) }, (_, k) => (
            <Pressable key={k} accessibilityRole="button" accessibilityLabel={label} onPress={() => onOpen(k)}
              style={({ pressed }) => [{ width: w, height, borderRadius: rad.lg, overflow: "hidden", backgroundColor: bg, borderWidth: border ? 1 : 0, borderColor: border, opacity: pressed ? 0.9 : 1 }, Platform.OS === "web" ? ({ scrollSnapAlign: "start" } as object) : null]}>
              {page(k)}
            </Pressable>
          ))}
          {/* past the last card: pull into the arrow and it turns brown; let go to open everything */}
          {count > 1 ? (
            <Pressable accessibilityRole="button" accessibilityLabel={`See all ${label.toLowerCase()}`} onPress={() => onOpen(0)} style={{ width: w * 0.42, height, alignItems: "center", justifyContent: "center" }}>
              <Animated.View style={{ width: 42, height: 42, borderRadius: 21, borderWidth: 1.5, borderColor: c.ink, alignItems: "center", justifyContent: "center", backgroundColor: tip.interpolate({ inputRange: [0, 1], outputRange: ["rgba(78,68,64,0)", c.ink] }), transform: [{ scale: tip.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] }) }] }}>
                <Animated.View style={{ position: "absolute", opacity: Animated.subtract(1, tip) }}><Icon name="chevron" size={15} color={c.ink} stroke={2.4} /></Animated.View>
                <Animated.View style={{ opacity: tip }}><Icon name="chevron" size={15} color={c.bg} stroke={2.4} /></Animated.View>
              </Animated.View>
              <T size={12} weight="bold" style={{ marginTop: 6 }}>see all</T>
            </Pressable>
          ) : null}
        </Animated.ScrollView>
      ) : null}
      {/* the strip along the top stays put while the cards slide under it */}
      <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0 }}>{head(at)}</View>
    </View>
  );
}
