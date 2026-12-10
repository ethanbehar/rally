import { shareUrl } from "@/lib/shareUrl";
import { PersonRide } from "@/components/GooseRide";
import { ProfileBanner } from "@/components/ProfileBanner";
import { FoundingBadge } from "@/components/Founding";
import { RecapOnProfile } from "@/components/HomeExtras";
import SettingsPage from "../settings";
import { PeekCtx } from "@/lib/peek";
import { IgChip } from "@/components/Instagram";
import { usePassToken } from "@/components/PassCheckIn";
import { Scanner } from "@/components/Scanner";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQueryClient } from "@tanstack/react-query";
import { QR } from "@/components/QR";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { calendarLinked, canLinkCalendar, importBusy, linkCalendar, syncOut, unlinkCalendar } from "@/lib/calLink";
import { Image as Banner } from "expo-image";
import { Animated, Image, Linking, Platform, Pressable, ScrollView, Share, View } from "react-native";
import { Icon } from "@/components/Icon";
import { ActionList, Avatar, BANNERS, Card, Hero, HeroBack, Loading, Row, Sheet, T, TabIn, VerifiedBadge, Founding, useToast, BannerBack } from "@/components/ui";
import { DaySheet, WeekRows, snapAfter } from "@/components/ProfileWeek";
import { BucketCard } from "@/components/Bucket";
import { useBalance, useClassBlocks, useFriends, useLedger, useMe, useMyOrgs, useMyWeek, useShareGroups } from "@/hooks/data";
import * as api from "@/lib/api";
import { friendlyError, publicUrl, uploadImage } from "@/lib/supabase";
import { shortName } from "@/lib/names";
import { useSuggestions } from "@/hooks/data";
import { dollars } from "@/lib/taskFlow";
import { navHide, onNavScroll, onStatusTap } from "@/lib/nav";
import { useColors, rad, fx } from "@/lib/theme";

const DAY = 864e5;
const startOfDay = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const range = (a: Date, b: Date) => `${a.toLocaleDateString("en", { month: "short", day: "numeric" })} – ${b.toLocaleDateString("en", a.getMonth() === b.getMonth() ? { day: "numeric" } : { month: "short", day: "numeric" })}`.toLowerCase();

/** Saved events and tasks as a calendar file: downloaded on the web, shared on a phone. */
async function exportWeeks(items: api.WeekItem[]) {
  if (!items.length) return false;
  const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const esc = (x: string) => x.replace(/([,;\\])/g, "\\$1");
  const body = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//rally//EN", ...items.flatMap((w) => { const st = new Date(w.at); return ["BEGIN:VEVENT", `UID:${w.key}@rallyu.app`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(st)}`, `DTEND:${stamp(new Date(st.getTime() + 36e5))}`, `SUMMARY:${esc(w.title)}`, ...(w.where ? [`LOCATION:${esc(w.where)}`] : []), "END:VEVENT"]; }), "END:VCALENDAR"].join("\r\n");
  if (Platform.OS === "web") {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([body], { type: "text/calendar" })); a.download = "rally.ics"; a.click();
  } else await Share.share({ message: body }).catch(() => {});
  return true;
}

function SoftButton({ label, icon, onPress, flex }: { label?: string; icon?: Parameters<typeof Icon>[0]["name"]; onPress: () => void; flex?: boolean }) {
  const c = useColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label ?? icon} onPress={onPress} style={({ pressed }) => ({ flex: flex ? 1 : undefined, minWidth: 36, height: 36, paddingHorizontal: label ? 14 : 0, borderRadius: rad.sm, backgroundColor: c.soft, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.7 : 1 })}>
      {icon ? <Icon name={icon} size={17} color={c.ink} /> : <T size={14} weight="bold">{label}</T>}
    </Pressable>
  );
}

/** Which two weeks the calendar shows: a strip you drag sideways. The one in the middle is showing; the weeks
 *  either side peek in and fade out under the arrows. */
