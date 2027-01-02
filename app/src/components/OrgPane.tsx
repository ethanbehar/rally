import { openSettings } from "@/lib/settingsHost";
import * as Clipboard from "expo-clipboard";
import { polished, pol, cardFill, polishedInk } from "@/lib/frost";
import { Tag } from "@/components/Tag";
import { ShareSheet } from "./ShareSheet";
import { LinearGradient } from "expo-linear-gradient";
import { useSwiping } from "./gestures";
import { router } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { friendlyError, publicUrl, supabase } from "@/lib/supabase";
import { Image as ExpoImage } from "expo-image";
import { orgWord } from "@/lib/format";
import { MembersList } from "./MembersList";
import { Alert, Platform, Pressable, Share, TextInput, View } from "react-native";
import { useClubPicture } from "@/components/ClubBasics";
import { fonts, useColors, rad, fx } from "@/lib/theme";
import React, { useEffect, useRef, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useMe, useMyOrgs, useOrg, useOrgLive, useThreads } from "@/hooks/data";
import * as api from "@/lib/api";
import { wsHome, wsPhotos } from "@/lib/api/workspace";
import { MyPlace } from "./PageFaces";
import { when } from "@/lib/format";
import { OrgBanner } from "./OrgBanner";
import { AlbumsFolder } from "./Albums";
import { useBoardNew } from "@/lib/boardSeen";
import { Icon } from "./Icon";
import { ChanIcon } from "./ChanIcon";
import { Avatar, Button, Faces, Row, Sheet, T, useToast } from "./ui";
import { HoldSheet, type HoldItem } from "./HoldSheet";
import { PaySheet, type PayFor } from "./PaySheet";
import type { IconName } from "./Icon";
import { markBoardSeen } from "@/lib/boardSeen";
import { swallowRelease } from "./gestures";

/** An org's home inside social, as in the prototype: banner and logo, members, your role, the officers'
 *  inbox, what's coming up, photo albums, then the channels list below it. */
