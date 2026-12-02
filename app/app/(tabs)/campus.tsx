import { Image } from "expo-image";
import { shortName } from "@/lib/format";
import { LocalExplore, PassportStrip } from "@/components/Local";
import { useScope } from "@/lib/scope";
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
import { useDeals, useFeed, useOrgs, usePhotoOfWeek, useSchool, useServices, useSuggestions } from "@/hooks/data";
import { when } from "@/lib/format";
import { friendlyError, publicUrl, uploadImage } from "@/lib/supabase";
import * as ImagePicker from "expo-image-picker";
import * as api from "@/lib/api";
import { dollars } from "@/lib/taskFlow";
import { navHide, onCampusSearch, onNavScroll, onStatusTap } from "@/lib/nav";
import { fonts, heroGradient, shadow, useColors } from "@/lib/theme";

type Seg = "home" | "events" | "places" | "orgs" | "tasks" | "people";
// swiping left inside a section walks through these and round again; swiping right closes the section
const SUBS = ["events", "places", "orgs", "tasks", "people"] as const;

export default function Campus() {
  const c = useColors();
  const town = useScope() === "town";
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ seg?: Seg }>();
  const [segIn, setSeg] = useState<Seg>(params.seg ?? "home");
  const [q, setQ] = useState("");
  const [freshAt, setFreshAt] = useState<number | null>(null);
  const [hoursOpen, setHoursOpen] = useState(false);
  const feed = useFeed();
  const orgs = useOrgs();
  const people = useSuggestions();
  const school = useSchool();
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
  const go = (key: Exclude<Seg, "home"> | "services") => (key === "services" ? router.push("/services") : setSeg(key));
  /** A photo tile: big picture, a number chip, and the next thing happening. */
  const photoTile = (key: Exclude<Seg, "home">, title: string, count: number, big: string | undefined, small: string | undefined, wash: number, photo: string | null, chip?: number) => (
    <View key={key} style={{ flex: 1 }}><Bounce label={title} scale={0.97} onPress={() => go(key)} style={{ ...TILE, backgroundColor: c.map, ...shadow.card }}>
      <LinearGradient colors={WASH[wash]} start={{ x: 0, y: 0 }} end={{ x: 0.7, y: 1 }} style={FILL} />
      {photo ? <Image source={{ uri: photo }} style={FILL} contentFit="cover" transition={250} /> : null}
      <LinearGradient colors={["rgba(20,14,10,0.5)", "rgba(20,14,10,0)", "rgba(20,14,10,0)", "rgba(20,14,10,0.62)"]} locations={[0, 0.2, 0.55, 1]} style={FILL} />
      {tileHead(title, count, true)}
      {chip ? (
        <View style={{ marginLeft: 9, marginTop: 6, width: 40, height: 40, borderRadius: 8, backgroundColor: "rgba(255,253,246,0.94)", alignItems: "center", justifyContent: "center" }}>
          <View style={{ transform: [{ rotate: "-90deg" }] }}><Icon name="chevron" size={13} color={c.rose} stroke={2.6} /></View>
          <T size={14} weight="black" color="#4E4440" style={{ lineHeight: 15 }}>{chip}</T>
        </View>
      ) : null}
      <View style={{ flex: 1 }} />
      <View style={{ padding: 11, gap: 4 }}>
        {big ? <T size={18} weight="black" asis lines={2} color={cream} style={{ letterSpacing: 0.2, lineHeight: 20 }}>{big}</T> : <T size={14} weight="bold" color={cream}>nothing yet</T>}
        {small ? <T size={12} weight="semi" asis lines={1} color={cream} style={{ opacity: 0.92 }}>{small}</T> : null}
      </View>
    </Bounce></View>
  );
  /** A paper tile: its own content under the strip. */
  const cardTile = (key: Exclude<Seg, "home"> | "services", title: string, count: number, body: React.ReactNode) => (
    <View key={key} style={{ flex: 1 }}><Bounce label={title} scale={0.97} onPress={() => go(key)} style={{ ...TILE, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
      {body}
    </Bounce></View>
  );
  const org0 = (orgs.data ?? [])[0];
  const svc0 = (services.data ?? [])[0];
  const deal0 = (deals.data ?? [])[0];

  const searchBar = (
    <View style={{ gap: 8 }}>
    <View style={{ height: 44, borderRadius: 9, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, backgroundColor: "rgba(255,250,240,0.82)", shadowColor: "#140e0a", shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 2 }, ...(Platform.OS === "web" ? ({ backdropFilter: "blur(14px)", WebkitBackdropFilter: "blur(14px)" } as object) : {}) }}>
      <Icon name="search" size={18} color={c.muted2} />
      <TextInput ref={searchRef} value={q} onChangeText={setQ} placeholder="search events, orgs, places" placeholderTextColor={c.ph} autoCapitalize="none" onSubmitEditing={remember} onBlur={remember} returnKeyType="search" style={{ flex: 1, fontSize: 16, color: c.ink, fontFamily: fonts.body }} />
      {q ? <Pressable accessibilityLabel="Clear search" onPress={() => { remember(); setQ(""); }} hitSlop={8}><Icon name="close" size={16} color={c.muted2} /></Pressable> : null}
      <Pressable accessibilityLabel="Your week" onPress={() => router.push("/schedule")} hitSlop={6}><Icon name="clock" size={18} color={c.ink} /></Pressable>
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
    <TabIn style={{ backgroundColor: c.bg }}
      next={seg === "home" ? () => router.navigate("/you") : () => setSeg(SUBS[(SUBS.indexOf(seg as (typeof SUBS)[number]) + 1) % SUBS.length])}
      prev={seg === "home" ? () => router.navigate("/social") : () => setSeg("home")} nextTab={seg === "home"} prevTab={seg === "home"}>
      {showHome ? <Animated.View pointerEvents="box-none" style={{ position: "absolute", top: Math.max(insets.top - 12, 6), left: 16, right: 16, zIndex: 6, opacity: navHide.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }), transform: [{ translateY: navHide.interpolate({ inputRange: [0, 1], outputRange: [0, -30] }) }] }}>{titleBlock}</Animated.View> : null}
      {showHome ? (
        <>
        <BannerBack y={pageY} h={250 + insets.top}>
            <LinearGradient colors={heroGradient as unknown as [string, string, string]} start={{ x: 0, y: 0.2 }} end={{ x: 1, y: 0.8 }} style={FILL} />
            <Image source={publicUrl("media", banner) ? { uri: publicUrl("media", banner)! } : BANNERS.campus} style={FILL} contentFit="cover" />
            <LinearGradient colors={["rgba(30,20,15,0.34)", "rgba(250,246,238,0)", c.bg]} locations={[0, 0.4, 0.8]} style={FILL} />
        </BannerBack>
        <ScrollView ref={pageRef} showsVerticalScrollIndicator={false} onScroll={(e) => { onNavScroll(e); pageY.setValue(e.nativeEvent.contentOffset.y); }} scrollEventThrottle={16} contentContainerStyle={{ paddingBottom: 200 }}>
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
          {potw.data ? (
            <Pressable style={{ height: 210, borderRadius: 18, overflow: "hidden", backgroundColor: c.map }}>
              <Image source={{ uri: publicUrl("media", potw.data.image_path)! }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" />
              <LinearGradient colors={["rgba(30,20,15,0.35)", "rgba(30,20,15,0)", "rgba(30,20,15,0.7)"]} locations={[0, 0.4, 1]} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
              <View style={{ flex: 1, padding: 12, justifyContent: "space-between" }}>
                <View style={{ alignSelf: "flex-start", paddingHorizontal: 9, paddingVertical: 3, borderRadius: 8, backgroundColor: "#FFFBF2" }}><T size={12} weight="black" color="#4E4440">photo of the week</T></View>
                <View><T size={19} weight="display" color="#FFFBF2" asis lines={1}>{potw.data.title ?? "this week"}</T><T size={12.5} weight="bold" color="#FFFBF2" asis>{potw.data.org_name ?? shortName(potw.data.author_name)}</T></View>
              </View>
            </Pressable>
          ) : null}
          <Appear><Row gap={12} style={{ alignItems: "stretch" }}>
            {photoTile("events", "activities", events.length, events[0]?.title, events[0] ? (events[0].location_name ? events[0].location_name + " · " : "") + when(events[0].starts_at) : undefined, 0, publicUrl("media", (events[0] as any)?.cover_path), events.length || undefined)}
            <View style={{ flex: 1 }}><Bounce label="Deals" scale={0.97} onPress={() => router.push("/deals")} style={{ ...TILE, backgroundColor: "#FFE6A6" }}>
              {tileHead("deals", (deals.data ?? []).length, false)}
              <View style={{ flex: 1, margin: 5, marginTop: 0, borderRadius: 7, borderWidth: 1, borderStyle: "dashed", borderColor: "rgba(78,68,64,0.28)", paddingHorizontal: 9, paddingVertical: 10 }}>
                {deal0 ? (
                  <>
                    <View style={{ flex: 1, justifyContent: "center", gap: 3 }}>
                      <T size={10.5} weight="black" color="#4E4440" style={{ letterSpacing: 1, opacity: 0.6, textTransform: "uppercase" }}>student deal</T>
                      <T size={27} weight="display" color="#4E4440" asis lines={2} style={{ letterSpacing: -0.4 }}>{deal0.title}</T>
                      <T size={13} weight="bold" color="#4E4440" asis lines={1}>at {deal0.business}</T>
                    </View>
                    <View style={{ borderTopWidth: 2, borderStyle: "dashed", borderColor: "rgba(78,68,64,0.3)", paddingTop: 10, gap: 1 }}>
                      <T size={10.5} weight="black" color="#4E4440" style={{ letterSpacing: 0.8, opacity: 0.55, textTransform: "uppercase" }}>to redeem</T>
                      <T size={12.5} weight="bold" color="#4E4440" asis lines={1}>{deal0.redeem}</T>
                    </View>
                  </>
                ) : <T size={13} weight="bold" color={c.muted2}>student deals from local spots show up here</T>}
              </View>
            </Bounce></View>
          </Row></Appear>
          <Appear delay={90}><Row gap={12} style={{ alignItems: "stretch", marginTop: -2 }}>
            {cardTile("orgs", "orgs", (orgs.data ?? []).length, (
              <>
                <View style={{ height: 112, backgroundColor: org0?.color ?? c.sage }}>
                  <LinearGradient colors={WASH[1]} start={{ x: 0, y: 0 }} end={{ x: 0.7, y: 1 }} style={[FILL, { opacity: 0.85 }]} />
                  <LinearGradient colors={["rgba(20,14,10,0.45)", "rgba(20,14,10,0)"]} locations={[0, 0.5]} style={FILL} />
                  {tileHead("orgs", (orgs.data ?? []).length, true)}
                  {org0 ? <View style={{ position: "absolute", right: 8, bottom: 8, paddingHorizontal: 7, height: 19, borderRadius: 5, backgroundColor: "rgba(20,14,10,0.42)", justifyContent: "center" }}><T size={11} weight="bold" color={cream} style={{ lineHeight: 13 }}>{org0.category}</T></View> : null}
                </View>
                <View style={{ paddingHorizontal: 10, marginTop: -26, gap: 3 }}>
                  {org0 ? <View style={{ alignSelf: "flex-start", borderRadius: 13, borderWidth: 3, borderColor: c.card }}><Avatar name={org0.name} path={org0.logo_path} size={42} square bg={org0.color} /></View> : null}
                  <T size={14.5} weight="black" asis lines={1}>{org0?.name ?? "no orgs yet"}</T>
                  {org0?.tagline ? <T size={12} color={c.muted2} asis lines={2}>{org0.tagline}</T> : null}
                </View>
              </>
            ))}
            {cardTile("services", "services", (services.data ?? []).length, (
              <>
                {tileHead("services", (services.data ?? []).length, false)}
                <View style={{ paddingHorizontal: 11, paddingTop: 8, gap: 12 }}>
                  {svc0 ? (
                    <>
                      <Row gap={9}><Avatar name={svc0.provider?.full_name ?? "?"} path={svc0.provider?.avatar_path} size={56} /><T size={14.5} weight="black" asis lines={2} style={{ flex: 1 }}>{svc0.provider?.full_name}</T></Row>
                      <T size={13.5} weight="bold" asis lines={3} style={{ lineHeight: 18 }}>{svc0.title}</T>
                      <T size={12} color={c.muted2}>{svc0.category}</T>
                    </>
                  ) : <T size={13} weight="bold" color={c.muted2}>tutoring, photos, haircuts from students</T>}
                </View>
              </>
            ))}
          </Row></Appear>
          <Pressable onPress={() => setSeg("tasks")} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 18, backgroundColor: pressed ? c.warm : c.card, borderWidth: 1, borderColor: c.div })}>
            <Icon name="box" size={20} color={c.ink} /><T size={15} weight="black" style={{ flex: 1 }}>tasks</T><T size={13} color={c.muted2}>{tasks.length ? `${tasks.length} open · ${dollars(tasks[0].pay_cents)} and up` : "none open"}</T><Icon name="chevron" size={14} color={c.muted} />
          </Pressable>
          <Row gap={12}>
            <Pressable onPress={() => router.push("/market?kind=item")} style={({ pressed }) => ({ flex: 1, padding: 14, borderRadius: 18, backgroundColor: pressed ? c.warm : c.card, borderWidth: 1, borderColor: c.div, gap: 2 })}>
              <Icon name="box" size={20} color={c.ink} /><T size={15} weight="black">move-out swap</T><T size={12.5} color={c.muted2}>buy and sell with students</T>
            </Pressable>
            <Pressable onPress={() => router.push("/market?kind=sublet")} style={({ pressed }) => ({ flex: 1, padding: 14, borderRadius: 18, backgroundColor: pressed ? c.warm : c.card, borderWidth: 1, borderColor: c.div, gap: 2 })}>
              <Icon name="home" size={20} color={c.ink} /><T size={15} weight="black">housing</T><T size={12.5} color={c.muted2}>sublets and rooms</T>
            </Pressable>
          </Row>
          <Pressable onPress={() => router.push("/opportunities")} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 18, backgroundColor: pressed ? c.warm : c.card, borderWidth: 1, borderColor: c.div })}>
            <Icon name="idcard" size={20} color={c.ink} /><T size={15} weight="black" style={{ flex: 1 }}>opportunities</T><T size={13} color={c.muted2}>jobs, research, volunteering</T><Icon name="chevron" size={14} color={c.muted} />
          </Pressable>
          <Pressable onPress={() => router.push("/study")} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 18, backgroundColor: pressed ? c.warm : c.card, borderWidth: 1, borderColor: c.div })}>
            <Icon name="cap" size={20} color={c.ink} /><T size={15} weight="black" style={{ flex: 1 }}>study spots</T><T size={13} color={c.muted2}>see where friends are working</T><Icon name="chevron" size={14} color={c.muted} />
          </Pressable>
          {trending.length ? (
            <View style={{ gap: 6, marginBottom: 12 }}>
              <Row><T size={14} weight="black" style={{ flex: 1 }}>trending</T><Pressable accessibilityLabel="See all events" hitSlop={8} onPress={() => setSeg("events")}><T size={12.5} weight="bold" color={c.muted2}>see all</T></Pressable></Row>
              {trending.map((t: any, n: number) => (
                <Pressable key={t.event.id} onPress={() => router.push(`/event/${t.event.id}`)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 10, borderRadius: 16, backgroundColor: pressed ? c.warm : "rgba(255,253,246,0.82)", borderWidth: 1, borderColor: c.div })}>
                  <T size={20} weight="display" color={c.roseInk} style={{ width: 22, textAlign: "center" }}>{n + 1}</T>
                  <View style={{ flex: 1 }}><T size={14.5} weight="black" asis lines={1}>{t.event.title}</T><T size={12.5} color={c.muted2} asis lines={1}>{when(t.event.starts_at)}{t.event.location_name ? " · " + t.event.location_name : ""}</T></View>
                  <T size={12.5} weight="bold" color={c.muted2}>{t.total} going</T>
                </Pressable>
              ))}
            </View>
          ) : null}
          <Pressable accessibilityLabel="Submit a photo of the week" onPress={submitPhoto} disabled={submitting} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, height: 46, paddingHorizontal: 14, borderRadius: 14, backgroundColor: pressed ? c.warm : "rgba(255,253,246,0.82)", borderWidth: 1, borderColor: c.div, opacity: submitting ? 0.6 : 1 })}>
            <Icon name="camera" size={18} color={c.ink} />
            <T size={14} weight="bold" style={{ flex: 1 }}>{submitting ? "sending your photo…" : "enter a photo of the week"}</T>
            <T size={12} color={c.muted2}>voting fri–sun</T>
          </Pressable>
          <View style={{ marginHorizontal: -16 }}><PassportStrip /></View>
          <Pressable onPress={() => setSeg("places")} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 18, backgroundColor: pressed ? c.warm : c.card, borderWidth: 1, borderColor: c.div })}>
            <Icon name="pin" size={20} color={c.ink} /><T size={15} weight="black" style={{ flex: 1 }}>places</T><T size={13} color={c.muted2}>where students go</T><Icon name="chevron" size={14} color={c.muted} />
          </Pressable>
          <Pressable onPress={() => setHoursOpen(true)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 18, backgroundColor: pressed ? c.warm : c.card, borderWidth: 1, borderColor: c.div })}>
            <Icon name="clock" size={20} color={c.ink} /><T size={15} weight="black" style={{ flex: 1 }}>hours on campus</T><T size={13} color={c.muted2}>what's open now</T><Icon name="chevron" size={14} color={c.muted} />
          </Pressable>
          <Pressable onPress={() => router.push("/greek")} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 18, backgroundColor: pressed ? c.warm : c.card, borderWidth: 1, borderColor: c.div })}>
            <Icon name="star" size={20} color={c.ink} /><T size={15} weight="black" style={{ flex: 1 }}>greek life</T><T size={13} color={c.muted2}>chapters and rush</T><Icon name="chevron" size={14} color={c.muted} />
          </Pressable>
          <Pressable onPress={() => router.push("/landlords")} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 18, backgroundColor: pressed ? c.warm : c.card, borderWidth: 1, borderColor: c.div })}>
            <Icon name="home" size={20} color={c.ink} /><T size={15} weight="black" style={{ flex: 1 }}>landlords</T><T size={13} color={c.muted2}>reviews from students</T><Icon name="chevron" size={14} color={c.muted} />
          </Pressable>
          <Pressable onPress={() => setSeg("people")} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 18, backgroundColor: pressed ? c.warm : c.card, borderWidth: 1, borderColor: c.div })}>
            <Icon name="people" size={20} color={c.ink} /><T size={15} weight="black" style={{ flex: 1 }}>people</T><T size={13} color={c.muted2}>find classmates</T><Icon name="chevron" size={14} color={c.muted} />
          </Pressable>
          <Button kind="soft" icon="plus" label="start an org" onPress={() => router.push("/org/new")} />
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
      <View style={{ paddingHorizontal: 12, paddingTop: 12 }}>
        <Row gap={8}>
          <Pressable accessibilityLabel="Back to campus" onPress={() => { setSeg("home"); setQ(""); }} style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}><Icon name="back" size={16} color={c.ink} /></Pressable>
          <View style={{ flex: 1 }}><Segmented look="tabs" options={[["events", "events"], ["places", "places"], ["orgs", "orgs"], ["tasks", "tasks"], ["people", "people"]]} value={listSeg} onChange={setSeg} /></View>
        </Row>
      </View>
      {listSeg === "places" ? <View style={{ flex: 1 }}><LocalExplore top={12} /></View> : (
      <FlatList
        data={data as any[]}
        keyExtractor={(x) => x.id}
        contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 200 }}
        ListHeaderComponent={listSeg === "orgs" ? <Button kind="soft" icon="plus" label="start an org" onPress={() => router.push("/org/new")} /> : listSeg === "tasks" ? <Button kind="soft" icon="cal" label="services you can book" onPress={() => router.push("/services")} /> : null}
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
  );
}
