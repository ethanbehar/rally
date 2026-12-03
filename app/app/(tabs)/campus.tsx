import { Image } from "expo-image";
import { shortName } from "@/lib/format";
import { LocalExplore } from "@/components/Local";
import { ActivitiesPage, WentHost, WentNudge, coverOf } from "@/components/Activities";
import { QuestBanner } from "@/components/Quests";
import { openCheckIn, useScope } from "@/lib/scope";
import { hoursAlert } from "@/lib/holidays";
import { track } from "@/lib/track";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { FreshSheet, HoursSheet } from "@/components/CampusSheets";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, FlatList, Platform, Pressable, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { LinearGradient } from "expo-linear-gradient";
import { TaskCard } from "@/components/FeedCards";
import { Icon } from "@/components/Icon";
import { Appear, Avatar, BANNERS, Button, Empty, Hero, Logo, Row, Bounce, Segmented, T, TabIn, useToast, stretchUp, BannerBack } from "@/components/ui";
import { useIsAdmin, useListings, useDeals, useFeed, useOrgs, usePhotoOfWeek, useSchool, useServices, useSuggestions } from "@/hooks/data";
import { when } from "@/lib/format";
import { friendlyError, publicUrl, uploadImage } from "@/lib/supabase";
import * as ImagePicker from "expo-image-picker";
import * as api from "@/lib/api";
import { dollars, taskPay } from "@/lib/taskFlow";
import { useQuery } from "@tanstack/react-query";
import { navHide, onCampusSearch, onNavScroll, onStatusTap } from "@/lib/nav";
import { fonts, heroGradient, shadow, useColors } from "@/lib/theme";

type Seg = "home" | "activities" | "events" | "places" | "orgs" | "tasks" | "people";
// swiping left inside a section walks through these and round again; swiping right closes the section
const SUBS = ["activities", "events", "places", "orgs", "tasks", "people"] as const;

