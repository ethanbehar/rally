import { openOverlay } from "@/components/ShareOverlay";
import { EventPart } from "@/components/EventPart";
import { tap } from "@/lib/haptics";
import { useImageTint } from "@/lib/imageTint";
import { Tag } from "@/components/Tag";
import { SpottedBy } from "@/components/TipBox";
import { polished, pol, glassBtn, cardFill } from "@/lib/frost";
import { saveQR } from "@/lib/qrFile";
import { openPhoto } from "@/components/PhotoViewer";
import { EventCover } from "@/components/EventCover";
import { DuckSays } from "@/components/DuckSays";
import { LinearGradient } from "expo-linear-gradient";
import * as Linking from "expo-linking";
import { Scanner } from "@/components/Scanner";
import { router, useLocalSearchParams } from "expo-router";
import { trackItem } from "@/lib/signals";
import { useEffect, useState } from "react";
import { PaySheet } from "@/components/PaySheet";
import { track } from "@/lib/track";
import { Alert, Pressable, Share, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import { Comments } from "@/components/Comments";
import { Icon } from "@/components/Icon";
import { ReportSheet } from "@/components/ReportSheet";
import { CalendarSheet } from "@/components/CalendarSheet";
import { ShareSheet } from "@/components/ShareSheet";
import { QR } from "@/components/QR";
import { QRBig } from "@/components/QRBig";
import { Rich } from "@/components/Rich";
import { ActionList, Avatar, Button, Card, Faces, Field, LiveDot, Row, Sheet, T, useToast, SheetScreen, SheetLoading, useCanModerate, useFirstDuck } from "@/components/ui";
import { useComments, useEvent, useEventPeople, useIsEventHost, useMe, useClassBlocks, useCloseness, useMyDateRsvps } from "@/hooks/data";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as api from "@/lib/api";
import { proofLine, when } from "@/lib/format";
import { friendlyError, publicUrl } from "@/lib/supabase";
import { Clip } from "@/components/Clip";
import { CombineEvents, EventSchedule } from "@/components/EventSchedule";
import { SignUpSheet } from "@/components/SignUpSheet";
import { Face, RateThumbs } from "@/components/RateThumbs";
import { EventPhotos } from "@/components/Albums";
import { openComments } from "@/components/CommentsSheet";
import { EventSpace } from "@/components/EventSpace";
import { groupChatText } from "@/lib/eventFacts";
import { publicEventFacts } from "@/lib/eventFactsApi";
import { ago } from "@/lib/format";
import { maybeAskNotify } from "@/components/NotifyPrompt";
import { useColors, rad, fx } from "@/lib/theme";

export default function EventScreen() {
  const canMod = useCanModerate();   // a mod removes (marked) instead of reporting to themselves
  const c = useColors();
  const toast = useToast();
  const firstDuck = useFirstDuck();
  const { id, code: scanned, comments: toComments, guest: guestRow, date: dateParam, from: sharedBy, space: spaceFirst } = useLocalSearchParams<{ id: string; space?: string; code?: string; comments?: string; guest?: string; date?: string; from?: string }>();
  // opened from a friend's link: who sent it, so you can reply to them in one tap (nothing is sent on its own)
  const sharer = useQuery({ queryKey: ["sharerReply", sharedBy], queryFn: () => api.sharerToReply(sharedBy!), enabled: !!sharedBy, staleTime: Infinity });
  useEffect(() => { trackItem(`event:${id}`); }, [id]);   // what you open shapes your order and what trends
  const [signOpen, setSignOpen] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const invite = useQuery({ queryKey: ["guestInvite", guestRow], queryFn: () => api.guestInvite(guestRow!), enabled: !!guestRow });
  const qcEv = useQueryClient();
  const ev = useEvent(id);
  const closeTo = useCloseness();
  const [seeIn, setSeeIn] = useState(false);
  const [updBusy, setUpdBusy] = useState(false);
  const [changing, setChanging] = useState(false);   // "you're going · change": drop to saved, or can't go
  const people = useEventPeople(id);
  const [optMine, setOptMine] = useState<"saved" | "going" | null | undefined>(undefined);
  const dateMine = useMyDateRsvps();
  const tixOn = !!(ev.data)?.org_id && ((ev.data)?.ticket_cents ?? 0) > 0;
  const tix = useQuery({ queryKey: ["payOptions", "ticket", (ev.data as any)?.id], queryFn: () => api.payOptions("ticket", (ev.data as any).id), enabled: tixOn });
  const orgOf = (ev.data)?.org_id as string | undefined;
  useEffect(() => { if (id && ev.data) track("event_view", { event: id, org: orgOf ?? null }); }, [id, !!ev.data]);
  // an event that was combined into a series opens the series instead
  useEffect(() => { const to = (ev.data as any)?.merged_into; if (to) router.replace(`/event/${to}` as never); }, [(ev.data as any)?.merged_into]);   // eslint-disable-line react-hooks/exhaustive-deps
  const me = useMe();
  const [rep, setRep] = useState(false);
  const [upd, setUpd] = useState(false);
  const [updText, setUpdText] = useState("");
  const isHost = useIsEventHost(id);
  const blocks = useClassBlocks();
  const updates = useQuery({ queryKey: ["eventUpdates", id], queryFn: () => api.eventUpdatesFor(id), enabled: !!id });
  const [allUpd, setAllUpd] = useState(false);
  const [inlineC, setInlineC] = useState(false);
  const comments = useComments("event", id);
  const went = useQuery({ queryKey: ["eventFeedback", id], queryFn: () => api.eventFeedbackTotals(id), enabled: !!id });
  const [shareOpen, setShareOpen] = useState(false);
  const [more, setMore] = useState(false);
  const [qrBig, setQrBig] = useState<"door" | "link" | null>(null);
  const shareStats = useQuery({ queryKey: ["shareStats", id], queryFn: () => api.eventShareStats(id), enabled: more });
  // "for the group chat": the event as one forwardable message (what, when, where, cost, why answer now, link)
  const chatFacts = useQuery({ queryKey: ["publicEventFacts", id], queryFn: () => publicEventFacts(String(id)), enabled: !!id, staleTime: 60_000 });
  const pod = useQuery({ queryKey: ["eventPod", id], queryFn: () => api.eventPod(id), enabled: !!id });
  const [podBusy, setPodBusy] = useState(false);
  const [spotOpen, setSpotOpen] = useState(false);
  const [spot, setSpot] = useState("");
  const [cal, setCal] = useState(false);
  const [whoOpen, setWhoOpen] = useState(false);
  const vote = useQuery({ queryKey: ["event", id, "vote"], queryFn: () => api.liveVote(id), refetchInterval: 8000 });
  const [voteOpen, setVoteOpen] = useState(false);
  const [vq, setVq] = useState("");
  const [vopts, setVopts] = useState(["", ""]);
  const [code, setCode] = useState<string | null>(null);     // host: the code to show the room
  const [scanOpen, setScanOpen] = useState(false);          // host: scanning people's passes at the door
  // the door code changes every 30 seconds (so it can't be texted around); the host's screen keeps up
  const live_code = useQuery({ queryKey: ["checkinCode", id], queryFn: () => api.checkinCode(id), enabled: !!code, refetchInterval: code ? 3000 : false });
  const shown = live_code.data?.code ?? code;
  // arriving from the door QR: the code rides along in the link, so check them in straight away
  const hasEvent = !!ev.data;
  useEffect(() => {
    if (!scanned || !/^\d{4}$/.test(scanned) || !hasEvent) return;
    api.checkIn(id, scanned).then(() => { toast("you're checked in"); people.refetch(); }).catch((e) => toast(friendlyError(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scanned, hasEvent, id]);
  const [entry, setEntry] = useState("");                    // guest: the code they type
  const [checkOpen, setCheckOpen] = useState(false);
  const myRating = useQuery({ queryKey: ["event", id, "myRating"], queryFn: () => api.myEventRating(id) });
  const summary = useQuery({ queryKey: ["event", id, "rating"], queryFn: () => api.eventRatingSummary(id), enabled: !!isHost.data });
  const checkedIn = useQuery({ queryKey: ["event", id, "checkedIn"], queryFn: () => api.eventCheckedIn(id), enabled: !!isHost.data });
  const stats = useQuery({ queryKey: ["event", id, "stats"], queryFn: () => api.eventHostStats(id), enabled: !!isHost.data, staleTime: 60_000 });
  const evOrg = (ev.data)?.org_id as string | undefined;
  const clubLink = useQuery({ queryKey: ["orgLink", evOrg], queryFn: () => api.orgLink(evOrg!), enabled: !!evOrg, staleTime: 3600e3 });
  // the details take on the picture's own colour, fading out as you read down (Dec 20). a hook, so it sits above
  // the early return
  const tint = useImageTint(ev.data?.cover_path ? publicUrl("media", ev.data.cover_path) : null);
  if (!ev.data) return <SheetLoading />;
  // one date of a multi-date event opens as its own event (Dec 11): that date's name, photo and time, "i'm going"
  // signs you up for just that date, and a line at the top goes back to the whole series
  const base = ev.data;
  const oneDate = dateParam && (base.dates?.length ?? 0) > 1 ? (base.dates ?? []).find((d) => d.id === dateParam) ?? null : null;
  const e = (oneDate ? { ...base, title: oneDate.title || base.title, cover_path: oneDate.cover_path ?? base.cover_path, starts_at: oneDate.starts_at, ends_at: null, capacity: oneDate.capacity ?? base.capacity, dates: [], signup_required: false, series_title: base.title } : base) as typeof base;
  // null = we don't know your schedule (no classes or busy times added), so we don't claim either way
  const coverH = e.cover_path ? 330 : 190;
  const fits = (blocks.data ?? []).length ? api.freeFor(blocks.data!, e.starts_at, e.ends_at) : null;
  const host = e.org?.name ?? e.host?.full_name ?? "rally";
  const past = new Date(e.starts_at).getTime() < Date.now() - 2 * 3600e3;
  // a club's event shares as the club's short link (rallyu.app/rpi/ski/e/<code>); the event code is what finds it
  const ref = (me.data)?.ref_code;
  const link = clubLink.data?.handle ? `${api.shortClubLink(clubLink.data)}/e/${(e).share_code ?? e.id}${ref ? `?s=${ref}` : ""}` : api.shareLink("e", e, ref);
  const rows = (people.data ?? []) as any[];
  const myRow = rows.find((r) => r.user?.id === me.data?.id);
  // what you just tapped shows straight away; the server catches up behind it (and it rolls back if that fails)
  const mine = (optMine !== undefined ? optMine ?? undefined : oneDate ? (dateMine.data?.[oneDate.id] ? "going" : undefined) : myRow?.status) as "saved" | "going" | undefined;
  const started = new Date(e.starts_at).getTime() < Date.now();
  // once it's over the page says so: when it happened, who went, how it was, and what's next from the host
  const ended = (e.ends_at ? new Date(e.ends_at).getTime() : new Date(e.starts_at).getTime() + 2 * 3600e3) < Date.now() && !(e.dates?.length && api.sortedDates(e).some((d) => new Date(d.starts_at).getTime() > Date.now()));
  // an hour before until it ends: the host's "update" becomes "heads-up" (it's pinned in the org chat till the end)
  const live = Date.now() > new Date(e.starts_at).getTime() - 60 * 6e4 && Date.now() < new Date(e.ends_at ?? new Date(e.starts_at).getTime() + 3 * 36e5).getTime();
  const liveNow = started && !ended;
  const checkinOpen = !!(e as any).checkin_open;
  // the faces and names shown first are the people you're closest to
  const going = api.byCloseness(rows.filter((r) => r.status === "going"), (r: any) => r.user?.id, closeTo);
  const canEdit = !!isHost.data;
  const series = (e.dates?.length ?? 0) > 1;
  const nextDate = series ? (api.sortedDates(e).find((d) => new Date(d.starts_at).getTime() > Date.now() - 3 * 3600e3) ?? null) : null;
  const domain = process.env.EXPO_PUBLIC_DOMAIN;

  const set = async (st: "saved" | "going" | null) => {
    // an event that takes sign-ups asks its few questions first (and shows your spot if you already have one)
    if (e.signup_required && (st === "going" || mine === "going")) { setSignOpen(true); return; }
    if (oneDate) {
      // just this date: going or not (saving is the whole series)
      if (st === "saved" && !mine) { setOptMine("saved"); try { await api.rsvp(base.id, "saved"); toast("saved · every date is in your calendar"); } catch (er) { toast(friendlyError(er)); } finally { setOptMine(undefined); } return; }
      const on = st === "going";
      setOptMine(on ? "going" : null); tap();
      try { const r = await api.dateRsvp(oneDate.id, on); await dateMine.refetch(); toast(r === "waitlist" ? "that one's full · you're on the waitlist" : on ? `you're going to ${oneDate.title || base.title}` : "you're out of this date"); } catch (er) { toast(friendlyError(er)); } finally { setOptMine(undefined); }
      return;
    }
    setOptMine(st); tap();
    try { st ? await api.rsvp(e.id, st) : await api.unsave(e.id); people.refetch().finally(() => setOptMine(undefined)); if (st === "going" && owesTicket) setPayOpen(true); else if (st) { firstDuck(st === "going" ? "going" : "saved"); maybeAskNotify(); } } catch (er) { setOptMine(undefined); toast(friendlyError(er)); }
  };
  // it costs money and you haven't picked how you'll pay: saying you're going carries straight on to paying
  const owesTicket = tixOn && !!tix.data?.methods.length && !tix.data?.charge && !canEdit;

  return (
    <SheetScreen tint={tint} underHeight={coverH}
      // the picture or flyer is pinned behind the top of the card, edge to edge: it swells when you pull down (no gap
      // ever opens above it) and the details slide up over it
      under={
        <View style={{ height: coverH, backgroundColor: c.blue }}>
          <EventCover e={e} />
          <LinearGradient pointerEvents="none" colors={["rgba(30,20,15,0.55)", "rgba(30,20,15,0)"]} style={{ position: "absolute", top: 0, left: 0, right: 0, height: 120 }} />
        </View>
      }
      over={
        <>
          <Row gap={8} style={{ position: "absolute", top: 24, left: 14, right: 12 }}>
            <Pressable onPress={() => (e.org ? router.push(`/org/${e.org.id}`) : e.host && router.push(api.hostPath(e.host) as never))} style={{ flex: 1 }}>
              <Row gap={9}><Avatar name={host} path={e.org?.logo_path ?? e.host?.avatar_path} square={!!e.org} size={32} /><T size={15} weight="bold" color={fx.creamWarm} asis style={{ flexShrink: 1 }} lines={1}>{host}</T><Icon name="chevron" size={12} color={fx.creamWarm} /></Row>
            </Pressable>
            {/* sending lives at the bottom of the card; report and the rarer things sit behind the dots */}
            <Pressable accessibilityLabel="More" hitSlop={8} onPress={() => setMore(true)} style={{ width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", ...glassBtn }}><Icon name="more" size={18} color={fx.creamWarm} stroke={3} /></Pressable>
          </Row>
          {e.free_note ? <View style={{ position: "absolute", left: 14, bottom: 14, paddingHorizontal: 9, paddingVertical: 4, borderRadius: rad.sm, backgroundColor: c.butter }}><T size={12} weight="bold" color={c.butterInk}>{e.free_note}</T></View> : null}
        </>
      }
      // once the picture has scrolled away: what this is, and the one thing you came to do
      pinned={
        <Row gap={10}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <T size={15.5} weight="black" asis lines={1}>{e.title}</T>
            <T size={12} color={c.muted2} asis lines={1}>{host}</T>
          </View>
          {ended ? null : (
            <Pressable accessibilityRole="button" accessibilityLabel={mine === "going" ? "Going. Change" : mine ? "Saved" : "Save"} onPress={() => (mine === "going" ? Alert.alert("you're going", undefined, [{ text: "keep going", style: "cancel" }, { text: "just keep it saved", onPress: () => set("saved") }]) : set(mine ? null : "saved"))} style={({ pressed }) => ({ height: 34, paddingHorizontal: 12, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 6, ...pol(c, mine ? c.ink : pressed ? c.press : c.soft)})}>
              <Icon name={mine === "going" ? "check" : "save"} size={13} color={mine ? c.bg : c.ink} stroke={2.4} /><T size={13} weight="bold" color={mine ? c.bg : c.ink}>{mine === "going" ? "going" : mine ? "saved" : "save"}</T>
            </Pressable>
          )}
          <Pressable accessibilityLabel="More" hitSlop={8} onPress={() => setMore(true)} style={{ width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", ...pol(c, c.soft)}}><Icon name="more" size={17} color={c.ink} stroke={3} /></Pressable>
        </Row>
      }>
      {/* opened from the comment button on a card: the conversation comes first */}
      {toComments ? <Comments type="event" id={e.id} /> : null}
      {invite.data && invite.data.status === "unconfirmed" && invite.data.guest_user_id === me.data?.id ? (
        <View style={{ padding: 14, borderRadius: rad.lg, backgroundColor: c.pink, gap: 10 }}>
          <T size={15} weight="bold" asis>{invite.data.host.full_name.split(" ")[0]} added you as their guest</T>
          <T size={13.5} color={c.pinkInk}>confirm so the organizers know you're really coming</T>
          <Row gap={8}>
            <Button small kind="outline" icon="close" label="can't make it" style={{ flex: 1 }} onPress={async () => { try { await api.answerGuestInvite(invite.data!.id, false); toast("okay · they've been told"); invite.refetch(); } catch (er) { toast(friendlyError(er)); } }} />
            <Button small label="i'm coming" style={{ flex: 1 }} onPress={async () => { try { await api.answerGuestInvite(invite.data!.id, true); toast("confirmed · it's in your plans"); invite.refetch(); people.refetch(); qcEv.invalidateQueries({ queryKey: ["feed"] }); } catch (er) { toast(friendlyError(er)); } }} />
          </Row>
        </View>
      ) : null}
      {e.video_path ? <Clip uri={publicUrl("media", e.video_path)!} /> : null}
      <View style={{ gap: 3, marginTop: 6 }}>
        {/* the picture or flyer, whole and full screen. it sits just above the title, over the picture's corner (the
            picture itself is under the page, so it can't take a tap) */}
        {e.cover_path ? (
          <Pressable accessibilityLabel="See the picture full screen" onPress={() => { trackItem(`event:${e.id}`, "enlarge"); openPhoto(publicUrl("media", e.cover_path)!); }} hitSlop={8}
            style={{ position: "absolute", right: 0, top: -76, height: 34, paddingHorizontal: 12, borderRadius: 17, backgroundColor: "rgba(20,14,10,0.42)", flexDirection: "row", alignItems: "center", gap: 6, zIndex: 5 }}>
            <Icon name="expand" size={14} color={fx.cream} stroke={2.4} /><T size={12.5} weight="semi" color={fx.cream}>full picture</T>
          </Pressable>
        ) : null}
        <T size={26} weight="display" asis style={{ marginBottom: 6 }}>{e.title}</T>
        {ended ? <T size={14.5} weight="bold" color={c.muted2} asis>happened {new Date(e.starts_at).toLocaleDateString("en", { weekday: "long", month: "short", day: "numeric" }).toLowerCase()}</T>
          : liveNow ? <Row gap={7}><LiveDot /><T size={14.5} weight="bold" color={c.roseInk}>happening now</T></Row>
          : series ? <T size={14.5} weight="bold" color={c.roseInk}>{e.dates!.length} dates</T> : <T size={14.5} weight="bold" color={c.roseInk}>{when(e.starts_at)}</T>}
        {series && nextDate ? <T size={14.5} color={c.muted2} asis>next {new Date(nextDate.starts_at).toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric" }).toLowerCase()}{e.location_name ? ` · ${e.location_name}` : ""}</T> : null}
        {e.location_name && !series ? <T size={14.5} asis color={c.muted2} onPress={() => e.lat && Linking.openURL(`http://maps.apple.com/?ll=${e.lat},${e.lng}&q=${encodeURIComponent(e.location_name!)}`)}>{e.location_name}</T> : null}
        {e.is_online && e.link && mine === "going" ? <T size={14} weight="bold" onPress={() => Linking.openURL(e.link!)} style={{ textDecorationLine: "underline" }}>join online</T> : null}
        {e.meet_at ? <Row gap={6}><Icon name="walk" size={13} color={c.muted2} /><T size={14} weight="bold" asis style={{ flex: 1 }}>meet at {e.meet_at}</T></Row> : null}
        {e.directions ? <T size={13.5} asis color={c.muted2}>how to find it · {e.directions}</T> : null}
        {e.rain_location ? <T size={13.5} asis color={c.muted2}>if it rains · {e.rain_location}</T> : null}
        {e.virtual_link && mine === "going" ? <T size={14} weight="bold" onPress={() => Linking.openURL(e.virtual_link!)} style={{ textDecorationLine: "underline" }}>watch from home</T> : e.virtual_link ? <T size={13.5} color={c.muted2}>there's a link to watch from home · rsvp to get it</T> : null}
        {(e.ticket_cents ?? 0) > 0 ? (
          // the price, and paying the way the club takes it (student account, venmo, or cash at the door)
          <Row gap={10} style={{ marginTop: 2 }}>
            <T size={14.5} weight="bold" color={c.money} style={{ flex: 1 }}>${((e.ticket_cents ?? 0) / 100).toFixed((e.ticket_cents ?? 0) % 100 ? 2 : 0)} · tickets{tix.data?.charge ? ` · ${api.payStatusLabel(tix.data.charge.method, tix.data.charge.status, tix.data.acct_label ?? undefined)}` : ""}</T>
            {e.org_id && tix.data?.methods.length ? <Pressable accessibilityRole="button" onPress={() => setPayOpen(true)} style={({ pressed }) => ({ height: 34, paddingHorizontal: 14, borderRadius: rad.sm, justifyContent: "center", ...pol(c, tix.data?.charge ? c.soft : c.ink), opacity: pressed ? 0.8 : 1 })}><T size={13.5} weight="bold" color={tix.data?.charge ? c.ink : c.bg}>{tix.data?.charge ? "details" : "pay"}</T></Pressable> : null}
          </Row>
        ) : null}
        {e.ticket_link ? <T size={13.5} weight="bold" onPress={() => Linking.openURL(e.ticket_link!)} style={{ textDecorationLine: "underline" }}>get tickets</T> : null}
        {e.signup_form ? <T size={13.5} weight="bold" onPress={() => Linking.openURL(e.signup_form!)} style={{ textDecorationLine: "underline" }}>open the sign-up form</T> : null}
        {e.highlights?.length || e.perks?.raffle ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
            {(e.highlights ?? []).map((h, i) => { const col = [c.butter, c.blue, c.pink, c.tan][i % 4]; return <View key={h} style={{ height: 28, paddingHorizontal: 11, borderRadius: rad.sm, justifyContent: "center", backgroundColor: col + "8C", borderWidth: 1, borderColor: col }}><T size={13} weight="bold">{h}</T></View>; })}
            {e.perks?.raffle && e.perks.prizes?.length ? <Tag bg={c.lav + "8C"}>raffle · {e.perks.prizes.map((p) => p.n).join(", ")}</Tag> : null}
          </View>
        ) : null}
        {/* your week: says whether you're free then when it knows your schedule; tap for the week itself */}
        {ended ? null : <Pressable accessibilityRole="button" onPress={() => router.push("/schedule")} style={({ pressed }) => ({ alignSelf: "flex-start", marginTop: 6, height: 30, paddingLeft: 9, paddingRight: 8, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 6, ...pol(c, pressed ? c.line : c.soft)})}>
          <Icon name="cal" size={13} color={fits === false ? c.roseInk : c.ink} />
          <T size={12.5} weight="bold" color={fits === false ? c.roseInk : c.ink}>{fits === true ? "you're free then" : fits === false ? "overlaps something in your week" : "see if this fits your week"}</T>
          <Icon name="chevron" size={10} color={c.muted} stroke={2.6} />
        </Pressable>}
      </View>
      {/* opened from inside its org (?space=1): the event's own space comes first, right under the name, date and place,
          so it reads as the event's board and not as the public preview (Dec 21) */}
      {spaceFirst ? <View style={{ gap: 10, marginTop: 4 }}><T size={13} weight="black" color={c.muted2}>event space</T><EventSpace event={e} canEdit={canEdit} empty /></View> : null}
      {oneDate ? (
        <Pressable accessibilityRole="link" onPress={() => router.replace(`/event/${base.id}` as never)} style={({ pressed }) => ({ alignSelf: "flex-start", height: 30, paddingHorizontal: 11, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 6, ...polished(c), opacity: pressed ? 0.8 : 1 })}>
          <Icon name="layers" size={13} color={c.ink} /><T size={12.5} weight="bold" asis lines={1}>part of {base.title} · {base.dates?.length} dates</T><Icon name="chevron" size={10} color={c.muted} stroke={2.6} />
        </Pressable>
      ) : null}
      {sharer.data ? (
        <Row gap={10} style={{ padding: 10, borderRadius: rad.md, ...cardFill(c) }}>
          <Avatar name={sharer.data.first} path={sharer.data.avatar_path} id={sharer.data.id} size={32} />
          <T size={14} weight="bold" asis style={{ flex: 1 }}>{sharer.data.first} shared this with you</T>
          <Pressable accessibilityRole="button" onPress={async () => { try { const t = await api.startDm(sharer.data!.id); router.push(`/chat/${t}` as never); } catch (er) { toast(friendlyError(er)); } }}
            style={({ pressed }) => ({ height: 34, paddingHorizontal: 12, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 6, ...polished(c), opacity: pressed ? 0.8 : 1 })}>
            <Icon name="send" size={13} color={c.ink} /><T size={13} weight="bold" asis>message {sharer.data.first}</T>
          </Pressable>
        </Row>
      ) : null}
      {/* what it is, right under when and where */}
      {e.description ? <Rich text={e.description} size={15} /> : null}
      {/* updates from the host: the newest one, small, with the rest a tap away */}
      {(updates.data ?? []).length ? (
        <View style={{ gap: 8, paddingLeft: 12, borderLeftWidth: 3, borderLeftColor: c.rose }}>
          {(allUpd ? updates.data! : updates.data!.slice(0, 1)).map((u) => (
            <View key={u.id} style={{ gap: 1 }}>
              <Row gap={6}><Icon name="megaphone" size={12} color={c.roseInk} /><T size={12} weight="bold" color={c.roseInk} asis>update from {host} · {ago(u.created_at)}</T></Row>
              <T size={14.5} asis>{u.body}</T>
            </View>
          ))}
          {updates.data!.length > 1 ? <T size={12.5} weight="bold" color={c.muted2} onPress={() => setAllUpd(!allUpd)}>{allUpd ? "show less" : `${updates.data!.length - 1} earlier ${updates.data!.length === 2 ? "update" : "updates"}`}</T> : null}
        </View>
      ) : null}
      {/* the event's own space: the host's sections (schedule with what's on now, lineup or map, links, contacts, a
          checklist). see src/components/EventSpace.tsx */}
      {spaceFirst ? null : <EventSpace event={e} canEdit={canEdit} />}
      {ended ? (
        <View style={{ padding: 14, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, gap: 10 }}>
          {mine === "going" || myRow?.checked_in_at ? (
            <>
              <Row gap={8}>
                <Tag bg={c.sage} icon="check">you went</Tag>
                <T size={15} weight="black">{myRating.data ? "thanks · that helps" : "how was it?"}</T>
              </Row>
              {!myRating.data && !canEdit ? <RateThumbs onRate={async (s2) => { try { await api.howWasIt(e.id, s2); myRating.refetch(); qcEv.setQueryData(["eventToRate"], null); qcEv.invalidateQueries({ queryKey: ["eventToRate"] }); } catch (er) { toast(friendlyError(er)); } }} /> : null}
              {myRating.data && myRating.data >= 4 ? <Button small kind="soft" label="want to help with the next one?" onPress={async () => {
                try {
                  if (e.org_id) await api.writeToOrg(e.org_id, `i went to ${e.title} and i'd like to help with the next one`);
                  else if (e.host_user_id) await api.sendMessage(await api.startDm(e.host_user_id), `i went to ${e.title} and i'd like to help with the next one`);
                  toast("sent · the hosts will reach out");
                } catch (er) { toast(friendlyError(er)); }
              }} /> : null}
            </>
          ) : (
            <View style={{ gap: 2 }}><T size={15} weight="black">this one's over</T><T size={13} color={c.muted2} asis>{host} puts on more · follow along so you catch the next one</T></View>
          )}
          <Pressable onPress={() => (e.org ? router.push(`/org/${e.org.id}`) : e.host && router.push(api.hostPath(e.host) as never))} style={({ pressed }) => ({ height: 40, borderRadius: rad.sm, ...polished(c), alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 6, backgroundColor: pressed ? c.press : "transparent" })}>
            <T size={13.5} weight="bold" asis>what's next from {host}</T><Icon name="chevron" size={11} color={c.ink} stroke={2.6} />
          </Pressable>
        </View>
      ) : mine === "saved" && !started && new Date(e.starts_at).getTime() - Date.now() < 24 * 3600e3 ? (
        // saved and it's soon: the same quick question as the home card
        <View style={{ padding: 14, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, gap: 10 }}>
          <T size={15} weight="black">still going?</T>
          <Row gap={8}>
            <Pressable accessibilityRole="button" onPress={async () => { try { await api.rsvp(e.id, "not_going"); people.refetch(); toast("got it · we'll let them know"); } catch (er) { toast(friendlyError(er)); } }} style={({ pressed }) => ({ flex: 1, height: 40, borderRadius: rad.sm, ...polished(c), opacity: pressed ? 0.8 : 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, transform: [{ scale: pressed ? 0.985 : 1 }] })}><Icon name="close" size={11} color={c.ink} stroke={2.6} /><T size={14} weight="bold">can't make it</T></Pressable>
            <Pressable accessibilityRole="button" onPress={() => set("going")} style={({ pressed }) => ({ flex: 1, height: 40, borderRadius: rad.sm, backgroundColor: c.grey3, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, transform: [{ scale: pressed ? 0.985 : 1 }] })}><Icon name="check" size={14} color={c.ink} stroke={2.6} /><T size={14} weight="bold">still going</T></Pressable>
          </Row>
        </View>
      ) : mine === "going" ? (
        // going: one row with your own picture on it. going already keeps it on your calendar, so "saved" steps aside
        changing ? (
          <Row gap={8}>
            <Pressable accessibilityRole="button" onPress={async () => { setChanging(false); try { await api.rsvp(e.id, "not_going"); people.refetch(); toast("got it · we'll let them know"); } catch (er) { toast(friendlyError(er)); } }} style={({ pressed }) => ({ flex: 1, height: 44, borderRadius: rad.md, alignItems: "center", justifyContent: "center", ...polished(c), ...(pressed ? { backgroundColor: c.press } : null) })}><T size={14} weight="bold">can't go now</T></Pressable>
            <Pressable accessibilityRole="button" onPress={() => { setChanging(false); set("saved"); }} style={({ pressed }) => ({ flex: 1, height: 44, borderRadius: rad.md, alignItems: "center", justifyContent: "center", ...polished(c), ...(pressed ? { backgroundColor: c.press } : null) })}><T size={14} weight="bold">just keep it saved</T></Pressable>
            <Pressable accessibilityLabel="Keep going" hitSlop={8} onPress={() => setChanging(false)} style={{ width: 44, height: 44, borderRadius: rad.md, ...pol(c, c.soft), alignItems: "center", justifyContent: "center" }}><Icon name="close" size={12} color={c.ink} stroke={2.6} /></Pressable>
          </Row>
        ) : (
          <Pressable accessibilityRole="button" accessibilityLabel="You're going. Change" onPress={() => setChanging(true)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, height: 52, paddingLeft: 8, paddingRight: 16, borderRadius: rad.md, ...cardFill(c), opacity: pressed ? 0.8 : 1 })}>
            <View>
              <Avatar name={(me.data)?.full_name ?? "you"} path={(me.data)?.avatar_path} id={(me.data)?.id} size={38} />
              <View style={{ position: "absolute", right: -3, bottom: -3, width: 18, height: 18, borderRadius: 9, backgroundColor: c.ink, borderWidth: 2, borderColor: c.pink, alignItems: "center", justifyContent: "center" }}><Icon name="check" size={9} color={c.bg} stroke={3.2} /></View>
            </View>
            <View style={{ flex: 1 }}><T size={15} weight="black">you're going</T><T size={12} color={c.muted2}>it's on your calendar{going.length > 1 ? ` · with ${going.length - 1} other${going.length === 2 ? "" : "s"}` : ""}</T></View>
            <T size={13.5} weight="bold" color={c.roseInk}>change</T>
          </Pressable>
        )
      ) : (
      <Row gap={8}>
        <Pressable accessibilityRole="button" onPress={() => set(mine ? null : "saved")} style={({ pressed }) => ({ flex: 1, height: 44, borderRadius: rad.md, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, ...polished(c), opacity: pressed ? 0.8 : 1 })}>
          {/* saved shows as a filled bookmark, not a colour: the dark button beside it is "i'm going" */}
          <Icon name="save" size={15} color={c.ink} solid={!!mine} /><T size={14} weight="bold">{mine ? "saved" : "save"}</T>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => set("going")} style={({ pressed }) => ({ flex: 1.45, height: 44, borderRadius: rad.md, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, ...pol(c, c.ink), opacity: pressed ? 0.8 : 1 })}>
          <Icon name="check" size={15} color={c.bg} stroke={2.4} /><T size={14} weight="bold" color={c.bg}>i'm going</T>
        </Pressable>
      </Row>
      )}
      {series ? <T size={12.5} color={c.muted2}>save it and you can invite friends · if a friend saves it too, you'll see them</T> : null}
      {/* a second way to come: a set number of spots to pitch, perform or play, next to plain "i'm going" */}
      {oneDate ? null : <EventPart eventId={e.id} canEdit={canEdit} past={ended || started} onChange={() => people.refetch()} />}
      {/* hosts, after it's over: the turnout as a story overlay */}
      {canEdit && ended && going.length >= 3 ? <Button kind="soft" icon="share" label="share how it went" onPress={() => openOverlay({ kicker: "people came to", n: String(going.length), title: e.title, sub: `hosted by ${host}`.toLowerCase(), photo: publicUrl("media", e.cover_path) ?? null, look: "big", context: "your event" })} /> : null}
      <SpottedBy event={e} />
      <EventSchedule event={e} focus={dateParam} host={canEdit} />
      {/* hosts can fold their other events into this one, so a run of trips becomes one post with a schedule */}
      {canEdit && !past ? <CombineEvents eventId={e.id} series={(e.dates?.length ?? 0) > 1} /> : null}
      {rows.length ? (
        <Card style={{ borderRadius: rad.md }} onPress={() => setWhoOpen(true)}>
          <Row><Faces names={going.slice(0, 3).map((r) => r.user.full_name)} paths={going.slice(0, 3).map((r) => r.user.avatar_path)} size={28} />
            <T size={14} weight="bold" asis style={{ flex: 1 }}>{proofLine(going.map((r) => r.user.full_name), going.length, ended ? "went" : "going") || `${rows.length} saved`}</T></Row>
          <T size={12.5} color={c.muted2}>{going.length} {ended ? "went" : "going"} · {rows.length} saved{e.capacity ? (e.capacity - going.length > 0 ? ` · ${e.capacity - going.length} spots left` : e.signup_required ? " · full · sign up for the waitlist" : " · full") : ""}</T>
        </Card>
      ) : !ended && !started && !canEdit ? <View style={{ paddingVertical: 4 }}><DuckSays spot="noneGoing" size="sm" center={false} /></View> : null}
      {went.data && went.data.loved + went.data.ok + went.data.no > 0 ? (
        <View style={{ borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, padding: 12, gap: 8 }}>
          <T size={13.5} weight="bold">how it went <T size={12.5} color={c.muted2}>· only you and your officers see this</T></T>
          <Row gap={8}>
            {([[went.data.no, "meh", 1], [went.data.ok, "good", 2], [went.data.loved, "loved it", 3]] as [number, string, 1 | 2 | 3][]).map(([n, l, lv]) => (
              <View key={l} style={{ flex: 1, paddingVertical: 9, borderRadius: rad.md, backgroundColor: c.soft, alignItems: "center", gap: 2 }}><Face level={lv} size={20} /><T size={20} weight="display">{n}</T><T size={11.5} weight="bold" color={c.muted2}>{l}</T></View>
            ))}
          </Row>
        </View>
      ) : null}
      {canEdit ? (
        <Card>
          <T size={13} weight="black" color={c.muted2}>host tools</T>
          {checkinOpen && code ? (
            <View style={{ alignItems: "center", gap: 2, paddingVertical: 6 }}>
              <T size={12.5} color={c.muted2}>show this code at the door</T>
              <T size={44} weight="display" style={{ letterSpacing: 8 }}>{shown}</T>
              {live_code.data?.rotating ? <T size={12} weight="bold" color={c.muted2}>new code in {live_code.data.secs ?? 30}s · so it can't be texted around</T> : null}
              <Pressable accessibilityLabel="Show the code big" onPress={() => setQrBig("door")} style={{ marginTop: 8 }}><QR value={`https://${domain}/event/${e.id}?code=${shown}`} size={170} /></Pressable>
              <Row gap={12} style={{ marginTop: 6 }}>
                <Pressable hitSlop={6} onPress={async () => { try { await api.setCheckinRotating(e.id, !live_code.data?.rotating); live_code.refetch(); } catch (er) { toast(friendlyError(er)); } }}>
                  <T size={12.5} weight="bold" color={c.roseInk}>{live_code.data?.rotating ? "keep one code (for a printed sign)" : "change it every 30 seconds"}</T>
                </Pressable>
                <Pressable hitSlop={6} onPress={() => setScanOpen(true)}><T size={12.5} weight="bold" color={c.roseInk}>scan passes</T></Pressable>
              </Row>
              <T size={12} color={c.muted2}>or let them scan this with their camera · tap it to fill the screen</T>
            </View>
          ) : null}
          {/* the one thing you do at the door gets the button; everything else is a small tile, four across */}
          <Button small kind={checkinOpen ? "outline" : "ink"} icon="check" label={checkinOpen ? (code ? "close check-in" : "show the door code") : "open check-in"} onPress={async () => {
            try {
              if (checkinOpen && code) { await api.closeCheckin(e.id); setCode(null); } else setCode(await api.openCheckin(e.id));
              ev.refetch(); checkedIn.refetch();
            } catch (er) { toast(friendlyError(er)); }
          }} />
          <Row gap={8}>
            {([
              ...(e.org_id ? [{ icon: "list" as const, label: "plan", go: () => router.push(`/org/workspace/${e.org_id}?tab=events&event=${e.id}` as never) }] : []),
              { icon: "edit", label: "edit", go: () => router.push({ pathname: "/edit", params: { kind: "event", id: e.id } } as never) },
              { icon: "megaphone", label: live ? "heads-up" : "update", go: () => setUpd(true) },
              { icon: "share", label: "flyer", go: () => router.push(`/flyer/${e.id}`) },
              { icon: "poll", label: "live vote", go: () => { setVq(""); setVopts(["", ""]); setVoteOpen(true); } },
              { icon: "camera", label: "album", go: () => router.push(`/recap/${e.id}`) },
            ] as const).map((t) => (
              <Pressable key={t.label} accessibilityRole="button" accessibilityLabel={t.label} onPress={t.go} style={({ pressed }) => ({ flex: 1, height: 62, borderRadius: rad.md, alignItems: "center", justifyContent: "center", gap: 5, ...(pressed ? { backgroundColor: c.press } : polished(c)) })}>
                <Icon name={t.icon} size={18} color={c.ink} /><T size={12} weight="bold" lines={1}>{t.label}</T>
              </Pressable>
            ))}
          </Row>
          {/* how it's doing: one row of numbers, from opening it to turning up (hosts only) */}
          {stats.data ? (
            <View style={{ flexDirection: "row", borderRadius: rad.md, backgroundColor: c.soft, paddingVertical: 8 }}>
              {([["opened", stats.data.opened], ["shared", stats.data.shared + stats.data.link_opens], ["saved", stats.data.saved], ["going", stats.data.going], ["came", stats.data.came]] as const).map(([label, n], i) => (
                <View key={label} style={{ flex: 1, alignItems: "center", borderLeftWidth: i ? 1 : 0, borderLeftColor: c.div }}>
                  <T size={17} weight="display">{n}</T>
                  <T size={11} weight="bold" color={c.muted2}>{label}</T>
                </View>
              ))}
            </View>
          ) : null}
          {stats.data && !ended ? (() => { const wk = stats.data.going_week.reduce((a, x) => a + x.n, 0); return wk ? <T size={12} color={c.muted2}>{wk} said going this week{stats.data.going_week[6]?.n ? ` · ${stats.data.going_week[6].n} today` : ""}</T> : null; })() : null}
          {/* who's in: a count and a few faces. the full list opens only if you ask for it */}
          {(checkedIn.data?.length ?? 0) || summary.data?.ratings ? (
            <Pressable disabled={!(checkedIn.data?.length)} onPress={() => setSeeIn(!seeIn)} style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 32 }}>
              {checkedIn.data?.length ? <Faces names={checkedIn.data.slice(0, 3).map((x) => x.full_name)} paths={checkedIn.data.slice(0, 3).map((x) => x.avatar_path)} size={24} /> : null}
              <T size={12.5} color={c.muted2} style={{ flex: 1 }}>{checkedIn.data?.length ?? 0} checked in{summary.data?.ratings ? ` · rated ${summary.data.average} by ${summary.data.ratings}` : ""}</T>
              {checkedIn.data?.length ? <T size={12.5} weight="bold" color={c.muted2}>{seeIn ? "hide" : "see who"}</T> : null}
            </Pressable>
          ) : <T size={12.5} color={c.muted2}>nobody's checked in yet</T>}
          {seeIn ? (checkedIn.data ?? []).slice(0, 60).map((x) => (
            <Row key={x.user_id}><Avatar name={x.full_name} path={x.avatar_path} id={x.user_id} size={28} /><T size={14} weight="bold" asis>{x.full_name}</T></Row>
          )) : null}
        </Card>
      ) : null}
      {vote.data ? (() => {
        const v = vote.data!;
        const total = v.results ? v.results.reduce((a, b) => a + b, 0) : 0;
        return (
          <Card>
            <Row gap={7}>{v.open ? <LiveDot size={7} /> : null}<T size={12.5} weight="black" color={v.open ? c.roseInk : c.muted2} style={{ flex: 1 }}>{v.open ? "live vote" : "vote closed"}</T>{v.results ? <T size={12.5} color={c.muted2}>{total} {total === 1 ? "vote" : "votes"}</T> : null}</Row>
            <T size={18} weight="display" asis>{v.question}</T>
            {v.options.map((o, i) => {
              const n = v.results?.[i] ?? 0, mineHere = v.mine === i;
              return (
                <Pressable key={i} disabled={!v.open} accessibilityRole="button" accessibilityLabel={`Vote for ${o}`} onPress={async () => { try { await api.castLiveVote(v.id, i); vote.refetch(); } catch (er) { toast(friendlyError(er)); } }} style={{ minHeight: 46, borderRadius: rad.md, borderWidth: 1.5, borderColor: mineHere ? c.ink : c.line, overflow: "hidden", justifyContent: "center" }}>
                  {v.results ? <View style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${total ? (n / total) * 100 : 0}%`, ...pol(c, mineHere ? c.blue : c.soft)}} /> : null}
                  <Row style={{ paddingHorizontal: 12 }}><T size={15} weight={mineHere ? "black" : "bold"} asis style={{ flex: 1 }}>{o}</T>{v.results ? <T size={14} weight="black" color={c.muted2}>{n}</T> : mineHere ? <Icon name="check" size={16} color={c.ink} /> : null}</Row>
                </Pressable>
              );
            })}
            {v.open && !v.results ? <T size={12} color={c.muted2}>{v.mine === null ? "tap to vote · you can change it until voting closes" : "your vote is in · results show when voting closes"}</T> : null}
            {canEdit ? <Button small kind="soft" icon="eye" label="show on the big screen" onPress={() => router.push(`/vote/${e.id}`)} /> : null}
            {canEdit && v.open ? <Button small kind="outline" label="close voting" onPress={async () => { try { await api.closeLiveVote(v.id); vote.refetch(); } catch (er) { toast(friendlyError(er)); } }} /> : null}
          </Card>
        );
      })() : null}
      {checkinOpen && !canEdit ? (
        myRow?.checked_in_at ? <Card><Row><Icon name="check" color={c.money} /><T size={15} weight="black">you're checked in</T></Row></Card>
          : <Button kind="ink" icon="check" label="check in" onPress={() => setCheckOpen(true)} />
      ) : null}
      {canEdit && e.signup_required ? <HostSignups eventId={e.id} /> : null}
      {inlineC && !toComments ? <Comments type="event" id={e.id} /> : null}
      {/* questions and comments live in their own popup; here, one clear way in */}
      {(() => {
        const list = (comments.data ?? []) as any[];
        const last = list[list.length - 1];
        return (
          <Pressable accessibilityRole="button" onPress={() => { if (!openComments({ type: "event", id: e.id, title: e.title, by: host, body: null })) setInlineC(true); }} style={({ pressed }) => ({ padding: 14, borderRadius: rad.lg, backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: c.div, gap: 8 })}>
            <Row gap={8}>
              <Icon name="chat" size={18} color={c.ink} />
              <T size={15.5} weight="black" style={{ flex: 1 }}>{list.length ? `${list.length} ${list.length === 1 ? "comment" : "comments"}` : ended ? "comments" : "questions? ask here"}</T>
              <Icon name="chevron" size={13} color={c.muted} />
            </Row>
            {last ? <Row gap={8}><Avatar name={last.author?.full_name ?? "?"} path={last.author?.avatar_path} id={last.author?.id} size={24} /><T size={14} asis lines={2} style={{ flex: 1 }}><T size={14} weight="bold" asis>{(last.author?.full_name ?? "").split(" ")[0]} </T>{last.body}</T></Row>
              : <T size={13} color={c.muted2}><T size={13} color={c.muted2}>{ended ? "how it went, photos, shout-outs" : "is it free, can i bring a friend, where exactly"} · </T><T size={13} color={c.muted2} asis>{host}</T> sees these</T>}
          </Pressable>
        );
      })()}
      {started ? <EventPhotos eventId={e.id} canAdd={mine === "going" || !!myRow?.checked_in_at || canEdit} /> : null}
      {/* going alone is the hard part: join a small group of others going and meet up first */}
      {!past && !canEdit ? (
        pod.data?.thread_id ? (
        <View style={{ padding: 14, borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, gap: 10 }}>
          <View style={{ gap: 1 }}>
            {/* what's already happening comes first: people going together catches the eye more than an offer to join */}
            <T size={15} weight="black">{pod.data?.thread_id ? "your group" : (pod.data?.groups ?? 0) > 1 ? `${pod.data!.groups} groups going · join one` : pod.data?.people ? `${pod.data.people} ${pod.data.people === 1 ? "person is" : "people are"} going together · join them` : "going alone? go with a group"}</T>
            <T size={12} color={c.muted2}>{pod.data?.thread_id ? "a chat just for getting there. it closes after the event" : pod.data?.people ? "no one to go with? join a group." : "up to 6. meet first."}</T>
          </View>
          {pod.data?.thread_id && (pod.data.meet_spot || pod.data.meet_at) ? (
            <Pressable accessibilityLabel="Change where the group meets" onPress={() => { setSpot(pod.data?.meet_spot ?? ""); setSpotOpen(true); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 8, padding: 10, borderRadius: rad.sm, ...(pressed ? { backgroundColor: c.press } : polished(c)) })}>
              <Icon name="pin" size={15} color={c.ink} />
              <T size={13.5} weight="bold" asis style={{ flex: 1 }}>meet {pod.data.meet_spot ?? "up"}{pod.data.meet_at ? ` at ${new Date(pod.data.meet_at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).toLowerCase().replace(/\s*([ap]m)/, "$1").replace(":00", "")}` : ""}</T>
              <T size={12.5} weight="bold" color={c.muted2}>change</T>
            </Pressable>
          ) : null}
          {pod.data?.thread_id ? (
            <Row gap={10}>
              <Faces names={pod.data.members.map((m) => m.full_name)} paths={pod.data.members.map((m) => m.avatar_path)} size={30} />
              <T size={13} weight="bold" asis lines={1} style={{ flex: 1 }}>{pod.data.members.length === 1 ? "just you so far" : `${pod.data.members.length} of you`}</T>
              <Pressable onPress={() => router.push(`/chat/${pod.data!.thread_id}`)} style={{ height: 36, paddingHorizontal: 13, borderRadius: rad.sm, ...pol(c, c.ink), justifyContent: "center" }}><T size={13} weight="bold" color={c.bg}>open chat</T></Pressable>
              <T size={12.5} weight="bold" color={c.muted2} onPress={async () => { try { await api.leaveEventPod(e.id); pod.refetch(); qcEv.invalidateQueries({ queryKey: ["threads"] }); } catch (er) { toast(friendlyError(er)); } }}>leave</T>
            </Row>
          ) : null}
        </View>
        ) : (
        <Row gap={10} style={{ paddingHorizontal: 2 }}>
          <Icon name="people" size={16} color={c.muted2} />
          <T size={13} color={c.muted2} asis lines={1} style={{ flex: 1 }}>{(pod.data?.groups ?? 0) > 1 ? `${pod.data!.groups} groups going together` : pod.data?.people ? `${pod.data.people} going together` : "going alone? go with a group"}</T>
            <Pressable accessibilityRole="button" disabled={podBusy} onPress={async () => { setPodBusy(true); try { await api.joinEventPod(e.id); await pod.refetch(); people.refetch(); qcEv.invalidateQueries({ queryKey: ["threads"] }); toast("you're in a group · say hi in the chat"); } catch (er) { toast(friendlyError(er)); } finally { setPodBusy(false); } }}
              style={({ pressed }) => ({ height: 30, paddingHorizontal: 12, borderRadius: rad.sm, ...(pressed ? { backgroundColor: c.press } : polished(c)), alignItems: "center", justifyContent: "center", opacity: podBusy ? 0.6 : 1 })}>
              <T size={13} weight="bold">{pod.data?.people ? "join them" : "find me a group"}</T>
            </Pressable>
        </Row>
        )
      ) : null}
      {/* the link: opens this event for anyone, with or without the app */}
      <Row gap={8} style={{ paddingHorizontal: 2 }}>
        <Icon name="link" size={15} color={c.muted2} />
        <T size={13} color={c.muted2} asis lines={1} style={{ flex: 1 }}>{link.replace("https://", "").split("?")[0]}</T>
        <Pressable accessibilityRole="button" accessibilityLabel="Copy a message for the group chat" onPress={async () => { trackItem(`event:${e.id}`, "share"); const msg = groupChatText({ title: e.title, when: when(e.starts_at), where: e.location_name }, chatFacts.data, link); try { await Clipboard.setStringAsync(msg); toast("copied · paste it in the chat"); } catch { Share.share({ message: msg }); } }} style={({ pressed }) => ({ height: 30, paddingHorizontal: 11, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 5, ...(pressed ? { backgroundColor: c.press } : polished(c)) })}>
          <T size={12.5} weight="bold">for the group chat</T>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Copy link" onPress={async () => { trackItem(`event:${e.id}`, "share"); try { await Clipboard.setStringAsync(link); toast("link copied"); } catch { Share.share({ message: link }); } }} style={({ pressed }) => ({ height: 30, paddingHorizontal: 11, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 5, ...(pressed ? { backgroundColor: c.press } : polished(c)) })}>
          <T size={12.5} weight="bold">copy</T>
        </Pressable>
        {canEdit ? <Pressable accessibilityRole="button" accessibilityLabel="Download a QR code for this event" onPress={() => saveQR(link.split("?")[0] + "?s=qr", e.title, link.replace("https://", "").split("?")[0]).catch(() => {})} style={({ pressed }) => ({ height: 30, paddingHorizontal: 11, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 5, ...(pressed ? { backgroundColor: c.press } : polished(c)) })}>
          <Icon name="qr" size={12} color={c.ink} /><T size={12.5} weight="bold">qr</T>
        </Pressable> : null}
        <Pressable accessibilityRole="button" accessibilityLabel="Send to friends" onPress={() => { trackItem(`event:${e.id}`, "share"); setShareOpen(true); }} style={({ pressed }) => ({ height: 30, paddingHorizontal: 11, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 5, ...(pressed ? { backgroundColor: c.press } : polished(c)) })}>
          <Icon name="send" size={12} color={c.ink} /><T size={12.5} weight="bold">send</T>
        </Pressable>
      </Row>
      <Sheet open={scanOpen} onClose={() => setScanOpen(false)} title="scan passes" sub="point at someone's rally pass (you tab → pass) · they're checked in to this event">
        <Scanner on={scanOpen} onLink={async (path) => {
          const m = /^\/u\/([0-9a-f-]{36})\?pass=([0-9a-f]+)/.exec(path);
          if (!m) { toast("that's not a pass"); return; }
          try { const who = await api.hostCheckIn(e.id, m[1], m[2]); toast(`${(who ?? "they").split(" ")[0]} is checked in`); checkedIn.refetch(); } catch (er) { toast(friendlyError(er)); }
          setScanOpen(false); setTimeout(() => setScanOpen(true), 400);   // ready for the next person
        }} />
      </Sheet>
      <QRBig open={!!qrBig} onClose={() => setQrBig(null)} title={e.title}
        value={qrBig === "door" && shown ? `https://${domain}/event/${e.id}?code=${shown}` : `https://${domain}/e/${e.id}`}
        sub={qrBig === "door" ? "scan to check in" : "scan to see it on rally"} />
      <SignUpSheet event={e} open={signOpen} onClose={() => { setSignOpen(false); people.refetch().then((r) => { if (owesTicket && ((r.data ?? []) as any[]).some((x) => (x.user_id ?? x.user?.id) === me.data?.id && x.status === "going")) setPayOpen(true); }); }} />
      <Sheet open={more} onClose={() => setMore(false)}>
        <ActionList items={[
          ...(ended ? [] : [
            { label: "add to my calendar", icon: "cal" as const, onPress: () => { setMore(false); setCal(true); } },
            // for a slide at a meeting or a printed flyer: scanning it opens the event, where they can save it
            { label: "qr code", icon: "qr" as const, onPress: () => { setMore(false); setQrBig("link"); } },
          ]),
          ...(ended ? [{ label: "recap album", icon: "camera" as const, onPress: () => { setMore(false); router.push(`/recap/${e.id}`); } }] : []),
          { label: canMod ? "remove · mods only" : "report", icon: (canMod ? "trash" : "flag") as "flag", danger: true, onPress: () => { setMore(false); setRep(true); } },
        ]} />
        {/* how the link has done (shown to whoever can see it) */}
        {shareStats.data ? (
          <View style={{ flexDirection: "row", gap: 8 }}>
            {([[shareStats.data.opens, "link opens"], [shareStats.data.week, "this week"], [shareStats.data.joined, "said going after"]] as [number, string][]).map(([n, l]) => (
              <View key={l} style={{ flex: 1, padding: 10, borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}><T size={20} weight="display">{n}</T><T size={11.5} color={c.muted2}>{l}</T></View>
            ))}
          </View>
        ) : null}
      </Sheet>
      <Sheet open={spotOpen} onClose={() => setSpotOpen(false)} title="where the group meets" sub="somewhere public and easy to find. everyone in the group is told">
        <Field value={spot} onChangeText={setSpot} placeholder="the union steps" maxLength={80} />
        <Button label="save" onPress={async () => { try { await api.podMeetSet(e.id, spot); setSpotOpen(false); pod.refetch(); toast("moved · the group's been told"); } catch (er) { toast(friendlyError(er)); } }} />
      </Sheet>
      <ReportSheet target={rep ? { type: "event", id: e.id } : null} onClose={() => setRep(false)} />
      <PaySheet target={payOpen ? { kind: "ticket", ref: e.id } : null} onClose={() => setPayOpen(false)} onDone={() => tix.refetch()} />
      <CalendarSheet event={cal ? e : null} onClose={() => setCal(false)} />
      <Sheet open={voteOpen} onClose={() => setVoteOpen(false)} title="live vote" sub="everyone at the event votes from this page · ballots are secret">
        <Field value={vq} onChangeText={setVq} placeholder="e.g. best pitch?" maxLength={120} />
        {vopts.map((o, i) => <Field key={i} value={o} onChangeText={(t) => setVopts(vopts.map((x, j) => (j === i ? t : x)))} placeholder={`option ${i + 1}`} maxLength={60} />)}
        {vopts.length < 12 ? <T size={13} weight="bold" color={c.muted2} onPress={() => setVopts([...vopts, ""])}>add an option</T> : null}
        <Button label="start voting" onPress={async () => {
          const clean = vopts.map((x) => x.trim()).filter(Boolean);
          if (vq.trim().length < 2 || clean.length < 2) { toast("add a question and at least two options"); return; }
          try { await api.startLiveVote(e.id, vq.trim(), clean); setVoteOpen(false); vote.refetch(); toast("voting is open"); } catch (er) { toast(friendlyError(er)); }
        }} />
      </Sheet>
      <Sheet open={whoOpen} onClose={() => setWhoOpen(false)} title="who's in" sub={`${going.length} going · ${rows.length} saved`}>
        {[...going, ...rows.filter((r) => r.status !== "going")].map((r) => (
          <Pressable key={r.user.id} onPress={() => { setWhoOpen(false); router.push(`/u/${r.user.id}`); }} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 }}>
            <Avatar name={r.user.full_name} path={r.user.avatar_path} id={r.user.id} size={36} />
            <T size={15} weight="bold" asis style={{ flex: 1 }}>{r.user.full_name}</T>
            <T size={12.5} weight="black" color={r.status === "going" ? c.roseInk : c.muted2}>{r.status === "going" ? "going" : "saved"}</T>
          </Pressable>
        ))}
      </Sheet>
      <Sheet open={checkOpen} onClose={() => setCheckOpen(false)} title="check in" sub="type the 4-digit code the host is showing">
        <Field value={entry} onChangeText={(v) => setEntry(v.replace(/\D/g, "").slice(0, 4))} keyboardType="number-pad" placeholder="0000" style={{ fontSize: 28, letterSpacing: 8, textAlign: "center" }} />
        <Button label="check in" disabled={entry.length !== 4} onPress={async () => { try { await api.checkIn(e.id, entry); setCheckOpen(false); setEntry(""); people.refetch(); toast("you're checked in"); } catch (er) { toast(friendlyError(er)); } }} />
      </Sheet>
      {/* the same small send sheet as everywhere else: recent people and group chats, search, and one button for other apps */}
      <ShareSheet item={shareOpen ? { title: e.title, link: `/event/${e.id}`, eventId: e.id, outside: link } : null} onClose={() => setShareOpen(false)} />
      <Sheet open={upd} onClose={() => setUpd(false)} title="post an update" sub="goes to everyone saved or going, and shows on the event and in your org's chat">
        <Field value={updText} onChangeText={setUpdText} placeholder="e.g. we moved to the '86 field" multiline maxLength={500} />
        <Button label="post update" loading={updBusy} onPress={async () => { if (updBusy) return; setUpdBusy(true); try { await api.postEventUpdate(e.id, updText.trim()); setUpd(false); setUpdText(""); updates.refetch(); toast("update posted"); } catch (er) { toast(friendlyError(er)); } finally { setUpdBusy(false); } }} disabled={!updText.trim()} />
      </Sheet>
    </SheetScreen>
  );
}

/** For organizers: who signed up, their note, and the guests they're bringing (confirmed or not). */
function HostSignups({ eventId }: { eventId: string }) {
  const c = useColors();
  const q = useQuery({ queryKey: ["eventSignups", eventId], queryFn: () => api.eventSignups(eventId) });
  const rows = q.data?.signups ?? [], guests = q.data?.guests ?? [];
  const conf = guests.filter((g) => g.status === "confirmed" || !g.guest_user_id).length;
  return (
    <Card>
      <Pressable onPress={() => router.push(`/sheet/${eventId}` as never)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 8, padding: 10, borderRadius: rad.md, ...(pressed ? { backgroundColor: c.press } : polished(c)) })}>
        <Icon name="list" size={15} color={c.ink} /><T size={13.5} weight="bold" style={{ flex: 1 }}>open the full sheet · waitlist, waivers, buses, paid</T><Icon name="chevron" size={12} color={c.muted2} />
      </Pressable>
      <Row><T size={13} weight="black" color={c.muted2} style={{ flex: 1 }}>sign-ups · {rows.length}</T>{guests.length ? <T size={12.5} color={c.muted2}>{guests.length} {guests.length === 1 ? "guest" : "guests"} · {guests.length - conf} unconfirmed</T> : null}</Row>
      {!rows.length ? <T size={13.5} color={c.muted2}>nobody yet. share the event to get it moving.</T> : rows.map((r: any) => {
        const gs = guests.filter((g) => g.host_user_id === r.user_id);
        return (
          <View key={r.user_id} style={{ gap: 3, paddingVertical: 6, borderTopWidth: 1, borderColor: c.div }}>
            <Row gap={8}>
              <Avatar name={r.user?.full_name ?? "?"} path={r.user?.avatar_path} id={r.user?.id} size={30} />
              <T size={14.5} weight="bold" asis lines={1} style={{ flex: 1 }}>{r.user?.full_name}</T>
              {r.first_time ? <Tag tone="matters">first time</Tag> : null}
            </Row>
            {r.note ? <T size={13} color={c.muted2} asis>{r.note}</T> : null}
            {gs.map((g) => <T key={g.id} size={13} asis color={c.muted2}>+ {g.name} · <T size={13} weight="bold" color={g.guest_user_id && g.status !== "confirmed" ? c.roseInk : c.money}>{!g.guest_user_id ? "guest, not on rally" : g.status === "confirmed" ? "confirmed" : "unconfirmed"}</T></T>)}
          </View>
        );
      })}
    </Card>
  );
}
