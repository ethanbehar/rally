import { tap } from "@/lib/haptics";
import { Tag } from "@/components/Tag";
import { SpottedBy } from "./TipBox";
import { cardFill, polished, pol, clip, polishedInk, glassBtn, picked as pk } from "@/lib/frost";
import { frost } from "@/lib/frost";
import { trackItem } from "@/lib/signals";
import { EventCover } from "@/components/EventCover";
import { useHereQuiet, walkMin } from "@/hooks/useHereQuiet";
import { taskPay, roughWhen } from "@/lib/taskFlow";
import { openComments } from "@/components/CommentsSheet";
import { openTaskPreview } from "@/components/TaskPreview";
import { createContext, useContext, useState } from "react";
import { newsCatLabel } from "@/lib/api";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useRef } from "react";
import { Animated, Platform, Pressable, ScrollView, View } from "react-native";
import type { EventRow, FeedItem, Task } from "@/lib/api";
import * as api from "@/lib/api";
import { agoLabel, ago, firstName, proofLine, when } from "@/lib/format";
import { friendlyError, publicUrl } from "@/lib/supabase";
import { dollars } from "@/lib/taskFlow";
import { useColors, rad, fx } from "@/lib/theme";
import { Icon } from "./Icon";
import { useFriendLocations, useFriends, useMe, useMyDateRsvps, useMyOrgs, useSuggestions, useWarmProfiles } from "@/hooks/data";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Appear, Avatar, Bounce, Button, Card, Faces, Name, Row, Sheet, T, useToast, VerifiedBadge } from "./ui";
import { Upvote } from "./Engage";
import { peekOrg } from "./OrgPeek";
import { OrgBanner } from "./OrgBanner";
import { SignUpSheet } from "./SignUpSheet";
import { maybeAskNotify } from "./NotifyPrompt";
import { MapWindow } from "./MiniMap";
import { placed } from "@/lib/places";

/** When it was posted: a faint dot and "6d", right after who posted it. The same on every card. It sits in a
 *  `NameRow`, centred on the name's line (the smaller text used to sit on the name's baseline and read as low). */
/** "sat, dec 6", or "today" / "yesterday": the day something happened */
function wentOn(iso: string) {
  const d = new Date(iso), day = 864e5, start = new Date(); start.setHours(0, 0, 0, 0);
  if (d.getTime() >= start.getTime()) return "today";
  if (d.getTime() >= start.getTime() - day) return "yesterday";
  return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }).toLowerCase();
}
function Posted({ at, color, edited }: { at: string; color?: string; /** changed after it went up */ edited?: boolean }) {
  const c = useColors();
  return (
    <T size={12.5} weight="semi" color={color ?? c.muted2} style={{ opacity: color ? 0.8 : 1 }}>
      <T size={14} weight="black" color={color ?? c.muted2} style={{ opacity: 0.6 }}>{"·\u2002"}</T>{ago(at)}{edited ? " · edited" : ""}
    </T>
  );
}
/** A name, anything riding beside it (a check, a tag) and the time, all centred on one line. */
/** The card's menu, so the pieces inside a card (the author, its name) open it on a press-and-hold too. */
export const CardHold = createContext<(() => void) | undefined>(undefined);
function NameRow({ children, style }: { children: React.ReactNode; style?: object }) {
  return <View style={[{ flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1, minWidth: 0 }, style]}>{children}</View>;
}
const mid = { alignSelf: "center" } as const;
export function Author({ name, path, square, verified, sub, onPress, right, end, under, at, edited }: { /** when it was posted */ at?: string; edited?: boolean; name: string; path?: string | null; square?: boolean; verified?: boolean; sub?: string; onPress?: () => void; right?: React.ReactNode; /** under the name */ under?: React.ReactNode; /** at the far right of the row */ end?: React.ReactNode }) {
  const hold = useContext(CardHold);
  const c = useColors();
  return (
    <Row gap={7}>
      <Pressable onPress={onPress} onLongPress={hold} delayLongPress={380}><Avatar name={name} path={path} size={34} square={square} /></Pressable>
      <View style={{ flex: 1, gap: 1 }}>
        <Row gap={6}>
          <NameRow>
            <T size={14} weight="black" asis lines={1} onPress={onPress} style={{ flexShrink: 1 }}>{name}</T>
            {verified ? <View style={mid}><VerifiedBadge official /></View> : null}
            {at ? <Posted at={at} edited={edited} /> : null}
          </NameRow>
          {right}
        </Row>
        {sub ? <T size={12} weight="semi" color={c.muted2}>{sub}</T> : null}
        {under}
      </View>
      {end}
    </Row>
  );
}

function Cover({ path, h = 180, children }: { path?: string | null; h?: number; children?: React.ReactNode }) {
  const c = useColors();
  const uri = publicUrl("media", path);
  return (
    <View style={{ height: h, marginHorizontal: -14, marginTop: -14, marginBottom: 2, borderTopLeftRadius: rad.md, borderTopRightRadius: rad.md, overflow: "hidden", ...clip, backgroundColor: c.soft }}>
      {uri ? <Image source={{ uri }} style={{ flex: 1 }} contentFit="cover" /> : null}
      {children}
    </View>
  );
}

/** Who you know around an event: friends who saved it, and friends in the org hosting it. */
function WhoSheet({ open, onClose, event, savedIds, total }: { open: boolean; onClose: () => void; event: EventRow; savedIds: string[]; total: number }) {
  const c = useColors();
  const friends = useFriends();
  const all = friends.data ?? [];
  const inOrg = useQuery({ queryKey: ["orgFriends", event.org_id, all.length], queryFn: () => api.orgFriends(event.org_id!, all.map((f) => f.id)), enabled: open && !!event.org_id && all.length > 0 });
  // saved and going together, one list: whoever's going first, each with which it is beside their name
  const people = useQuery({ queryKey: ["eventPeople", event.id], queryFn: () => api.eventPeople(event.id), enabled: open });
  const goingIds = new Set(((people.data ?? []) as any[]).filter((r) => r.status === "going").map((r) => r.user.id));
  const saved = all.filter((f) => savedIds.includes(f.id) || goingIds.has(f.id)).sort((a, b) => Number(goingIds.has(b.id)) - Number(goingIds.has(a.id)));
  // someone who saved it and is in the org is listed once, under saved
  const members = all.filter((f) => (inOrg.data ?? []).includes(f.id) && !savedIds.includes(f.id));
  const others = total - saved.length;
  useWarmProfiles([...saved, ...members].map((f) => f.id), open);   // so tapping a name here opens at once
  const group = (label: string, list: typeof all, tag?: string | ((id: string) => string)) => (
    <View style={{ gap: 7 }}>
      <Row gap={6} style={{ alignItems: "baseline" }}><T size={15} weight="black" asis>{label}</T><T size={13} weight="bold" color={c.muted2}>{list.length}</T></Row>
      <View style={{ borderRadius: rad.lg, ...cardFill(c), borderWidth: 1, overflow: "hidden" }}>
        {list.map((f, i) => (
          <Pressable key={f.id} unstable_pressDelay={0} onPress={() => { onClose(); router.push(`/u/${f.id}`); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 11, minHeight: 54, paddingHorizontal: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.div, ...pol(c, pressed ? c.soft : "transparent")})}>
            <Avatar name={f.full_name} path={f.avatar_path} id={f.id} size={36} />
            <T size={15} weight="bold" asis lines={1} style={{ flex: 1 }}>{f.full_name}</T>
            {tag ? <T size={12} weight="bold" color={c.roseInk}>{typeof tag === "function" ? tag(f.id) : tag}</T> : null}
            <Icon name="chevron" size={12} color={c.muted} />
          </Pressable>
        ))}
      </View>
    </View>
  );
  return (
    <Sheet open={open} onClose={onClose} title="people you know" sub={event.title} max="70%">
      {saved.length ? group("going or saved", saved, (id) => (goingIds.has(id) ? "going" : "saved")) : null}
      {members.length ? group(`in ${event.org?.name ?? "the org"}`, members, "member") : null}
      {!saved.length && !members.length ? <T size={14} color={c.muted2}>none of your friends have saved this yet. send it to someone.</T> : null}
      {others > 0 ? <T size={13} color={c.muted2} center>{saved.length ? `and ${others} other${others === 1 ? "" : "s"} saved it` : `${others} ${others === 1 ? "person has" : "people have"} saved it`}</T> : null}
    </Sheet>
  );
}

/** A card's caption. Short ones just sit there; a long one is cut at the end of its last line with a quiet
 *  "… more", the way Instagram does it. A tap anywhere on it opens the post with its comments, where the whole
 *  caption is. Whether it's long is measured, not guessed: a hidden copy of the full text is laid out alongside. */
/** `lead` is a small picture of who wrote it, at the start of the words: under a photo the description otherwise
 *  starts from nothing. `indent` lines the words up under the name when the header is right above. */
function Caption({ name, text, lines, onComments, lead, indent, named, light }: { /** cream words, for a caption sitting on a picture */ light?: boolean; /** start with who wrote it, in bold, the way a caption under a photo reads */ named?: boolean; name: string; text: string; lines: number; onComments: () => void; lead?: import("react").ReactNode; indent?: number }) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const [full, setFull] = useState(0);
  const [cut, setCut] = useState(0);
  const long = full > cut + 2;
  return (
    <View style={{ flexDirection: "row", gap: 8, paddingLeft: indent ?? 0 }}>
    {lead ? <View style={{ paddingTop: 1 }}>{lead}</View> : null}
    <View style={{ flex: 1, minWidth: 0 }}>
      <View onLayout={(e) => setCut(e.nativeEvent.layout.height)}>
        <T size={14.5} weight="regular" lines={open ? undefined : lines} asis onPress={onComments} color={light ? cream : undefined} style={{ lineHeight: 20 }}>{named ? <T size={14.5} weight="black" asis color={light ? cream : undefined}>{name}{"  "}</T> : null}{text}</T>
      </View>
      <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 0, opacity: 0 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View onLayout={(e) => setFull(e.nativeEvent.layout.height)}><T size={14.5} weight="regular" asis style={{ lineHeight: 20 }}>{named ? <T size={14.5} weight="black" asis>{name}{"  "}</T> : null}{text}</T></View>
      </View>
      {long && !open ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Open the whole post and comments" onPress={onComments} hitSlop={6} style={{ position: "absolute", right: 0, bottom: 0, flexDirection: "row" }}>
          {light ? null : <LinearGradient colors={[c.card + "00", c.card]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ width: 28 }} />}
          <View style={{ backgroundColor: light ? "transparent" : c.card, paddingLeft: 4, paddingRight: light ? 0 : 10 }}><T size={14} weight="semi" color={light ? "rgba(255,248,236,0.75)" : c.muted2}>more</T></View>
        </Pressable>
      ) : null}
    </View>
    </View>
  );
}
/** The pictures of the friends named on a card's "saved" line, from the friends list already in memory. */
function useSavedPaths(ids?: string[]) {
  const friends = useFriends();
  if (!ids?.length) return undefined;
  const by = new Map(((friends.data ?? []) as any[]).map((f) => [f.id, f.avatar_path as string | null]));
  return ids.map((id) => by.get(id) ?? null);
}
/** One line of the conversation under a card, and a way in to the rest. */
function TalkLine({ talk, onOpen, light, bare }: { talk?: api.Talk; onOpen: () => void; light?: boolean; /** the card's own comments button already shows the count */ bare?: boolean }) {
  const c = useColors();
  if (!talk?.top) return null;
  return (
    // the first thing someone said, set off by a hairline instead of a box, with the way in to the rest beside it
    <Pressable accessibilityRole="button" accessibilityLabel={talk.count > 1 ? `View ${talk.count} comments` : "Open the comments"} onPress={onOpen}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 6, paddingTop: 10, marginTop: 2, borderTopWidth: 1, borderTopColor: light ? "rgba(255,248,236,0.2)" : c.div, opacity: pressed ? 0.8 : 1 })}>
      <T size={13.5} weight="regular" asis lines={1} color={light ? cream : undefined} style={{ flex: 1, minWidth: 0 }}><T size={13.5} weight="bold" asis color={light ? cream : undefined}>{talk.top.name.split(" ")[0]}</T>  {talk.top.body}</T>
      {/* a speech bubble, not an arrow: arrows on a card mean "this goes somewhere else" (an interest's board) */}
      {bare ? null : <Icon name="chat" size={13} color={light ? "rgba(255,248,236,0.75)" : c.muted2} />}
      {bare ? null : <T size={12.5} weight="bold" color={light ? "rgba(255,248,236,0.75)" : c.muted2}>{talk.count}</T>}
    </Pressable>
  );
}