export default function Campus() {
  const c = useColors();
  const town = useScope() === "town";
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ seg?: Seg }>();
  const [segIn, setSeg] = useState<Seg>(params.seg ?? "home");
  const [q, setQ] = useState("");
  const [freshAt, setFreshAt] = useState<number | null>(null);
  // the hub's layout: wide shelves (new) or the old grid of tiles, kept for comparing. remembered on this phone
  const [tiles, setTiles] = useState(false);
  const isAdmin = useIsAdmin();
  useEffect(() => { AsyncStorage.getItem("rally.hub").then((v) => setTiles(v === "tiles")).catch(() => {}); }, []);
  const flipHub = () => setTiles((t) => { AsyncStorage.setItem("rally.hub", t ? "shelves" : "tiles").catch(() => {}); return !t; });
  const [hoursOpen, setHoursOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [hotStart, setHotStart] = useState(0);
  const hotRef = useRef<ScrollView>(null);
  const [orgCat, setOrgCat] = useState("all");
  const feed = useFeed();
  const orgs = useOrgs();
  const people = useSuggestions();
  const school = useSchool();
  const local = useQuery({ queryKey: ["localPlaces"], queryFn: api.localPlaces });
  const passport = useQuery({ queryKey: ["passport"], queryFn: () => api.passport() });
  const acts = useQuery({ queryKey: ["activities"], queryFn: api.activities });
  const services = useServices();
  const deals = useDeals();
  const potw = usePhotoOfWeek();
  const searchRef = useRef<TextInput>(null);
  useFocusEffect(useCallback(() => { onStatusTap(() => pageRef.current?.scrollTo({ y: 0, animated: true })); return () => onStatusTap(null); }, []));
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
  useEffect(() => { AsyncStorage.getItem("rally.searches").then((v) => v && setRecent(JSON.parse(v))).catch(() => {}); }, []);
  const keep = (list: string[]) => { setRecent(list); AsyncStorage.setItem("rally.searches", JSON.stringify(list)).catch(() => {}); };
  const remember = () => { const t = q.trim().toLowerCase(); if (t.length > 1 && t !== recent[0]) track("search", { q: t.slice(0, 60) }); if (t.length > 1) keep([t, ...recent.filter((r) => r !== t)].slice(0, 6)); };
  const pageRef = useRef<ScrollView>(null);
  useEffect(() => { onCampusSearch(() => { pageRef.current?.scrollTo({ y: 0, animated: true }); setTimeout(() => searchRef.current?.focus(), 120); }); return () => onCampusSearch(null); }, []);
  const match = (s?: string | null) => !q.trim() || (s ?? "").toLowerCase().includes(q.trim().toLowerCase());

  const data = useMemo(() => {
    const seg = segIn === "home" ? "events" : segIn;
    const items = feed.data ?? [];
    if (seg === "events") return items.filter((i) => i.type === "event").map((i: any) => i.event).filter((e: any) => match(e.title) || match(e.location_name) || match(e.org?.name)).sort((a: any, b: any) => a.starts_at.localeCompare(b.starts_at));
    if (seg === "tasks") return items.filter((i) => i.type === "task").map((i: any) => i.task).filter((t: any) => match(t.title));
    if (seg === "orgs") return (orgs.data ?? []).filter((o) => match(o.name) || match(o.category) || match(o.tagline));
    if (seg === "activities") return [];
    return (people.data ?? []).filter((p: any) => match(p.full_name) || match(p.major));
  }, [segIn, q, feed.data, orgs.data, people.data]);
  const seg = segIn; // eslint-disable-line react-hooks/exhaustive-deps

  const items = feed.data ?? [];
  const trending = items.filter((i: any) => i.type === "event" && i.total >= 2 && new Date(i.event.starts_at).getTime() > Date.now()).sort((x: any, y: any) => y.total - x.total).slice(0, 3);
  const events = items.filter((i) => i.type === "event").map((i: any) => i.event).sort((x: any, y: any) => x.starts_at.localeCompare(y.starts_at));
  const tasks = items.filter((i) => i.type === "task").map((i: any) => i.task);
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
  const CAT: Record<Exclude<Seg, "home">, { title: string; sub: string; action: string; icon: any; act: () => void }> = {
    activities: { title: "activities", sub: "things to do around here", action: "your list", icon: "save", act: () => router.push("/list") },
    events: { title: "events", sub: "what's on this week", action: "post one", icon: "plus", act: () => router.push("/compose?kind=event" as never) },
    places: { title: "places", sub: "around " + (school.data?.city ?? "town").split(",")[0].toLowerCase(), action: "i went", icon: "check", act: () => openCheckIn() },
    orgs: { title: "orgs", sub: "clubs and groups on rally", action: "start an org", icon: "plus", act: () => router.push("/org/new") },
    tasks: { title: "tasks", sub: "get paid to help out", action: "post a task", icon: "plus", act: () => router.push("/compose?kind=task" as never) },
    people: { title: "people", sub: "find classmates", action: "invite", icon: "addfriend", act: () => router.push("/you") },
  };
  const orgCats = [...new Set((orgs.data ?? []).map((o) => o.category).filter(Boolean))].slice(0, 12) as string[];
  type Hot = { id: string; title: string; sub?: string; tag?: string; photo: string | null; go: string; wash: number; n?: number };
  // the same "trending" list drives the swipeable tile on the hub and the carousel at the top of the expanded page
  const hotFor = (key: Exclude<Seg, "home">): Hot[] =>
    key === "events" ? items.filter((i: any) => i.type === "event" && new Date(i.event.starts_at).getTime() > Date.now() - 3 * 3600e3).sort((x: any, y: any) => (y.total ?? 0) - (x.total ?? 0) || x.event.starts_at.localeCompare(y.event.starts_at)).slice(0, 6)
      .map((i: any, k) => ({ id: i.event.id, title: i.event.title, sub: [i.event.location_name, when(i.event.starts_at)].filter(Boolean).join(" · "), tag: i.total ? `${i.total} going` : i.event.org?.name, photo: publicUrl("media", i.event.cover_path), go: `/event/${i.event.id}`, wash: k % 4, n: i.total ?? 0 }))
    : key === "orgs" ? [...(orgs.data ?? [])].sort((x: any, y: any) => Number(!!y.page?.banner_path) - Number(!!x.page?.banner_path) || y.created_at.localeCompare(x.created_at)).slice(0, 6)
      .map((o: any, k) => ({ id: o.id, title: o.name, sub: o.tagline ?? o.category, tag: o.category, photo: publicUrl("media", o.page?.banner_path), go: `/org/${o.id}`, wash: k % 4 }))
    : key === "tasks" ? [...tasks].sort((x: any, y: any) => y.pay_cents - x.pay_cents).slice(0, 6)
      .map((t: any, k) => ({ id: t.id, title: t.title, sub: [t.due_at ? when(t.due_at) : null, t.location_name ?? t.from_name].filter(Boolean).join(" · "), tag: taskPay(t), photo: null, go: `/task/${t.id}`, wash: k % 4 }))
    : key === "activities" ? (acts.data ?? []).filter((a) => coverOf(a)).slice(0, 6)
      .map((a, k) => ({ id: a.id, title: a.label, sub: [a.place, a.area].filter(Boolean).join(" · "), tag: a.went ? `${a.went} went` : undefined, photo: coverOf(a), go: "", wash: k % 4, n: a.up }))
    : key === "places" ? [...(local.data ?? [])].filter((pl) => pl.image_path && pl.category !== "other").sort((x, y) => (y.likes + y.went) - (x.likes + x.went)).slice(0, 6)
      .map((pl, k) => ({ id: pl.id, title: pl.name, sub: [pl.kind ?? pl.category, pl.area].filter(Boolean).join(" · "), tag: pl.went ? `${pl.went} went` : undefined, photo: publicUrl("media", pl.image_path), go: "", wash: k % 4, n: pl.likes }))
    : [];
  const hot = hotFor(listSeg);
  const openAt = (key: Exclude<Seg, "home">, i: number) => { setHotStart(i); setSeg(key); };
  const WASH: [string, string, string][] = [["#8E9AB8", "#8FA89A", "#B9A083"], ["#9CB7A6", "#A9A58F", "#C79A8F"], ["#A7A0C0", "#93AFB5", "#B9B38A"], ["#B79A8E", "#A3A79B", "#8FB0B5"]];

  const FILL = { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 } as const;
  const cream = "#fffdf6";
  /** The strip across the top of every tile: name, how many, and a chevron. */
  const tileHead = (title: string, count: number, light: boolean, fresh?: number) => (
    <Row gap={6} style={{ height: 34, paddingHorizontal: 10 }}>
      <T size={14} weight="black" color={light ? cream : c.ink}>{title}</T>
      {count ? <T size={12.5} weight="semi" color={light ? "rgba(255,253,246,0.85)" : c.muted2}>{count}</T> : null}
      {fresh ? <View style={{ paddingHorizontal: 6, height: 18, borderRadius: 6, backgroundColor: c.rose, justifyContent: "center" }}><T size={10.5} weight="black" color={cream} style={{ lineHeight: 13 }}>{fresh} new</T></View> : null}
      <View style={{ flex: 1 }} />
      <T size={13} weight="bold" color={light ? "rgba(255,253,246,0.85)" : c.muted2}>›</T>
    </Row>
  );
  const TILE = { height: 246, borderRadius: 10, overflow: "hidden" } as const;
  // a soft shadow under the strip's words so they read on any photo sliding under them
  const SH = { textShadowColor: "rgba(20,14,10,0.45)", textShadowRadius: 6, textShadowOffset: { width: 0, height: 1 } };
  const go = (key: Exclude<Seg, "home"> | "services") => (key === "services" ? router.push("/services") : setSeg(key));
  /** A photo tile you can swipe through: the trending few, then an arrow to see them all. Tapping one opens the
   *  expanded page with that one up first. */
  const photoTile = (key: Exclude<Seg, "home">, title: string, count: number, list: Hot[], empty: string) => (
    <View key={key} style={{ flex: 1 }}>
      <SwipeTile list={list} empty={empty} height={TILE.height} head={(i) => (
        <Row gap={6} style={{ height: 34, paddingHorizontal: 10 }}>
          <T size={14} weight="black" color={cream} style={SH}>{title}</T>
          {count ? <T size={12.5} weight="semi" color="rgba(255,253,246,0.85)" style={SH}>{count}</T> : null}
          <View style={{ flex: 1 }} />
          {list.length > 1 ? <Row gap={2}><Icon name="expand" size={10} color="#F3C9C6" stroke={2.8} /><T size={12} weight="black" color="#F3C9C6" style={SH}>{Math.min(i, list.length - 1) + 1}</T></Row> : null}
          <T size={13} weight="bold" color="rgba(255,253,246,0.85)">›</T>
        </Row>
      )} wash={WASH} onOpen={(i) => (key === "places" ? setSeg("places") : openAt(key, i))} />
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
  /** A tile's top strip with which one of the trending few you're on. */
  const headN = (title: string, count: number, light: boolean, i: number, n = count) => (
    <Row gap={6} style={{ height: 34, paddingHorizontal: 10 }}>
      <T size={14} weight="black" color={light ? cream : c.ink} style={light ? SH : undefined}>{title}</T>
      {count ? <T size={12.5} weight="semi" color={light ? "rgba(255,253,246,0.85)" : c.muted2} style={light ? SH : undefined}>{count}</T> : null}
      <View style={{ flex: 1 }} />
      {Math.min(n, 6) > 1 ? <Row gap={2}><Icon name="expand" size={10} color={light ? "#F3C9C6" : c.roseInk} stroke={2.8} /><T size={12} weight="black" color={light ? "#F3C9C6" : c.roseInk}>{Math.min(i, Math.min(n, 6) - 1) + 1}</T></Row> : null}
      <T size={13} weight="bold" color={light ? "rgba(255,253,246,0.85)" : c.muted2}>›</T>
    </Row>
  );
  const svc0 = (services.data ?? [])[0];
  /** A shelf: one wide, short card per category, all built the same way. The photo of what's on top, the category
   *  in the corner (it stays put while you swipe through the few trending things), the thing's name big, one line under. */
  const shelf = (title: string, count: number, list: { title: string; sub?: string; photo: string | null; wash: number }[], open: (i: number) => void, all?: () => void) => (
    <Pager key={title} n={list.length} height={124} bg={c.ink} label={title} onOpen={(i) => (i === 0 && all && list.length === 0 ? all() : open(i))}
      head={(i) => (
        <Row gap={6} style={{ height: 34, paddingHorizontal: 12 }}>
          <T size={13.5} weight="black" color={cream} style={SH}>{title}</T>
          {count ? <T size={12} weight="semi" color="rgba(255,253,246,0.8)" style={SH}>{count}</T> : null}
          <View style={{ flex: 1 }} />
          {list.length > 1 ? <T size={12} weight="bold" color="rgba(255,253,246,0.8)" style={SH}>{Math.min(i, list.length - 1) + 1} of {list.length}</T> : null}
        </Row>
      )}
      page={(i) => { const x = list[i]; return (
        <>
          <LinearGradient colors={WASH[(x?.wash ?? i) % 4]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={FILL} />
          {x?.photo ? <Image source={{ uri: x.photo }} style={FILL} contentFit="cover" transition={200} /> : null}
          {/* a photo needs a strong shade for the words; a plain color only a light one, or it all turns to mud */}
          <LinearGradient colors={x?.photo ? ["rgba(30,20,15,0.72)", "rgba(30,20,15,0.2)"] : ["rgba(30,20,15,0.32)", "rgba(30,20,15,0)"]} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={FILL} />
          <View style={{ flex: 1, justifyContent: "flex-end", paddingHorizontal: 12, paddingBottom: 12, gap: 1 }}>
            <T size={21} weight="display" color={cream} asis lines={1} style={SH}>{x?.title ?? "nothing here yet"}</T>
            {x?.sub ? <T size={12.5} weight="semi" color="rgba(255,253,246,0.88)" asis lines={1}>{x.sub}</T> : null}
          </View>
        </>
      ); }} />
  );
  const deal0 = (deals.data ?? [])[0];

  const searchBar = (
    <View style={{ gap: 8 }}>
    <View style={{ height: 44, borderRadius: 9, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, backgroundColor: "rgba(255,250,240,0.82)", shadowColor: "#140e0a", shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 2 }, ...(Platform.OS === "web" ? ({ backdropFilter: "blur(14px)", WebkitBackdropFilter: "blur(14px)" } as object) : {}) }}>
      <Icon name="search" size={18} color={c.muted2} />
      <TextInput ref={searchRef} value={q} onChangeText={setQ} placeholder="search events, orgs, places" placeholderTextColor={c.ph} autoCapitalize="none" onSubmitEditing={remember} onBlur={remember} returnKeyType="search" style={{ flex: 1, fontSize: 16, color: c.ink, fontFamily: fonts.body }} />
      {q ? <Pressable accessibilityLabel="Clear search" onPress={() => { remember(); setQ(""); }} hitSlop={8}><Icon name="close" size={16} color={c.muted2} /></Pressable> : null}
      <Pressable accessibilityLabel={hoursAlert() ? "Hours on campus, hours may change soon" : "Hours on campus"} onPress={() => setHoursOpen(true)} hitSlop={6}><Icon name="clock" size={18} color={c.ink} />{hoursAlert() ? <View style={{ position: "absolute", top: -2, right: -3, width: 8, height: 8, borderRadius: 4, backgroundColor: "#D9A441", borderWidth: 1.5, borderColor: cream }} /> : null}</Pressable>
      <Pressable accessibilityLabel="Open the map" onPress={() => router.push("/map")} hitSlop={6} style={{ marginLeft: 6 }}><Icon name="map" size={19} color={c.ink} /></Pressable>
    </View>
      {!q && recent.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 6, alignItems: "center" }}>
          {recent.map((r) => <Pressable key={r} accessibilityLabel={`Search ${r}`} onPress={() => setQ(r)} style={{ height: 28, paddingHorizontal: 11, borderRadius: 14, backgroundColor: "rgba(255,250,240,0.82)", justifyContent: "center" }}><T size={12.5} weight="bold" asis>{r}</T></Pressable>)}
          <Pressable accessibilityLabel="Clear recent searches" hitSlop={8} onPress={() => keep([])} style={{ paddingHorizontal: 6 }}><T size={12} weight="bold" color={c.muted2}>clear</T></Pressable>
        </ScrollView>
      ) : null}
    </View>
  );
  const titleBlock = (
    <Row gap={10}>
      <Logo height={42} />
      <View>
        <T size={30} weight="display" color={cream} style={{ textShadowColor: "rgba(60,40,30,0.3)", textShadowRadius: 6, textShadowOffset: { width: 0, height: 1 } }}>campus</T>
        <T size={12} weight="regular" color="rgba(255,253,246,0.85)" style={{ lineHeight: 14 }}>everything at {(school.data?.short_name ?? "your school").toLowerCase()}</T>
      </View>
    </Row>
  );

  if (town) return (
    <TabIn style={{ backgroundColor: c.bg }} next={() => router.navigate("/you")} prev={() => router.navigate("/social")} nextTab prevTab>
      <LocalExplore top={Math.max(insets.top - 12, 6)} />
    </TabIn>
  );
  return (
    <WentHost>
    <TabIn style={{ backgroundColor: c.bg }}
      next={seg === "home" ? () => router.navigate("/you") : () => setSeg(SUBS[(SUBS.indexOf(seg as (typeof SUBS)[number]) + 1) % SUBS.length])}
      prev={seg === "home" ? () => router.navigate("/social") : () => setSeg(SUBS[(SUBS.indexOf(seg as (typeof SUBS)[number]) + SUBS.length - 1) % SUBS.length])} nextTab={seg === "home"} prevTab={seg === "home"}>
      {showHome ? <Animated.View pointerEvents="box-none" style={{ position: "absolute", top: Math.max(insets.top - 12, 6), left: 16, right: 16, zIndex: 6, opacity: navHide.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }), transform: [{ translateY: navHide.interpolate({ inputRange: [0, 1], outputRange: [0, -30] }) }] }}>{titleBlock}</Animated.View> : null}
      {showHome ? (
        <>
        <BannerBack y={pageY} h={250 + insets.top}>
            <LinearGradient colors={heroGradient as unknown as [string, string, string]} start={{ x: 0, y: 0.2 }} end={{ x: 1, y: 0.8 }} style={FILL} />
            <Image source={publicUrl("media", banner) ? { uri: publicUrl("media", banner)! } : BANNERS.campus} style={FILL} contentFit="cover" />
            <LinearGradient colors={["rgba(30,20,15,0.34)", "rgba(250,246,238,0)", c.bg]} locations={[0, 0.4, 0.8]} style={FILL} />
        </BannerBack>
        <ScrollView ref={pageRef} showsVerticalScrollIndicator={false} onScroll={(e) => { onNavScroll(e); pageY.setValue(e.nativeEvent.contentOffset.y); }} scrollEventThrottle={16} contentContainerStyle={{ paddingBottom: 130 }}>
          {/* the campus photo washes down into the page; there is no sheet on this tab */}
          <Animated.View pointerEvents="none" style={[{ position: "absolute", top: 0, left: 0, right: 0, height: 250 + insets.top }, stretchUp(pageY, 250 + insets.top)]}>
            <LinearGradient colors={heroGradient as unknown as [string, string, string]} start={{ x: 0, y: 0.2 }} end={{ x: 1, y: 0.8 }} style={FILL} />
            <Image source={publicUrl("media", banner) ? { uri: publicUrl("media", banner)! } : BANNERS.campus} style={FILL} contentFit="cover" />
            <LinearGradient colors={["rgba(30,20,15,0.34)", "rgba(250,246,238,0)", c.bg]} locations={[0, 0.4, 0.8]} style={FILL} />
          </Animated.View>
          <View style={{ paddingTop: Math.max(insets.top - 12, 6), paddingHorizontal: 16 }}>
            <View style={{ height: 42 }} />
            <View style={{ height: 31 }} />
            {searchBar}
          </View>
          <View style={{ paddingHorizontal: 14, paddingTop: 14, gap: 12 }}>
          {tiles ? (
          <>
          {fresh.length ? (
            <View style={{ gap: 8, marginBottom: 12 }}>
              <View style={{ flexDirection: "row", alignItems: "center" }}><T size={14} weight="black" style={{ flexShrink: 0 }}>new this week</T><T size={12.5} weight="semi" color={c.muted2} style={{ marginLeft: 8, flexShrink: 0 }}>{fresh.length} new</T></View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -14 }} contentContainerStyle={{ gap: 12, paddingHorizontal: 14, paddingBottom: 10 }}>
                {fresh.map((f, i) => (
                  <Bounce key={f.key} onPress={() => setFreshAt(i)} scale={0.96} style={{ width: 96, height: 120, borderRadius: 14, overflow: "hidden", shadowColor: "#28140a", shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } }}>
                    <LinearGradient colors={WASH[i % WASH.length]} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 1 }} style={FILL} />
                    {f.photo ? <Image source={{ uri: f.photo }} style={FILL} contentFit="cover" /> : null}
                    <LinearGradient colors={["rgba(30,20,15,0)", "rgba(30,20,15,0.55)"]} locations={[0.35, 1]} style={FILL} />
                    <View style={{ flex: 1, padding: 7, paddingBottom: 9, justifyContent: "space-between" }}>
                      <View style={{ alignSelf: "flex-start", paddingHorizontal: 6, height: 18, borderRadius: 5, backgroundColor: "rgba(255,253,246,0.88)", justifyContent: "center" }}><T size={10} weight="black" color="#4E4440" style={{ lineHeight: 12 }}>{f.tag}</T></View>
                      <T size={12} weight="black" color={cream} asis lines={2} style={{ lineHeight: 14 }}>{f.title}</T>
                    </View>
                  </Bounce>
                ))}
              </ScrollView>
            </View>
          ) : null}
          <WentNudge style={{ marginBottom: 2 }} />
          <QuestBanner />
          <Appear><Row gap={12} style={{ alignItems: "stretch" }}>
            {photoTile("activities", "activities", acts.data?.length ?? 0, hotFor("activities"), "things to do around here")}
            <View style={{ flex: 1 }}><Pager n={(deals.data ?? []).length} height={TILE.height} bg="#FFE6A6" label="Deals" onOpen={() => router.push("/deals")}
              head={(i) => headN("deals", (deals.data ?? []).length, false, i)}
              page={(i) => { const d = (deals.data ?? [])[i]; return (
                <View style={{ flex: 1, margin: 5, marginTop: 34, borderRadius: 7, borderWidth: 1, borderStyle: "dashed", borderColor: "rgba(78,68,64,0.28)", paddingHorizontal: 9, paddingVertical: 10 }}>
                  {d ? (
                    <>
                      <View style={{ flex: 1, justifyContent: "center", gap: 3 }}>
                        <T size={10.5} weight="black" color="#4E4440" style={{ letterSpacing: 1, opacity: 0.6, textTransform: "uppercase" }}>student deal</T>
                        <T size={27} weight="display" color="#4E4440" asis lines={2} style={{ letterSpacing: -0.4 }}>{d.title}</T>
                        <T size={13} weight="bold" color="#4E4440" asis lines={1}>at {d.business}</T>
                      </View>
                      <View style={{ borderTopWidth: 2, borderStyle: "dashed", borderColor: "rgba(78,68,64,0.3)", paddingTop: 10, gap: 1 }}>
                        <T size={10.5} weight="black" color="#4E4440" style={{ letterSpacing: 0.8, opacity: 0.55, textTransform: "uppercase" }}>to redeem</T>
                        <T size={12.5} weight="bold" color="#4E4440" asis lines={1}>{d.redeem}</T>
                      </View>
                    </>
                  ) : <T size={13} weight="bold" color={c.muted2}>student deals from local spots show up here</T>}
                </View>
              ); }} /></View>
          </Row></Appear>
          <Appear delay={90}><Row gap={12} style={{ alignItems: "stretch", marginTop: -2 }}>
            <View style={{ flex: 1 }}><Pager n={hotFor("orgs").length} height={TILE.height} bg={c.card} border={c.div} label="Orgs" onOpen={(i) => openAt("orgs", i)}
              head={(i) => headN("orgs", (orgs.data ?? []).length, true, i, hotFor("orgs").length)}
              page={(i) => { const o: any = (orgs.data ?? []).find((x) => x.id === hotFor("orgs")[i]?.id); const ban = publicUrl("media", o?.page?.banner_path); return (
                <>
                  <View style={{ height: 112, backgroundColor: o?.color ?? c.sage }}>
                    <LinearGradient colors={WASH[(i + 1) % 4]} start={{ x: 0, y: 0 }} end={{ x: 0.7, y: 1 }} style={[FILL, { opacity: 0.85 }]} />
                    {ban ? <Image source={{ uri: ban }} style={FILL} contentFit="cover" transition={250} /> : null}
                    <LinearGradient colors={["rgba(20,14,10,0.45)", "rgba(20,14,10,0)"]} locations={[0, 0.5]} style={FILL} />
                    {o ? <View style={{ position: "absolute", right: 8, bottom: 8, paddingHorizontal: 7, height: 19, borderRadius: 5, backgroundColor: "rgba(20,14,10,0.42)", justifyContent: "center" }}><T size={11} weight="bold" color={cream} style={{ lineHeight: 13 }}>{o.category}</T></View> : null}
                  </View>
                  <View style={{ paddingHorizontal: 10, marginTop: -26, gap: 3 }}>
                    {o ? <View style={{ alignSelf: "flex-start", borderRadius: 13, borderWidth: 3, borderColor: c.card }}><Avatar name={o.name} path={o.logo_path} size={42} square bg={o.color} /></View> : null}
                    <T size={14.5} weight="black" asis lines={1}>{o?.name ?? "no orgs yet"}</T>
                    {o?.tagline ? <T size={12} color={c.muted2} asis lines={2}>{o.tagline}</T> : null}
                  </View>
                </>
              ); }} /></View>
            <View style={{ flex: 1 }}><Pager n={(services.data ?? []).length} height={TILE.height} bg={c.card} border={c.div} label="Services" onOpen={(i) => router.push(((services.data ?? [])[i] ? `/service/${(services.data ?? [])[i].id}` : "/services") as never)}
              head={(i) => headN("services", (services.data ?? []).length, false, i)}
              page={(i) => { const sv = (services.data ?? [])[i]; return (
                <View style={{ paddingHorizontal: 11, paddingTop: 42, gap: 12 }}>
                  {sv ? (
                    <>
                      <Row gap={9}><Avatar name={sv.provider?.full_name ?? "?"} path={sv.provider?.avatar_path} size={56} /><T size={14.5} weight="black" asis lines={2} style={{ flex: 1 }}>{sv.provider?.full_name}</T></Row>
                      <T size={13.5} weight="bold" asis lines={3} style={{ lineHeight: 18 }}>{sv.title}</T>
                      <T size={12} color={c.muted2}>{sv.category}</T>
                    </>
                  ) : <T size={13} weight="bold" color={c.muted2}>tutoring, photos, haircuts from students</T>}
                </View>
              ); }} /></View>
          </Row></Appear>
          <Appear delay={180}><Row gap={12} style={{ alignItems: "stretch", marginTop: -2 }}>
            {photoTile("places", "around " + (school.data?.city ?? "town").split(",")[0].toLowerCase(), local.data?.length ?? 0, hotFor("places"), passport.data ? `${passport.data.semester} spots on your passport` : "places worth going")}
            <View style={{ flex: 1 }}><Pager n={(sublets.data ?? []).length} height={TILE.height} bg={c.card} border={c.div} label="Housing" onOpen={() => router.push("/market?kind=sublet")}
              head={(i) => headN("housing", (sublets.data ?? []).length, !!(sublets.data ?? []).length, i)}
              page={(i) => { const sb = (sublets.data ?? [])[i]; return sb ? (
                <>
                  <View style={{ height: 120 }}>
                    {sb.photo_paths?.[0] ? <Image source={{ uri: publicUrl("media", sb.photo_paths[0])! }} style={FILL} contentFit="cover" transition={250} /> : <LinearGradient colors={WASH[2]} style={FILL} />}
                    <LinearGradient colors={["rgba(20,14,10,0.5)", "rgba(20,14,10,0)"]} locations={[0, 0.55]} style={FILL} />
                  </View>
                  <View style={{ flex: 1, paddingHorizontal: 11, paddingTop: 8, paddingBottom: 12, gap: 3 }}>
                    <T size={20} weight="display" color={c.money}>{dollars(sb.price_cents)}<T size={12} weight="bold" color={c.muted2}>/mo</T></T>
                    <T size={13.5} weight="bold" asis lines={2}>{sb.title}</T>
                    <View style={{ flex: 1 }} />
                    <T size={12} color={c.muted2} asis lines={1}>{sb.location_name ?? "sublets · landlord reviews"}</T>
                  </View>
                </>
              ) : (
                <View style={{ flex: 1, paddingHorizontal: 11, paddingBottom: 12, gap: 8, justifyContent: "flex-end" }}>
                  <Icon name="home" size={30} color={c.ink} />
                  <T size={16} weight="black">sublets, roommates & landlord reviews</T>
                  <T size={12.5} color={c.muted2}>from rpi students who lived there</T>
                </View>
              ); }} /></View>
          </Row></Appear>
          <Appear delay={240}><Row gap={12} style={{ alignItems: "stretch", marginTop: -2 }}>
            <View style={{ flex: 1 }}><Pager n={hotFor("tasks").length} height={150} bg="#DDEFF3" label="Tasks" onOpen={(i) => openAt("tasks", i)}
              head={(i) => headN("tasks", tasks.length, false, i, hotFor("tasks").length)}
              page={(i) => { const t = hotFor("tasks")[i]; return (
                <View style={{ flex: 1, paddingHorizontal: 11, paddingBottom: 12, justifyContent: "flex-end" }}>
                  <T size={26} weight="display" color={c.money}>{t ? t.tag : "$"}</T>
                  <T size={13} weight="bold" asis lines={2}>{t?.title ?? "get paid to help out"}</T>
                </View>
              ); }} /></View>
            <View style={{ flex: 1 }}><Pager n={greeks.length} height={150} bg={c.lav} label="Greek life" onOpen={() => router.push("/greek" as never)}
              head={(i) => headN("greek life", greeks.length, false, i)}
              page={(i) => { const g = greeks[i]; return (
                <View style={{ flex: 1, paddingHorizontal: 11, paddingBottom: 12, justifyContent: "flex-end" }}>
                  {g ? <View style={{ alignSelf: "flex-start", marginBottom: 6 }}><Avatar name={g.name} path={g.logo_path} size={38} square bg={g.color} /></View> : null}
                  <T size={g ? 16 : 26} weight={g ? "black" : "display"} asis lines={1}>{g?.name ?? "chapters"}</T>
                  <T size={12.5} weight="bold" lines={1} asis>{g ? (g.tagline ?? "rush and events") : "rush, events and philanthropy"}</T>
                </View>
              ); }} /></View>
          </Row></Appear>
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6, marginTop: 4, marginBottom: 8 }}>
            <T size={12.5} weight="bold" color={c.muted2}>also</T>
            {([["study spots", "/study"], ["hours on campus", "#hours"], ["opportunities", "/opportunities"], ["find people", "#people"], ["move-out swap", "/market?kind=item"], ["start an org", "/org/new"]] as const).map(([l, to]) => (
              <Pressable key={l} onPress={() => (to === "#hours" ? setHoursOpen(true) : to === "#people" ? setSeg("people") : router.push(to as never))} style={{ height: 30, paddingHorizontal: 11, borderRadius: 9, backgroundColor: c.soft, justifyContent: "center" }}>
                <T size={12.5} weight="bold">{l}</T>
              </Pressable>
            ))}
          </View>
          </>
          ) : (
          <>
            <WentNudge slim />
            <QuestBanner style={{ height: 124 }} />
            {fresh.length ? shelf("new at " + (school.data?.short_name ?? "your school").toLowerCase(), fresh.length, fresh.map((f, k) => ({ title: f.title, sub: f.tag, photo: f.photo ?? null, wash: k % 4 })), (i) => setFreshAt(i)) : null}
            {shelf("things to do", acts.data?.length ?? 0, hotFor("activities").map((h) => ({ title: h.title, sub: [h.sub, h.tag].filter(Boolean).join(" · "), photo: h.photo, wash: h.wash })), (i) => openAt("activities", i), () => openAt("activities", 0))}
            {shelf("this week", hotFor("events").length, hotFor("events").map((h) => ({ title: h.title, sub: [h.sub, h.tag].filter(Boolean).join(" · "), photo: h.photo, wash: h.wash })), (i) => openAt("events", i), () => openAt("events", 0))}
            {shelf("deals", (deals.data ?? []).length, (deals.data ?? []).slice(0, 6).map((d, k) => ({ title: d.title, sub: `at ${d.business}`, photo: null, wash: (k + 2) % 4 })), () => router.push("/deals"))}
            {shelf("orgs", (orgs.data ?? []).length, hotFor("orgs").map((h) => ({ title: h.title, sub: h.sub, photo: h.photo, wash: h.wash })), (i) => openAt("orgs", i), () => openAt("orgs", 0))}
            {shelf("around " + (school.data?.city ?? "town").split(",")[0].toLowerCase(), local.data?.length ?? 0, hotFor("places").map((h) => ({ title: h.title, sub: [h.sub, h.tag].filter(Boolean).join(" · "), photo: h.photo, wash: h.wash })), () => setSeg("places"))}
            {/* the things you go looking for now and then, rather than browse */}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 7, marginTop: 4 }}>
              {([["housing", "home", () => router.push("/market?kind=sublet")], ["tasks", "dollar", () => setSeg("tasks")], ["services", "star", () => router.push("/services")], ["greek life", "people", () => router.push("/greek" as never)],
                 ["study spots", "pin", () => router.push("/study" as never)], ["hours", "clock", () => setHoursOpen(true)], ["opportunities", "cap", () => router.push("/opportunities" as never)], ["find people", "addfriend", () => setSeg("people")], ["move-out swap", "box", () => router.push("/market?kind=item")]] as [string, any, () => void][]).map(([l, ic, fn]) => (
                <Pressable key={l} onPress={fn} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 6, height: 36, paddingHorizontal: 12, borderRadius: 11, backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: c.div })}>
                  <Icon name={ic} size={14} color={c.ink} /><T size={13} weight="bold">{l}</T>
                </Pressable>
              ))}
            </View>
          </>
          )}
          {isAdmin.data ? <T size={12} weight="bold" color={c.muted2} center onPress={flipHub} style={{ marginTop: 10 }}>{tiles ? "try the new shelves" : "compare with the old tiles"}</T> : null}
          </View>
        </ScrollView>
        </>
      ) : (
      <View style={{ flex: 1 }}>
      <Hero height={150} photo={publicUrl("media", banner) ?? BANNERS.campus}>
        {titleBlock}
        <View style={{ height: 14 }} />
        {searchBar}
      </Hero>
      <View style={{ flex: 1, marginTop: -22, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: c.bg, overflow: "hidden" }}>
      <View style={{ paddingHorizontal: 12, paddingTop: 12, zIndex: 5 }}>
        <Row gap={8}>
          <Pressable accessibilityLabel="Back to campus" onPress={() => { setSeg("home"); setQ(""); setMenu(false); setHotStart(0); }} style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}><Icon name="back" size={16} color={c.ink} /></Pressable>
          {/* the title is the switcher: tap it to jump to another category */}
          <Pressable accessibilityRole="button" accessibilityLabel={`${CAT[listSeg].title}, switch category`} onPress={() => setMenu((m) => !m)} style={{ flexDirection: "row", alignItems: "center", gap: 6, height: 40 }}>
            <T size={26} weight="display">{CAT[listSeg].title}</T>
            <View style={{ transform: [{ rotate: menu ? "-90deg" : "90deg" }] }}><Icon name="chevron" size={13} color={c.muted2} stroke={2.6} /></View>
          </Pressable>
          <View style={{ flex: 1 }} />
          <Pressable onPress={CAT[listSeg].act} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 6, height: 36, paddingHorizontal: 13, borderRadius: 10, borderWidth: 1.5, borderColor: c.ink, backgroundColor: pressed ? c.press : "transparent" })}>
            <Icon name={CAT[listSeg].icon} size={14} color={c.ink} stroke={2.4} /><T size={13} weight="bold">{CAT[listSeg].action}</T>
          </Pressable>
        </Row>
        {listSeg === "orgs" && orgCats.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10, marginHorizontal: -12 }} contentContainerStyle={{ paddingHorizontal: 12, gap: 6 }}>
            {["all", ...orgCats].map((k) => (
              <Pressable key={k} onPress={() => setOrgCat(k)} style={{ height: 32, paddingHorizontal: 12, borderRadius: 999, justifyContent: "center", borderWidth: 1.5, borderColor: orgCat === k ? c.ink : c.line, backgroundColor: orgCat === k ? c.ink : "transparent" }}>
                <T size={13} weight="bold" color={orgCat === k ? c.bg : c.ink}>{k}</T>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}
        {menu ? (
          <View style={{ position: "absolute", top: 58, left: 56, width: 220, paddingVertical: 6, borderRadius: 14, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, ...shadow.card }}>
            {([...SUBS.map((k) => [k, CAT[k].title, CAT[k].sub]), ["/market?kind=sublet", "housing", "sublets and landlords"], ["/greek", "greek life", "chapters and rush"], ["/services", "services", "tutors, rides and more"]] as [string, string, string][]).map(([k, t, sub]) => (
              <Pressable key={k} onPress={() => { setMenu(false); setHotStart(0); if (k.startsWith("/")) router.push(k as never); else setSeg(k as Seg); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, minHeight: 44, backgroundColor: pressed ? c.press : "transparent" })}>
                <View style={{ flex: 1 }}><T size={15} weight="bold">{t}</T><T size={11.5} color={c.muted2}>{sub}</T></View>
                {k === listSeg ? <Icon name="check" size={14} color={c.ink} stroke={2.6} /> : null}
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>
      {listSeg === "places" ? <View style={{ flex: 1 }}><LocalExplore top={12} /></View> : listSeg === "activities" ? <View style={{ flex: 1 }}><ActivitiesPage focus={hotFor("activities")[hotStart]?.id} /></View> : (
      <FlatList
        data={(listSeg === "orgs" && orgCat !== "all" ? (data as any[]).filter((o) => o.category === orgCat) : data) as any[]}
        keyExtractor={(x) => x.id}
        contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 120 }}
        onScrollBeginDrag={() => setMenu(false)}
        ListHeaderComponent={hot.length && !q.trim() ? (
          <View style={{ gap: 10, marginBottom: 4 }}>
            <Row gap={6}><Icon name="star" size={14} color={c.roseInk} /><T size={15} weight="black">trending this week</T></Row>
            <ScrollView ref={hotRef} key={listSeg} horizontal showsHorizontalScrollIndicator={false} snapToInterval={hotW + 10} decelerationRate="fast" onLayout={() => { if (hotStart) setTimeout(() => hotRef.current?.scrollTo({ x: hotStart * (hotW + 10), animated: false }), 0); }} contentOffset={{ x: hotStart * (hotW + 10), y: 0 }} style={{ marginHorizontal: -12 }} contentContainerStyle={{ paddingHorizontal: 12, gap: 10 }}>
              {hot.map((h) => (
                <Bounce key={h.id} label={h.title} scale={0.98} onPress={() => h.go && router.push(h.go as never)} style={{ width: hotW, height: 300, borderRadius: 16, overflow: "hidden", backgroundColor: c.map }}>
                  <LinearGradient colors={WASH[h.wash]} start={{ x: 0, y: 0 }} end={{ x: 0.7, y: 1 }} style={FILL} />
                  {h.photo ? <Image source={{ uri: h.photo }} style={FILL} contentFit="cover" transition={250} /> : null}
                  <LinearGradient colors={["rgba(20,14,10,0)", "rgba(20,14,10,0)", "rgba(20,14,10,0.7)"]} locations={[0, 0.45, 1]} style={FILL} />
                  <View style={{ position: "absolute", top: 12, left: 12, flexDirection: "row", gap: 6 }}><View style={{ height: 24, paddingHorizontal: 8, borderRadius: 7, backgroundColor: "rgba(20,14,10,0.55)", justifyContent: "center" }}><T size={12} weight="black" color={cream}>#{hot.indexOf(h) + 1}</T></View></View>
                  {h.tag ? <View style={{ position: "absolute", top: 12, left: 50, height: 24, paddingHorizontal: 9, borderRadius: 7, backgroundColor: "rgba(255,253,246,0.9)", justifyContent: "center" }}><T size={12} weight="black" color="#4E4440">{h.tag}</T></View> : null}
                  <View style={{ position: "absolute", left: 14, right: 14, bottom: 14, gap: 4 }}>
                    <T size={22} weight="display" color={cream} asis lines={2}>{h.title}</T>
                    {h.sub ? <T size={13} weight="semi" color={cream} asis lines={1} style={{ opacity: 0.92 }}>{h.sub}</T> : null}
                  </View>
                </Bounce>
              ))}
            </ScrollView>
            <T size={15} weight="black" style={{ marginTop: 6 }}>all {CAT[listSeg].title}</T>
          </View>
        ) : null}
        ListEmptyComponent={<Empty title="nothing here yet" />}
        renderItem={({ item }) =>
          listSeg === "tasks" ? <TaskCard task={item} /> :
          listSeg === "events" ? (
            <Pressable onPress={() => router.push(`/event/${item.id}`)} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 10, borderRadius: 14, backgroundColor: c.card }}>
              <View style={{ width: 46, height: 50, borderRadius: 10, borderWidth: 1, borderColor: c.line, alignItems: "center", justifyContent: "center" }}>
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
            <Pressable onPress={() => router.push(`/org/${item.id}`)} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 10, borderRadius: 14, backgroundColor: c.card }}>
              <Avatar name={item.name} path={item.logo_path} size={46} square bg={item.color} />
              <View style={{ flex: 1 }}>
                <T size={15} weight="black" asis lines={1}>{item.name}</T>
                <T size={12.5} color={c.muted2} lines={1}>{item.tagline ?? item.category}</T>
              </View>
              <Icon name="chevron" size={14} color={c.muted} />
            </Pressable>
          ) : (
            <Pressable onPress={() => router.push(`/u/${item.id}`)} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 10, borderRadius: 14, backgroundColor: c.card }}>
              <Avatar name={item.full_name} path={item.avatar_path} size={44} />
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
      </View>
      )}
      <FreshSheet items={fresh} at={freshAt} onClose={() => setFreshAt(null)} />
      <HoursSheet open={hoursOpen} onClose={() => setHoursOpen(false)} />
    </TabIn>
    </WentHost>
  );
}