export function OrgPane({ orgId, part = "top", q: find = "", onQ, boardOn, onBoard, photosOn, onPhotos, onEvents, onChat, chatOn, onChannelsHold, onChannelsFold, onNewProject }: { orgId: string; /** start a project already linked to this org */ onNewProject?: () => void; /** "head" is the banner alone and "body" everything under it, so a screen can pin the banner and scroll the rest */ /** its photos, open beside the list like a channel */ photosOn?: boolean; onPhotos?: () => void; /** its events, the same way */ onEvents?: () => void; /** open a chat (a project) beside the list instead of over everything */ onChat?: (id: string) => void; /** the one that's open */ chatOn?: string | null; part?: "top" | "foot" | "head" | "body"; q?: string; onQ?: (v: string) => void; boardOn?: boolean; onBoard?: () => void; onChannelsHold?: () => void; /** the channels list folded away (or opened again) */ onChannelsFold?: (shut: boolean) => void }) {
  const c = useColors();
  const me = useMe();
  const myOrgs = useMyOrgs();
  const [edit, setEdit] = useState<{ id: string; name: string; orgs: string[] } | null>(null);   // a project being renamed or shared with other orgs
  const [evOpen, setEvOpen] = useState(false);   // the list of what's coming up, from the calendar button by invite (Dec 22)
  const [tapped, setTapped] = useState<string | null>(null);   // a quick tap lifts off before the row can look pressed: hold the look for a beat
  const swiping = useSwiping();   // a row under the finger stops looking pressed once the page starts sliding
  const q = useOrg(orgId);
  const o = q.data?.org;
  const members = ((q.data?.members ?? []) as any[]);
  const mine = members.find((m) => m.user?.id === me.data?.id);
  const officer = !!mine && mine.role !== "member";
  const boardNew = useBoardNew()(orgId);
  const pinId = (o as { pinned_post_id?: string | null } | undefined)?.pinned_post_id ?? null;
  const pinned = useQuery({ queryKey: ["orgPinned", pinId], enabled: !!pinId, staleTime: 120_000, queryFn: async () => (await supabase.from("posts").select("id,title,body").eq("id", pinId!).maybeSingle()).data as { id: string; title: string | null; body: string | null } | null });
  const inbox = useQuery({ queryKey: ["orgInbox", orgId], queryFn: () => api.orgInbox(orgId), enabled: officer });
  const home = useQuery({ queryKey: ["wsHome", orgId], queryFn: () => wsHome(orgId), enabled: officer, staleTime: 60_000 });
  const fam = useQuery({ queryKey: ["orgFamily", orgId], queryFn: () => api.orgFamily(orgId) });
  // following the org puts its board posts and events in your feed (no notifications)
  const follow = useQuery({ queryKey: ["orgFollow", orgId], queryFn: () => api.orgFollow(orgId) });
  const qcPane = useQueryClient();
  const toggleUpdates = async () => {
    const was = follow.data, on = !was?.mine;
    qcPane.setQueryData(["orgFollow", orgId], { count: (was?.count ?? 0) + (on ? 1 : -1), mine: on });
    try { await api.followOrg(orgId, on); toast(on ? "following · its posts show in your feed" : "unfollowed · its posts leave your feed"); } catch (e) { qcPane.setQueryData(["orgFollow", orgId], was); toast(friendlyError(e)); }
  };
  const projects = useQuery({ queryKey: ["orgProjects", orgId], queryFn: () => api.orgProjects(orgId), enabled: !!mine });
  // dues I haven't been marked paid for
  const dues = useQuery({ queryKey: ["orgDues", orgId], queryFn: () => api.orgDues(orgId), enabled: !!mine });
  const charges = useQuery({ queryKey: ["myCharges"], queryFn: api.myCharges, enabled: !!mine });
  const [pay, setPay] = useState<PayFor>(null);
  const qc = useQueryClient();
  const toast = useToast();
  const [about, setAbout] = useState(false), [place, setPlace] = useState(false), pic = useClubPicture(orgId);
  const [shareOrg, setShareOrg] = useState(false);
  const clubUrl = useQuery({ queryKey: ["clubShareUrl", orgId, (me.data)?.ref_code], queryFn: () => api.clubShareUrl({ id: orgId }, (me.data)?.ref_code), enabled: shareOrg }).data;
  const [reviewOpen, setReviewOpen] = useState(false);
  const [people, setPeople] = useState(false);
  const liveAll = useOrgLive();
  const liveNow = liveAll.data?.[orgId] ?? null;
  const findBox = useRef<import("react").ComponentRef<typeof TextInput>>(null);
  const [folded, setFolded] = useState<string[]>([]);
  const foldKey = "rally.orgFold." + orgId;
  useEffect(() => { AsyncStorage.getItem(foldKey).then((v) => setFolded(v ? JSON.parse(v) : [])).catch(() => {}); }, [foldKey]);
  useEffect(() => { onChannelsFold?.(folded.includes("channels")); }, [folded]);   // eslint-disable-line react-hooks/exhaustive-deps
  const fold = (k: string) => setFolded((f) => { const n = f.includes(k) ? f.filter((x) => x !== k) : [...f, k]; AsyncStorage.setItem(foldKey, JSON.stringify(n)).catch(() => {}); return n; });
  // what you're holding: everything in the org's column has a hold menu, in the same sheet as a channel's
  const [hold, setHoldRaw] = useState<null | { title: string; sub?: string; pic?: React.ReactNode; groups: HoldItem[][] }>(null);
  const setHold = (x: typeof hold) => { if (x) swallowRelease(); setHoldRaw(x); };
  const qcAll = useQueryClient();
  const pics = (useThreads().data ?? []).find((t) => t.org_id === orgId && t.photos);
  const elections = useQuery({ queryKey: ["elections", orgId], queryFn: () => api.elections(orgId), enabled: about && !!mine });
  const voting = (elections.data ?? []).some((e) => e.open);
  if (!o) return part === "foot" || part === "body" ? null : <View style={{ height: 120 }} />;
  // a vote only while there is one: running elections is in the dashboard (Jan 2)
  const things: [string, IconName, string, string][] = [...(voting ? [["elections", "poll", "vote now", `/org/elections/${o.id}`]] : []), ...(mine?.role === "member" ? [["meeting notes", "edit", "", `/org/notes/${o.id}`]] : []), ...(o.kind === "greek" ? [["house calendar", "cal", "", `/org/house/${o.id}`]] : [])] as [string, IconName, string, string][];
  const page = (o.page ?? {}) as api.OrgPage;
  const logo = (n = 44) => <Avatar name={o.name} path={o.logo_path} id={o.id} size={n} square bg={o.color} />;
  const tile = (icon: IconName) => <View style={{ width: 44, height: 44, borderRadius: rad.md, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}><Icon name={icon} size={20} color={c.ink} /></View>;
  // copies just the link, nothing around it, so it pastes cleanly into a browser or a bio
  const copy = async (url: string | Promise<string>) => { try { await Clipboard.setStringAsync(await url); toast("link copied"); } catch { toast("couldn't copy the link"); } };
  const ref = (me.data)?.ref_code as string | undefined;
  const site = `https://${process.env.EXPO_PUBLIC_DOMAIN}`;
  // sharing an org: to friends and chats here on rally first, with the link out to other apps in the same sheet
  const invite = () => setShareOrg(true);
  const holdOrg = () => setHold({ title: o.name, sub: `${members.length} member${members.length === 1 ? "" : "s"}${mine ? ` · you're ${mine.title ?? mine.role}` : ""}`, pic: logo(), groups: [
    [{ label: "invite people", icon: "addfriend", onPress: invite }, { label: "copy link", icon: "link", onPress: () => copy(api.clubShareUrl(o, ref)) }],
    ...((officer && onChannelsHold) || (mine && onNewProject) ? [[
      ...(officer && onChannelsHold ? [{ label: "add a channel", icon: "plus", onPress: onChannelsHold } as HoldItem] : []),
    ]] : []),
    [{ label: "mark all read", icon: "eye", onPress: async () => {
      try { const ts = ((qcAll.getQueryData(["threads"]) ?? []) as api.ThreadRow[]).filter((t) => t.org_id === o.id && t.unread); await Promise.all(ts.map((t) => api.markRead(t.id))); await markBoardSeen(o.id); qcAll.invalidateQueries({ queryKey: ["threads"] }); toast("all caught up"); } catch (e) { toast(friendlyError(e)); }
    } }],
    [{ label: `about the ${orgWord(o)}`, icon: "layers", onPress: () => setAbout(true) }, { label: `${orgWord(o)} page`, icon: "list", onPress: () => router.push(`/org/${o.id}`) }, ...(officer ? [{ label: "dashboard", icon: "briefcase", onPress: () => router.push(`/org/workspace/${o.id}` as never) } as HoldItem] : [])],
    // rally's own account isn't one you leave: being on the team is what puts you in it
    ...(mine && mine.role !== "owner" && !((o as any).is_rally || String((o as any).slug ?? "").startsWith("rally-team-")) ? [[{ label: "leave the org", icon: "close", danger: true, onPress: () => Alert.alert(`leave ${o.name}?`, mine.role === "officer" ? "you're an officer here. leaving drops that too, and someone would have to add you back." : "you'll leave its chats. you can join again later.", [{ text: "stay", style: "cancel" as const }, { text: "leave", style: "destructive" as const, onPress: async () => { try { await api.leaveOrg(o.id); qcAll.invalidateQueries({ queryKey: ["myOrgs"] }); qcAll.invalidateQueries({ queryKey: ["threads"] }); qcAll.invalidateQueries({ queryKey: ["org", o.id] }); toast(`you left ${o.name}`); } catch (e) { toast(friendlyError(e)); } } }]) } as HoldItem]] : []),
  ] });
  const events = (((q.data)?.events ?? []) as any[]).filter((e) => !api.eventOver(e)).slice(0, 6);
  // the top of the page always points at one event: what's on now, or else the next one in the coming two weeks
  const nextUp = events.find((e) => new Date(e.starts_at).getTime() > Date.now() && new Date(e.starts_at).getTime() < Date.now() + 14 * 864e5);
  const live: { now: boolean; next?: boolean; going: number; event: { id: string; title: string; starts_at: string; location_name: string | null } } | null =
    liveNow ?? (nextUp ? { now: false, next: true, going: 0, event: nextUp } : null);
  const role = mine ? mine.title ?? (mine.role === "owner" ? "president" : mine.role === "officer" ? "officer" : "member") : null;
  // questions nobody's answered, expenses to approve, and my own tasks that are due
  const alerts = (inbox.data ?? []).filter((m) => !m.reply && !m.handled_at).length + (home.data ? home.data.today.requests + home.data.tasks.mine.filter((t) => t.due_on && t.due_on <= new Date(Date.now() + 864e5).toLocaleDateString("en-CA")).length : 0);
  const head = (k: string, title: string, extra: HoldItem[] = []) => {
    const shut = folded.includes(k);
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={`${title}, ${shut ? "folded" : "open"}`} onPress={() => fold(k)} delayLongPress={200}
        onLongPress={() => setHold({ title, groups: [[{ label: shut ? "show it" : "fold it away", icon: "chevron", onPress: () => fold(k) }, ...extra]] })}
        style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 5, marginTop: 10, marginHorizontal: 2, paddingLeft: 8, height: 30, borderRadius: rad.sm, backgroundColor: pressed && !swiping ? c.press : "transparent" })}>
        <T size={13.5} weight="bold" color={c.muted2}>{title}</T>
        <View style={{ transform: [{ rotate: shut ? "0deg" : "90deg" }] }}><Icon name="chevron" size={10} color={c.muted2} stroke={2.6} /></View>
      </Pressable>
    );
  };
  if (part === "foot") return null;   // the albums moved into "photos", under the board
  return (
    <View>
      {/* the banner carries the org: its logo, name, who's in it and your role sit on the picture, over a soft shade
          (Dec 11), so the column starts with the org rather than a strip of photo above plain text */}
      {part !== "body" ? <Pressable accessibilityLabel={`About ${o.name}`} onPress={() => setAbout(true)} onLongPress={holdOrg} delayLongPress={200}>
        <View style={{ height: 150, marginLeft: -8, marginRight: -12, marginTop: -4, borderTopLeftRadius: rad.lg, borderTopRightRadius: rad.lg, overflow: "hidden", backgroundColor: c.soft }}>
          <OrgBanner org={o} banner={page.banner_path} />
          <LinearGradient pointerEvents="none" colors={["rgba(30,20,15,0)", "rgba(30,20,15,0.12)", "rgba(30,20,15,0.72)"]} locations={[0, 0.4, 1]} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
          <View style={{ position: "absolute", left: 12, right: 16, bottom: 10, flexDirection: "row", alignItems: "flex-end", gap: 10 }}>
            <View style={{ borderRadius: Math.round(46 * 0.28) + 2, borderWidth: 2, borderColor: "rgba(255,246,232,0.42)", shadowColor: "#140E0A", shadowOpacity: 0.28, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } }}><Avatar name={o.name} path={o.logo_path} id={o.id} size={46} square bg={o.color} /></View>
            <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
              <Row gap={5}><T size={19} weight="black" color={fx.cream} asis lines={1} style={{ flexShrink: 1, textShadowColor: "rgba(20,14,10,0.35)", textShadowRadius: 6 }}>{o.name}</T><Icon name="chevron" size={12} color={fx.cream} stroke={2.6} /></Row>
              <Row gap={8}>
                <Pressable hitSlop={8} accessibilityLabel={`${members.length} members`} onPress={() => setPeople(true)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 6, opacity: pressed ? 0.8 : 1 })}>
                  <Faces names={members.slice(0, 3).map((m) => m.user.full_name)} paths={members.slice(0, 3).map((m) => m.user.avatar_path)} size={18} />
                  <T size={12.5} weight="semi" color={fx.cream}>{members.length} member{members.length === 1 ? "" : "s"}</T>
                </Pressable>
                <View style={{ flex: 1 }} />
                {/* your role: a glass tag on the picture, on the same line as who's in it */}
                {mine ? (
                  <Pressable hitSlop={6} onPress={() => router.push(officer ? `/org/workspace/${o.id}` : `/org/${o.id}`)} style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}>
                    <Tag tone="glass">{role}</Tag>
                  </Pressable>
                ) : null}
              </Row>
            </View>
          </View>
        </View>
      </Pressable> : null}
      {/* everything under the banner: it scrolls, the banner above it stays put (part "head" draws only the banner) */}
      {part !== "head" ? <>
      {/* an event on now or within the hour: right here at the top, whatever's folded below */}
      {/* a new org: one slim line saying where it stands; tap it for what that means */}
      {o.status === "pending" && mine && mine.role !== "member" ? (
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: reviewOpen }} onPress={() => setReviewOpen(!reviewOpen)} style={({ pressed }) => ({ marginHorizontal: 4, marginTop: 10, paddingHorizontal: 11, paddingVertical: 9, borderRadius: rad.md, gap: 4, ...cardFill(c), opacity: pressed ? 0.8 : 1})}>
          <Row gap={8}><Icon name="clock" size={14} color={c.ink} /><T size={13.5} weight="bold" style={{ flex: 1 }}>waiting on review</T><Tag tone="now">new org</Tag><View style={{ transform: [{ rotate: reviewOpen ? "-90deg" : "90deg" }] }}><Icon name="chevron" size={10} color={c.muted2} /></View></Row>
          {reviewOpen ? <T size={12.5} color={c.muted2}>rally's team checks new orgs before they show in campus search. people with your link can already join.</T> : null}
          {reviewOpen ? <Row gap={5}><Icon name="eye" size={11} color={c.muted} /><T size={11.5} color={c.muted} style={{ lineHeight: 14 }}>only officers see this</T></Row> : null}
        </Pressable>
      ) : null}
      {live ? (
        <Pressable accessibilityLabel={`${live.now ? "Happening now" : live.next ? "Next up" : "Starting soon"}: ${live.event.title}`} onPress={() => router.push(`/event/${live.event.id}?space=1`)}
          style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, marginHorizontal: 4, marginTop: 10, padding: 10, borderRadius: rad.md, ...cardFill(c), ...(live.now ? { borderColor: c.oxblood } : null), opacity: pressed && !swiping ? 0.8 : 1 })}>
          <View style={{ width: 34, height: 34, borderRadius: rad.sm, ...pol(c, live.now ? c.rose : c.soft), alignItems: "center", justifyContent: "center" }}><Icon name="cal" size={16} color={live.now ? fx.cream : c.ink} /></View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <T size={12} weight="black" color={live.now ? c.roseInk : c.muted2}>{live.now ? "happening now" : live.next ? `next up · ${when(live.event.starts_at)}` : `starts ${when(live.event.starts_at)}`}</T>
            <T size={14.5} weight="bold" asis lines={1}>{live.event.title}</T>
            {live.event.location_name || live.going ? <T size={12} color={c.muted2} asis lines={1}>{[live.event.location_name, live.going ? `${live.going} going` : null].filter(Boolean).join(" · ")}</T> : null}
          </View>
          <Icon name="chevron" size={12} color={c.muted2} />
        </Pressable>
      ) : null}
      {(() => {
        // dues i haven't settled: one slim line under whatever is happening, tap to pay the way the club takes (bursar, venmo, cash), or see where mine stands
        const mineCh = new Map((charges.data ?? []).filter((x) => x.dues_id).map((x) => [x.dues_id as string, x]));
        const open = (dues.data ?? []).filter((d) => !d.payments.some((p) => p.user_id === me.data?.id) || (mineCh.get(d.id) && mineCh.get(d.id)!.status !== "paid" && mineCh.get(d.id)!.method !== "account"));
        if (!open.length) return null;
        const d = open[0], ch = mineCh.get(d.id);
        return (
          // the same shape as the event card above it: a small tile, what it is, what's owed, and the one button
          <Pressable accessibilityLabel={`Pay ${d.title}`} onPress={() => setPay({ kind: "dues", ref: d.id })} style={({ pressed }) => ({ marginHorizontal: 4, marginTop: 8, paddingHorizontal: 11, paddingVertical: 9, borderRadius: rad.md, flexDirection: "row", alignItems: "center", gap: 8, ...cardFill(c), opacity: pressed && !swiping ? 0.8 : 1 })}>
            <Icon name="dollar" size={14} color={c.ink} />
            <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "baseline", gap: 6 }}>
              <T size={13.5} weight="bold" asis lines={1} style={{ flexShrink: 1 }}>{d.title.toLowerCase()}</T>
              <T size={12} color={c.muted2} asis lines={1} style={{ flexShrink: 1 }}>${(d.amount_cents / 100).toFixed(d.amount_cents % 100 ? 2 : 0)}{ch ? ` · ${api.payStatusLabel(ch.method, ch.status)}` : d.due_at ? ` · due ${new Date(d.due_at + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" }).toLowerCase()}` : ""}</T>
            </View>
            {ch ? null : <Tag tone="now">pay</Tag>}
            <Icon name="chevron" size={10} color={c.muted2} />
          </Pressable>
        );
      })()}
      {/* search the org's chats, invite someone, see what's coming up: one slim row, like Discord's */}
      <Row gap={6} style={{ paddingHorizontal: 4, paddingTop: 10 }}>
        <Pressable onPress={() => findBox.current?.focus()} style={({ pressed }) => ({ flex: 1, minWidth: 0, height: 40, borderRadius: rad.md, backgroundColor: pressed && !swiping ? c.press : c.card, ...polished(c), flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12 })}>
          <Icon name="search" size={15} color={c.muted2} stroke={2.4} />
          <TextInput maxFontSizeMultiplier={1.3} ref={findBox} value={find} onChangeText={onQ} placeholder="search" placeholderTextColor={c.ph} autoCapitalize="none" style={{ flex: 1, minWidth: 0, fontSize: 15, color: c.ink, fontFamily: fonts.body }} />
          {find ? <Pressable accessibilityLabel="Clear" hitSlop={8} onPress={() => onQ?.("")}><Icon name="close" size={11} color={c.muted2} /></Pressable> : null}
        </Pressable>
        <Pressable accessibilityLabel={events.length ? `Events, ${events.length} coming up` : "Events"} onPress={() => (onEvents ? onEvents() : setEvOpen(true))} style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.985 : 1 }], height: 40, minWidth: 40, paddingHorizontal: events.length ? 11 : 0, borderRadius: rad.md, backgroundColor: pressed && !swiping ? c.press : c.card, ...polished(c), flexDirection: "row", gap: 6, alignItems: "center", justifyContent: "center" })}>
          <Icon name="cal" size={17} color={c.ink} />
          {events.length ? <T size={13.5} weight="bold" style={{ lineHeight: 17 }}>{events.length}</T> : null}
        </Pressable>
        <Pressable accessibilityLabel="Invite someone" onPress={invite} style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.985 : 1 }], width: 40, height: 40, borderRadius: rad.md, backgroundColor: pressed && !swiping ? c.press : c.card, ...polished(c), alignItems: "center", justifyContent: "center" })}><Icon name="addfriend" size={17} color={c.ink} /></Pressable>
      </Row>
      <Sheet open={evOpen} onClose={() => setEvOpen(false)}>
        <T size={19} weight="display">events</T>
        {events.length ? events.map((e) => (
          <Pressable key={e.id} accessibilityRole="link" onPress={() => { setEvOpen(false); router.push(`/event/${e.id}?space=1`); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: c.div, opacity: pressed ? 0.7 : 1 })}>
            {/* its cover, or the day on a small leaf when it has none (Dec 22) */}
            {e.cover_path ? <ExpoImage source={{ uri: publicUrl("media", e.cover_path)! }} style={{ width: 64, height: 64, borderRadius: rad.md, backgroundColor: c.soft }} contentFit="cover" /> : (
              <View style={{ width: 64, height: 64, borderRadius: rad.md, overflow: "hidden", backgroundColor: c.wheatSoft }}>
                <View style={{ height: 18, backgroundColor: c.rose, alignItems: "center", justifyContent: "center" }}><T size={10} weight="black" color="#fff" asis style={{ lineHeight: 12 }}>{new Date(e.starts_at).toLocaleDateString("en-US", { month: "short" }).toLowerCase()}</T></View>
                <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}><T size={23} weight="display" asis style={{ lineHeight: 27 }}>{new Date(e.starts_at).getDate()}</T></View>
              </View>
            )}
            <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
              <T size={12} weight="bold" color={c.roseInk} asis lines={1}>{when(e.starts_at)}</T>
              <T size={16} weight="bold" asis lines={1}>{e.title}</T>
              {e.location_name ? <T size={12.5} color={c.muted2} asis lines={1}>{e.location_name}</T> : null}
            </View>
            <Icon name="chevron" size={12} color={c.muted2} />
          </Pressable>
        )) : <T size={14} color={c.muted2}>nothing coming up</T>}
        {officer ? <Button small icon="plus" label="add an event" onPress={() => { setEvOpen(false); router.push(`/compose?kind=event&org=${o.id}` as never); }} /> : null}
        <Button small kind="soft" label="see the calendar" onPress={() => { setEvOpen(false); router.push(`/org/${o.id}`); }} />
      </Sheet>
      {pinned.data ? (
        // the one announcement the officers pinned to the top of the club
        <Pressable accessibilityRole="button" accessibilityLabel="Pinned announcement" onPress={() => router.push(`/post/${pinned.data!.id}` as never)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44, marginHorizontal: 4, marginTop: 10, paddingHorizontal: 10, paddingVertical: 8, borderRadius: rad.sm, backgroundColor: pressed ? c.press : c.soft })}>
          <Icon name="megaphone" size={16} color={c.ink} />
          <T size={14.5} weight="bold" asis lines={2} style={{ flex: 1 }}>{pinned.data.title || pinned.data.body}</T>
        </Pressable>
      ) : null}
      <View style={{ height: 1, backgroundColor: c.div, marginHorizontal: 4, marginTop: 10 }} />
      {fam.data?.parent ? (
        <Pressable accessibilityLabel={`Part of ${fam.data.parent.name}`} onPress={() => router.push(`/org/${fam.data!.parent!.id}`)} style={{ flexDirection: "row", alignItems: "center", gap: 6, marginLeft: 8, marginTop: 8 }}>
          <T size={12.5} color={c.muted2}>part of</T>
          <T size={12.5} weight="bold" asis>{fam.data.parent.name}</T>
          <Icon name="chevron" size={10} color={c.muted} />
        </Pressable>
      ) : null}
      {fam.data?.committees.length ? (
        <>
          {head("committees", "committees")}
          {folded.includes("committees") ? null : fam.data.committees.map((k) => (
            <Pressable key={k.id} onPress={() => router.push(`/org/${k.id}`)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, height: 46, paddingHorizontal: 8, borderRadius: rad.sm, backgroundColor: pressed && !swiping ? c.press : "transparent" })}>
              <Avatar name={k.name} path={k.logo_path} id={k.id} size={28} square bg={k.color ?? undefined} />
              <T size={14.5} weight="bold" asis lines={1} style={{ flex: 1 }}>{k.name}</T>
              <T size={12} color={c.muted2}>{k.members}</T>
            </Pressable>
          ))}
        </>
      ) : null}
      {mine && projects.data?.length ? (
        <>
          {/* hold the word for "new project", the same way you add a channel (the row button is gone, Dec 21) */}
          {head("projects", "projects", onNewProject ? [{ label: "new project", icon: "plus", onPress: onNewProject }] : [])}
          {folded.includes("projects") ? null : (projects.data ?? []).map((p) => (
            <Pressable key={p.id} delayLongPress={200} onLongPress={() => setHold({ title: p.name, sub: `project · ${p.people} people`, pic: tile("link"), groups: [
              [{ label: p.mine ? "open the chat" : "join the project", icon: "chat", onPress: async () => { if (!p.mine) { try { await api.joinProject(p.id); qc.invalidateQueries({ queryKey: ["threads"] }); } catch (e) { toast(friendlyError(e)); return; } } (onChat ?? ((x: string) => router.push(`/chat/${x}`)))(p.id); } }],
              ...(p.mine ? [[{ label: "mark as read", icon: "eye", onPress: async () => { try { await api.markRead(p.id); qc.invalidateQueries({ queryKey: ["threads"] }); } catch (e) { toast(friendlyError(e)); } } }, { label: "copy link", icon: "link", onPress: () => copy(`${site}/chat/${p.id}`) }] as HoldItem[],
                [{ label: "rename or share", icon: "edit", onPress: () => setEdit({ id: p.id, name: p.name, orgs: (p.orgs ?? []).map((x) => x.id) }) }] as HoldItem[]] : []),
            ] })} onPress={async () => { if (!p.mine) { try { await api.joinProject(p.id); qc.invalidateQueries({ queryKey: ["threads"] }); toast(`you're in ${p.name}`); } catch (e) { toast(friendlyError(e)); return; } } (onChat ?? ((x: string) => router.push(`/chat/${x}`)))(p.id); }}
              style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48, paddingHorizontal: 12, borderRadius: rad.sm, backgroundColor: pressed && !swiping ? c.press : "transparent" })}>
              <View style={{ width: 16, alignItems: "center" }}><Icon name="link" size={15} color={c.muted2} /></View>
              <View style={{ flex: 1 }}>
                <T size={15} asis lines={1}>{p.name}</T>
                <T size={12} color={c.muted2} asis lines={1}>{p.people} people{p.orgs && p.orgs.length > 1 ? " · with " + p.orgs.filter((x) => x.id !== orgId).map((x) => x.name).join(", ") : ""}</T>
              </View>
              {p.mine ? null : <View style={{ height: 28, paddingHorizontal: 10, borderRadius: rad.sm, borderWidth: 1.5, borderColor: c.ink, justifyContent: "center" }}><T size={12} weight="bold">join</T></View>}
            </Pressable>
          ))}
        </>
      ) : null}
      {/* running the club, over its channels, with how many things are waiting on the officers (Jan 2) */}
      {officer ? <Pressable accessibilityRole="button" accessibilityLabel={alerts ? `dashboard, ${alerts} waiting` : "dashboard"} onPress={() => router.push(`/org/workspace/${o.id}` as never)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 8, height: 40, marginHorizontal: 2, marginTop: 8, paddingHorizontal: 8, borderRadius: rad.sm, backgroundColor: pressed && !swiping ? c.press : "transparent" })}>
        <ChanIcon name="briefcase" on={!!alerts} />
        <T size={16} weight={alerts ? "bold" : "semi"} color={alerts ? c.ink : c.muted2} style={{ flex: 1 }}>dashboard</T>
        {alerts ? <View style={{ minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: c.alert, alignItems: "center", justifyContent: "center" }}><T size={11.5} weight="black" color={fx.cream}>{alerts}</T></View> : null}
      </Pressable> : null}
      {/* "channels" folds like the categories under it: tap for the arrow, hold for the channel tools */}
      <Pressable accessibilityRole="button" accessibilityLabel={`channels, ${folded.includes("channels") ? "folded" : "open"}`} onPress={() => fold("channels")} onLongPress={onChannelsHold} delayLongPress={200}
        style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 5, marginTop: 10, marginHorizontal: 2, paddingLeft: 8, height: 30, borderRadius: rad.sm, backgroundColor: pressed && !swiping ? c.press : "transparent" })}>
        <T size={13.5} weight="bold" color={c.muted2}>channels</T>
        <View style={{ transform: [{ rotate: folded.includes("channels") ? "0deg" : "90deg" }] }}><Icon name="chevron" size={10} color={c.muted2} stroke={2.6} /></View>
      </Pressable>
      {/* the board: officers' posts, polls and save the dates. bold with a count when there's something new */}
      {folded.includes("channels") && !boardOn ? null : <Pressable onPress={() => (onBoard ? onBoard() : router.push(`/board/${o.id}` as never))} delayLongPress={200} onLongPress={() => setHold({ title: "board", groups: [
        [{ label: officer ? "open the board to post" : "open the board", icon: "save", onPress: () => (onBoard ? onBoard() : router.push(`/board/${o.id}` as never)) }],
        [...(boardNew ? [{ label: "mark as read", icon: "eye", onPress: () => { void markBoardSeen(o.id); } } as HoldItem] : []),
          { label: follow.data?.mine ? "stop showing it in my feed" : "show it in my feed", icon: "eye", onPress: toggleUpdates },
          { label: "copy link", icon: "link", onPress: () => copy(`${site}/board/${o.id}`) }],
        // mods only: who posts and what's pinned live in the org's tools
        ...(officer ? [[{ label: "write an announcement", icon: "megaphone", onPress: () => router.push(`/org/workspace/${o.id}?tab=inbox&sub=announce` as never) } as HoldItem]] : []),
      ] })} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 8, height: 40, marginHorizontal: 2, paddingHorizontal: 8, borderRadius: rad.sm, backgroundColor: boardOn ? c.card : pressed && !swiping ? c.press : "transparent" })}>
        <ChanIcon name="board" on={!!boardNew || !!boardOn} />
        <T size={16} weight={boardNew || boardOn ? "bold" : "semi"} color={boardNew || boardOn ? c.ink : c.muted2} style={{ flex: 1 }}>board</T>
        {boardNew ? <View style={{ minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: c.alert, alignItems: "center", justifyContent: "center" }}><T size={11.5} weight="black" color={fx.cream}>{boardNew}</T></View> : null}
      </Pressable>}
      {/* every picture from its channels and its event albums, in one place */}
      {(folded.includes("channels") && !photosOn) || !mine || (o as { photos_off?: boolean }).photos_off ? null : <Pressable accessibilityRole="button" accessibilityLabel="photos" delayLongPress={200} onLongPress={officer ? () => setHold({ title: "photos", groups: [[{ label: "take the photos channel away", icon: "close", onPress: async () => { try { await wsPhotos(o.id, false); q.refetch(); toast("gone. bring it back from the dashboard, under channels"); } catch (e) { toast(friendlyError(e)); } } }]] }) : undefined} onPress={() => { if (pics) void api.markRead(pics.id).then(() => qc.invalidateQueries({ queryKey: ["threads"] })).catch(() => {}); if (onPhotos) onPhotos(); else router.push((pics ? `/chat/${pics.id}` : `/org/photos/${o.id}`) as never); }}
        style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 8, height: 40, marginHorizontal: 2, paddingHorizontal: 8, borderRadius: rad.sm, backgroundColor: photosOn ? c.card : pressed && !swiping ? c.press : "transparent" })}>
        <ChanIcon name="camera" on={!!pics?.unread || !!photosOn} />
        <T size={16} weight={pics?.unread || photosOn ? "bold" : "semi"} color={pics?.unread || photosOn ? c.ink : c.muted2} style={{ flex: 1 }}>photos</T>
        {pics?.unread ? <View style={{ width: 8, height: 8, borderRadius: 4, marginRight: 6, backgroundColor: c.rose }} /> : null}
      </Pressable>}
      </> : null}
      <PaySheet target={pay} onClose={() => setPay(null)} onDone={() => { dues.refetch(); charges.refetch(); }} />
      <Sheet open={!!edit} onClose={() => setEdit(null)} title="project" sub="it shows up in every org you tick, and their members can join it.">
        {edit ? (
          <View style={{ gap: 12 }}>
            <View style={{ minHeight: 50, borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1.5, borderColor: c.grey1, paddingHorizontal: 14, justifyContent: "center" }}>
              <TextInput maxFontSizeMultiplier={1.3} value={edit.name} onChangeText={(v) => setEdit({ ...edit, name: v.slice(0, 60) })} placeholder="project name" placeholderTextColor={c.faint} style={{ fontFamily: fonts.bodySemi, fontSize: 16, color: c.ink, paddingVertical: 12, ...(Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : null) }} />
            </View>
            <T size={13} weight="black" color={c.muted2}>shared with</T>
            {((myOrgs.data ?? []) as { org: { id: string; name: string; logo_path: string | null; color: string | null } }[]).filter((m) => m?.org).map((m) => { const on = edit.orgs.includes(m.org.id); return (
              <Pressable key={m.org.id} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => setEdit({ ...edit, orgs: on ? edit.orgs.filter((x) => x !== m.org.id) : [...edit.orgs, m.org.id] })} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 5 }}>
                <Avatar name={m.org.name} path={m.org.logo_path} id={m.org.id} size={36} square bg={m.org.color ?? undefined} />
                <T size={15} weight="bold" asis style={{ flex: 1 }}>{m.org.name}</T>
                <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: on ? c.ink : c.grey1, backgroundColor: on ? c.ink : "transparent", alignItems: "center", justifyContent: "center" }}>{on ? <Icon name="check" size={12} color={c.bg} stroke={3} /> : null}</View>
              </Pressable>
            ); })}
            <T size={12.5} color={c.muted2}>you can only add orgs you're in. someone in the other org can add theirs the same way.</T>
            <Button label="save" disabled={edit.name.trim().length < 2} onPress={async () => {
              const was = projects.data?.find((x) => x.id === edit.id); const before = (was?.orgs ?? []).map((x) => x.id);
              try {
                if (was && was.name !== edit.name.trim()) await api.renameProject(edit.id, edit.name.trim());
                for (const o of edit.orgs.filter((x) => !before.includes(x))) await api.linkProjectOrg(edit.id, o, true);
                for (const o of before.filter((x) => !edit.orgs.includes(x) && (myOrgs.data ?? []).some((m: { org?: { id: string } }) => m?.org?.id === x))) await api.linkProjectOrg(edit.id, o, false);
                qc.invalidateQueries({ queryKey: ["orgProjects"] }); qc.invalidateQueries({ queryKey: ["threads"] }); setEdit(null); toast("saved");
              } catch (e) { toast(friendlyError(e)); }
            }} />
          </View>
        ) : null}
      </Sheet>
      <Sheet open={people} onClose={() => setPeople(false)} title={`${members.length} member${members.length === 1 ? "" : "s"}`}>
        <MembersList members={members} isMember={!!mine} isOfficer={!!mine && mine.role !== "member"} onGo={() => setPeople(false)} />
      </Sheet>
      <HoldSheet open={!!hold} onClose={() => setHold(null)} title={hold?.title ?? ""} sub={hold?.sub} pic={hold?.pic} groups={hold?.groups ?? []} />
      {/* the banner is the popup's own top, edge to edge (and it stretches when you pull), like every other org popup */}
      <ShareSheet item={shareOrg ? { title: o.name, link: `/org/${o.id}`, outside: clubUrl ?? api.shareLink("o", o, ref) } : null} onClose={() => setShareOrg(false)} />
      <MyPlace kind="org" id={o.id} name={o.name} open={place} onClose={() => setPlace(false)} />
      <Sheet open={about} onClose={() => setAbout(false)} under={<View style={{ height: 112, backgroundColor: c.soft }}><OrgBanner org={o} banner={page.banner_path} /></View>}>
        <View style={{ marginTop: 48, alignSelf: "flex-start", borderRadius: Math.round(64 * 0.28) + 2, borderWidth: 2, borderColor: c.bg, backgroundColor: c.bg }}>{officer ? <Pressable accessibilityRole="button" accessibilityLabel="Change the picture" disabled={pic.busy} onPress={() => { void pic.change(); }} style={({ pressed }) => ({ opacity: pressed || pic.busy ? 0.7 : 1 })}><Avatar name={o.name} path={o.logo_path} id={o.id} size={64} square bg={o.color} /><View style={{ position: "absolute", right: -6, bottom: -6, width: 26, height: 26, borderRadius: 13, backgroundColor: c.ink, borderWidth: 2, borderColor: c.bg, alignItems: "center", justifyContent: "center" }}><Icon name="camera" size={12} color={c.bg} /></View></Pressable> : <Avatar name={o.name} path={o.logo_path} id={o.id} size={64} square bg={o.color} />}</View>
        <View style={{ gap: 3, marginTop: -4 }}>
          <T size={24} weight="display" asis>{o.name}</T>
          <Row gap={12}>
            <Pressable accessibilityRole="button" accessibilityLabel={`See all ${members.length} members`} hitSlop={10} onPress={() => { setAbout(false); setPeople(true); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 7, opacity: pressed ? 0.6 : 1 })}><Faces names={members.slice(0, 3).map((m) => m.user.full_name)} paths={members.slice(0, 3).map((m) => m.user.avatar_path)} size={20} /><T size={14} weight="semi" color={c.muted2}>{members.length} member{members.length === 1 ? "" : "s"}</T><Icon name="chevron" size={11} color={c.muted2} stroke={2.4} /></Pressable>
            <View style={{ flex: 1 }} />
            {/* the same pill as on the header */}
            {role ? <Tag>{role}</Tag> : null}
          </Row>
        </View>
        <Row gap={8}>
          {([["page", "globe", () => { setAbout(false); router.push(`/org/${o.id}`); }],
            ["notifications", "bell", () => { setAbout(false); openSettings("notif"); }],
          ] as [string, any, () => void][]).map(([l, icon, go]) => (
            <Pressable key={l} onPress={go} style={{ flex: 1, alignItems: "center", gap: 6 }}>
              {({ pressed }) => (<>
                <View style={{ alignSelf: "stretch", height: 54, borderRadius: rad.lg, alignItems: "center", justifyContent: "center", backgroundColor: pressed && !swiping ? c.press : c.card }}><Icon name={icon} size={20} color={c.ink} /></View>
                <T size={12} weight="bold" color={c.muted2} lines={1}>{l}</T>
              </>)}
            </Pressable>
          ))}
        </Row>
        {mine && (officer || mine.title) ? <View style={{ borderRadius: rad.lg, backgroundColor: c.card, overflow: "hidden" }}><Pressable accessibilityRole="button" onPress={() => { setAbout(false); setPlace(true); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 50, paddingHorizontal: 16, backgroundColor: pressed && !swiping ? c.press : "transparent" })}><Icon name="person" size={18} color={c.ink} /><T size={15.5} style={{ flex: 1 }}>you on its page</T><Icon name="chevron" size={13} color={c.muted} /></Pressable></View> : null}
        {mine && things.length ? <View style={{ borderRadius: rad.lg, backgroundColor: c.card, overflow: "hidden" }}>
          {things.map(([l, icon, right, to], i) => (
            <Pressable key={l} onPress={() => { setAbout(false); router.push(to as never); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 50, paddingHorizontal: 16, borderTopWidth: i ? 1 : 0, borderTopColor: c.div, backgroundColor: pressed && !swiping ? c.press : "transparent" })}>
              <Icon name={icon} size={18} color={c.ink} /><T size={15.5} style={{ flex: 1 }}>{l}</T>{right ? <T size={13.5} color={c.muted2}>{right}</T> : null}<Icon name="chevron" size={13} color={c.muted} />
            </Pressable>))}
        </View> : null}
        {officer ? null : <Row gap={22} style={{ justifyContent: "center", paddingTop: 2 }}>
          {mine ? <T size={13.5} weight="bold" color={c.muted2} onPress={async () => { setAbout(false); try { await api.leaveOrg(o.id); qc.invalidateQueries({ queryKey: ["myOrgs"] }); toast(`you left ${o.name}`); } catch (e) { toast(friendlyError(e)); } }}>leave club</T> : null}
          <T size={13.5} weight="bold" color={c.muted2} onPress={() => { setAbout(false); router.push(`/org/${o.id}?report=1` as never); }}>report</T>
        </Row>}
      </Sheet>
    </View>
  );
}