function WeekStrip({ labels, at, onAt }: { labels: string[]; at: number; onAt: (i: number) => void }) {
  const c = useColors();
  const [w, setW] = useState(0);
  const ref = useRef<ScrollView>(null);
  const item = Math.round(w * 0.46), side = (w - item) / 2;
  const mine = useRef(at);
  const snap = useMemo(() => snapAfter(item || 1, () => ref.current), [item]);
  // moved from outside (the arrows, "today"): slide there
  useEffect(() => { if (w && mine.current !== at) { mine.current = at; ref.current?.scrollTo({ x: at * item, animated: true }); } }, [at, w, item]);
  const clear = c.bg.startsWith("#2") ? "rgba(33,26,22,0)" : "rgba(250,246,238,0)";
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height: 40, justifyContent: "center" }}>
      {w ? (
        <ScrollView ref={ref} horizontal showsHorizontalScrollIndicator={false} snapToInterval={item} decelerationRate="fast" scrollEventThrottle={16} onTouchStart={snap.onTouchStart} onTouchEnd={snap.onTouchEnd} onTouchCancel={snap.onTouchCancel} style={Platform.OS === "web" ? ({ overscrollBehaviorX: "contain" } as object) : undefined}
          onScroll={(e) => { snap.onScroll(e); const i = Math.max(0, Math.min(labels.length - 1, Math.round(e.nativeEvent.contentOffset.x / item))); if (i !== mine.current) { mine.current = i; onAt(i); } }}
          contentContainerStyle={{ paddingHorizontal: side }}>
          {labels.map((l, i) => (
            <Pressable key={l} onPress={() => onAt(i)} style={[{ width: item, height: 40, alignItems: "center", justifyContent: "center" }]}>
              <T size={i === at ? 17 : 14} weight="display" color={i === at ? c.ink : c.muted2} lines={1}>{l}</T>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      {/* the neighbours fade out under an arrow at each edge */}
      <LinearGradient pointerEvents="none" colors={[c.bg, clear]} locations={[0.12, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: side * 0.8 }} />
      <LinearGradient pointerEvents="none" colors={[clear, c.bg]} locations={[0, 0.88]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ position: "absolute", right: 0, top: 0, bottom: 0, width: side * 0.8 }} />
      <Pressable accessibilityLabel="Earlier weeks" disabled={at === 0} onPress={() => onAt(at - 1)} hitSlop={8} style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 34, justifyContent: "center", opacity: at === 0 ? 0.25 : 1 }}><Icon name="back" size={16} color={c.ink} stroke={2.6} /></Pressable>
      <Pressable accessibilityLabel="Later weeks" disabled={at >= labels.length - 1} onPress={() => onAt(at + 1)} hitSlop={8} style={{ position: "absolute", right: 0, top: 0, bottom: 0, width: 34, alignItems: "flex-end", justifyContent: "center", opacity: at >= labels.length - 1 ? 0.25 : 1 }}><Icon name="chevron" size={16} color={c.ink} stroke={2.6} /></Pressable>
    </View>
  );
}