/** Pages through a few photo cards inside a tile. The last page is an arrow to the full list. */
function SwipeTile({ list, empty, height, head, wash, onOpen }: { list: { id: string; title: string; sub?: string; photo: string | null; wash: number; n?: number }[]; empty: string; height: number; head: (i: number) => React.ReactNode; wash: [string, string, string][]; onOpen: (i: number) => void }) {
  const c = useColors();
  const cream = "#fffdf6";
  const FILL = { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 } as const;
  return (
    <Pager n={list.length} height={height} bg={c.map} label={list[0]?.title ?? empty} onOpen={onOpen} head={head} page={(k) => { const h = list[k]; return (
      <>
        <LinearGradient colors={wash[(h?.wash ?? 0) % wash.length]} start={{ x: 0, y: 0 }} end={{ x: 0.7, y: 1 }} style={FILL} />
        {h?.photo ? <Image source={{ uri: h.photo }} style={FILL} contentFit="cover" transition={250} /> : null}
        <LinearGradient colors={["rgba(20,14,10,0.5)", "rgba(20,14,10,0)", "rgba(20,14,10,0)", "rgba(20,14,10,0.62)"]} locations={[0, 0.2, 0.55, 1]} style={FILL} />
        {h?.n ? (
          <View style={{ position: "absolute", left: 9, top: 40, width: 40, height: 40, borderRadius: 8, backgroundColor: "rgba(255,253,246,0.94)", alignItems: "center", justifyContent: "center" }}>
            <View style={{ transform: [{ rotate: "-90deg" }] }}><Icon name="chevron" size={13} color={c.rose} stroke={2.6} /></View>
            <T size={14} weight="black" color="#4E4440" style={{ lineHeight: 15 }}>{h.n}</T>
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
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height, borderRadius: 10, overflow: "hidden" }}>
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
              style={({ pressed }) => [{ width: w, height, borderRadius: 10, overflow: "hidden", backgroundColor: bg, borderWidth: border ? 1 : 0, borderColor: border, opacity: pressed ? 0.92 : 1 }, Platform.OS === "web" ? ({ scrollSnapAlign: "start" } as object) : null]}>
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
