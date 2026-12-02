import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LinearGradient } from "expo-linear-gradient";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, FlatList, Platform, Pressable, RefreshControl, Share, TextInput, View } from "react-native";
import { usePull } from "@/components/gestures";
import { Image } from "expo-image";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { CalendarSheet, type CalEvent } from "@/components/CalendarSheet";
import { ReportSheet } from "@/components/ReportSheet";
import { ShareSheet, type Shareable } from "@/components/ShareSheet";
import { OrgPeekHost } from "@/components/OrgPeek";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PhotoWeekSheet, PotwVoteCard } from "@/components/PhotoWeekSheet";
import { CheckInCard, EventCard, PostCard, TaskCard, TasteCard, UpdateCard } from "@/components/FeedCards";
import { Icon } from "@/components/Icon";
import { ActionList, Button, Sheet, Appear, Avatar, Badge, Pop, BANNERS, Card, Empty, Hero, HeroSheet, Logo, Loading, Nudge, VerifiedBadge, Row, SectionHead, T, TabIn, useToast } from "@/components/ui";
import { useAction, usePhotoOfWeek, useDailyDrop, useFeed, useFriendLocations, useListings, useMe, useMyOrgs, useMyWeek, useNotifications, usePins, useSchool, useIsAdmin } from "@/hooks/data";
import * as api from "@/lib/api";
import { ago, firstName, when, shortName } from "@/lib/format";
import { TownFeed } from "@/components/Local";
import { setScope, useScope } from "@/lib/scope";
import { PIN_STOPS } from "@/lib/pins";
import { friendlyError, publicUrl, uploadImage } from "@/lib/supabase";
import * as ImagePicker from "expo-image-picker";
import { navHide, onNavScroll, onStatusTap } from "@/lib/nav";
import { fonts, useColors } from "@/lib/theme";
import { dollars } from "@/lib/taskFlow";