// the page colour at some see-through-ness, for fades that end exactly on it
const fade = (hex: string, a: number) => { const h = hex.replace("#", ""); const n = parseInt(h.length === 3 ? h.split("").map((x) => x + x).join("") : h.slice(0, 6), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };

export default function You() {
  const c = useColors();
  const toast = useToast();
  const [pass, setPass] = useState(false);
  const sugg = useSuggestions();
  const [asked, setAsked] = useState<Record<string, boolean>>({});
  const [maybeOff, setMaybeOff] = useState(() => { try { return typeof localStorage !== "undefined" && localStorage.getItem("rally.maybeOff") === "1"; } catch { return false; } });
  const pageTop = useRef<ScrollView>(null);
  useFocusEffect(useCallback(() => { onStatusTap(() => pageTop.current?.scrollTo({ y: 0, animated: true })); return () => onStatusTap(null); }, []));
  const qc = useQueryClient();
  const me = useMe();
  const bal = useBalance();
  const ledger = useLedger();
  const orgs = useMyOrgs();
  const week = useMyWeek();
  const classes = useClassBlocks();
  const [wkOff, setWkOff] = useState(0);   // how many weeks ahead the calendar is showing
  const [exp, setExp] = useState(false);
  // a live feed the calendar app subscribes to: new saves show up there by themselves
  const subscribe = async (where: "apple" | "google") => {
    try {
      const t = await api.myCalendarToken();
      const feed = `${(process.env.EXPO_PUBLIC_SUPABASE_URL ?? "").replace(/^https?:\/\//, "")}/functions/v1/calendar?t=${t}`;
      const url = where === "apple" ? `webcal://${feed}` : `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(`webcal://${feed}`)}`;
      if (Platform.OS === "web") { if (where === "apple") window.location.href = url; else window.open(url, "_blank"); } else await Linking.openURL(url);
    } catch (e) { toast(friendlyError(e)); }
  };
  const [calOn, setCalOn] = useState(false);
  useEffect(() => { calendarLinked().then(setCalOn).catch(() => {}); }, []);
  const [passTab, setPassTab] = useState<"mine" | "scan">("mine");
  const passTok = usePassToken(pass && passTab === "mine");
  const pageY = useRef(new Animated.Value(0)).current;   // how far the page has scrolled: fades the header's backdrop in, stretches the banner on a pull
  const insets = useSafeAreaInsets();
  const [allOrgs, setAllOrgs] = useState(false);
  const friends = useFriends();
  const groups = useShareGroups();
  const [day, setDay] = useState<Date | null>(null);   // the day whose sheet is open
  const today = useMemo(() => startOfDay(new Date()), []);
  if (!me.data) return <View style={{ flex: 1, backgroundColor: c.bg }}><Loading /></View>;
  const p = me.data;
  const pills = [p.class_year ? (((p as any).role === "alum" ? "alum · " : ((p as any).grad_student ? "grad student · " : "")) + `class of '${String(p.class_year).slice(2)}`) : null, p.major, p.pronouns, p.hometown ? "from " + p.hometown : null].filter(Boolean) as string[];
  const lastEarned = ((ledger.data ?? []) as any[]).find((l) => l.amount_cents > 0);
  const weekStart = new Date(today.getTime() - ((today.getDay() + 6) % 7) * DAY);   // monday
  const itemsOn = (d: Date) => (week.data ?? []).filter((w) => startOfDay(new Date(w.at)).getTime() === d.getTime());
  const classesOn = (d: Date) => (classes.data ?? []).filter((b) => b.days.includes(d.getDay())).sort((x, y) => x.start_min - y.start_min);
  const closeIds = new Set(((groups.data ?? []) as any[]).filter((g) => g.name === "close friends").flatMap((g) => (g.members ?? []).map((m: any) => m.user_id)));
  const allFriends = friends.data ?? [];
  const people = (closeIds.size ? allFriends.filter((f) => closeIds.has(f.id)) : allFriends).slice(0, 8);
  const seeChips = [p.pronouns, p.hometown ? "from " + p.hometown : null].filter(Boolean) as string[];
  const isOfficer = (m: any) => !!m.title || (m.role && m.role !== "member");
  const myOrgs = (orgs.data ?? []) as any[];
  const officerOrgs = myOrgs.filter(isOfficer);
  const orgsHidden = !!((p as any).privacy ?? {}).orgs;
  // the ones you help run come first; "view more" adds the rest underneath them, never mixed in
  const firstOrgs = officerOrgs.length ? officerOrgs : myOrgs.slice(0, 3);
  const restOrgs = myOrgs.filter((m) => !firstOrgs.includes(m));
  const shownOrgs = allOrgs ? [...firstOrgs, ...restOrgs] : firstOrgs;
  const wkBtn = { width: 30, height: 30, borderRadius: rad.sm, borderWidth: 1, borderColor: c.grey1, alignItems: "center", justifyContent: "center" } as const;
  const outBtn = { flex: 1, height: 38, borderRadius: rad.sm, borderWidth: 1, borderColor: c.grey1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 } as const;
  const bigCard = { padding: 16, borderRadius: rad.xl, backgroundColor: c.card, borderWidth: 1, borderColor: c.div } as const;

  const HEAD_H = Math.max(insets.top - 12, 6) + 4 + 46 + 10;
  const clearBg = c.bg.startsWith("#2") ? "rgba(33,26,22,0)" : "rgba(250,246,238,0)";
  const head = (ink: boolean) => {
    const col = ink ? c.ink : fx.cream;
    const glow = ink ? undefined : { textShadowColor: "rgba(60,40,30,0.4)", textShadowRadius: 6, textShadowOffset: { width: 0, height: 1 } };
    const round = { width: 40, height: 40, borderRadius: 20, backgroundColor: ink ? c.soft : c.glassBtn, alignItems: "center", justifyContent: "center" } as const;
    return (
      <View style={{ paddingTop: Math.max(insets.top - 12, 6) + 4, paddingHorizontal: 16, paddingBottom: 10, flexDirection: "row", alignItems: "center", gap: 10 }}>
        {/* who you are lives on the card just below; up here is only the page's name and its buttons */}
        <T size={26} weight="display" color={col} style={[{ flex: 1 }, glow]}>you</T>
        {/* the touch area runs past the circle to the screen's corner, so a thumb that lands a little off still opens it */}
        <Pressable accessibilityLabel="Settings" onPress={() => router.push("/settings")} style={{ paddingLeft: 5, paddingRight: 16, paddingVertical: 14, marginLeft: -5, marginRight: -16, marginVertical: -14 }}>
          {({ pressed }) => <View style={[round, { backgroundColor: c.ink, transform: [{ scale: pressed ? 0.92 : 1 }] }]}><Icon name="gear" size={18} color={c.bg} /></View>}
        </Pressable>
      </View>
    );
  };
  const weekLabels = [0, 1, 2, 3, 4].map((k) => range(new Date(weekStart.getTime() + k * 7 * DAY), new Date(weekStart.getTime() + (k * 7 + 13) * DAY)));
  const openProfile = () => router.push(`/u/${p.id}`);
  const maybe = ((sugg.data ?? []) as any[]).filter((u) => u.mutual > 0).slice(0, 8);

  return (
    <TabIn style={{ backgroundColor: c.bg }} prev={() => router.navigate("/campus")} prevTab next={() => router.push("/settings")}
      // settings follows your finger in from the right edge, the real page, like a chat does in social
      peek={<PeekCtx.Provider value={{}}><SettingsPage /></PeekCtx.Provider>}>
    {/* you are the title of this page: your photo and name sit where "rally" does on home, over your banner. the
        row has no bar of its own: it is drawn twice (cream over the banner, ink once the page has scrolled under it and
        a soft backdrop has faded in) and cross-faded. only the cream one takes touches. */}
    {/* no bar: your name sits on the photo with a soft shadow, and the row leaves with the photo as the page slides
        up over it, so nothing floats over your things */}
    <Animated.View pointerEvents="box-none" style={{ position: "absolute", top: 0, left: 0, right: 0, zIndex: 3,
      opacity: pageY.interpolate({ inputRange: [30, 110], outputRange: [1, 0], extrapolate: "clamp" }),
      transform: [{ translateY: pageY.interpolate({ inputRange: [0, 140], outputRange: [0, -140], extrapolate: "clamp" }) }] }}>
      {head(false)}
    </Animated.View>
    {/* further down, scrolling back up brings a slim bar with the same title and gear (as home does); it's gone
        again as soon as you head down */}
    <Animated.View pointerEvents="box-none" style={{ position: "absolute", top: 0, left: 0, right: 0, zIndex: 4, backgroundColor: c.bg, borderBottomWidth: 1, borderBottomColor: c.div,
      opacity: Animated.multiply(pageY.interpolate({ inputRange: [150, 210], outputRange: [0, 1], extrapolate: "clamp" }), navHide.interpolate({ inputRange: [0, 1], outputRange: [1, 0] })),
      transform: [{ translateY: Animated.add(navHide.interpolate({ inputRange: [0, 1], outputRange: [0, -HEAD_H] }), pageY.interpolate({ inputRange: [149, 150], outputRange: [-HEAD_H - 40, 0], extrapolate: "clamp" })) }] }}>
      {head(true)}
    </Animated.View>
    {/* the banner holds still behind the page, like campus: the page slides up over it, pulling down never shows
        a gap above it, and nothing moves it frame by frame while you scroll (that stopped flings on iphones) */}
    <BannerBack y={pageY} h={HEAD_H + 128} pin>
      <ProfileBanner path={p.banner_path} name={p.full_name} />
      {/* a long, soft fade: dark enough at the top for the header, then easing into the page with no visible edge */}
      <LinearGradient colors={["rgba(30,20,15,0.36)", "rgba(30,20,15,0.10)", fade(c.bg, 0), fade(c.bg, 0.55), fade(c.bg, 0.9), c.bg]} locations={[0, 0.28, 0.5, 0.72, 0.88, 1]} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
    </BannerBack>
    <ScrollView ref={pageTop} style={{ flex: 1, zIndex: 1 }} showsVerticalScrollIndicator={false} onScroll={(e) => { onNavScroll(e); pageY.setValue(e.nativeEvent.contentOffset.y); }} scrollEventThrottle={16} contentContainerStyle={{ paddingBottom: 130, paddingTop: HEAD_H + 8 }}>
      <View style={{ paddingHorizontal: 16, gap: 11 }}>
        {/* you, as a card: tap it to see your profile the way others do, or edit it from the button */}
        <Pressable accessibilityRole="button" accessibilityLabel="Open your profile" onPress={openProfile} style={({ pressed }) => ({ padding: 14, gap: 12, borderRadius: rad.lg, backgroundColor: pressed ? c.glassBarPress : c.glassBar, shadowColor: fx.shadowDeep, shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 2 }, ...(Platform.OS === "web" ? ({ backdropFilter: "blur(14px)", WebkitBackdropFilter: "blur(14px)" } as object) : {}) })}>
          <Row gap={12}>
            <PersonRide name={p.full_name} path={p.avatar_path} id={p.id} ride={(p as any).ride} size={(p as any).ride ? 52 : 60} />
            <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
              <Row gap={5}><T size={21} weight="display" asis lines={1} style={{ flexShrink: 1 }}>{p.full_name}</T>{p.verified ? <VerifiedBadge size={15} /> : null}{(p as any).founding ? <FoundingBadge /> : null}</Row>
              <T size={13} color={c.muted2} asis lines={1}>{pills.slice(0, 2).join(" · ") || "add your year and major"}</T>
              {p.bio ? <T size={13} asis lines={1}>{p.bio}</T> : null}
            </View>
            <Icon name="chevron" size={13} color={c.muted} />
          </Row>
          {/* edit, your code, and friends: everything about you in one place. only the gear stays up top */}
          <Row gap={8}>
            <Pressable accessibilityRole="button" accessibilityLabel="Edit profile" onPress={() => router.push("/account")} style={({ pressed }) => ({ flex: 1, height: 40, borderRadius: rad.md, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, backgroundColor: pressed ? fx.inkDeep : c.ink })}>
              <Icon name="edit" size={14} color={c.bg} /><T size={14} weight="bold" color={c.bg}>edit profile</T>
            </Pressable>
            <Pressable accessibilityLabel="My code, and scan one" onPress={() => { setPassTab("mine"); setPass(true); }} style={({ pressed }) => ({ width: 44, height: 40, borderRadius: rad.md, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? c.press : c.soft })}><Icon name="qr" size={17} color={c.ink} /></Pressable>
            <Pressable accessibilityLabel="Friends" onPress={() => router.push("/friends")} style={({ pressed }) => ({ width: 44, height: 40, borderRadius: rad.md, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? c.press : c.soft })}><Icon name="addfriend" size={17} color={c.ink} /></Pressable>
          </Row>
        </Pressable>

        {/* people you may know: friends of your friends first, named by the friend you're closest to. it goes away
            for good once you close it, and isn't there at all when there's nobody to suggest */}
        <RecapOnProfile />
        {maybe.length && !maybeOff ? (
          <View style={{ gap: 8 }}>
            <Row style={{ paddingHorizontal: 2 }}>
              <T size={13} weight="black" style={{ flex: 1 }}>people you may know</T>
              <Pressable accessibilityLabel="Hide suggestions" hitSlop={10} onPress={() => { setMaybeOff(true); try { localStorage.setItem("rally.maybeOff", "1"); } catch { /* fine */ } }}><Icon name="close" size={13} color={c.muted2} /></Pressable>
            </Row>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
              {maybe.map((u: any) => (
                <Pressable key={u.id} onPress={() => router.push(`/u/${u.id}`)} style={({ pressed }) => ({ width: 132, padding: 12, gap: 6, alignItems: "center", borderRadius: rad.lg, backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: c.div })}>
                  <Avatar name={u.full_name} path={u.avatar_path} id={u.id} size={56} />
                  <T size={14} weight="bold" asis lines={1}>{shortName(u.full_name)}</T>
                  <T size={11.5} color={c.muted2} asis lines={2} center style={{ minHeight: 30 }}>{u.why ?? u.major ?? (u.class_year ? `class of '${String(u.class_year).slice(2)}` : "at your school")}</T>
                  <Pressable accessibilityLabel={`Add ${u.full_name}`} disabled={!!asked[u.id]} onPress={async () => { setAsked((a) => ({ ...a, [u.id]: true })); try { await api.requestFriend(u.id); toast("request sent"); } catch (e) { setAsked((a) => ({ ...a, [u.id]: false })); toast(friendlyError(e)); } }} style={{ alignSelf: "stretch", height: 34, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", backgroundColor: asked[u.id] ? c.soft : c.ink }}>
                    <T size={13} weight="bold" color={asked[u.id] ? c.muted : c.bg}>{asked[u.id] ? "requested" : "add"}</T>
                  </Pressable>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        ) : null}

        {/* your balance, in the same light raised strip as the campus search bar */}
        <Pressable accessibilityRole="button" accessibilityLabel="Balance and payouts" onPress={() => router.push("/money")} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 12, backgroundColor: pressed ? c.glassBarPress : c.glassBar, shadowColor: fx.shadowDeep, shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 2 }, ...(Platform.OS === "web" ? ({ backdropFilter: "blur(14px)", WebkitBackdropFilter: "blur(14px)" } as object) : {}) })}>
          <Icon name="dollar" size={18} color={c.muted2} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Row gap={7} style={{ alignItems: "baseline" }}>
              <T size={19} weight="display">{dollars(bal.data ?? 0)}</T>
              <T size={12.5} weight="bold" color={c.muted2}>balance</T>
            </Row>
            {lastEarned ? <T size={12.5} color={c.muted2} asis lines={1}><T size={12.5} weight="bold" color={c.money}>+{dollars(lastEarned.amount_cents)}</T>  {lastEarned.note ?? lastEarned.kind?.replace("_", " ")}</T>
              : <T size={12.5} color={c.muted2} lines={1}>{p.verified ? "do a task to earn" : "cashing out needs the verified check"}</T>}
          </View>
          <Icon name="chevron" size={13} color={c.muted} />
        </Pressable>

        {/* from the calendar down the page is solid, so scrolling slides it up over the banner that's holding still
            (a soft lip at its top edge so there's no line where it starts) */}
        <View style={{ gap: 11, backgroundColor: c.bg, marginHorizontal: -16, paddingHorizontal: 16 }}>
          <LinearGradient pointerEvents="none" colors={[fade(c.bg, 0), c.bg]} style={{ position: "absolute", left: 0, right: 0, top: -36, height: 36 }} />
        <WeekStrip labels={weekLabels} at={wkOff} onAt={setWkOff} />
        {wkOff ? <Pressable accessibilityLabel="Back to this week" onPress={() => setWkOff(0)} hitSlop={6} style={{ alignSelf: "center", marginTop: -8, height: 26, paddingHorizontal: 11, borderRadius: rad.sm, backgroundColor: c.soft, flexDirection: "row", alignItems: "center", gap: 5 }}><Icon name="back" size={10} color={c.ink} stroke={2.8} /><T size={12} weight="bold">back to this week</T></Pressable> : null}
        <WeekRows weekStart={weekStart} offset={wkOff} today={today} classesOn={classesOn} itemsOn={itemsOn} onDay={setDay} />
        <Row gap={8}>
          <Pressable onPress={() => setExp(true)} style={({ pressed }) => [outBtn, { opacity: pressed ? 0.6 : 1 }]}><Icon name="cal" size={15} color={c.ink} /><T size={13} weight="bold">sync</T></Pressable>
          <Pressable onPress={() => router.push("/schedule")} style={({ pressed }) => [outBtn, { opacity: pressed ? 0.6 : 1 }]}><Icon name="plus" size={15} color={c.ink} stroke={2.4} /><T size={13} weight="bold">add a block</T></Pressable>
          {/* a picture of your open times this week, without what you're doing, to send to friends */}
          <Pressable onPress={() => router.push("/schedule?share=1" as never)} style={({ pressed }) => [outBtn, { opacity: pressed ? 0.6 : 1 }]}><Icon name="share" size={15} color={c.ink} /><T size={13} weight="bold">free times</T></Pressable>
        </Row>

        <View style={[bigCard, { marginTop: 8 }]}><BucketCard userId={p.id} own /></View>

        <View style={[bigCard, { gap: 12, marginTop: 8 }]}>
          <Row style={{ justifyContent: "space-between" }}><T size={13} weight="black">close friends</T><Pressable hitSlop={10} onPress={() => router.push("/location-groups")}><T size={12} weight="bold" color={c.muted2}>edit</T></Pressable></Row>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingVertical: 2 }}>
            {people.map((f) => (
              <Pressable key={f.id} onPress={() => router.push(`/u/${f.id}`)} style={{ width: 62, alignItems: "center", gap: 4 }}>
                <Avatar name={f.full_name} path={f.avatar_path} id={f.id} size={54} />
                <T size={12} weight="bold" asis lines={1}>{f.full_name.split(" ")[0]}</T>
              </Pressable>
            ))}
            <Pressable onPress={() => router.push("/friends")} style={{ width: 62, alignItems: "center", gap: 4 }}>
              <View style={{ width: 54, height: 54, borderRadius: 27, borderWidth: 1.5, borderColor: c.edge, alignItems: "center", justifyContent: "center" }}><Icon name="people" size={20} color={c.muted2} /></View>
              <T size={12} weight="bold">{people.length ? "all" : "find friends"}</T>
            </Pressable>
          </ScrollView>
        </View>

        <View style={[bigCard, { gap: 10, marginTop: 8 }]}>
          <T size={13} weight="black">orgs</T>
          {shownOrgs.length || restOrgs.length ? (
            <View style={{ borderRadius: rad.md, borderWidth: 1, borderColor: c.div, overflow: "hidden" }}>
              {shownOrgs.map((m: any, i: number) => (
                <Pressable key={m.org.id} onPress={() => router.push(`/org/${m.org.id}`)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 54, paddingHorizontal: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.div, backgroundColor: pressed ? c.press : "transparent" })}>
                  <Avatar name={m.org.name} path={m.org.logo_path} id={m.org.id} size={34} square bg={m.org.color} />
                  <View style={{ flex: 1 }}><T size={14} weight="bold" asis lines={1}>{m.org.name}</T><T size={12} asis weight={isOfficer(m) ? "bold" : "body"} color={isOfficer(m) ? c.roseInk : c.muted2}>{m.title ?? m.role}</T></View>
                  <Icon name="chevron" size={13} color={c.muted} />
                </Pressable>
              ))}
              {restOrgs.length && !allOrgs ? (
                <Pressable onPress={() => setAllOrgs(true)} style={{ flexDirection: "row", alignItems: "center", minHeight: 54, paddingHorizontal: 12, borderTopWidth: shownOrgs.length ? 1 : 0, borderTopColor: c.div }}>
                  <Row gap={0}>{restOrgs.slice(0, 4).map((m: any) => <View key={m.org.id} style={{ marginRight: -8, borderRadius: Math.round(28 * 0.28) + 2, borderWidth: 2, borderColor: c.card, opacity: 0.6 }}><Avatar name={m.org.name} path={m.org.logo_path} id={m.org.id} size={28} square bg={m.org.color} /></View>)}</Row>
                  <Row gap={6} style={{ flex: 1, marginLeft: 20 }}><T size={14} weight="bold" color={c.muted}>+{restOrgs.length} more</T>{orgsHidden ? <Icon name="eyeoff" size={14} color={c.muted} /> : null}</Row>
                  <View style={{ transform: [{ rotate: "90deg" }] }}><Icon name="chevron" size={13} color={c.muted} /></View>
                </Pressable>
              ) : null}
              {allOrgs && restOrgs.length ? <Pressable onPress={() => setAllOrgs(false)} style={{ minHeight: 44, alignItems: "center", justifyContent: "center", borderTopWidth: 1, borderTopColor: c.div }}><T size={12} weight="bold" color={c.muted2}>show less</T></Pressable> : null}
            </View>
          ) : <Pressable onPress={() => router.push(`/campus?seg=orgs&t=${Date.now()}`)} style={{ height: 44, borderRadius: rad.md, borderWidth: 1.5, borderStyle: "dashed", borderColor: c.line, alignItems: "center", justifyContent: "center" }}><T size={13} weight="bold" color={c.muted2}>find orgs to join</T></Pressable>}
        </View>
        </View>
      </View>
    </ScrollView>
      <DaySheet day={day} setDay={setDay} today={today} classesOn={classesOn} itemsOn={itemsOn} />
      <Sheet open={exp} onClose={() => setExp(false)} title="sync" sub="your saved events and tasks, in the calendar you already use. it stays up to date by itself.">
        <Opt c={c} icon="cal" title="apple calendar" sub="opens calendar to subscribe" onPress={() => { setExp(false); subscribe("apple"); }} />
        <Opt c={c} icon="cal" title="google calendar" sub="opens google calendar to add it" onPress={() => { setExp(false); subscribe("google"); }} />
        <Opt c={c} icon="download" title="download a file" sub="a one-time copy for any other calendar. it won't update itself." onPress={() => { setExp(false); exportWeeks((week.data ?? []) as api.WeekItem[]).then((ok) => toast(ok ? "calendar file ready · open it to add the events" : "nothing saved to export yet")); }} />
        {canLinkCalendar ? (calOn
          ? <Opt c={c} icon="close" title="stop keeping my phone's calendar in step" sub="rally stops adding events to it and forgets your busy times" onPress={() => { setExp(false); unlinkCalendar().then(() => { setCalOn(false); qc.invalidateQueries({ queryKey: ["classBlocks"] }); toast("calendar unlinked"); }); }} />
          : <Opt c={c} icon="cal" title="keep my phone's calendar in step" sub="events you save here show up there on their own, and the times you're busy there show on your week here" onPress={() => { setExp(false); linkCalendar().then(async (ok) => {
              if (!ok) { toast("rally needs permission to use your calendar"); return; }
              setCalOn(true);
              await syncOut((week.data ?? []) as api.WeekItem[]).catch(() => {});
              const n = await importBusy().catch(() => 0);
              qc.invalidateQueries({ queryKey: ["classBlocks"] });
              toast(n ? `linked · ${n} busy times added to your week` : "linked · saved events now go to your calendar");
            }); }} />) : null}
      </Sheet>
      <Sheet open={pass} onClose={() => setPass(false)}>
        {/* two sides: the code people scan to find you, and the camera for scanning theirs (or an event's door code) */}
        <View style={{ flexDirection: "row", padding: 3, borderRadius: rad.lg, backgroundColor: c.soft, alignSelf: "center" }}>
          {([["mine", "my code"], ["scan", "scan"]] as const).map(([k, label]) => (
            <Pressable key={k} accessibilityRole="button" accessibilityState={{ selected: passTab === k }} onPress={() => setPassTab(k)} style={{ height: 34, paddingHorizontal: 20, borderRadius: rad.md, justifyContent: "center", backgroundColor: passTab === k ? c.card : "transparent" }}><T size={13.5} weight="bold" color={passTab === k ? c.ink : c.muted2}>{label}</T></Pressable>
          ))}
        </View>
        {passTab === "mine" ? (
          <View style={{ alignItems: "center", gap: 12, paddingVertical: 6 }}>
            <QR value={`https://${process.env.EXPO_PUBLIC_DOMAIN}/u/${me.data?.id}${passTok ? `?pass=${passTok}` : ""}`} size={230} />
            <T size={19} weight="display" asis>{me.data?.full_name}</T>
            <T size={13} color={c.muted2} style={{ textAlign: "center" }}>friends scan this to add you · hosts scan it to check you in · it changes every minute, so screenshots don't work</T>
            <Pressable onPress={() => shareUrl(`https://${process.env.EXPO_PUBLIC_DOMAIN}/u/${me.data?.id}`).catch(() => {})} style={{ alignSelf: "stretch", height: 46, borderRadius: rad.md, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}><T size={14.5} weight="bold">share my link</T></Pressable>
          </View>
        ) : <Scanner on={pass && passTab === "scan"} onLink={(path) => { setPass(false); router.push(path as never); }} />}
      </Sheet>
      </TabIn>
  );
}

function Opt({ c, icon, title, sub, onPress }: { c: ReturnType<typeof useColors>; icon: Parameters<typeof Icon>[0]["name"]; title: string; sub: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: pressed ? c.press : c.card })}>
      <View style={{ width: 38, height: 38, borderRadius: rad.md, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}><Icon name={icon} size={17} color={c.ink} /></View>
      <View style={{ flex: 1, gap: 2 }}><T size={14.5} weight="bold">{title}</T><T size={12.5} color={c.muted2} style={{ lineHeight: 17 }}>{sub}</T></View>
    </Pressable>
  );
}