const cream = fx.creamWarm;
/** behind a picture while it loads (or if it never does): warm beige, not grey-blue */
const PHOTO_BG = "#D8C2A8";
const GLASS = { height: 36, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,253,246,0.18)", borderWidth: 1, borderColor: "rgba(255,253,246,0.34)", ...(Platform.OS === "web" ? ({ backdropFilter: "blur(14px)", WebkitBackdropFilter: "blur(14px)" } as object) : {}) } as const;
/** a button on a white post card, matching the event card's frosted ones */
const POST_BTN = { height: 36, borderRadius: rad.sm, borderWidth: 1, alignItems: "center", justifyContent: "center" } as const;
/** on the web a sideways scroll only snaps with css scroll-snap (snapToInterval is for phones) */
const SNAP_ROW = Platform.OS === "web" ? { scrollSnapType: "x mandatory", scrollPaddingLeft: 12 } : {};
const SNAP_ITEM = Platform.OS === "web" ? { scrollSnapAlign: "start" } : {};
const dayPill = (iso: string) => new Date(iso).toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric" }).toLowerCase();

/** One post, several dates (a season of ski trips): the flyer first, then a slide per date you can sign up for,
 *  and the dates listed underneath. */
export function SeriesCard({ item, onSave, onMenu, onShare }: { item: Extract<FeedItem, { type: "event" }>; onSave: (e: EventRow, next: "saved" | null) => void; onMenu?: () => void; onShare?: () => void }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const e = item.event;
  const dates = api.sortedDates(e);
  const mine = useMyDateRsvps();
  const [who, setWho] = useState(false);
  const [at, setAt] = useState(0);
  const [w, setW] = useState(0);
  const strip = useRef<ScrollView>(null);
  const tabsRef = useRef<ScrollView>(null);
  const tabX = useRef<number[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const hostName = e.org?.name ?? e.host?.full_name ?? "rally";
  const goHost = () => (e.org ? peekOrg(e.org as any) : e.host && router.push(`/u/${e.host.id}`));
  const open = () => router.push(`/event/${e.id}`);
  const flyer = publicUrl("media", e.cover_path);
  // first a list of every date (quick to scan), then a slide per date, then the organiser's flyer if they added one
  const slides = [{ kind: "list" as const }, ...dates.map((d, i) => ({ kind: "date" as const, d, i })), ...(flyer ? [{ kind: "flyer" as const }] : [])];
  const upcoming = dates.filter((d) => new Date(d.starts_at).getTime() > Date.now());
  const next = upcoming[0] ?? null;
  const heroPath = (next?.cover_path ?? upcoming.find((d) => d.cover_path)?.cover_path ?? dates.find((d) => d.cover_path)?.cover_path) || null;
  const goingCount = dates.filter((d) => mine.data?.[d.id]).length;
  const go = (k: number) => { strip.current?.scrollTo({ x: k * (slideW + 8), animated: true }); setAt(k); tabsRef.current?.scrollTo({ x: Math.max(0, (tabX.current[k] ?? 0) - 40), animated: true }); };
  const slideW = Math.max(0, w - 46);
  const counts = useDateCounts(e.id);
  const savedPaths = useSavedPaths(item.savedIds);
  const proof = proofLine(item.saved, item.total, "saved");
  const sign = async (d: api.EventDate) => {
    const on = !!mine.data?.[d.id];
    // flips the moment you tap; the server answers behind it (going or waitlist) and a failure puts it back
    const prev = qc.getQueryData(["myDateRsvps"]);
    qc.setQueryData(["myDateRsvps"], (m: any) => { const n = { ...(m ?? {}) }; if (on) delete n[d.id]; else n[d.id] = "going"; return n; });
    tap();
    try {
      const st = await api.dateRsvp(d.id, !on);
      qc.setQueryData(["myDateRsvps"], (m: any) => { const n = { ...(m ?? {}) }; if (st && st !== "out") n[d.id] = st; else delete n[d.id]; return n; });
      qc.invalidateQueries({ queryKey: ["myDateRsvps"] }); qc.invalidateQueries({ queryKey: ["dateCounts", e.id] }); qc.invalidateQueries({ queryKey: ["myWeek"] });
      toast(st === "going" ? `you're going to ${d.title}` : st === "waitlist" ? `that one's full · you're on the waitlist` : `you're out of ${d.title}`);
    } catch (er) { qc.setQueryData(["myDateRsvps"], prev); toast(friendlyError(er)); }
  };
  return (
    <>
    <Pressable onPress={open} onLongPress={onMenu} delayLongPress={380} onLayout={(ev) => setW(ev.nativeEvent.layout.width)} style={{ borderRadius: rad.md, overflow: "hidden", paddingTop: 12, paddingBottom: 14, gap: 10, ...cardFill(c), borderWidth: 0 }}>
      {/* a cream card like the other cards; the flyer carousel and the dated rows carry the colour */}
      <Row gap={7} style={{ paddingHorizontal: 12 }}>
        <Pressable onLongPress={onMenu} delayLongPress={380} onPress={goHost}><Avatar name={hostName} path={e.org?.logo_path ?? e.host?.avatar_path} size={34} square={!!e.org} bg={(e.org as any)?.color} /></Pressable>
        <NameRow>
          <T size={14} weight="black" asis lines={1} onPress={goHost} style={{ flexShrink: 1 }}>{hostName}</T>
          {e.org?.kind === "official" ? <View style={mid}><VerifiedBadge official /></View> : null}
          <Posted at={item.at < e.created_at ? item.at : e.created_at} />
        </NameRow>
        <View style={{ flex: 1 }} />
        <Pressable onLongPress={onMenu} delayLongPress={380} accessibilityLabel="More" hitSlop={10} onPress={onMenu}><Icon name="more" size={18} color={c.muted2} stroke={3} /></Pressable>
      </Row>
      {/* the dates are the tabs over the carousel: the one you're on is dark, tap one to jump there, swiping moves it
          along. they replace the dots and the row of chips that used to sit at the bottom (Dec 11) */}
      <ScrollView ref={tabsRef} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingHorizontal: 12 }}>
        {slides.map((sl, k) => {
          const on = at === k, going = sl.kind === "date" ? mine.data?.[sl.d.id] : null;
          const label = sl.kind === "list" ? "overview" : sl.kind === "flyer" ? "flyer" : new Date(sl.d.starts_at).toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase();
          return (
            <Pressable key={sl.kind === "date" ? sl.d.id : sl.kind} onLongPress={onMenu} delayLongPress={380} accessibilityRole="tab" accessibilityLabel={sl.kind === "list" ? "Overview" : sl.kind === "flyer" ? "The flyer" : `${sl.d.title}, ${dayPill(sl.d.starts_at)}`} accessibilityState={{ selected: on }}
              onLayout={(ev) => { tabX.current[k] = ev.nativeEvent.layout.x; }}
              onPress={() => go(k)}
              style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 5, height: 32, paddingHorizontal: 11, borderRadius: rad.sm, ...(on ? polishedInk(c) : polished(c)), ...(pressed && !on ? { backgroundColor: c.press } : null) })}>
              {sl.kind === "list" ? <Icon name="star" size={12} color={on ? c.bg : c.ink} stroke={2.6} /> : going ? <Icon name="check" size={11} color={on ? c.bg : c.roseInk} stroke={3} /> : null}
              <T size={12.5} weight="bold" color={on ? c.bg : c.ink}>{label}</T>
            </Pressable>
          );
        })}
      </ScrollView>
      {w ? (
        <ScrollView ref={strip} horizontal showsHorizontalScrollIndicator={false} snapToInterval={slideW + 8} decelerationRate="fast" scrollEventThrottle={32} style={SNAP_ROW as object}
          onScroll={(ev) => { const k = Math.max(0, Math.min(slides.length - 1, Math.round(ev.nativeEvent.contentOffset.x / (slideW + 8)))); if (k !== at) { setAt(k); tabsRef.current?.scrollTo({ x: Math.max(0, (tabX.current[k] ?? 0) - 40), animated: true }); } }}
          contentContainerStyle={{ paddingHorizontal: 12, gap: 8 }}>
          {slides.map((sl, k) => sl.kind === "list" ? (
            // the opening slide is a picture, like every other event: the next trip's photo, the series' name over it, and
            // every date as a little calendar block along the bottom (tap one to jump to it). photo first so it stops
            // the scroll; the dates right on it so you can still scan them at a glance (Dec 11)
            <View key="list" style={{ ...(SNAP_ITEM as object), width: slideW, height: slideW * 1.2, borderRadius: rad.md, overflow: "hidden", ...clip, backgroundColor: PHOTO_BG }}>
              {heroPath ? <Image source={{ uri: publicUrl("media", heroPath)! }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" transition={200} />
                : <LinearGradient colors={washFor(e.id)} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 1 }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />}
              <LinearGradient colors={["rgba(30,20,15,0.25)", "rgba(30,20,15,0)", "rgba(30,20,15,0.15)", "rgba(30,20,15,0.85)"]} locations={[0, 0.25, 0.5, 1]} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
              <View style={{ flex: 1, padding: 12, justifyContent: "space-between" }}>
                <Row gap={6}><GlassTag label={`${dates.length} dates`} />{goingCount ? <GlassTag label={`you're going to ${goingCount}`} /> : null}</Row>
                <View style={{ gap: 8 }}>
                  <View style={{ gap: 2 }}>
                    <T size={24} weight="display" color={cream} asis lines={2}>{e.title}</T>
                    {next ? <T size={13.5} weight="semi" color={cream} asis lines={1}>next up · {next.title} · {new Date(next.starts_at).toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric" }).toLowerCase()}</T> : null}
                  </View>
                  <DateList dates={dates} mine={mine.data as any} onPick={(i) => go(1 + i)} onCal={() => router.push(`/calendar?event=${e.id}` as never)} />
                </View>
              </View>
            </View>
          ) : sl.kind === "flyer" ? (
            <Pressable onLongPress={onMenu} delayLongPress={380} key="flyer" onPress={open} style={{ ...(SNAP_ITEM as object), width: slideW, height: slideW * 1.2, borderRadius: rad.md, overflow: "hidden", ...clip, backgroundColor: PHOTO_BG }}>
              {/* a flyer is usually words: the whole thing shows, over a soft blur of itself, instead of cropping it */}
              <Image source={{ uri: flyer! }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, opacity: 0.55 }} contentFit="cover" blurRadius={28} />
              <Image source={{ uri: flyer! }} style={{ flex: 1 }} contentFit="contain" transition={200} />
            </Pressable>
          ) : (
            <Pressable onLongPress={onMenu} delayLongPress={380} key={sl.d.id} onPress={() => router.push(`/event/${e.id}?date=${sl.d.id}` as never)} style={{ ...(SNAP_ITEM as object), width: slideW, height: slideW * 1.2, borderRadius: rad.md, overflow: "hidden", ...clip, backgroundColor: PHOTO_BG }}>
              {sl.d.cover_path && api.dateShown(sl.d) ? <Image source={{ uri: publicUrl("media", sl.d.cover_path)! }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" transition={200} />
                : <LinearGradient colors={washFor(sl.d.id)} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 1 }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />}
              <LinearGradient colors={["rgba(30,20,15,0.3)", "rgba(30,20,15,0)", "rgba(30,20,15,0)", "rgba(30,20,15,0.78)"]} locations={[0, 0.2, 0.5, 1]} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
              {!api.dateShown(sl.d) ? <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(60,48,42,0.55)" }} /> : null}
              <View style={{ flex: 1, padding: 12, justifyContent: "space-between" }}>
                {spotsLine(sl.d, counts.data?.[sl.d.id]) && api.dateShown(sl.d) ? <View style={{ alignSelf: "flex-start" }}><GlassTag label={spotsLine(sl.d, counts.data?.[sl.d.id])!} /></View> : <View />}
                <View style={{ gap: 6 }}>
                  <Tag tone="matters" style={{ alignSelf: "flex-start" }}>{dayPill(sl.d.starts_at)}</Tag>
                  <T size={20} weight="display" color={cream} asis lines={2}>{api.dateShown(sl.d) ? sl.d.title : "details soon"}</T>
                  {api.dateShown(sl.d) && sl.d.note ? <T size={14} weight="semi" color={cream} asis lines={1}>{sl.d.note}</T> : null}
                  <Row gap={8} style={{ marginTop: 4, justifyContent: "space-between" }}>
                    {(() => { const st = api.dateSignup(sl.d); return st.state === "open" || mine.data?.[sl.d.id] ? (
                    <Pressable onLongPress={onMenu} delayLongPress={380} accessibilityRole="button" disabled={busy === sl.d.id} onPress={() => sign(sl.d)} style={({ pressed }) => [GLASS, { flexDirection: "row", gap: 6, paddingHorizontal: 14, opacity: pressed || busy === sl.d.id ? 0.7 : 1 }, mine.data?.[sl.d.id] ? { backgroundColor: "rgba(245,184,189,0.55)" } : null]}>
                        <Icon name={mine.data?.[sl.d.id] ? "check" : "plus"} size={14} color={cream} stroke={2.6} />
                        <T size={13} weight="bold" color={cream}>{mine.data?.[sl.d.id] === "waitlist" ? "on the waitlist" : mine.data?.[sl.d.id] ? "going" : "i'm going"}</T>
                      </Pressable>
                    ) : (
                      <View style={[GLASS, { flexDirection: "row", gap: 6, paddingHorizontal: 14, opacity: 0.85 }]}>
                        <Icon name="clock" size={13} color={cream} /><T size={13} weight="bold" color={cream}>{st.state === "soon" ? opensLabel(st.at) : st.state === "hidden" ? "announced soon" : "sign-ups closed"}</T>
                      </View>
                    ); })()}
                    <Pressable onLongPress={onMenu} delayLongPress={380} accessibilityLabel="Send to friends" onPress={() => (onShare ? onShare() : open())} style={[GLASS, { width: 36 }]}><Icon name="send" size={16} color={cream} /></Pressable>
                  </Row>
                </View>
              </View>
            </Pressable>
          ))}
        </ScrollView>
      ) : <View style={{ height: 300 }} />}
      <Row gap={8} style={{ paddingHorizontal: 12 }}>
        <Pressable onLongPress={onMenu} delayLongPress={380} accessibilityRole="button" onPress={() => onSave(e, item.mine ? null : "saved")} style={({ pressed }) => [POST_BTN, { paddingHorizontal: 14, flexDirection: "row", gap: 7, ...(item.mine ? polishedInk(c) : polished(c)), ...(pressed && !item.mine ? { backgroundColor: c.press } : null) }]}>
          <Icon name={item.mine ? "check" : "save"} size={14} color={item.mine ? c.bg : c.ink} /><T size={13} weight="black" color={item.mine ? c.bg : c.ink}>{item.mine ? "saved" : "save"}{item.total ? ` · ${item.total}` : ""}</T>
        </Pressable>
        <View style={{ flex: 1 }} />
        <Pressable onLongPress={onMenu} delayLongPress={380} accessibilityLabel="Comments" onPress={() => openComments({ type: "event", id: e.id, title: e.title, by: hostName, body: e.description })} style={[POST_BTN, { width: 44, ...polished(c) }]}><Icon name="chat" size={17} color={c.ink} /></Pressable>
        <Pressable onLongPress={onMenu} delayLongPress={380} accessibilityLabel="Send to friends" onPress={() => (onShare ? onShare() : open())} style={[POST_BTN, { width: 38, ...polished(c) }]}><Icon name="send" size={16} color={c.ink} /></Pressable>
      </Row>
      <View style={{ paddingHorizontal: 12, gap: 6 }}>
        <SpottedBy event={e} />
        {proof ? <Pressable onLongPress={onMenu} delayLongPress={380} accessibilityLabel="See who saved this" hitSlop={6} onTouchStart={(e) => e.stopPropagation()} onPressIn={(e) => e.stopPropagation?.()} onPress={() => setWho(true)} style={({ pressed }) => ({ alignSelf: "flex-start", marginHorizontal: -6, paddingHorizontal: 6, paddingVertical: 3, borderRadius: rad.sm, ...pol(c, pressed ? c.soft : "transparent"), transform: [{ scale: pressed ? 0.96 : 1 }] })}><Row gap={4}>{item.saved.length ? <Faces names={item.saved} paths={savedPaths} size={20} /> : null}<T size={13} weight="bold" color={c.muted2} asis>{proof}</T></Row></Pressable> : null}
        {e.description ? <Caption name={hostName} text={e.description} lines={2} named onComments={() => openComments({ type: "event", id: e.id, title: e.title, by: hostName, body: e.description })} /> : null}
        <TalkLine talk={item.talk} onOpen={() => openComments({ type: "event", id: e.id, title: e.title, by: hostName, body: e.description })} />
      </View>
    </Pressable>
    <WhoSheet open={who} onClose={() => setWho(false)} event={e} savedIds={item.savedIds ?? []} total={item.total} />
    </>
  );
}