export default function Home() {
  const c = useColors();
  const toast = useToast();
  const feed = useFeed();
  const pins = usePins();
  const locs = useFriendLocations();
  const notes = useNotifications();
  const school = useSchool();
  const week = useMyWeek();
  const swap = useListings("item");
  const swapOpen = (swap.data ?? []).filter((l) => l.status === "active");
  const me = useMe();
  const myOrgs = useMyOrgs();
  const run = ((myOrgs.data ?? []) as any[]).find((m) => m.role === "owner" || m.role === "officer");
  const drop = useDailyDrop();
  const [dropText, setDropText] = useState("");
  const insets = useSafeAreaInsets();
  const [answered, setAnswered] = useState<Record<string, boolean>>({});
  const [tasteDone, setTasteDone] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [pulling, setPulling] = useState(false);   // the spinner is only for a pull you made, never a quiet background check
  const qc = useQueryClient();
  const town = useScope() === "town";   // the town side: same page, the town's banner and feed
  const isAdmin = useIsAdmin();
  const schools = useQuery({ queryKey: ["adminSchools"], queryFn: api.adminSchools, enabled: !!isAdmin.data });
  const townName = (school.data?.city ?? "town").split(",")[0];
  // saving shows at once; the server catches up behind it, and it flips back only if that fails
  const saveRun = useAction(async (id: string, next: "saved" | null) => (next ? api.rsvp(id, next) : api.unsave(id)), [["feed"], ["myWeek"]]);
  const save = { mutate: ([id, next]: [string, "saved" | null]) => {
    qc.cancelQueries({ queryKey: ["feed"] });
    const before = qc.getQueryData(["feed"]);
    qc.setQueryData(["feed"], (old: any) => Array.isArray(old) ? old.map((i: any) => i.type === "event" && i.event.id === id && (i.mine ?? null) !== next ? { ...i, mine: next, total: Math.max(0, (i.total ?? 0) + (next ? 1 : -1)) } : i) : old);
    saveRun.mutate([id, next], { onError: (er) => { qc.setQueryData(["feed"], before); toast(friendlyError(er)); } });
  } };

  const pull = usePull(() => Promise.all([feed.refetch(), pins.refetch(), week.refetch()]), 96);
  const scrollY = useRef(new Animated.Value(0)).current;
  const [menu, setMenu] = useState<{ kind: "event" | "task" | "post"; id: string; title: string; link: string; event?: CalEvent; owner?: { key: string; name: string; userId?: string } } | null>(null);
  const [hidden, setHidden] = useState<Record<string, boolean>>({});
  // things you hid stay hidden the next time you open the app
  useEffect(() => { AsyncStorage.getItem("rally.hidden").then((v) => v && setHidden(JSON.parse(v))).catch(() => {}); }, []);
  const hide = (key: string) => { const next = { ...hidden, [key]: true }; setHidden(next); AsyncStorage.setItem("rally.hidden", JSON.stringify(next)).catch(() => {}); };
  // people and orgs you muted: their posts stay out of your feed on this phone
  const [muted, setMuted] = useState<Record<string, string>>({});
  useEffect(() => { AsyncStorage.getItem("rally.muted").then((v) => v && setMuted(JSON.parse(v))).catch(() => {}); }, []);
  const mute = (key: string, name: string) => { const next = { ...muted, [key]: name }; setMuted(next); AsyncStorage.setItem("rally.muted", JSON.stringify(next)).catch(() => {}); };
  const ownerOf = (i: api.FeedItem): { key: string; name: string; userId?: string } | undefined => {
    if (i.type === "event") { const e = i.event as any; return e.org_id ? { key: "org:" + e.org_id, name: e.org?.name ?? "this org" } : e.host_user_id ? { key: "user:" + e.host_user_id, name: firstName(e.host?.full_name) || "this person", userId: e.host_user_id } : undefined; }
    if (i.type === "task") { const t = i.task as any; return { key: "user:" + t.poster_id, name: firstName(t.poster?.full_name) || "this person", userId: t.poster_id }; }
    if (i.type === "post") { const p = i.post; return p.org?.id ? { key: "org:" + p.org.id, name: p.org.name } : p.author?.id ? { key: "user:" + p.author.id, name: firstName(p.author.full_name), userId: p.author.id } : undefined; }
    return undefined;
  };
  const [cal, setCal] = useState<CalEvent | null>(null);
  const [sharing, setSharing] = useState<Shareable | null>(null);
  const [addPlace, setAddPlace] = useState(false);
  const refs = useQuery({ queryKey: ["myReferrals"], queryFn: api.myReferrals, enabled: addPlace, staleTime: 60_000 });
  const [place, setPlace] = useState("");
  const [rep, setRep] = useState<{ type: "event" | "task" | "post"; id: string } | null>(null);
  const list = useRef<FlatList>(null);
  const toTop = () => list.current?.scrollToOffset({ offset: 0, animated: true });
  useFocusEffect(useCallback(() => { onStatusTap(toTop); return () => onStatusTap(null); }, []));
  // "new posts" pill: something landed at the top while you were reading further down
  const topKey = useRef<string | null>(null);
  const depth = useRef(0);
  const [fresh, setFresh] = useState(false);
  const [spaceOpen, setSpaceOpen] = useState(false);
  const [sort, setSort] = useState<"you" | "near">("you");
  const items = (feed.data ?? []).filter((i) => { const o = ownerOf(i); return !o || !muted[o.key] || (i.type === "task" && i.task.poster_id === me.data?.id); }).filter((i) => !hidden[i.type + ("event" in i ? i.event.id : "task" in i ? i.task.id : "post" in i ? i.post.id : "")]);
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
  const unreadNotes = (notes.data ?? []).filter((n: any) => !n.read_at).length;

  // "something to do": friends out + live pins nearby
  const todo = [
    ...(locs.data ?? []).slice(0, 2).map((l: any) => ({ key: "f" + l.user_id, title: l.to_name && l.arrive_at && new Date(l.arrive_at).getTime() > Date.now() ? `${firstName(l.user?.full_name)} is heading to ${l.to_name}` : `${firstName(l.user?.full_name)} is at ${l.place_name ?? l.to_name ?? "campus"}`, sub: `${ago(l.updated_at)} ago`, avatar: l.user, onPress: () => router.push("/map") })),
    ...(pins.data ?? []).slice(0, 3).map((p) => {
      const stop = PIN_STOPS.find((s) => s.key === (p.kind === "lost" || p.kind === "found" ? "lf" : p.kind))!;
      return { key: "p" + p.id, title: p.body, sub: `${stop.label}${p.location_name ? " · " + p.location_name : ""}${p.expires_at ? " · gone in ~" + Math.max(1, Math.round((new Date(p.expires_at).getTime() - Date.now()) / 60000)) + " min" : ""}`, icon: stop, onPress: () => router.push(`/map?pin=${p.id}`) };
    }),
  ].slice(0, 4);

  // the banner is the photo of the week, with whoever took it credited; until there is one, the school's own banner
  const potw = usePhotoOfWeek();
  const pair = useQuery({ queryKey: ["potwPair"], queryFn: api.potwPair, staleTime: 5 * 60_000 });
  const covers = potw.data?.image_path ? [potw.data.image_path] : school.data?.banner_path ? [school.data.banner_path] : [];
  const heroCover = covers[0];
  const hosting = (week.data ?? []).filter((w) => w.kind === "hosting").slice(0, 2).map((h) => {
    const it = items.find((i) => i.type === "event" && i.event.id === h.id) as Extract<api.FeedItem, { type: "event" }> | undefined;
    return { ...h, going: it?.total ?? 0 };
  });
  const openTasks = items.some((i) => i.type === "task");
  const taskItems = items.filter((i): i is Extract<api.FeedItem, { type: "task" }> => i.type === "task" && i.task.poster_id !== me.data?.id);
  const firstTaskId = (items.find((i) => i.type === "task") as any)?.task?.id as string | undefined;
  const taskTotal = taskItems.reduce((a, i) => a + i.task.pay_cents, 0), taskCount = taskItems.length;

  const dropCard = drop.data ? (
  <View style={{ padding: 14, borderRadius: 16, backgroundColor: c.lav, gap: 8 }}>
    <Row><T size={11.5} weight="black" color={c.muted2} style={{ letterSpacing: 1, flex: 1 }}>daily drop</T><Pressable accessibilityLabel="Open the daily drop" hitSlop={10} onPress={() => router.push("/drop")}><T size={12} weight="bold" color={c.muted2}>open</T></Pressable></Row>
    <T size={18} weight="display" asis>{drop.data.prompt}</T>
    {drop.data.mine ? (
      <>
        <T size={14.5} asis><T size={14.5} weight="black">you</T>  {drop.data.mine}</T>
        {drop.data.friends.slice(0, 4).map((f) => (
          <Pressable key={f.user_id} onPress={() => router.push(`/u/${f.user_id}`)}><Row gap={8} style={{ alignItems: "flex-start" }}><Avatar name={f.user.full_name} path={f.user.avatar_path} size={24} /><T size={14.5} asis style={{ flex: 1 }}><T size={14.5} weight="black" asis>{firstName(f.user.full_name)}</T>  {f.body}</T></Row></Pressable>
        ))}
        {!drop.data.friends.length ? <T size={12.5} color={c.muted2}>friends' answers show up here as they come in</T> : drop.data.friends.length > 4 ? <T size={12.5} color={c.muted2}>+{drop.data.friends.length - 4} more</T> : null}
      </>
    ) : (
      <Row gap={8}>
        <View style={{ flex: 1, height: 44, borderRadius: 12, backgroundColor: c.card, justifyContent: "center", paddingHorizontal: 12 }}>
          <TextInput value={dropText} onChangeText={setDropText} placeholder="answer to see your friends'" placeholderTextColor={c.ph} maxLength={200} style={{ fontSize: 16, color: c.ink, fontFamily: fonts.body }} />
        </View>
        <Pressable accessibilityLabel="Post your answer" disabled={!dropText.trim()} onPress={async () => { try { await api.answerDrop(dropText.trim()); setDropText(""); drop.refetch(); } catch (e) { toast(friendlyError(e)); } }} style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: dropText.trim() ? c.ink : c.card, alignItems: "center", justifyContent: "center" }}><Icon name="send" size={17} color={dropText.trim() ? c.bg : c.muted} /></Pressable>
      </Row>
    )}
  </View>
) : null;
  const todoCard = todo.length ? (
  <Card>
    <SectionHead title="something to do" action="see all" onAction={() => router.push("/map")} />
    {todo.map((t) => (
      <Pressable key={t.key} onPress={t.onPress} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 6, marginHorizontal: -8, paddingHorizontal: 8, borderRadius: 12, backgroundColor: pressed ? c.press : "transparent" })}>
        {"avatar" in t && t.avatar ? <Avatar name={t.avatar.full_name} path={t.avatar.avatar_path} size={40} /> : (
          <View style={{ width: 40, height: 40, borderRadius: 11, backgroundColor: c[(t as any).icon.color] as string, alignItems: "center", justifyContent: "center" }}><Icon d={(t as any).icon.icon} size={18} /></View>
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
  type RowItem = api.FeedItem | { type: "todo" } | { type: "drop" } | { type: "taste" } | { type: "potw" };
  const at = (i: api.FeedItem) => ("event" in i ? i.event.starts_at : "task" in i ? i.task.due_at ?? i.task.created_at : "");
  const placed = (i: api.FeedItem) => ("event" in i ? !!i.event.location_name : "task" in i ? !!(i.task.location_name ?? i.task.from_name) : false);
  const rows: RowItem[] = sort === "near" ? [...items].filter(placed).sort((a, b) => at(a).localeCompare(at(b))).concat(items.filter((i) => !placed(i))) : [...items];
  if (todoCard) rows.splice(Math.min(1, rows.length), 0, { type: "todo" });
  if (dropCard) rows.splice(Math.min(4, rows.length), 0, { type: "drop" });
  if (pair.data?.length === 2) rows.unshift({ type: "potw" });
  if (me.data && !(me.data.interests ?? []).length && !tasteDone && rows.length > 2) rows.splice(3, 0, { type: "taste" });
  // a dot on the swap and photo-of-the-week buttons until you've opened each one once
  const [fresh2, setFresh2] = useState<{ swap: boolean; photo: boolean }>({ swap: false, photo: false });
  useEffect(() => { AsyncStorage.getItem("rally.seenButtons").then((v) => { const d = v ? JSON.parse(v) : {}; setFresh2({ swap: !d.swap, photo: !d.photo }); }).catch(() => setFresh2({ swap: true, photo: true })); }, []);
  const seen = (k: "swap" | "photo") => { if (!fresh2[k]) return; const next = { ...fresh2, [k]: false }; setFresh2(next); AsyncStorage.setItem("rally.seenButtons", JSON.stringify({ swap: !next.swap, photo: !next.photo })).catch(() => {}); };
  const dot = <View style={{ position: "absolute", top: 0, right: 0, width: 13, height: 13, borderRadius: 7, backgroundColor: c.rose, borderWidth: 2, borderColor: c.bg }} />;
  const roundBtn = { width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(255,253,246,0.82)", borderWidth: 1, borderColor: c.div, alignItems: "center", justifyContent: "center" } as const;
  const bell = (ink: boolean) => (
    <Pressable accessibilityLabel="Notifications" onPress={() => router.push("/notifications")} hitSlop={10} style={{ padding: 6, marginRight: -6 }}>
      <Nudge on={!!unreadNotes}><Icon name="bell" size={25} color={ink ? c.ink : "#fffdf6"} /></Nudge>
      <Badge n={unreadNotes} style={{ position: "absolute", top: 0, right: 0 }} />
    </Pressable>
  );
  // the photo: fixed behind everything, it only grows a little while you pull
  const fixedHero = (
    <Animated.View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, opacity: scrollY.interpolate({ inputRange: [0, 420, 520], outputRange: [1, 1, 0], extrapolate: "clamp" }), transform: [{ scale: pull.y.interpolate({ inputRange: [0, 84], outputRange: [1, 1.08] }) }] }}>
      <Hero height={290} photo={town ? (Platform.OS === "web" ? "/demo/street.jpg" : "https://rallyu.app/demo/street.jpg") : publicUrl("media", heroCover) ?? BANNERS.campus}>
      </Hero>
      {/* whose photo it is: pinned to the photo just under where the card's top edge rests, so it's tucked behind the
          card until you pull the card down */}
      {town ? <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(214,140,60,0.42)" }} /> : null}
      {!town && potw.data?.image_path ? (
        <View accessibilityLabel="Photo of the week" style={{ position: "absolute", right: 12, top: insets.top + 210, height: 24, paddingHorizontal: 9, borderRadius: 12, backgroundColor: "rgba(30,20,15,0.5)", flexDirection: "row", alignItems: "center", gap: 5 }}>
          <Icon name="camera" size={11} color="#fffdf6" /><T size={11.5} weight="bold" color="#fffdf6" asis lines={1}>photo of the week · {potw.data.org_name ?? (shortName(potw.data.author_name) || "a student")}</T>
        </View>
      ) : null}
    </Animated.View>
  );
  // the title bar: fixed at the top, turns to frosted paper once the sheet slides under it, and tucks away with the tab bar
  const frost = scrollY.interpolate({ inputRange: [96, 140], outputRange: [0, 1], extrapolate: "clamp" });
  const titleBar = (
    <Animated.View pointerEvents="box-none" style={{ position: "absolute", top: 0, left: 0, right: 0, zIndex: 6, opacity: navHide.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }), transform: [{ translateY: navHide.interpolate({ inputRange: [0, 1], outputRange: [0, -30] }) }] }}>
      {/* once the feed is under the header, a soft cream wash keeps the logo and bell readable over whatever card is passing */}
      <Animated.View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, height: Math.max(insets.top - 12, 6) + 86, opacity: frost }}>
        <LinearGradient colors={[c.bg, c.bg, "rgba(250,246,238,0)"]} locations={[0, 0.55, 1]} style={{ flex: 1 }} />
      </Animated.View>
      <View pointerEvents="box-none" style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingTop: Math.max(insets.top - 12, 6), paddingHorizontal: 16, paddingBottom: 14 }}>
        <Pressable accessibilityLabel="Back to top" onPress={toTop}><Logo height={42} /></Pressable>
        <Pressable accessibilityLabel="Back to top" onPress={toTop} style={{ flex: 1 }}>
          <Animated.View style={{ opacity: frost.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }}><T size={30} weight="display" color="#fffdf6" style={{ textShadowColor: "rgba(60,40,30,0.3)", textShadowRadius: 6, textShadowOffset: { width: 0, height: 1 } }}>rally</T></Animated.View>
          <Animated.View style={{ position: "absolute", opacity: frost }}><Row gap={6}><T size={30} weight="display" style={{ textShadowColor: "rgba(255,253,246,0.95)", textShadowRadius: 10, textShadowOffset: { width: 0, height: 0 } }}>rally</T>{me.data?.verified ? <VerifiedBadge size={17} /> : null}</Row></Animated.View>
        </Pressable>
        <View>
          <Animated.View style={{ opacity: frost.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }}>{bell(false)}</Animated.View>
          <Animated.View pointerEvents="none" style={{ position: "absolute", opacity: frost }}>{bell(true)}</Animated.View>
        </View>
      </View>
    </Animated.View>
  );
  const header = (
    <View>
      {/* a window onto the photo of the week behind, with whose it is */}
      <View style={{ height: 200 + insets.top }}>
      </View>
      <HeroSheet style={{ paddingHorizontal: 8 }}>
        {/* the little pink and blue bar that sits on the photo just above the card */}
        <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: -20, alignItems: "center" }}>
          <View style={{ width: 64, height: 6, borderRadius: 3, flexDirection: "row", overflow: "hidden", shadowColor: "#140e0a", shadowOpacity: 0.18, shadowRadius: 4, shadowOffset: { width: 0, height: 1 } }}>
            <View style={{ flex: 1, backgroundColor: "#f6b3bc" }} /><View style={{ flex: 1, backgroundColor: "#8fdcec" }} />
          </View>
        </View>
        <Row gap={7} style={{ paddingHorizontal: 6, height: 40 }}>
          <Icon name={town ? "pin" : "cap"} size={24} color={c.ink} />
          <Pressable accessibilityLabel="Sort and communities" accessibilityState={{ expanded: spaceOpen }} onPress={() => setSpaceOpen(!spaceOpen)} hitSlop={8} style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
            <T size={26} weight="display" asis>{town ? townName : school.data?.short_name ?? "campus"}</T>
            {school.data && school.data.home === false ? <View style={{ paddingHorizontal: 7, height: 20, borderRadius: 6, justifyContent: "center", backgroundColor: c.blue }}><T size={10.5} weight="black" color={c.ink}>admin view</T></View> : null}
            <View style={{ transform: [{ rotate: spaceOpen ? "-90deg" : "90deg" }], marginTop: 4 }}><Icon name="chevron" size={15} color={c.ink} stroke={2.4} /></View>
          </Pressable>
          <View style={{ flex: 1 }} />
          {town ? null : <><Pressable accessibilityLabel="Move-out swap" onPress={() => { seen("swap"); router.push("/swap"); }} style={({ pressed }) => ({ ...roundBtn, marginRight: 3, transform: [{ scale: pressed ? 0.92 : 1 }] })}><Icon name="box" size={18} color={c.ink} />{fresh2.swap ? dot : null}</Pressable>
          <Pressable accessibilityLabel="Submit a photo of the week" onPress={() => { seen("photo"); setPhotoOpen(true); }} style={({ pressed }) => ({ ...roundBtn, transform: [{ scale: pressed ? 0.92 : 1 }] })}><Icon name="camera" size={19} color={c.ink} />{fresh2.photo ? dot : null}</Pressable></>}
        </Row>
        <View />
        {(town ? [] : hosting).map((h) => (
          <Pressable key={h.key} onPress={() => router.push(`/event/${h.id}`)} style={({ pressed }) => ({ marginHorizontal: 4, flexDirection: "row", alignItems: "center", gap: 11, height: 58, paddingHorizontal: 8, borderRadius: 18, backgroundColor: pressed ? c.warm : "rgba(255,253,246,0.7)", borderWidth: 1, borderColor: c.div })}>
            <View style={{ borderRadius: 15, borderWidth: 2, borderColor: c.card }}>
              {h.cover ? <Image source={{ uri: publicUrl("media", h.cover)! }} style={{ width: 42, height: 42, borderRadius: 13 }} contentFit="cover" /> : <View style={{ width: 42, height: 42, borderRadius: 13, backgroundColor: c.blue }} />}
            </View>
            <View style={{ flex: 1 }}>
              <Row gap={4}><Icon name="pin" size={10} color={c.roseInk} stroke={2.6} /><T size={11} weight="black" color={c.roseInk} style={{ lineHeight: 13 }}>hosting</T></Row>
              <T size={15} weight="black" asis lines={1} style={{ lineHeight: 18 }}>{h.title}</T>
            </View>
            {h.going ? <T size={13} weight="black" color={c.muted2} style={{ paddingHorizontal: 8 }}>+{h.going}</T> : <Icon name="chevron" size={14} color={c.muted} />}
          </Pressable>
        ))}
        {(town ? [] : checkins).map((i) => (
          <CheckInCard key={i.event.id} e={i.event} onAnswer={async (going) => {
            setAnswered({ ...answered, [i.event.id]: true });
            try { await api.rsvp(i.event.id, going ? "going" : "not_going"); toast(going ? "you're going" : "got it · we'll let them know"); feed.refetch(); } catch (e) { toast(friendlyError(e)); }
          }} />
        ))}
        <View style={{ height: 2 }} />
      </HeroSheet>
    </View>
  );

  return (
    <TabIn style={{ backgroundColor: c.bg }} next={() => router.navigate("/social")} nextTab prev={null}>
      <View style={{ flex: 1 }} {...pull.touch}>
      {fixedHero}
      {pull.note}
      <Animated.View style={{ flex: 1, transform: [{ translateY: pull.shift }] }}>
      <FlatList
        ref={list}
        style={pull.listStyle}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: false, listener: (e: any) => { pull.onScroll(e); onNavScroll(e); depth.current = e.nativeEvent.contentOffset.y; if (depth.current < 200 && fresh) setFresh(false); } })}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        data={town ? [] : rows}
        keyExtractor={(i) => i.type + ":" + ("event" in i ? i.event.id : "task" in i ? i.task.id : "post" in i ? i.post.id : "update" in i ? i.update.id : "")}
        ListFooterComponent={
          <View style={{ backgroundColor: c.bg, paddingHorizontal: 14, paddingBottom: 130 }}>
            {!town && rows.length ? (
              <View style={{ alignItems: "center", gap: 4, paddingVertical: 22, paddingHorizontal: 16, borderRadius: 14, borderWidth: 1, borderColor: c.div, backgroundColor: c.card }}>
                <View style={{ width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: c.soft, marginBottom: 4 }}><Icon name="check" size={18} color={c.ink} stroke={2.6} /></View>
                <T size={16} weight="bold">you're all caught up</T>
                <T size={13} color={c.muted2} center>that's everything at {school.data?.short_name ?? "your school"} right now</T>
                <Pressable onPress={toTop} style={({ pressed }) => ({ marginTop: 8, height: 36, paddingHorizontal: 14, borderRadius: 10, justifyContent: "center", borderWidth: 1, borderColor: c.line, opacity: pressed ? 0.6 : 1 })}><T size={13} weight="bold">back to the top</T></Pressable>
              </View>
            ) : null}
          </View>
        }
        ListHeaderComponent={header}
        ListEmptyComponent={town ? <TownFeed /> : feed.isLoading ? <View style={{ backgroundColor: c.bg }}><Loading kind="posts" /></View> : <Empty title="it's quiet so far" sub="post an event or a task to get things going" />}
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={() => { setPulling(true); Promise.all([feed.refetch(), pins.refetch(), week.refetch()]).finally(() => setPulling(false)); }} tintColor={c.rose} />}
        renderItem={({ item, index }) => (
          <View style={{ backgroundColor: c.bg, paddingHorizontal: 14, paddingBottom: 10 }}><Appear delay={Math.min(index, 5) * 70}>
            {item.type === "todo" ? todoCard : item.type === "drop" ? dropCard :
             item.type === "potw" ? <PotwVoteCard pair={pair.data as { id: string; image_path: string }[]} onDone={() => pair.refetch()} /> :
             item.type === "taste" ? <TasteCard onDone={async (picked) => { setTasteDone(true); try { await api.updateMe({ interests: picked }); qc.invalidateQueries({ queryKey: ["me"] }); toast("got it · your feed will lean that way"); } catch (e) { toast(friendlyError(e)); } }} /> :
             item.type === "event" ? <EventCard item={item} onShare={() => setSharing({ title: item.event.title, link: `/event/${item.event.id}` })} onMenu={() => setMenu({ kind: "event", id: item.event.id, title: item.event.title, link: `/event/${item.event.id}`, event: item.event, owner: ownerOf(item) })} onSave={(e, next) => save.mutate([e.id, next])} /> :
             item.type === "task" ? <View style={{ gap: 10 }}>
               {item.task.id === firstTaskId && taskCount ? (
                 <Pressable accessibilityLabel="See all paid tasks" onPress={() => router.push("/campus?seg=tasks")} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 58, paddingLeft: 14, paddingRight: 8, borderRadius: 14, borderWidth: 1, borderColor: c.div, backgroundColor: pressed ? c.warm : c.card })}>
                   <T size={26} weight="display" color={c.money}>{dollars(taskTotal)}</T>
                   <View style={{ flex: 1 }}><T size={14.5} weight="bold">in paid tasks near you</T><T size={12.5} color={c.muted2}>{taskCount} open</T></View>
                   <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}><Icon name="chevron" size={14} color={c.ink} /></View>
                 </Pressable>
               ) : null}
               <TaskCard task={item.task} onMenu={() => setMenu({ kind: "task", id: item.task.id, title: item.task.title, link: `/task/${item.task.id}`, owner: item.task.poster_id === me.data?.id ? undefined : ownerOf(item) })} />
             </View> :
             item.type === "post" ? <PostCard post={item.post} onMenu={() => setMenu({ kind: "post", id: item.post.id, title: item.post.title ?? "this post", link: `/post/${item.post.id}`, owner: ownerOf(item) })} /> :
             <UpdateCard update={item.update} />}
          </Appear></View>
        )}
      />
      </Animated.View>
      {titleBar}
      <PhotoWeekSheet open={photoOpen} onClose={() => setPhotoOpen(false)} theme={(school.data as any)?.potw_theme} />
      {fresh ? (
        <Pop style={{ position: "absolute", top: insets.top + 70, left: 0, right: 0, alignItems: "center", zIndex: 7 }}>
          <Pressable accessibilityLabel="Show new posts" onPress={() => { setFresh(false); toTop(); }} style={({ pressed }) => ({ height: 36, paddingHorizontal: 16, borderRadius: 18, backgroundColor: c.ink, flexDirection: "row", alignItems: "center", gap: 7, transform: [{ scale: pressed ? 0.95 : 1 }], shadowColor: "#28140a", shadowOpacity: 0.25, shadowRadius: 12, shadowOffset: { width: 0, height: 5 } })}>
            <View style={{ transform: [{ rotate: "-90deg" }] }}><Icon name="chevron" size={12} color={c.bg} stroke={2.6} /></View>
            <T size={13} weight="bold" color={c.bg}>new posts</T>
          </Pressable>
        </Pop>
      ) : null}
      </View>
      {/* sort + communities, dropping from the school name like the prototype */}
      {spaceOpen ? (
        <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: 8 }}>
          <Pressable accessibilityLabel="Close" onPress={() => setSpaceOpen(false)} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(40,20,10,0.25)" }} />
          <Pop style={{ position: "absolute", top: insets.top + 58, left: 12, width: 306 }}>
            <View style={{ borderRadius: 16, backgroundColor: c.card, padding: 8, shadowColor: "#28140a", shadowOpacity: 0.22, shadowRadius: 28, shadowOffset: { width: 0, height: 12 } }}>
              <T size={11} weight="bold" color={c.muted2} style={{ letterSpacing: 1, textTransform: "uppercase", paddingHorizontal: 10, paddingTop: 8, paddingBottom: 8 }}>sort</T>
              <Row gap={6} style={{ paddingHorizontal: 8 }}>
                {([["you", "for you"], ["near", "nearby"]] as const).map(([k, label]) => (
                  <Pressable key={k} onPress={() => setSort(k)} style={{ flex: 1, height: 38, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: sort === k ? c.ink : "transparent", borderWidth: 1, borderColor: sort === k ? c.ink : c.line }}><T size={13} weight="bold" color={sort === k ? c.bg : c.ink}>{label}</T></Pressable>
                ))}
              </Row>
              <T size={11} weight="bold" color={c.muted2} style={{ letterSpacing: 1, textTransform: "uppercase", paddingHorizontal: 10, paddingTop: 16, paddingBottom: 6 }}>your communities</T>
              {[
                { key: "school", icon: "cap" as const, tint: c.pink, title: (school.data?.short_name ?? "your school").toLowerCase(), sub: "your school", on: !town, go: () => { setSpaceOpen(false); setScope("school"); toTop(); } },
                { key: "town", icon: "pin" as const, tint: c.tan, title: (school.data?.city ?? "around town").split(",")[0].toLowerCase(), sub: "places, things to do and what's on in town", on: town, go: () => { setSpaceOpen(false); setScope("town"); toTop(); } },
                { key: "alumni", icon: "star" as const, tint: c.blue, title: `${(school.data?.short_name ?? "").toLowerCase()} alumni`, sub: "opens when you graduate", on: false, go: () => { setSpaceOpen(false); router.push("/alumni"); } },
              ].map((r) => (
                <Pressable key={r.key} onPress={r.go} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, height: 58, paddingHorizontal: 10, borderRadius: 12, backgroundColor: r.on ? c.soft : pressed ? c.press : "transparent" })}>
                  <View style={{ width: 38, height: 38, borderRadius: 11, backgroundColor: r.tint, alignItems: "center", justifyContent: "center" }}><Icon name={r.icon} size={18} color={c.ink} /></View>
                  <View style={{ flex: 1 }}><T size={15} weight="bold">{r.title}</T><T size={12} weight="regular" color={c.muted2}>{r.sub}</T></View>
                  {r.on ? <Icon name="check" size={16} color={c.roseInk} stroke={2.6} /> : null}
                </Pressable>
              ))}
              {isAdmin.data ? (
                <>
                  <T size={11} weight="bold" color={c.muted2} style={{ letterSpacing: 1, textTransform: "uppercase", paddingHorizontal: 10, paddingTop: 16, paddingBottom: 6 }}>admin · switch school</T>
                  {(schools.data ?? []).map((s2) => (
                    <Pressable key={s2.id} onPress={async () => {
                      setSpaceOpen(false);
                      if (s2.viewing) return;
                      try { await api.adminViewSchool(s2.home ? null : s2.id); setScope("school"); qc.clear(); toast(s2.home ? `back to ${s2.short_name}` : `looking at ${s2.short_name} as an admin`); } catch (e) { toast(friendlyError(e)); }
                    }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, height: 52, paddingHorizontal: 10, borderRadius: 12, backgroundColor: s2.viewing ? c.soft : pressed ? c.press : "transparent" })}>
                      <View style={{ width: 38, height: 38, borderRadius: 11, backgroundColor: c.blue, alignItems: "center", justifyContent: "center" }}><T size={11.5} weight="black" color={c.ink} asis>{s2.short_name.slice(0, 4)}</T></View>
                      <View style={{ flex: 1 }}><T size={15} weight="bold" asis>{s2.short_name}{s2.home ? " · your school" : ""}</T><T size={12} color={c.muted2}>{s2.people} {s2.people === 1 ? "person" : "people"}</T></View>
                      {s2.viewing ? <Icon name="check" size={16} color={c.roseInk} stroke={2.6} /> : null}
                    </Pressable>
                  ))}
                </>
              ) : null}
              <View style={{ height: 1, backgroundColor: c.div, marginHorizontal: 8, marginTop: 4 }} />
              <Pressable onPress={() => { setSpaceOpen(false); setAddPlace(true); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, height: 50, paddingHorizontal: 10, borderRadius: 12, backgroundColor: pressed ? c.press : "transparent" })}>
                <View style={{ width: 38, alignItems: "center" }}><Icon name="plus" size={18} color={c.muted2} /></View>
                <T size={14} weight="bold" color={c.muted}>bring rally to another school</T>
              </Pressable>
            </View>
          </Pop>
        </View>
      ) : null}
      {/* hold a card for the same menu the prototype opens */}
      <Sheet open={!!menu} onClose={() => setMenu(null)} title={menu?.title}>
        {menu?.event ? (
          <Pressable accessibilityLabel="Open" onPress={() => { const m = menu; setMenu(null); router.push(m.link as never); }} style={{ flexDirection: "row", gap: 12, alignItems: "center", padding: 10, borderRadius: 18, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
            {(menu.event as any).cover_path ? <Image source={{ uri: publicUrl("media", (menu.event as any).cover_path)! }} style={{ width: 84, height: 84, borderRadius: 13 }} contentFit="cover" /> : <View style={{ width: 84, height: 84, borderRadius: 13, backgroundColor: c.pink }} />}
            <View style={{ flex: 1, gap: 2 }}>
              <T size={16} weight="black" asis lines={2}>{menu.event.title}</T>
              <T size={13} color={c.muted2} asis lines={1}>{when(menu.event.starts_at)}</T>
              {menu.event.location_name ? <T size={13} color={c.muted2} asis lines={1}>{menu.event.location_name}</T> : null}
            </View>
          </Pressable>
        ) : null}
        {menu ? <ActionList items={[
          { label: "open", icon: "chevron", onPress: () => { const m = menu; setMenu(null); router.push(m.link as never); } },
          { label: "send to friends", icon: "send", onPress: () => { const m = menu; setMenu(null); setSharing({ title: m.title, link: m.link }); } },
          ...(menu.event ? [{ label: "add to calendar", icon: "cal" as const, onPress: () => { const m = menu; setMenu(null); setCal(m.event!); } }] : []),
          { label: "not interested", icon: "eye", onPress: () => { hide(menu.kind + menu.id); setMenu(null); toast("hidden · we'll show you fewer like this"); } },
          ...(menu.owner ? [{ label: `mute ${menu.owner.name}`, icon: "bell" as const, onPress: () => { const o = menu.owner!; setMenu(null); mute(o.key, o.name); toast(`muted · you won't see ${o.name} in your feed. undo it in settings`); } }] : []),
          { label: "report", icon: "flag", danger: true, onPress: () => { const m = menu; setMenu(null); setRep({ type: m.kind, id: m.id }); } },
          ...(menu.owner?.userId ? [{ label: `block ${menu.owner.name}`, icon: "close" as const, danger: true, onPress: async () => { const o = menu.owner!; setMenu(null); try { await api.blockUser(o.userId!); feed.refetch(); toast("blocked · they can't see you or message you"); } catch (e) { toast(friendlyError(e)); } } }] : []),
        ]} /> : null}
      </Sheet>
      <ShareSheet item={sharing} onClose={() => setSharing(null)} />
      <OrgPeekHost />
      <Sheet open={addPlace} onClose={() => setAddPlace(false)} title="bring rally to another school" sub="send your link to friends at other schools. it puts them on their school's list, and the longest lists open first.">
        <View style={{ padding: 14, borderRadius: 16, backgroundColor: c.pink, gap: 6 }}>
          <T size={12.5} weight="bold" color={c.pinkInk}>your link</T>
          <T size={15} weight="bold" color={c.pinkInk} asis>{refs.data ? api.inviteLink(refs.data.code).replace("https://", "") : "…"}</T>
          {refs.data && (refs.data.joined || refs.data.waiting) ? <T size={12.5} color={c.pinkInk}>{[refs.data.joined ? `${refs.data.joined} joined` : "", refs.data.waiting ? `${refs.data.waiting} waiting at their school` : ""].filter(Boolean).join(" · ")} through you</T> : null}
        </View>
        <Button label="share to bring rally there faster" icon="send" disabled={!refs.data} onPress={async () => {
          const url = api.inviteLink(refs.data!.code);
          const msg = `get rally, the campus app for events, clubs and friends. if it's not at your school yet, this puts you on the list: ${url}`;
          try { if (Platform.OS === "web" && (navigator as any).share) await (navigator as any).share({ text: msg }); else if (Platform.OS === "web") { await navigator.clipboard.writeText(msg); toast("copied"); } else await Share.share({ message: msg }); } catch { /* closed */ }
        }} />
        <Button kind="soft" label="look around other schools" onPress={() => { setAddPlace(false); router.push("/visit"); }} />
        <Button kind="soft" label="see every campus on rally" onPress={() => { setAddPlace(false); router.push("/schools"); }} />
        <View style={{ height: 1, backgroundColor: c.div, marginVertical: 2 }} />
        <T size={13} weight="bold" color={c.muted2}>a place or neighborhood we should add?</T>
        <View style={{ height: 48, borderRadius: 12, backgroundColor: c.soft, justifyContent: "center", paddingHorizontal: 12 }}>
          <TextInput value={place} onChangeText={setPlace} placeholder="town or neighborhood" placeholderTextColor={c.ph} maxLength={80} autoCapitalize="words" style={{ fontSize: 16, color: c.ink, fontFamily: fonts.body }} />
        </View>
        {place.trim().length >= 2 ? <Button small kind="outline" label="ask for it" onPress={async () => { try { await api.requestCommunity(place); setPlace(""); setAddPlace(false); toast("got it · we'll tell you when it opens"); } catch (e) { toast(friendlyError(e)); } }} /> : null}
      </Sheet>
      <CalendarSheet event={cal} onClose={() => setCal(null)} />
      <ReportSheet target={rep} onClose={() => setRep(null)} />
    </TabIn>
  );
}

export { when };