/** How many are going / waiting for each date of a series, kept fresh for a minute. */
export const useDateCounts = (eventId: string, on = true) => useQuery({ queryKey: ["dateCounts", eventId], queryFn: () => api.dateCounts(eventId), enabled: on, staleTime: 60_000 });
/** The line under a date: seats when they're getting scarce, otherwise how many are going. Showing "38 spots left" when
 *  hardly anyone has signed up would put people off, so the count of seats only shows once 10 or fewer are left. */
export function spotsLine(d: api.EventDate, n?: { going: number; waitlist: number }) {
  const going = n?.going ?? 0, wait = n?.waitlist ?? 0;
  if (d.capacity) {
    const left = d.capacity - going;
    if (left <= 0) return wait ? `full · ${wait} on the waitlist` : "full · join the waitlist";
    if (left <= 10) return `${left} ${left === 1 ? "spot" : "spots"} left`;
  }
  return going ? `${going} going` : null;
}
const opensLabel = (at: string) => `sign-ups open ${new Date(at).toLocaleDateString("en", { weekday: "short" }).toLowerCase()} ${new Date(at).toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" }).toLowerCase().replace(":00", "")}`;

/** A little month calendar on a photo, for a series: its dates are marked (pink with a check if you're going), tap
 *  one to jump to its slide; the arrows step between the months that have dates. (Dec 11) */
/** Every date of a series as a short list on the opening photo (Dec 11, replacing the calendar): a frosted row each
 *  with the day in a small block, the trip's name and a check if you're going. Four at most, then "+N more". */
function DateList({ dates, mine, onPick, onCal }: { dates: api.EventDate[]; mine?: Record<string, string>; onPick: (i: number) => void; onCal?: () => void }) {
  const upcoming = dates.map((d, i) => ({ d, i })).filter(({ d }) => new Date(d.starts_at).getTime() > Date.now() - 3 * 3600e3);
  const rows = upcoming.slice(0, 4), extra = upcoming.length - rows.length;
  const MON = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  return (
    <View style={{ gap: 5 }}>
      {rows.map(({ d, i }) => {
        const t = new Date(d.starts_at), on = !!mine?.[d.id];
        return (
          <Pressable key={d.id} accessibilityRole="button" accessibilityLabel={`${d.title}, ${t.toDateString()}`} onPress={() => onPick(i)}
            style={({ pressed }) => [GLASS, { height: 40, borderRadius: rad.md, flexDirection: "row", alignItems: "center", gap: 9, paddingLeft: 5, paddingRight: 11, opacity: pressed ? 0.8 : 1 }]}>
            <View style={{ width: 30, height: 30, borderRadius: rad.sm, backgroundColor: "rgba(255,253,246,0.92)", alignItems: "center", justifyContent: "center" }}>
              <T size={8.5} weight="black" color={fx.oxblood} style={{ lineHeight: 10 }}>{MON[t.getMonth()]}</T>
              <T size={13} weight="black" color={fx.ink} style={{ lineHeight: 14 }}>{t.getDate()}</T>
            </View>
            <T size={14} weight="bold" color={cream} asis lines={1} style={{ flex: 1 }}>{api.dateShown(d) ? d.title : "details soon"}</T>
            {on ? <Icon name="check" size={14} color={cream} stroke={2.8} /> : <T size={12} weight="semi" color={cream} style={{ opacity: 0.85 }}>{t.toLocaleDateString("en", { weekday: "short" }).toLowerCase()}</T>}
          </Pressable>
        );
      })}
      <Row gap={10} style={{ paddingLeft: 4 }}>
        {extra > 0 ? <T size={12.5} weight="bold" color={cream} style={{ opacity: 0.9 }}>+{extra} more</T> : null}
        {/* all of them on a big calendar, the whole screen */}
        {onCal ? <Pressable accessibilityRole="button" hitSlop={8} onPress={onCal} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 5, opacity: pressed ? 0.7 : 1 })}><Icon name="cal" size={12} color={cream} /><T size={12.5} weight="bold" color={cream}>see them on a calendar</T></Pressable> : null}
      </Row>
    </View>
  );
}

function MiniCal({ dates, mine, onPick }: { dates: api.EventDate[]; mine?: Record<string, string>; onPick: (i: number) => void }) {
  const c = useColors();
  const key = (d: Date) => d.getFullYear() * 12 + d.getMonth();
  const months = [...new Set(dates.map((d) => key(new Date(d.starts_at))))].sort((a, b) => a - b);
  const nextIdx = Math.max(0, months.indexOf(key(new Date((dates.find((d) => new Date(d.starts_at).getTime() > Date.now()) ?? dates[0]).starts_at))));
  const [m, setM] = useState(nextIdx);
  const mk = months[Math.min(m, months.length - 1)], y = Math.floor(mk / 12), mo = mk % 12;
  const first = new Date(y, mo, 1).getDay(), days = new Date(y, mo + 1, 0).getDate();
  const byDay = new Map<number, { d: api.EventDate; i: number }>();
  dates.forEach((d, i) => { const t = new Date(d.starts_at); if (key(t) === mk) byDay.set(t.getDate(), { d, i }); });
  const today = new Date(), isThisMonth = key(today) === mk;
  const cells: (number | null)[] = [...Array(first).fill(null), ...Array.from({ length: days }, (_, k) => k + 1)];
  while (cells.length % 7) cells.push(null);
  const arrow = (dir: -1 | 1) => {
    const off = dir < 0 ? m <= 0 : m >= months.length - 1;
    return (
      <Pressable accessibilityLabel={dir < 0 ? "Earlier month" : "Later month"} hitSlop={8} disabled={off} onPress={() => setM(m + dir)} style={{ width: 24, height: 24, alignItems: "center", justifyContent: "center", opacity: off ? 0.3 : 1 }}>
        <View style={{ transform: [{ rotate: dir < 0 ? "180deg" : "0deg" }] }}><Icon name="chevron" size={12} color={cream} stroke={2.8} /></View>
      </Pressable>
    );
  };
  // dates spread over several months: one line per month instead of flipping a month at a time (a trip a month
  // would leave every page nearly empty). each line runs the 1st to the 31st, with that month's dates on it (Dec 11)
  if (months.length > 1) {
    const shownMonths = months.slice(0, 5);
    return (
      <View style={[GLASS as object, { height: "auto", alignItems: "stretch", justifyContent: "flex-start", paddingVertical: 8, paddingHorizontal: 10, gap: 4 }]}>
        {shownMonths.map((mk2) => {
          const y2 = Math.floor(mk2 / 12), mo2 = mk2 % 12, days2 = new Date(y2, mo2 + 1, 0).getDate();
          const here = dates.map((d, i) => ({ d, i, t: new Date(d.starts_at) })).filter((x) => key(x.t) === mk2);
          return (
            <View key={mk2} style={{ flexDirection: "row", alignItems: "center", gap: 8, height: 26 }}>
              <T size={11} weight="black" color={cream} style={{ width: 28, letterSpacing: 0.4 }}>{new Date(y2, mo2, 1).toLocaleDateString("en", { month: "short" }).toLowerCase()}</T>
              <View style={{ flex: 1, height: 26, justifyContent: "center" }}>
                <View style={{ height: 2, borderRadius: 1, backgroundColor: "rgba(255,253,246,0.35)" }} />
                {here.map(({ d, i, t }) => {
                  const going = mine?.[d.id], past = t.getTime() < Date.now() - 3 * 3600e3;
                  return (
                    <Pressable key={d.id} accessibilityRole="button" accessibilityLabel={`${d.title}, ${dayPill(d.starts_at)}`} onPress={() => onPick(i)}
                      style={{ position: "absolute", left: `${((t.getDate() - 1) / (days2 - 1)) * 100}%`, marginLeft: -12, width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", opacity: past ? 0.45 : 1, backgroundColor: going ? c.pink : "rgba(255,253,246,0.95)" }}>
                      <T size={10.5} weight="black" color={going ? c.pinkInk : fx.ink}>{t.getDate()}</T>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          );
        })}
        {months.length > 5 ? <T size={11} weight="bold" color={cream} style={{ textAlign: "center" }}>+{months.length - 5} more months</T> : null}
      </View>
    );
  }
  return (
    <View style={[GLASS as object, { height: "auto", alignItems: "stretch", justifyContent: "flex-start", padding: 8, gap: 3 }]}>
      <Row gap={4} style={{ justifyContent: "space-between" }}>
        {arrow(-1)}
        <T size={12.5} weight="black" color={cream}>{new Date(y, mo, 1).toLocaleDateString("en", { month: "long" }).toLowerCase()}{y !== today.getFullYear() ? ` ${y}` : ""} · {byDay.size} {byDay.size === 1 ? "date" : "dates"}</T>
        {arrow(1)}
      </Row>
      <Row>{["s", "m", "t", "w", "t", "f", "s"].map((l, k) => <View key={k} style={{ flex: 1, alignItems: "center" }}><T size={9.5} weight="black" color={cream} style={{ opacity: 0.7 }}>{l}</T></View>)}</Row>
      {Array.from({ length: cells.length / 7 }, (_, r) => (
        <Row key={r}>
          {cells.slice(r * 7, r * 7 + 7).map((n, k) => {
            const hit = n ? byDay.get(n) : undefined, going = hit && mine?.[hit.d.id], past = hit && new Date(hit.d.starts_at).getTime() < Date.now() - 3 * 3600e3;
            const isToday = isThisMonth && n === today.getDate();
            return (
              <View key={k} style={{ flex: 1, alignItems: "center" }}>
                {n ? (
                  <Pressable disabled={!hit} accessibilityRole={hit ? "button" : undefined} accessibilityLabel={hit ? `${hit.d.title}, ${dayPill(hit.d.starts_at)}` : undefined} onPress={() => hit && onPick(hit.i)}
                    style={{ width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center", opacity: past ? 0.45 : 1,
                      backgroundColor: going ? c.pink : hit ? "rgba(255,253,246,0.92)" : "transparent", borderWidth: isToday && !hit ? 1 : 0, borderColor: cream }}>
                    <T size={10.5} weight={hit ? "black" : "semi"} color={going ? c.pinkInk : hit ? fx.ink : cream}>{n}</T>
                  </Pressable>
                ) : <View style={{ width: 22, height: 22 }} />}
              </View>
            );
          })}
        </Row>
      ))}
    </View>
  );
}

/** One date of a series as its own post, a few days before it (the series post still runs too). Same look as a date
 *  slide in the series card: the photo, the day, the name, seats, and "i'm going" right on it. (Dec 11) */
export function DateCard({ event: e, date: d }: { event: EventRow; date: api.EventDate }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const mine = useMyDateRsvps();
  const counts = useDateCounts(e.id);
  const [busy, setBusy] = useState(false);
  const dates = api.sortedDates(e), idx = dates.findIndex((x) => x.id === d.id);
  const hostName = e.org?.name ?? e.host?.full_name ?? "rally";
  const goHost = () => (e.org ? peekOrg(e.org as any) : e.host && router.push(`/u/${e.host.id}`));
  const open = () => router.push(`/event/${e.id}?date=${d.id}` as never);
  const st = api.dateSignup(d), me = mine.data?.[d.id], line = spotsLine(d, counts.data?.[d.id]);
  const sign = async () => {
    const prev = qc.getQueryData(["myDateRsvps"]);
    qc.setQueryData(["myDateRsvps"], (m: any) => { const n = { ...(m ?? {}) }; if (me) delete n[d.id]; else n[d.id] = "going"; return n; });
    tap();
    try {
      const r = await api.dateRsvp(d.id, !me);
      qc.setQueryData(["myDateRsvps"], (m: any) => { const n = { ...(m ?? {}) }; if (r && r !== "out") n[d.id] = r; else delete n[d.id]; return n; });
      qc.invalidateQueries({ queryKey: ["myDateRsvps"] }); qc.invalidateQueries({ queryKey: ["dateCounts", e.id] }); qc.invalidateQueries({ queryKey: ["myWeek"] });
      toast(r === "going" ? `you're going to ${d.title}` : r === "waitlist" ? "that one's full · you're on the waitlist" : `you're out of ${d.title}`);
    } catch (er) { qc.setQueryData(["myDateRsvps"], prev); toast(friendlyError(er)); }
  };
  return (
    <Pressable onPress={open} style={{ borderRadius: rad.md, overflow: "hidden", ...cardFill(c), borderWidth: 0 }}>
      <View style={{ width: "100%", aspectRatio: 5 / 6, backgroundColor: PHOTO_BG }}>
        {d.cover_path ? <Image source={{ uri: publicUrl("media", d.cover_path)! }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" transition={200} />
          : <LinearGradient colors={washFor(d.id)} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 1 }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />}
        <LinearGradient colors={["rgba(30,20,15,0.45)", "rgba(30,20,15,0)", "rgba(30,20,15,0.1)", "rgba(30,20,15,0.85)"]} locations={[0, 0.25, 0.5, 1]} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
        <View style={{ flex: 1, padding: 14, justifyContent: "space-between" }}>
          <Row gap={8}>
            <Pressable onPress={goHost}><Avatar name={hostName} path={e.org?.logo_path ?? e.host?.avatar_path} size={30} square={!!e.org} bg={(e.org as any)?.color} /></Pressable>
            <View style={{ flex: 1, minWidth: 0 }}>
              <T size={13.5} weight="black" color={cream} asis lines={1} onPress={goHost}>{hostName}</T>
              <T size={11.5} weight="semi" color={cream} asis lines={1} style={{ opacity: 0.85 }}>{idx + 1} of {dates.length} · {e.title}</T>
            </View>
          </Row>
          <View style={{ gap: 6 }}>
            <Row gap={6}>
              <Tag tone="matters">{dayPill(d.starts_at)}</Tag>
              {line ? <GlassTag label={line} /> : null}
            </Row>
            <T size={24} weight="display" color={cream} asis lines={2}>{d.title}</T>
            {d.note ? <T size={14} weight="semi" color={cream} asis lines={1}>{d.note}</T> : null}
            <Row gap={8} style={{ marginTop: 4, justifyContent: "space-between" }}>
              {st.state === "open" || me ? (
                <Pressable accessibilityRole="button" disabled={busy} onPress={sign} style={({ pressed }) => [GLASS, { flexDirection: "row", gap: 6, paddingHorizontal: 14, opacity: pressed || busy ? 0.7 : 1 }, me ? { backgroundColor: "rgba(245,184,189,0.55)" } : null]}>
                  <Icon name={me ? "check" : "plus"} size={14} color={cream} stroke={2.6} />
                  <T size={13} weight="bold" color={cream}>{me === "waitlist" ? "on the waitlist" : me ? "going" : "i'm going"}</T>
                </Pressable>
              ) : (
                <View style={[GLASS, { flexDirection: "row", gap: 6, paddingHorizontal: 14, opacity: 0.85 }]}>
                  <Icon name="clock" size={13} color={cream} /><T size={13} weight="bold" color={cream}>{st.state === "soon" ? opensLabel(st.at) : "sign-ups closed"}</T>
                </View>
              )}
              <Pressable accessibilityLabel="Comments" onPress={() => openComments({ type: "event", id: e.id, title: e.title, by: hostName, body: e.description })} style={[GLASS, { width: 44, marginLeft: "auto" }]}><Icon name="chat" size={17} color={cream} /></Pressable>
            </Row>
          </View>
        </View>
      </View>
    </Pressable>
  );
}

/** A tag on a picture: frosted and see-through, cream text. */
export function GlassTag({ label }: { label: string }) {
  return <Tag tone="light">{label}</Tag>;
}

/** The wash behind an event with no photo: one of five in rally's colours, always the same one for the same event. */
// the soft washes behind a post with no picture: only the app's own colours (pink, the faded blue, butter, tan)
const WASHES: [string, string, string][] = [
  ["#9FBAC4", "#B9CFD7", "#E3E9EF"],   // faded blue
  ["#DDA0A9", "#F2BCC3", "#F3E3EA"],   // pink
  ["#E0B87E", "#EFCF9F", "#F6E7CC"],   // butter
  ["#C9A684", "#DCC0A4", "#EBD7C3"],   // tan
];
export function washFor(id: string): [string, string, string] {
  let h = 0; for (let k = 0; k < id.length; k++) h = (h * 31 + id.charCodeAt(k)) >>> 0;
  return WASHES[h % WASHES.length];
}

export function EventCard(props: { /** people going together to it, if any */ pod?: { groups: number; people: number }; /** a shorter photo, for events that matter less to you in a long feed */ compact?: boolean; item: Extract<FeedItem, { type: "event" }>; onSave: (e: EventRow, next: "saved" | null) => void; onMenu?: () => void; onShare?: () => void }) {
  // an event with several dates gets the series layout
  return (props.item.event.dates?.length ?? 0) > 1 ? <SeriesCard {...props} /> : <OneEventCard {...props} />;
}
function OneEventCard({ item, onSave, onMenu, onShare, pod, compact }: { pod?: { groups: number; people: number }; compact?: boolean; item: Extract<FeedItem, { type: "event" }>; onSave: (e: EventRow, next: "saved" | null) => void; onMenu?: () => void; onShare?: () => void }) {
  const c = useColors();
  const trendingEv = useTrending();
  const e = item.event;
  const hotEv = trendingEv.data?.events.find((x) => x.id === e.id);
  const hostName = e.org?.name ?? e.host?.full_name ?? "rally";
  const savedPaths = useSavedPaths(item.savedIds);
  const proof = proofLine(item.saved, item.total, "saved");
  const [who, setWho] = useState(false);
  const foot = !!(proof || e.description || item.talk?.top || (pod && pod.people > 0) || (e as any).spotted_name);
  // a video counts as the picture: the card is drawn the same, with the video moving behind the words
  const uri = publicUrl("media", e.cover_path) ?? ((e as any).video_path ? publicUrl("media", (e as any).video_path) : null);
  const cream = fx.creamWarm;
  const goHost = () => (e.org ? peekOrg(e.org as any) : e.host && router.push(`/u/${e.host.id}`));
  const pop = useRef(new Animated.Value(1)).current;
  const [signOpen, setSignOpen] = useState(false);
  const save = () => {
    if (!item.mine) Animated.sequence([
      Animated.timing(pop, { toValue: 1.08, duration: 110, useNativeDriver: Platform.OS !== "web" }),
      Animated.spring(pop, { toValue: 1, useNativeDriver: Platform.OS !== "web", speed: 22, bounciness: 14 }),
    ]).start();
    onSave(e, item.mine ? null : "saved");
    if (!item.mine) maybeAskNotify();
  };
  // the prototype's event card: a tall poster with the details and glass buttons laid over it, then the caption below
  const glass = { height: 36, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,253,246,0.18)", borderWidth: 1, borderColor: "rgba(255,253,246,0.34)", ...(Platform.OS === "web" ? ({ backdropFilter: "blur(14px)", WebkitBackdropFilter: "blur(14px)" } as object) : {}) } as const;
  return (
    <CardHold.Provider value={onMenu}>
    <>
    <Bounce scale={0.99} onPress={() => router.push(`/event/${e.id}`)} onLongPress={onMenu} style={{ borderRadius: rad.md, overflow: "hidden", ...cardFill(c), borderWidth: 0 }}>
      {/* with a photo it's a tall poster; without one it's a short card on the host's colors, sized to what's on it.
          who saved it, the caption and the first comment sit on the picture too, under the buttons: no white strip */}
      <View style={{ minHeight: uri ? (compact ? 300 : 470) : undefined, backgroundColor: PHOTO_BG }}>
        <EventCover e={e as any} />
        <LinearGradient colors={uri ? ["rgba(30,20,15,0.38)", "rgba(30,20,15,0)", "rgba(30,20,15,0)", "rgba(30,20,15,0.74)"] : ["rgba(84,56,34,0.1)", "rgba(84,56,34,0.14)", "rgba(84,56,34,0.32)", "rgba(84,56,34,0.5)"]} locations={[0, 0.22, 0.5, 1]} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
        <View style={{ flex: uri ? 1 : undefined, padding: 16, justifyContent: "space-between", gap: uri ? 0 : 26 }}>
          <Row gap={7}>
            <Pressable onLongPress={onMenu} delayLongPress={380} onPress={goHost}><Avatar name={hostName} path={e.org?.logo_path ?? e.host?.avatar_path} size={30} square={!!e.org} bg={(e.org as any)?.color} /></Pressable>
            <NameRow>
              <T size={14} weight="black" color={cream} asis lines={1} onPress={goHost} style={{ flexShrink: 1 }}>{hostName}</T>
              {e.org?.kind === "official" ? <View style={mid}><VerifiedBadge official /></View> : null}
              <Posted at={e.created_at} color={cream} />
            </NameRow>
            <View style={{ flex: 1 }} />
            <Pressable onLongPress={onMenu} delayLongPress={380} accessibilityLabel="More" hitSlop={10} onPress={onMenu}><Icon name="more" size={18} color={cream} stroke={3} /></Pressable>
          </Row>
          <View style={{ gap: 9 }}>
            {/* what's good about it, as see-through tags that sit on the picture and don't shout over it */}
            {e.free_note || (e as any).highlights?.length ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {[e.free_note, ...(((e as any).highlights ?? []) as string[])].filter(Boolean).slice(0, 3).map((h) => <GlassTag key={h as string} label={h as string} />)}
              </View>
            ) : null}
            {hotEv ? <TrendTag onPhoto line={`trending · ${big(hotEv.going)} going`} /> : null}
            <T size={21} weight="display" color={cream} asis lines={3} style={{ lineHeight: 26 }}>{e.title}</T>
            <Row gap={16} style={{ flexWrap: "wrap" }}>
              <Row gap={6}><View style={{ marginTop: 1 }}><Icon name="cal" size={14} color={cream} /></View><T size={14} weight="semi" color={cream}>{when(e.starts_at)}</T></Row>
              {e.location_name ? <Row gap={4} style={{ flexShrink: 1 }}><View style={{ marginTop: 0.5, marginLeft: -1 }}><Icon name="pin" size={14} color={cream} /></View><T size={14} weight="semi" color={cream} asis lines={1}>{e.location_name}{(e as any).meet_at ? ` · meet at ${(e as any).meet_at}` : ""}</T></Row> : null}
            </Row>
            <Row gap={6}>
              <Animated.View style={{ transform: [{ scale: pop }] }}>{/* saved fills the bookmark in; going (set from the event's own page) shows a check, and tapping it opens that page, where you can change it */}
              <Pressable onLongPress={onMenu} delayLongPress={380} accessibilityRole="button" onPress={e.signup_required ? () => setSignOpen(true) : item.mine === "going" ? () => router.push(`/event/${e.id}`) : save} style={[glass, { minWidth: 84, paddingHorizontal: 14, flexDirection: "row", gap: 6 }, item.mine ? { backgroundColor: "rgba(245,184,189,0.55)" } : null]}>
                {item.mine === "going" ? <Icon name="check" size={14} color={cream} stroke={2.6} /> : <Icon name={e.signup_required ? "heart" : "save"} size={14} color={cream} solid={!!item.mine} />}
                <T size={13} weight="black" color={cream}>{e.signup_required ? (item.mine === "going" ? "signed up" : "sign up") : item.mine === "going" ? "going" : item.mine ? "saved" : "save"}</T>
              </Pressable></Animated.View>
              {item.mine ? <Appear from={0}><Pressable onLongPress={onMenu} delayLongPress={380} accessibilityRole="button" onPress={() => (onShare ? onShare() : router.push(`/event/${e.id}`))} style={[glass, { minWidth: 84, paddingHorizontal: 14, flexDirection: "row", gap: 6 }]}><Icon name="addfriend" size={14} color={cream} /><T size={13} weight="bold" color={cream}>invite</T></Pressable></Appear> : null}
              <View style={{ flex: 1 }} />
              <Pressable onLongPress={onMenu} delayLongPress={380} accessibilityLabel="Comments" onPress={() => openComments({ type: "event", id: e.id, title: e.title, by: hostName, body: e.description })} style={[glass, { width: 44 }]}><Icon name="chat" size={17} color={cream} /></Pressable>
              <Pressable onLongPress={onMenu} delayLongPress={380} accessibilityLabel="Send to friends" onPress={() => (onShare ? onShare() : router.push(`/event/${e.id}`))} style={[glass, { width: 36 }]}><Icon name="send" size={16} color={cream} /></Pressable>
            </Row>
          </View>
        </View>
      </View>
      {/* under the picture, as before: who saved it, going together, the caption, the first comment */}
      {foot ? <View style={{ paddingHorizontal: 14, paddingTop: 11, paddingBottom: 13, gap: 8, backgroundColor: c.card }}>
        <SpottedBy event={e} />
        {proof ? <Pressable onLongPress={onMenu} delayLongPress={380} accessibilityLabel="See who saved this" hitSlop={6} onTouchStart={(e) => e.stopPropagation()} onPressIn={(e) => e.stopPropagation?.()} onPress={() => setWho(true)} style={({ pressed }) => ({ alignSelf: "flex-start", marginHorizontal: -6, paddingHorizontal: 6, paddingVertical: 3, borderRadius: rad.sm, ...pol(c, pressed ? c.soft : "transparent"), transform: [{ scale: pressed ? 0.96 : 1 }] })}><Row gap={4}>{item.saved.length ? <Faces names={item.saved} paths={savedPaths} size={20} /> : null}<T size={13} weight="bold" asis>{proof}</T></Row></Pressable> : null}
        {pod && pod.people > 0 ? (
          // going together is on the post itself, not only inside it: it's the thing that gets someone to come
          <Pressable onLongPress={onMenu} delayLongPress={380} accessibilityLabel="Go with a group" hitSlop={6} onPress={() => router.push(`/event/${e.id}`)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 7, alignSelf: "flex-start", height: 30, paddingHorizontal: 10, borderRadius: rad.sm, ...(pressed ? { backgroundColor: c.press } : polished(c)) })}>
            <Icon name="people" size={13} color={c.ink} />
            <T size={12.5} weight="bold" asis>{pod.groups > 1 ? `${pod.groups} groups going · join one` : `${pod.people} going together · join them`}</T>
            <T size={12} color={c.muted2}>going alone?</T>
          </Pressable>
        ) : null}
        {e.description ? <Caption name={hostName} text={e.description} lines={2} named onComments={() => openComments({ type: "event", id: e.id, title: e.title, by: hostName, body: e.description })} /> : null}
        <TalkLine talk={item.talk} onOpen={() => openComments({ type: "event", id: e.id, title: e.title, by: hostName, body: e.description })} />
      </View> : null}
    </Bounce>
    {e.signup_required ? <SignUpSheet event={e} open={signOpen} onClose={() => setSignOpen(false)} /> : null}
    <WhoSheet open={who} onClose={() => setWho(false)} event={e} savedIds={item.savedIds ?? []} total={item.total} />
    </>
    </CardHold.Provider>
  );
}

/** Whether a task gets the big card, and what its tag says. Big = open, someone else's, somewhere you could walk to
 *  (about 10 minutes or less, when we know where you are; we never ask just for this), and soon (asap, or due within
 *  2 hours). The feed also keeps it to one big task per screenful. */
export function taskBigness(task: Task, meId: string | null | undefined, here: { lat: number; lng: number } | null) {
  const where = placed(task as { lat?: number | null; lng?: number | null }, task.location_name, task.from_name);
  const spot = where.lat && where.lng ? { lat: where.lat, lng: where.lng } : null;
  const remote = !spot && !task.location_name && !task.from_name;
  const soon = task.due_at ? Math.round((new Date(task.due_at).getTime() - Date.now()) / 60000) : (task as any).when_hint ? 9999 : 0;   // no time and no "tonight": asap
  const walk = here && spot ? walkMin(here, spot) : null;
  const big = !remote && task.status === "open" && task.poster_id !== meId && soon > -30 && soon <= 120 && (walk === null || walk <= 10);
  const tag = `${soon <= 10 ? "now" : soon < 60 ? `in ${soon} min` : `in ${Math.round(soon / 60)} hr`} · ${walk !== null ? `${walk} min walk` : "nearby"}`;
  return { big, tag, soon, spot, remote };
}

// the frosted card that sits on a task's map: you see the map softly through it
// the card on a task's map: the same cream as every other post (a little see-through on the web, with a blur)

export function TaskCard({ task, onMenu, bigOK = true }: { task: Task; onMenu?: () => void; /** the feed allows one big task per screenful */ bigOK?: boolean }) {
  const c = useColors();
  const me = useMe();
  const mine = me.data?.id === task.poster_id;
  const name = task.poster?.full_name ?? "someone";
  // friends sharing their spot within about a five minute walk of the task
  const locs = useFriendLocations();
  const near = task.lat && task.lng ? ((locs.data ?? []) as any[]).filter((l) => Math.hypot((l.lat - task.lat!) * 111000, (l.lng - task.lng!) * 82000) < 400).map((l) => ({ name: l.user?.full_name ?? "a friend", path: l.user?.avatar_path ?? null })) : [];
  const here = useHereQuiet();
  const b = taskBigness(task, me.data?.id, here);
  const { soon, spot, remote } = b;
  const big = bigOK && b.big;
  const place = task.kind === "pickup" && task.from_name ? `${task.from_name} → ${task.to_name ?? ""}` : task.location_name;
  const meta = [task.due_at ? when(task.due_at) : roughWhen(task as any), task.kind === "pickup" && task.from_name ? `${task.from_name} → ${task.to_name ?? ""}` : task.location_name, task.est_minutes ? `~${task.est_minutes} min` : null].filter(Boolean).join(" · ");
  return (
    <CardHold.Provider value={onMenu}>
    <Card style={[ART, { padding: 0, paddingVertical: 0, paddingHorizontal: 0, gap: 0, overflow: "hidden", borderWidth: 0 }, big ? { borderRadius: rad.xl } : null]} onLongPress={onMenu} onPress={() => { trackItem(`task:${task.id}`, "open", "feed"); openTaskPreview(task); }}>
      <View style={{ paddingTop: big ? 250 : remote ? 50 : 104, paddingHorizontal: 8, paddingBottom: 8 }}>
      {remote ? (
        <View style={{ position: "absolute", top: 0, left: 0, right: 0, height: 60, paddingHorizontal: 14, paddingBottom: 14, flexDirection: "row", alignItems: "center", gap: 7, backgroundColor: c.blue }}>
          <Icon name="globe" size={14} color={c.ink} /><T size={13} weight="bold">from anywhere</T><T size={12.5} color={c.muted2}>· no need to meet up</T>
        </View>
      ) : (
        <>
          <MapWindow place={task.location_name ?? task.from_name ?? task.title} kind={task.kind} label={task.kind === "pickup" ? task.from_name : task.location_name} to={task.kind === "pickup" ? task.to_name : null} near={near} big={big} at={spot} price={taskPay(task as any)} who={{ name, path: task.poster?.avatar_path ?? null }} />
          <Pressable onLongPress={onMenu} delayLongPress={380} accessibilityRole="button" accessibilityLabel="See this task on the map" onPress={() => router.push(`/map?task=${task.id}`)} style={({ pressed }) => ({ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: pressed ? "rgba(255,253,246,0.12)" : "transparent" })} />
        </>
      )}
      <View style={[{ padding: 13, gap: 9, borderRadius: 12 }, frost(c.card)]}>
      {big ? <View style={{ position: "absolute", left: 12, top: -238, paddingHorizontal: 12, height: 30, borderRadius: 15, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: c.wheat }}><Icon name="walk" size={14} color={c.wheatInk} /><T size={13} weight="semi" color={c.wheatInk} asis>{b.tag}</T></View> : null}
      <Row>
        <Pressable onLongPress={onMenu} delayLongPress={380} onPress={() => router.push(`/u/${task.poster_id}`)} style={{ flexDirection: "row", alignItems: "center", gap: 7, flex: 1 }}>
          <Avatar name={name} path={task.poster?.avatar_path} size={30} />
          <NameRow><T size={14.5} weight="semi" asis lines={1} style={{ flexShrink: 1 }}>{name}</T><Posted at={task.created_at} edited={!!task.edited_at} /></NameRow>
        </Pressable>
        {onMenu ? <Pressable onLongPress={onMenu} delayLongPress={380} accessibilityLabel="More options" hitSlop={12} onPress={onMenu}><Icon name="more" size={18} color={c.muted2} /></Pressable> : null}
      </Row>
      {/* the title and what it pays share one line's height, so a one-line title leaves no gap under it */}
      <Row gap={10} style={{ alignItems: "flex-start" }}>
        <T size={big ? 21 : 19} weight="display" asis style={{ flex: 1, lineHeight: big ? 26 : 23 }}>{task.title}</T>
        {task.pay_cents === 0 && (task as any).reward_text ? (
          // paid in something other than money: the same spot and the same reading order as a price, as a small tag
          <View style={{ maxWidth: "44%", height: 26, paddingHorizontal: 9, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: c.butter }}>
            <Icon name="heart" size={12} color={c.butterInk} /><T size={13} weight="black" color={c.butterInk} asis lines={1} style={{ flexShrink: 1 }}>{(task as any).reward_text}</T>
          </View>
        ) : (
          <View style={{ alignItems: "flex-end" }}>
            <T size={big ? 26 : 22} weight="display" color={c.money} style={{ lineHeight: big ? 27 : 23 }}>{taskPay(task as any)}</T>
            <T size={11} weight="bold" color={c.tanInk ?? c.muted2} style={{ marginTop: -1 }}>total</T>
          </View>
        )}
      </Row>
      <View style={{ flexDirection: "row", alignItems: "center", columnGap: 14, marginTop: -3 }}>
        <Row gap={6}><View style={{ marginTop: 1 }}><Icon name="cal" size={14} color={c.muted2} /></View><T size={14} weight="semi" asis>{big ? (soon <= 10 ? "now" : soon < 60 ? `in ${soon} min` : when(task.due_at!)) : task.due_at ? when(task.due_at) : roughWhen(task as any)}</T></Row>
        {place ? <Row gap={4} style={{ flexShrink: 1, minWidth: 0 }}><View style={{ marginTop: 0.5, marginLeft: -1 }}><Icon name="pin" size={14} color={c.muted2} /></View><T size={14} weight="semi" asis lines={1} style={{ flexShrink: 1 }}>{place}</T></Row> : null}
        {task.est_minutes ? <Row gap={6}><Icon name="clock" size={14} color={c.muted2} /><T size={14} weight="semi">~{task.est_minutes} min</T></Row> : null}
      </View>
      {task.details && big ? <T size={14} color={c.ink} lines={3} asis style={{ lineHeight: 20, marginTop: -2 }}>{task.details.replace(/==|\*\*/g, "")}</T> : null}
      <Row gap={8}>
        {mine ? (
          <View style={{ height: 36, paddingHorizontal: 12, borderRadius: rad.sm, backgroundColor: c.sage, flexDirection: "row", alignItems: "center", gap: 6 }}><Icon name="clock" size={14} color={c.sageInk} /><T size={13} weight="semi" color={c.sageInk}>yours · waiting for someone</T></View>
        ) : (
          <Pressable onLongPress={onMenu} delayLongPress={380} accessibilityRole="button" onPress={() => router.push(`/task/${task.id}?claim=1`)} style={({ pressed }) => ({ height: 36, paddingHorizontal: 12, borderRadius: rad.sm, ...pol(c, c.ink), flexDirection: "row", gap: 6, alignItems: "center", justifyContent: "center", transform: [{ scale: pressed ? 0.96 : 1 }] })}>
            {/* an icon like every other button; the pay is already big at the top of the card, so it isn't repeated here */}
            <Icon name="hand" size={13} color={c.bg} stroke={2.4} /><T size={13} weight="black" color={c.bg}>claim</T>
          </Pressable>
        )}
        <View style={{ flex: 1 }} />
        {/* you can't ask yourself about your own task */}
        {mine ? null : <Pressable onLongPress={onMenu} delayLongPress={380} accessibilityLabel="Ask about this task" onPress={async () => { try { router.push(`/chat/${await api.startDm(task.poster_id, task.id)}`); } catch { openTaskPreview(task); } }} style={({ pressed }) => ({ height: 36, paddingHorizontal: 12, borderRadius: rad.sm, flexDirection: "row", gap: 6, alignItems: "center", justifyContent: "center", ...(pressed ? { backgroundColor: c.press } : polished(c)) })}><Icon name="ask" size={15} color={c.ink} /><T size={13} weight="bold">ask</T></Pressable>}
        <Pressable onLongPress={onMenu} delayLongPress={380} accessibilityLabel="Send to friends" onPress={onMenu ?? (() => router.push(`/task/${task.id}`))} style={({ pressed }) => ({ width: 40, height: 36, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", ...(pressed ? { backgroundColor: c.press } : polished(c)) })}><Icon name="send" size={16} color={c.ink} /></Pressable>
      </Row>
      </View>
      </View>
    </Card>
    </CardHold.Provider>
  );
}

/** `here` is the post on its own page: tapping it must not open the same page again on top of itself. */
/** What's trending at school right now (a few posts and events with far more attention than usual). */
export function useTrending() {
  return useQuery({ queryKey: ["trending"], queryFn: api.trendingNow, staleTime: 5 * 60_000 });
}
const big = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : String(n));
/** The ribbon a trending post or event wears: warm, small, with the numbers that made it trend. */
function TrendTag({ line }: { line: string; onPhoto?: boolean }) {
  // trending is "happening now": the wheat tag
  return <Tag tone="now" icon="chart">{line}</Tag>;
}

/** Next to the name on a post: "follow" for a club you're not in or following, "add" for someone you'd likely know
 *  (a mutual friend) and aren't friends with. Nothing for anyone else, so the feed doesn't turn into a wall of
 *  buttons; tapped, it says so and stays out of the way. */
function QuickConnect({ orgId, userId }: { orgId?: string | null; userId?: string | null }) {
  const c = useColors();
  const qc = useQueryClient();
  const [done, setDone] = useState(false);
  const mine = useMyOrgs();
  const follows = useQuery({ queryKey: ["followedOrgs"], queryFn: api.followedOrgIds, staleTime: 5 * 60_000, enabled: !!orgId });
  const friends = useFriends();
  const sugg = useSuggestions();
  const me = useMe();
  let kind: "follow" | "add" | null = null;
  if (orgId) { if (follows.data && mine.data && !follows.data.includes(orgId) && !(mine.data as any[]).some((m: any) => (m.org?.id ?? m.org_id ?? m.id) === orgId)) kind = "follow"; }
  else if (userId && userId !== me.data?.id && friends.data && !friends.data.some((f) => f.id === userId) && ((sugg.data ?? []) as any[]).some((u) => u.id === userId && u.mutual > 0)) kind = "add";
  if (!kind && !done) return null;
  return (
    <Pressable hitSlop={8} disabled={done} onPress={async () => {
      setDone(true);
      try { if (kind === "follow") { await api.followOrg(orgId!, true); qc.invalidateQueries({ queryKey: ["followedOrgs"] }); } else { await api.requestFriend(userId!); qc.invalidateQueries({ queryKey: ["friendLinks"] }); } } catch { setDone(false); }
    }}>
      <T size={12.5} weight="black" color={done ? c.muted2 : c.roseInk}>{done ? (orgId ? "following" : "requested") : kind === "follow" ? "· follow" : "· add"}</T>
    </Pressable>
  );
}

export function PostCard({ post, onMenu, here, talk, onShare }: { post: any; onMenu?: () => void; here?: boolean; talk?: api.Talk; onShare?: () => void }) {
  const c = useColors();
  const trending = useTrending();
  const hot = trending.data?.posts.find((x) => x.id === post.id);
  const isOrg = !!post.org;
  const name = post.org?.name ?? post.author?.full_name ?? "rally";
  const img = post.image_paths?.[0];
  const isNews = post.kind === "news";
  const isNewOrg = post.kind === "new_org";
  // one small line under the name says what kind of post this is
  const kindLine: string | null = isNewOrg ? "new org" : isNews ? (post.news_cat ? newsCatLabel(post.news_cat) : "news") : api.postTagLabel(post.tag);
  const photos: string[] = post.kind === "recap" ? (post.image_paths ?? []) : [];
  const [remind, setRemind] = useState(false);
  // a recap with a few photos is the prototype's "went to" card: the collage, one line, and "remind me" for the next one
  // a recap: the photos on top, clean, and a white strip under them with what it was and a follow for the next one
  if (post.kind === "recap" && photos.length > 1) return (
    <Card style={{ borderRadius: rad.md, padding: 0, overflow: "hidden" }} onLongPress={onMenu} onPress={() => (trackItem(`post:${post.id}`, "open", "feed"), post.event_id ? router.push(`/recap/${post.event_id}`) : router.push(`/post/${post.id}`))}>
      <View style={{ height: 260, flexDirection: "row", gap: 3, backgroundColor: c.soft }}>
        <Image source={{ uri: publicUrl("media", photos[0])! }} style={{ flex: 2 }} contentFit="cover" />
        <View style={{ flex: 1, gap: 3 }}>
          {photos.slice(1, 3).map((ph, i) => (
            <View key={ph} style={{ flex: 1 }}>
              <Image source={{ uri: publicUrl("media", ph)! }} style={{ flex: 1 }} contentFit="cover" />
              {i === 1 && photos.length > 3 ? <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(30,20,15,0.42)", alignItems: "center", justifyContent: "flex-start", paddingTop: 18 }}><T size={20} weight="display" color={fx.creamWarm}>+{photos.length - 3}</T></View> : null}
            </View>
          ))}
        </View>
        {(post as any).went ? <Tag tone="matters" icon="check" style={{ position: "absolute", left: 12, bottom: 12 }}>you were there</Tag> : null}
        {/* who posted it, over the top of the photos like the club on an event card */}
        <LinearGradient pointerEvents="box-none" colors={["rgba(25,16,12,0.55)", "rgba(25,16,12,0)"]} style={{ position: "absolute", left: 0, right: 0, top: 0, height: 74, paddingHorizontal: 12, paddingTop: 10 }}>
          <Pressable onLongPress={onMenu} delayLongPress={380} accessibilityRole="button" accessibilityLabel={name} onPress={() => (post.org ? peekOrg(post.org) : post.author && router.push(`/u/${post.author.id}`))} style={{ flexDirection: "row", alignItems: "center", gap: 8, alignSelf: "flex-start" }}>
            <Avatar name={name} path={post.org?.logo_path ?? post.author?.avatar_path} id={post.org?.id ?? post.author?.id} size={28} square={isOrg} />
            <T size={14} weight="black" color={fx.creamWarm} asis lines={1}>{name}</T>
            <T size={12.5} color="rgba(255,248,236,0.8)">· {ago(post.created_at)}</T>
          </Pressable>
        </LinearGradient>
      </View>
      {/* the words go in a white strip under the photos, like the strip under an event card; the photos stay clean */}
      <View style={{ paddingHorizontal: 14, paddingVertical: 12, flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: c.card }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <T size={12} weight="bold" color={c.roseInk}>{(post as any).went ? "your recap" : "recap"}</T>
          <T size={16} weight="black" asis lines={2} style={{ lineHeight: 20 }}>{post.title ?? "photos from the event"}</T>
          {/* a look back: who put it on, the day it happened (not when the album went up), how many photos */}
          <T size={12.5} color={c.muted2} asis lines={1}>{name} · {wentOn((post as any).event?.starts_at ?? post.created_at)} · {photos.length} photos</T>
        </View>
        {/* the action is the photos themselves: see them all (or add yours, if you were there). following the club
            lives on its page, so every recap isn't asking you to follow someone (Dec 11) */}
        <Pressable onLongPress={onMenu} delayLongPress={380} accessibilityRole="button" accessibilityLabel={(post as any).went ? "Add your photos" : `See all ${photos.length} photos`} hitSlop={6}
          onPress={() => (post.event_id ? router.push(`/recap/${post.event_id}` as never) : router.push(`/post/${post.id}` as never))}
          style={({ pressed }) => ({ height: 36, paddingHorizontal: 12, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 6, ...pol(c, pressed ? c.press : c.soft) })}>
          {(post as any).went ? <Icon name="plus" size={13} color={c.ink} stroke={2.6} /> : null}
          <T size={13} weight="black">{(post as any).went ? "add yours" : "see all"}</T>
          {(post as any).went ? null : <Icon name="chevron" size={12} color={c.ink} stroke={2.6} />}
        </Pressable>
      </View>
    </Card>
  );
  return (
    <CardHold.Provider value={onMenu}>
    <Card style={img || photos.length > 1 ? [ART, { borderWidth: 0 }] : ART} onLongPress={onMenu} onPress={here && !(post.kind === "recap" && post.event_id) && !isNewOrg ? undefined : () => (trackItem(`post:${post.id}`, "open", "feed"), isNewOrg && post.org ? router.push(`/org/${post.org.id}`) : post.kind === "recap" && post.event_id ? router.push(`/recap/${post.event_id}`) : post.interest ? router.push(`/interest/${encodeURIComponent(post.interest)}` as never) : router.push(`/post/${post.id}` as never))}>
      {/* trending: a small tag on the photo's corner (or above the words when there's no photo); the counts are
          already on the buttons, so it just says so */}
      {hot && !img && photos.length <= 1 ? <TrendTag line="trending" /> : null}
      {photos.length > 1 ? (
        <View style={{ marginHorizontal: -14, marginTop: -14, height: 220, flexDirection: "row", gap: 2, borderTopLeftRadius: rad.md, borderTopRightRadius: rad.md, overflow: "hidden", ...clip, backgroundColor: c.soft }}>
          <View style={{ flex: 2 }}><Image source={{ uri: publicUrl("media", photos[0])! }} style={{ flex: 1 }} contentFit="cover" />{hot ? <View style={{ position: "absolute", top: 10, left: 10 }}><TrendTag onPhoto line="trending" /></View> : null}</View>
          <View style={{ flex: 1, gap: 2 }}>
            {photos.slice(1, 3).map((ph, i) => (
              <View key={ph} style={{ flex: 1 }}>
                <Image source={{ uri: publicUrl("media", ph)! }} style={{ flex: 1 }} contentFit="cover" />
                {i === 1 && photos.length > 3 ? <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(30,20,15,0.5)", alignItems: "center", justifyContent: "center" }}><T size={20} weight="display" color={fx.creamWarm}>+{photos.length - 3}</T></View> : null}
              </View>
            ))}
          </View>
        </View>
      ) : img ? <Cover path={img} h={180}>{hot ? <View style={{ position: "absolute", top: 10, left: 10 }}><TrendTag onPhoto line="trending" /></View> : null}</Cover> : null}
      <Author name={name} path={post.org?.logo_path ?? post.author?.avatar_path} square={isOrg} verified={post.org?.kind === "official"} at={post.created_at} edited={!!post.edited_at}
        right={<QuickConnect orgId={post.org?.id ?? null} userId={post.org ? null : post.author?.id ?? null} />}
        onPress={() => (post.org ? peekOrg(post.org) : post.author && router.push(`/u/${post.author.id}`))}
        under={post.interest ? (
          // which interest's board it's from, tucked under the name like a reply: a little hooked line, then the name
          <Pressable onLongPress={onMenu} delayLongPress={380} accessibilityLabel={`Open ${post.interest}`} hitSlop={6} onPress={() => router.push(`/interest/${encodeURIComponent(post.interest)}` as never)} style={{ flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start", marginLeft: 2 }}>
            <View style={{ width: 10, height: 8, marginTop: -6, borderLeftWidth: 1.5, borderBottomWidth: 1.5, borderBottomLeftRadius: 5, borderColor: c.grey2 }} />
            <T size={12} weight="bold" color={c.muted2} asis>in {post.interest}</T>
            <Icon name="chevron" size={9} color={c.muted2} stroke={2.8} />
          </Pressable>
        ) : kindLine ? (
          // what kind of post it is (a type, news, a new org), in the same spot under the name
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start", marginLeft: 2 }}>
            <View style={{ width: 10, height: 8, marginTop: -6, borderLeftWidth: 1.5, borderBottomWidth: 1.5, borderBottomLeftRadius: 5, borderColor: c.grey2 }} />
            {isNews ? <Icon name="megaphone" size={10} color={c.roseInk} /> : null}
            <T size={12} weight="bold" color={isNews || isNewOrg ? c.roseInk : c.muted2}>{kindLine}</T>
          </View>
        ) : undefined} />
      {post.title ? <T size={21} weight="display" asis>{post.title}</T> : null}
      {post.sub ? <T size={12.5} weight="bold" color={c.muted2} asis>{post.sub}</T> : null}
      {post.kind === "recap" ? <T size={12.5} weight="black" color={c.roseInk}>recap{photos.length ? ` · ${photos.length} ${photos.length === 1 ? "photo" : "photos"}` : ""}</T> : null}
      {post.body ? (isNewOrg ? <T size={14.5} lines={4} asis><Name>{name}</Name> {post.body}</T> : <Caption name={name} text={post.body} lines={3} onComments={() => openComments({ type: "post", id: post.id, title: post.title ?? name, by: name, byPath: post.org?.logo_path ?? post.author?.avatar_path, body: post.body })} />) : null}
      {isNewOrg ? null : <TalkLine bare talk={talk} onOpen={() => openComments({ type: "post", id: post.id, title: post.title ?? name, by: name, byPath: post.org?.logo_path ?? post.author?.avatar_path, body: post.body })} />}
      {/* the new style, the same as an event card's: one pill on the left (upvote), square buttons on the right
          (comments, send to friends), outlined on the white card the way they're frosted on a picture */}
      {isNewOrg ? null : (
        <Row gap={8}>
          <Upvote postId={post.id} />
          <View style={{ flex: 1 }} />
          <Pressable onLongPress={onMenu} delayLongPress={380} accessibilityLabel="Comments" hitSlop={6} onPress={() => openComments({ type: "post", id: post.id, title: post.title ?? name, by: name, byPath: post.org?.logo_path ?? post.author?.avatar_path, body: post.body })} style={({ pressed }) => [POST_BTN, { minWidth: 44, paddingHorizontal: talk?.count ? 11 : 0, flexDirection: "row", gap: 5, ...polished(c), ...(pressed ? { backgroundColor: c.press } : null) }]}>
            <Icon name="chat" size={16} color={c.ink} />{talk?.count ? <T size={13} weight="black">{talk.count}</T> : null}
          </Pressable>
          {onShare ? <Pressable onLongPress={onMenu} delayLongPress={380} accessibilityLabel="Send to friends" hitSlop={6} onPress={onShare} style={({ pressed }) => [POST_BTN, { width: 38, ...polished(c), ...(pressed ? { backgroundColor: c.press } : null) }]}><Icon name="send" size={15} color={c.ink} /></Pressable> : null}
        </Row>
      )}
    </Card>
    </CardHold.Provider>
  );
}

export function UpdateCard({ update, onMenu }: { update: any; onMenu?: () => void }) {
  const c = useColors();
  const ev = update.event;
  const host = ev?.org?.name ?? "event update";
  return (
    <CardHold.Provider value={onMenu}>
    <Card style={ART} onLongPress={onMenu} onPress={() => router.push(`/event/${update.event_id}`)}>
      <Row>
        <Avatar name={host} path={ev?.org?.logo_path} size={34} square />
        <View style={{ flex: 1 }}>
          <NameRow><T size={14} weight="black" asis lines={1} style={{ flexShrink: 1 }}>{host}</T><Posted at={update.created_at} /></NameRow>
          <T size={12} weight="bold" color={c.muted2}>event update</T>
        </View>
      </Row>
      <T size={15} asis><Name>{host}</Name> {update.body}</T>
      <Pressable onLongPress={onMenu} delayLongPress={380} onPress={() => router.push(`/event/${update.event_id}`)} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 8, borderRadius: rad.md, backgroundColor: c.grey3 }}>
        {ev?.cover_path ? <Image source={{ uri: publicUrl("media", ev.cover_path)! }} style={{ width: 54, height: 54, borderRadius: rad.md }} /> : <View style={{ width: 54, height: 54, borderRadius: rad.md, backgroundColor: c.pink }} />}
        <View style={{ flex: 1 }}>
          <T size={14} weight="black" asis lines={1}>{ev?.title}</T>
          <T size={12} color={c.muted2} asis lines={1}>{ev ? when(ev.starts_at) : ""}{ev?.location_name ? " · " + ev.location_name : ""}</T>
        </View>
        <View style={{ paddingHorizontal: 12, height: 32, borderRadius: rad.sm, backgroundColor: c.ink, justifyContent: "center" }}><T size={12.5} weight="black" color={c.bg}>view</T></View>
      </Pressable>
    </Card>
    </CardHold.Provider>
  );
}

/** "still going?" check-in for something you saved that starts soon. */
const ART = { borderRadius: rad.md, paddingVertical: 13, paddingHorizontal: 14 } as const;

export function CheckInCard({ e, onAnswer, onMenu }: { e: EventRow; onAnswer: (going: boolean) => void; onMenu?: () => void }) {
  const c = useColors();
  const [on, setOn] = useState<0 | 1 | 2>(0);
  const host = e.org?.name ?? e.host?.full_name ?? null;
  const answer = (yes: boolean) => { if (on) return; setOn(yes ? 1 : 2); setTimeout(() => onAnswer(yes), 320); };
  // a quick check before something you saved starts: who's putting it on, when, and one tap. hold it for more.
  // slim, like the other cards in the today strip
  return (
    <CardHold.Provider value={onMenu}>
    <Bounce scale={0.99} onPress={() => router.push(`/event/${e.id}`)} onLongPress={onMenu} style={{ paddingVertical: 11, paddingHorizontal: 10, borderRadius: rad.lg, borderWidth: 1, ...cardFill(c), justifyContent: "center" }}>
      <Row gap={9}>
        <View style={{ width: 42, height: 42, borderRadius: rad.md, overflow: "hidden", ...clip, ...pol(c, c.soft)}}>
          {e.cover_path ? <Image source={{ uri: publicUrl("media", e.cover_path)! }} style={{ flex: 1 }} contentFit="cover" /> : <OrgBanner org={(e.org as any) ?? null} />}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <T size={14.5} weight="black" asis lines={1} style={{ lineHeight: 18 }}>{e.title}</T>
          <T size={12} color={c.muted2} asis lines={1} style={{ lineHeight: 16 }}>still going? · {when(e.starts_at)}{host ? ` · ${host}` : ""}</T>
        </View>
        <Row gap={6}>
          {([false, true] as const).map((yes) => {
            const lit = on === (yes ? 1 : 2), main = yes && !on;
            return (
              <Pressable onLongPress={onMenu} delayLongPress={380} key={String(yes)} accessibilityRole="button" accessibilityLabel={yes ? "Yes, still going" : "Not going"} disabled={!!on} onPress={() => answer(yes)} hitSlop={4}
                style={({ pressed }) => ({ height: 30, paddingHorizontal: 10, borderRadius: rad.sm, borderWidth: main || lit ? 0 : 1, borderColor: c.line, backgroundColor: main || lit ? c.ink : pressed ? c.press : c.card, alignItems: "center", justifyContent: "center", transform: [{ scale: pressed ? 0.96 : 1 }] })}>
                <T size={12.5} weight="bold" color={main || lit ? c.bg : c.ink}>{yes ? "going" : "can't"}</T>
              </Pressable>
            );
          })}
        </Row>
      </Row>
    </Bounce>
    </CardHold.Provider>
  );
}

/** Who a card is from when Rally itself put it in your feed (a quick question, something to do): the same small
 *  line an org's card has above its title, with the goose for a picture. */
export function FromRally() {
  const c = useColors();
  return (
    <Row gap={5}>
      <Image source={require("../../public/favicon-96.png")} style={{ width: 16, height: 16, borderRadius: 4.5 }} contentFit="cover" />
      <T size={12.5} weight="bold" color={c.muted2}>rally</T>
    </Row>
  );
}

/** "quick question": pick what you actually go to, so the feed can lean that way. */
export const TASTES = ["free food", "outdoors", "sports & fitness", "music & shows", "arts & making", "games", "tech & hackathons", "career & startups", "talks & workshops", "volunteering", "culture", "greek life"];
export function TasteCard({ onDone }: { onDone: (picked: string[]) => void }) {
  const c = useColors();
  const [on, setOn] = useState<string[]>([]);
  return (
    <Bounce scale={0.99} onPress={() => {}} style={{ padding: 14, gap: 10, borderRadius: rad.md, borderWidth: 1, ...cardFill(c) }}>
      <View style={{ gap: 4 }}>
        <FromRally />
        <T size={15} weight="display">quick question</T>
      </View>
      <T size={18} weight="black" style={{ lineHeight: 23, letterSpacing: -0.2 }}>what do you actually go to?</T>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {TASTES.map((t) => { const sel = on.includes(t); return (
          <Pressable key={t} accessibilityRole="button" accessibilityState={{ selected: sel }} onPress={() => setOn(sel ? on.filter((x) => x !== t) : [...on, t])} style={{ height: 34, paddingHorizontal: 11, borderRadius: rad.sm, ...pk(c, !!(sel)), flexDirection: "row", alignItems: "center", gap: 5 }}>
            {sel ? <Icon name="check" size={12} color={c.bg} stroke={2.6} /> : null}<T size={13.5} weight="bold" color={sel ? c.bg : c.ink}>{t}</T>
          </Pressable>); })}
      </View>
      <Row style={{ justifyContent: "space-between" }}>
        <T size={12.5} color={c.muted2} style={{ flex: 1 }}>pick a few, you can change it later</T>
        <Pressable accessibilityRole="button" disabled={!on.length} onPress={() => onDone(on)} style={{ height: 36, paddingHorizontal: 16, borderRadius: rad.sm, ...pol(c, on.length ? c.ink : c.grey1), justifyContent: "center" }}><T size={13} weight="black" color={c.bg}>{on.length ? "done" : "pick a few"}</T></Pressable>
      </Row>
    </Bounce>
  );
}

export const firstOf = firstName;

/** Something for sale or trade, in the feed (Dec 11): selling works all year without a market tab that has to look
 *  full. The author line, the photo if there is one, what it is and the price (or what they'd trade for). */
export function ListingCard({ l, onMenu }: { l: api.Listing; onMenu?: () => void }) {
  const c = useColors();
  const price = l.trade_for ? (l.price_cents ? `$${Math.round(l.price_cents / 100)} or trade` : `trade for ${l.trade_for}`) : l.price_cents ? `$${(l.price_cents / 100).toFixed(l.price_cents % 100 ? 2 : 0)}` : "free";
  const open = () => router.push(`/market?kind=item&open=${l.id}` as never);
  return (
    <CardHold.Provider value={onMenu}>
    <Card style={l.photo_paths[0] ? [ART, { borderWidth: 0 }] : ART} onPress={open} onLongPress={onMenu}>
      {l.photo_paths[0] ? <Cover path={l.photo_paths[0]} h={180} /> : null}
      <Author name={l.seller?.full_name ?? "someone"} path={l.seller?.avatar_path} at={l.created_at} onPress={l.seller ? () => router.push(`/u/${l.seller!.id}`) : undefined} end={<View style={{ flexDirection: "row", alignItems: "center", gap: 5, height: 24, paddingHorizontal: 9, borderRadius: rad.sm, backgroundColor: c.blue }}>
<Icon name="box" size={12} color={c.blueInk} /><T size={12} weight="black" color={c.blueInk}>{l.trade_for && !l.price_cents ? "trade" : "for sale"}</T>
</View>} />
      <T size={17} weight="black" asis lines={2}>{l.title}</T>
      {l.description ? <T size={14} color={c.muted2} asis lines={2}>{l.description}</T> : null}
      <Row gap={8}>
        <T size={15} weight="black" style={{ flex: 1 }} asis>{price}{l.location_name ? <T size={13} weight="body" color={c.muted2} asis>{`  ·  ${l.location_name}`}</T> : null}</T>
        <T size={13} weight="bold" color={c.roseInk}>see it ›</T>
      </Row>
    </Card>
    </CardHold.Provider>
  );
}
