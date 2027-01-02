import { liftLegacy, linkFor, ownClip } from "@/lib/orgBlocks";
import { glassBtn, pol, polished } from "@/lib/frost";
import { shareUrl } from "@/lib/shareUrl";
import { OrgNotifySheet, OrgRoles, RenewBanner } from "@/components/OrgExtras";
import { OrgFunds } from "@/components/FundBoostCard";
import { MonthCal } from "@/components/MonthCal";
import { EventCover } from "@/components/EventCover";
import { OrgWelcome } from "@/components/OrgWelcome";
import { LinearGradient } from "expo-linear-gradient";
import { OrgHoursSection } from "@/components/OrgHours";
import { BannerCycle, OrgPageBlocks, PageTabs, TopFacts } from "@/components/OrgBlocks";
import { openSpace } from "@/lib/openSpace";
import { router, useLocalSearchParams } from "expo-router";
import { trackItem } from "@/lib/signals";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useContext, useEffect, useRef, useState } from "react";
import { track } from "@/lib/track";
import { Alert, Animated, Pressable, ScrollView, View, Linking, useWindowDimensions } from "react-native";
import { OrgBanner } from "@/components/OrgBanner";
import { AskClub } from "@/components/AskClub";
import { Icon, type IconName } from "@/components/Icon";
import { ReportSheet } from "@/components/ReportSheet";
import { FollowButton } from "@/components/Engage";
import { MembersList } from "@/components/MembersList";
import { OrgChart } from "@/components/Teams";
import { JoinSheet } from "@/components/JoinSheet";
import { accentOf, navTabs } from "@/lib/orgBlocks";
import { Tag } from "@/components/Tag";
import { ActionList, Avatar, Button, Card, Empty, Faces, Field, Sheet, Row, T, useToast, SheetScreen, SheetLoading, OfficialTag, SheetScroll, useFirstDuck } from "@/components/ui";
import { useFriends, useIsAdmin, useMe, useOrg, useKnown } from "@/hooks/data";
import * as api from "@/lib/api";
import { when, orgWord, shortName } from "@/lib/format";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad, fx } from "@/lib/theme";
import { VibePage } from "@/components/Vibe";
import { alignOf, CoverPage, faceOf } from "@/components/Cover";
import { useWide } from "@/lib/wide";
import { hotOf, offPhoto, paintOf, vibeOf } from "@/lib/vibes";

const HEAD_PLAIN = 300;   // the banner the name sits on

/** What's under the top: plain pages get the usual margins, a page with a look gets its cover first. */
const Body = ({ cover, tall, children }: { cover: Omit<Parameters<typeof CoverPage>[0], "tall" | "children"> | null; tall: number; children: React.ReactNode }) => (cover ? <CoverPage {...cover} tall={tall}>{children}</CoverPage> : <View style={{ paddingHorizontal: 16, paddingTop: 16, gap: 14 }}>{children}</View>);
export default function OrgScreen() {
  const [blocksAt, setBlocksAt] = useState<number | null>(null);
  const [tabsAt, setTabsAt] = useState<number | null>(null);
  const c = useColors();
  const { height: winH } = useWindowDimensions(), roomy = useWide();
  const toast = useToast();
  const firstDuck = useFirstDuck();
  const qc = useQueryClient();
  const [bidBusy, setBidBusy] = useState(false);
  const { id: orgId, edit: editParam } = useLocalSearchParams<{ id: string; edit?: string }>();
  useEffect(() => { if (editParam === "1" && orgId) router.push(`/club-edit?id=${orgId}` as never); }, [editParam, orgId]);   // old "edit" links
  useEffect(() => { trackItem(`org:${orgId}`); }, [orgId]);   // what you open shapes your order and what trends
  const board = useQuery({ queryKey: ["orgPosts", orgId], queryFn: () => api.orgPosts(orgId), enabled: !!orgId });
  const [boardOpen, setBoardOpen] = useState(false);
  const [orgMuted, setOrgMuted] = useState(false);
  useEffect(() => { if (orgId) api.orgChannels(orgId).then(async (chs) => { if (chs[0]) setOrgMuted(await api.chatMuted(chs[0].id)); }).catch(() => {}); }, [orgId]);
  const [askOpen, setAskOpen] = useState(false);
  const [askBody, setAskBody] = useState("");
  
  const [bTitle, setBTitle] = useState("");
  const [bBody, setBBody] = useState("");
  const { id, report, join: joinParam, peek: peekParam } = useLocalSearchParams<{ id: string; report?: string; join?: string; peek?: string }>();
  const [joinOpen, setJoinOpen] = useState(false);
  const cameToJoin = useRef(joinParam === "1");
  const [leaveAsk, setLeaveAsk] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [notifyOpen, setNotifyOpen] = useState(false);
  const [ownerPick, setOwnerPick] = useState(false);
  const teamRole = useQuery({ queryKey: ["myRole"], queryFn: api.myRole, staleTime: 600_000 });
  const [peopleOpen, setPeopleOpen] = useState(false); const [mineOpen, setMineOpen] = useState(false);
  const [pageTab, setPageTab] = useState<string | undefined>(undefined);
  const cycle = useQuery({ queryKey: ["orgCycle", id], queryFn: () => api.orgCycle(id), enabled: !!id });
  const q = useOrg(id);
  const known = useKnown(id);
  const me = useMe();
  const friends = useFriends();
  const [rep, setRep] = useState(report === "1");
  const [busy, setBusy] = useState(false);
  const status = useQuery({ queryKey: ["org", id, "myStatus"], queryFn: () => api.myOrgStatus(id) });
  const rush = useQuery({ queryKey: ["org", id, "myRush"], queryFn: () => api.myRush(id) });
  useEffect(() => { if (id) track("org_view", { org: id }); }, [id]);   // so officers can see who's been looking
  const joinInfo = useQuery({ queryKey: ["orgJoinInfo", id], queryFn: () => api.orgJoinInfo(id), enabled: !!id });
  // arrived from a "join" button somewhere else: carry on as if it was tapped here
  useEffect(() => { if (cameToJoin.current && q.data && joinInfo.isFetched && me.data && status.isFetched) { cameToJoin.current = false; if (!q.data.members.some((m) => m.user?.id === me.data!.id)) startJoin(); } });
  // nothing to read first (anyone can join, no dues, no question): one tap and you're in. otherwise the sheet says what joining means
  const startJoin = async () => {
    const o2 = q.data?.org; if (!o2) return;
    const i = joinInfo.data;
    const simple = o2.join_policy === "open" && joinInfo.isFetched && !(i?.dues ?? []).length && !i?.question;
    if (!simple) { setJoinOpen(true); return; }
    setBusy(true);
    try {
      await api.joinOrg(o2.id, null);
      firstDuck("joinedClub");
      qc.invalidateQueries({ queryKey: ["myOrgs"] }); qc.invalidateQueries({ queryKey: ["threads"] }); qc.invalidateQueries({ queryKey: ["orgFollow", o2.id] });
      q.refetch(); status.refetch();
      // straight into the org: its channels and board, in social
      await qc.refetchQueries({ queryKey: ["myOrgs"] }).catch(() => {});
      openSpace(o2.id);
      router.dismissAll?.(); router.navigate("/social");
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  if (!q.data && q.isError) return <SheetScreen lower={72}><Empty title="this page didn't open" sub={friendlyError(q.error)} action="try again" onAction={() => q.refetch()} /></SheetScreen>;
  if (!q.data) return <SheetLoading {...known} square lower={72} peek={!!peekParam} />;
  const { org: o, members, events } = q.data;
  const mine = members.find((m) => m.user?.id === me.data?.id);
  const fids = new Set((friends.data ?? []).map((f) => f.id));
  const friendMembers = members.filter((m) => fids.has(m.user?.id));
  // everyone in it, including people you can't see on the list (they keep their orgs to friends)
  const total = Math.max(Number((o as any).member_count ?? 0), members.length);
  const pg = liftLegacy(o.page);
  const navs = navTabs(pg);
  const accent = hotOf(pg) ?? accentOf(pg.accent);
  // a page with a look opens on its photo, filling most of the screen; a plain one on a banner
  const look = vibeOf(pg), HEAD = HEAD_PLAIN, tall = winH - (roomy ? 88 : 60);
  const leave = () => (((o as any)?.is_rally || String((o as any)?.slug ?? "").startsWith("rally-team-")) ? toast("you're in this one because you're on rally's team") : setLeaveAsk(true));
  const cta = (pg.sections ?? []).find((b) => b.kind === "buttons")?.items?.find((i) => i.a.trim() && linkFor(i.b)), firstPic = (pg.sections ?? []).find((b) => b.kind === "photos")?.items?.find((i) => i.img && !ownClip(i.img))?.img ?? faceOf(o?.logo_path);
  const officer = !!mine && mine.role !== "member";
  // who runs it, by name: the owner, and how many officers there are besides. opens the people list
  const boss = members.find((m) => m.role === "owner"), helpers = members.filter((m) => m.role === "officer").length;
  const runBy = boss?.user ? `run by ${boss.user.id === me.data?.id ? "you" : shortName(boss.user.full_name)}${helpers ? ` and ${helpers} ${helpers === 1 ? "officer" : "officers"}` : ""}` : helpers ? `${helpers} ${helpers === 1 ? "officer" : "officers"}` : null;
  const hidden = (k: "calendar" | "board") => (pg.hide ?? []).includes(k);
  const toggleHide = async (k: "calendar" | "board") => {
    const hide = hidden(k) ? (pg.hide ?? []).filter((x) => x !== k) : [...(pg.hide ?? []), k];
    try { await api.updateOrgPage(o.id, o.tagline ?? "", o.about ?? "", { ...pg, hide }); qc.invalidateQueries({ queryKey: ["org", o.id] }); toast(hidden(k) ? `${k} is back on your page` : `${k} taken off your page`); }
    catch (e) { toast(friendlyError(e)); }
  };
  // taking applications: "join" becomes "apply" (or where you are, once you've applied)
  const cy = cycle.data && cycle.data.state !== "draft" ? cycle.data : null;
  const applied = cy?.mine && cy.mine.status !== "withdrawn" ? cy.mine : null;

  const join = async () => {
    if (!mine) { startJoin(); return; }
    setBusy(true);
    try {
      await api.leaveOrg(o.id); toast("you left " + o.name);
      q.refetch(); status.refetch();
      qc.invalidateQueries({ queryKey: ["myOrgs"] }); qc.invalidateQueries({ queryKey: ["threads"] }); qc.invalidateQueries({ queryKey: ["feed"] });
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };

  // the thing to do, then the small ones. on a computer with the plain banner they sit on it, at the right, level with the name's
  // last line; under a themed header they follow the side its words are on; on a phone they fill the width under it
  const onPic = roomy && !look, sideOf = look ? alignOf(look) : "left", grow = roomy ? { minWidth: 130 } : { flexGrow: 1, flexShrink: 0, minWidth: 112 }, join_ = status.data === "invited" ? "accept invite" : status.data === "requested" ? "request sent" : o?.join_policy === "request" ? "ask to join" : o?.join_policy === "invite" ? "invite only" : "join";
  const actions = o ? (
    <Row gap={8} style={{ flexWrap: "wrap", justifyContent: onPic ? "flex-end" : sideOf === "center" ? "center" : sideOf === "right" ? "flex-end" : "flex-start" }}>
      {/* in it already: the way into its chats comes first */}
      {mine ? <Act main photo={onPic} icon="chat" text="open" onPress={() => { openSpace(o.id); router.dismissAll?.(); router.navigate("/social"); }} style={grow} /> : null}
      {officer ? <><Act photo={onPic} icon="orgGear" label={`${orgWord(o)} dashboard`} onPress={() => router.push(`/org/workspace/${o.id}` as never)} /></>
        : mine ? null
        : cy ? <Act main={!applied} photo={onPic} off={!applied && cy.state !== "open"} text={applied ? (applied.status === "accepted" ? "you're in" : "your application") : cy.state === "open" ? "apply" : "applications closed"} onPress={() => router.push(`/apply/${cy.id}` as never)} style={grow} />
        : <Act main photo={onPic} off={busy || status.data === "requested" || (o.join_policy === "invite" && status.data !== "invited")} text={join_} onPress={join} style={grow} />}
      {mine ? null : <FollowButton kind="org" id={o.id} h={roomy ? 40 : 44} photo={onPic} />}
      {mine ? null : <Act photo={onPic} icon="dm" label="Message" onPress={() => setAskOpen(true)} />}
      <Act photo={onPic} icon="share" label="Share" onPress={async () => { trackItem(`org:${o.id}`, "share"); void shareUrl(await api.clubShareUrl(o, (me.data)?.ref_code), o.name); }} />
      {mine ? <Act photo={onPic} icon="more" label="More" onPress={() => setMoreOpen(true)} /> : null}
    </Row>) : null;
  return (
    <SheetScreen big={!!look} lower={72} peek={!!peekParam} pad={false} pinAt={HEAD} pinned={look ? undefined : 
      // once the banner has scrolled away: the club's logo and name, and its pages, in one bar at the top
      <View style={{ gap: 2 }}>
        <Row gap={10}>
          <Pressable accessibilityLabel="Back" hitSlop={8} onPress={() => (router.canGoBack() ? router.back() : router.replace("/campus"))}><Icon name="back" size={19} color={c.ink} /></Pressable>
          <Avatar name={o.name} path={o.logo_path} id={o.id} size={30} square bg={o.color} />
          <T size={16} weight="black" asis lines={1} style={{ flex: 1 }}>{o.name}</T>
          {!mine && cy?.state === "open" && !applied ? <Button small label="apply" onPress={() => router.push(`/apply/${cy.id}` as never)} /> : !mine && !cy && o.join_policy === "open" ? <Button small label="join" loading={busy} onPress={join} /> : null}
        </Row>
        {/* the page's tabs join the bar only once the ones on the page have scrolled up under it: never two at once */}
        {navs.length > 1 ? <PinnedTabs at={tabsAt != null && blocksAt != null ? HEAD + blocksAt + tabsAt : null}><PageTabs tabs={navs} tab={pageTab ?? navs[0].id} onTab={setPageTab} accent={accent} inset={14} /></PinnedTabs> : null}
      </View>
    } under={
      // the banner is pinned behind the page: pulled down it stretches, with no gap above it
      look ? undefined : <View style={{ height: HEAD + 60, overflow: "hidden" }}>
        <BannerCycle paths={[pg.banner_path, ...(pg.banners ?? [])].filter(Boolean) as string[]} fallback={<OrgBanner org={o} banner={null} />} />
        {/* the same shading as an event card, so the name reads in cream over any picture or colour */}
        <LinearGradient colors={["rgba(30,20,15,0.34)", "rgba(30,20,15,0)", "rgba(30,20,15,0.12)", "rgba(30,20,15,0.72)"]} locations={[0, 0.25, 0.48, 0.8]} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
      </View>
    } over={
        <Row style={{ position: "absolute", top: 18, left: 14, right: 14, justifyContent: "space-between" }}>
          <Pressable accessibilityLabel="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/campus"))} style={{ width: 40, height: 40, borderRadius: 20, ...glassBtn, ...(look && offPhoto(look) ? { backgroundColor: "rgba(20,14,10,0.5)" } : null), alignItems: "center", justifyContent: "center" }}><Icon name="back" size={19} color={fx.creamWarm} /></Pressable>
          {/* yours to run (or the team's to keep up): edit sits here. nobody reports their own page */}
          {officer || (teamRole.data === "admin" && (o as { unclaimed?: boolean }).unclaimed) ? <Pressable accessibilityLabel="Edit page" onPress={() => router.push(`/club-edit?id=${o.id}` as never)} style={{ width: 40, height: 40, borderRadius: 20, ...glassBtn, ...(look && offPhoto(look) ? { backgroundColor: "rgba(20,14,10,0.5)" } : null), alignItems: "center", justifyContent: "center" }}><Icon name="edit" size={17} color={fx.creamWarm} /></Pressable>
            : <Pressable accessibilityLabel="Report" onPress={() => setRep(true)} style={{ width: 40, height: 40, borderRadius: 20, ...glassBtn, ...(look && offPhoto(look) ? { backgroundColor: "rgba(20,14,10,0.5)" } : null), alignItems: "center", justifyContent: "center" }}><Icon name="flag" size={17} color={fx.creamWarm} /></Pressable>}
        </Row>
    }>
      {/* like an event card: the org's name in cream right on its banner (or its colour), shaded from below */}
      {look ? null : (
      <View style={{ height: HEAD, justifyContent: "flex-end", paddingHorizontal: 16, paddingBottom: 18, gap: 8 }}>
        <Row gap={12}>
          <View style={{ borderRadius: Math.round(56 * 0.28) + 2, borderWidth: 2, borderColor: "rgba(255,253,246,0.85)" }}><Avatar name={o.name} path={o.logo_path} id={o.id} size={56} square bg={o.color} /></View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Row gap={6}><T size={26} weight="display" asis lines={2} color={fx.creamWarm} style={{ flexShrink: 1, lineHeight: 30 }}>{o.name}</T>{o.kind === "official" ? <OfficialTag /> : null}{mine ? <Tag tone="glass">{mine.title ?? (mine.role === "owner" ? "owner" : mine.role === "officer" ? "officer" : "member")}</Tag> : null}</Row>
            <T size={13.5} weight="bold" color="rgba(255,253,246,0.85)">{o.category}{o.status === "pending" ? " · waiting on review" : ""}</T>
          </View>
        </Row>
        {o.tagline ? <T size={15} weight="semi" asis color={fx.creamWarm}>{o.tagline}</T> : null}
        {/* nobody from the club has claimed this page yet: the rally team keeps it up so it never looks abandoned */}
        {(o as { unclaimed?: boolean }).unclaimed ? <T size={12.5} asis color={fx.creamWarm} onPress={() => setMineOpen(true)} style={{ opacity: 0.9 }}>managed by rally · <T size={12.5} weight="bold" color={fx.creamWarm} style={{ textDecorationLine: "underline" }}>i run this club</T></T> : null}
        <AskClub club={!look && mineOpen ? { id: o.id, name: o.name } : null} onClose={() => setMineOpen(false)} />
        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 12 }}><View style={{ flex: 1 }}>
        {/* who's in, small, on the banner: the count and any friends' faces */}
        <Pressable accessibilityRole="button" accessibilityLabel={`${total} members`} onPress={() => setPeopleOpen(true)} hitSlop={6} style={{ flexDirection: "row", alignItems: "center", gap: 8, alignSelf: "flex-start" }}>
          {friendMembers.length ? <Faces names={friendMembers.map((m) => m.user.full_name)} paths={friendMembers.map((m) => m.user.avatar_path)} size={20} /> : <Icon name="people" size={14} color="rgba(255,253,246,0.85)" />}
          <T size={13} weight="bold" asis color="rgba(255,253,246,0.9)">{total} member{total === 1 ? "" : "s"}{friendMembers.length ? ` · ${friendMembers[0].user.full_name.split(" ")[0]}${friendMembers.length > 1 ? ` +${friendMembers.length - 1}` : ""}` : ""}</T>
          <Icon name="chevron" size={10} color="rgba(255,253,246,0.7)" />
        </Pressable>
        {runBy ? <T size={13} asis color="rgba(255,253,246,0.9)" onPress={() => setPeopleOpen(true)} style={{ paddingTop: 3 }}>{runBy}</T> : null}
        </View>{onPic ? actions : null}</View>
      </View>
      )}
      <VibePage page={pg} id={o.id} style={{ ...(pg.vibe ? null : { backgroundColor: c.bg, paddingBottom: 56 }), flexGrow: 1 }}>
      <Body cover={look ? { page: pg, name: o.name, line: o.tagline, photo: firstPic, logo: o.logo_path, nav: navs.map((n) => ({ id: n.id, title: n.title, on: n.id === (pageTab ?? navs[0].id), go: () => setPageTab(n.id) })),
        button: cta ? { label: cta.a, onPress: () => { api.logOrgClick(o.id, cta.a); Linking.openURL(linkFor(cta.b)!).catch(() => {}); } } : null,
        meta: mine ? <View style={{ flexDirection: "row" }}>{offPhoto(look) ? <Tag>{mine.title ?? mine.role}</Tag> : <Tag tone="glass">{mine.title ?? (mine.role === "owner" ? "owner" : mine.role === "officer" ? "officer" : "member")}</Tag>}</View> : (o as { unclaimed?: boolean }).unclaimed ? <T size={12.5} asis color={offPhoto(look) ? undefined : "rgba(255,253,246,0.85)"} onPress={() => setMineOpen(true)}>managed by rally · i run this club</T> : null } : null} tall={tall}>
      {onPic ? null : actions}
      {look && runBy ? <T size={14} asis color={paintOf(pg)?.muted2 ?? c.muted2} onPress={() => setPeopleOpen(true)}>{runBy}</T> : null}
      <TopFacts page={pg} events={(q.data?.events ?? []) as never} onLink={(l) => api.logOrgClick(o.id, l)} />
      {o.about ? <View style={{ gap: 4 }}><T size={13} weight="black" color={paintOf(pg)?.muted2 ?? c.muted2}>about</T><T size={15} asis>{o.about}</T></View> : null}
      {/* the club's own page: blocks (and sub-pages) its officers build right here */}
      <View {...({ dataSet: { pageblocks: "1" } } as object)} style={{ scrollMarginTop: 100 } as object} onLayout={(e) => setBlocksAt(e.nativeEvent.layout.y)}>
      <OrgPageBlocks officers={(members as any[]).filter((m) => m.user && (m.role !== "member" || m.title)).sort((a, b) => (a.role === "owner" ? 0 : a.role === "officer" ? 1 : 2) - (b.role === "owner" ? 0 : b.role === "officer" ? 1 : 2)).map((m) => ({ id: m.user.id, full_name: m.user.full_name, avatar_path: m.user.avatar_path, title: m.title ?? (m.role === "owner" ? "president" : m.role === "officer" ? "officer" : null) }))} onTabsAt={setTabsAt} tab={pageTab} onTab={setPageTab} org={o} page={pg} events={events} editable={!!mine && mine.role !== "member"} onEdit={() => router.push(`/club-edit?id=${o.id}` as never)} onJoin={mine ? undefined : cy ? () => router.push(`/apply/${cy.id}` as never) : join}
        onSave={async (next) => { await api.updateOrgPage(o.id, o.tagline ?? "", o.about ?? "", next); qc.invalidateQueries({ queryKey: ["org", o.id] }); }} />
      </View>
      {/* below the club's own page, on its first tab only: the live stuff (what's next, who runs it, the board) */}
      {(pageTab ?? navs[0]?.id) === navs[0]?.id ? <>
      {o.kind === "greek" ? <ChapterCard org={o} members={members} /> : null}
      <RenewBanner orgId={o.id} name={o.name} />
      <OrgFunds orgId={o.id} officer={!!mine && mine.role !== "member"} />
      <OrgRoles orgId={o.id} member={!!mine} />
      {/* the club's page has its own "coming up" block; a page without one still shows what's next, in the same card */}
      {(pg.sections ?? []).some((x) => x.kind === "events") ? null : hidden("calendar") ? (officer ? <HiddenRow what="calendar" onShow={() => toggleHide("calendar")} /> : null) : !events.length && !officer ? null : (
        <View style={{ gap: 8 }}>
          <Row><T size={19} weight="display" style={{ flex: 1 }}>calendar</T>{officer ? <HideLink onPress={() => toggleHide("calendar")} /> : null}</Row>
          <MonthCal events={events} accent={accent} />
        </View>
      )}
      {/* what they've been up to: the last two months' events as photo cards, newest first, so a club page shows
          real people and nights out, not only what's next */}
      {(() => {
        const now = Date.now();
        const past = events.filter((ev) => new Date(ev.ends_at ?? ev.starts_at).getTime() < now).reverse().slice(0, 8);
        if (!past.length) return null;
        return (
          <View style={{ gap: 8 }}>
            <T size={19} weight="display">lately</T>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
              {past.map((ev) => (
                <Pressable key={ev.id} accessibilityLabel={ev.title} onPress={() => router.push(`/event/${ev.id}`)} style={({ pressed }) => ({ width: 140, height: 176, borderRadius: rad.lg, overflow: "hidden", ...pol(c, c.soft), opacity: pressed ? 0.8 : 1 })}>
                  <EventCover e={{ ...ev, org: o }} />
                  <LinearGradient pointerEvents="none" colors={["rgba(30,20,15,0)", "rgba(30,20,15,0.72)"]} locations={[0.4, 1]} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
                  <View style={{ position: "absolute", left: 10, right: 10, bottom: 10, gap: 1 }}>
                    <T size={14} weight="black" color={fx.cream} asis lines={2}>{ev.title}</T>
                    <T size={11.5} weight="bold" color="rgba(255,253,246,0.85)">{new Date(ev.starts_at).toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase()}</T>
                  </View>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        );
      })()}
      {/* weekly hours sit wherever the page puts its "weekly hours" block; without one, here */}
      {(pg.sections ?? []).some((x) => x.kind === "hours") ? null : <OrgHoursSection orgId={o.id} canEdit={!!mine && mine.role !== "member"} />}
      {o.kind === "greek" && !mine ? (
        <Card>
          <T size={13} weight="black" color={c.muted2}>rush</T>
          {rush.data === "bid" ? (
            <>
              <T size={18} weight="display" asis>you got a bid from {o.name}</T>
              <Button kind="soft" label="open your bid" onPress={() => router.push(`/bid/${o.id}`)} />
              <Row>
                <Button kind="outline" label="decline" disabled={bidBusy} style={{ flex: 1 }} onPress={() => Alert.alert(`decline the bid from ${o.name}?`, "this can't be taken back", [{ text: "not yet", style: "cancel" }, { text: "decline", style: "destructive", onPress: async () => { setBidBusy(true); try { await api.rushRespond(o.id, false); rush.refetch(); } catch (e) { toast(friendlyError(e)); } finally { setBidBusy(false); } } }])} />
                <Button label="accept" loading={bidBusy} style={{ flex: 1 }} onPress={async () => { if (bidBusy) return; setBidBusy(true); try { await api.rushRespond(o.id, true); toast("welcome · the chapter chat is in social"); q.refetch(); rush.refetch(); qc.invalidateQueries({ queryKey: ["myOrgs"] }); qc.invalidateQueries({ queryKey: ["threads"] }); } catch (e) { toast(friendlyError(e)); } finally { setBidBusy(false); } }} />
              </Row>
            </>
          ) : rush.data === "invited" ? <T size={15} weight="bold" asis>you're invited to their rush events · watch for them in your feed</T>
            : rush.data === "interested" ? (
            <>
              <T size={15} weight="bold">you're on their list · only the chapter's officers can see that</T>
              <T size={13} weight="black" color={c.muted2} onPress={async () => { try { await api.rushWithdraw(o.id); rush.refetch(); } catch (e) { toast(friendlyError(e)); } }}>take me off</T>
            </>
          ) : rush.data === "declined" ? <T size={14} color={c.muted2}>rush with this chapter has closed for you</T>
            : (
            <>
              <T size={14} asis>interested in {o.name}? let them know. only the chapter's officers see who signed up.</T>
              <Button kind="soft" label="i'm interested" onPress={async () => { try { await api.rushSignUp(o.id); toast("you're on their list"); rush.refetch(); } catch (e) { toast(friendlyError(e)); } }} />
            </>
          )}
        </Card>
      ) : null}
      <OrgChart orgId={o.id} members={members} meId={me.data?.id} noLeaders={(pg.sections ?? []).some((x) => x.kind === "team")} />
      {/* the board is optional: officers can take it off; visitors don't see an empty one */}
      {hidden("board") ? (officer ? <HiddenRow what="board" onShow={() => toggleHide("board")} /> : null) : !(board.data ?? []).length && !officer ? null : <>
      <Row style={{ marginTop: 10 }}><T size={19} weight="display" style={{ flex: 1 }}>board</T>{officer ? <HideLink onPress={() => toggleHide("board")} /> : null}{mine && mine.role !== "member" ? <Pressable accessibilityLabel="New board post" hitSlop={8} onPress={() => setBoardOpen(true)}><T size={13} weight="bold" color={c.roseInk}>new post</T></Pressable> : null}</Row>
      {(board.data ?? []).map((bp: any) => (
        <Pressable key={bp.id} onPress={() => router.push(`/post/${bp.id}`)} style={({ pressed }) => ({ padding: 12, borderRadius: rad.lg, backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: c.div, gap: 3 })}>
          {bp.title ? <T size={15} weight="black" asis>{bp.title}</T> : null}
          {bp.body ? <T size={14} asis lines={3}>{bp.body}</T> : null}
          <T size={11.5} color={c.faint} asis>{bp.author?.full_name?.split(" ")[0] ?? "officer"} · {when(bp.created_at)}</T>
        </Pressable>
      ))}
      {!(board.data ?? []).length && officer ? <T size={14} color={c.muted2}>announcements from the officers show up here</T> : null}
      </>}
      </> : null}
      <Sheet open={askOpen} onClose={() => setAskOpen(false)} title={`message ${o.name}`} sub="goes to the officers' inbox · their reply comes back as a notification">
        <Field value={askBody} onChangeText={setAskBody} maxLength={600} multiline placeholder="ask about joining, events, anything" />
        <Button label="send" disabled={askBody.trim().length < 2} onPress={async () => { try { await api.writeToOrg(o.id, askBody); setAskBody(""); setAskOpen(false); toast("sent to the officers"); } catch (e) { toast(friendlyError(e)); } }} />
      </Sheet>
      <Sheet open={boardOpen} onClose={() => setBoardOpen(false)} title="new board post" sub="everyone at your school can see it, and it lands in the feed">
        <Field value={bTitle} onChangeText={setBTitle} placeholder="title · optional" maxLength={120} />
        <Field value={bBody} onChangeText={setBBody} placeholder="what do you want people to know?" maxLength={2000} multiline />
        <Button label="post" disabled={!bBody.trim()} onPress={async () => { try { await api.postToOrg(o.id, bTitle, bBody); setBTitle(""); setBBody(""); setBoardOpen(false); board.refetch(); toast("posted to the board"); } catch (e) { toast(friendlyError(e)); } }} />
      </Sheet>
      </Body>
      </VibePage>
      <ReportSheet target={rep ? { type: "org", id: o.id, name: o.name } : null} onClose={() => setRep(false)} />
      {/* everything a member can do here that isn't the main thing, behind the three dots */}
      <OrgNotifySheet orgId={o.id} mode={((mine as any)?.notify_mode ?? "now") as api.NotifyMode} renew={!!(o as any).renew_yearly} open={notifyOpen} onClose={() => setNotifyOpen(false)} />
      <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title={o.name}>
        <ActionList items={[
          ...(mine && mine.role !== "member" ? [
            { label: "start a fundraiser", icon: "dollar" as const, onPress: () => { setMoreOpen(false); router.push(`/fund/new?org=${o.id}` as never); } },
            { label: "settings", icon: "orgGear" as const, onPress: () => { setMoreOpen(false); router.push(`/org/workspace/${o.id}?tab=settings` as never); } },
            { label: `notifications · ${({ now: "as it happens", daily: "daily summary", all: "everything" } as const)[((mine)?.notify_mode ?? "now") as api.NotifyMode]}`, icon: "bell" as const, onPress: () => { setMoreOpen(false); setNotifyOpen(true); } },
          ] : []),
          ...(mine ? [{ label: "leave", icon: "close" as const, onPress: () => { setMoreOpen(false); leave(); } }] : []),
          { label: "elections", icon: "poll" as const, onPress: () => { setMoreOpen(false); router.push(`/org/elections/${o.id}`); } },
          // an owner who has gone quiet or won't pass the club on: officers ask, and rally's team can change who runs it
          ...(mine?.role === "officer" ? [{ label: "ask for a new owner", icon: "flag" as const, onPress: () => { setMoreOpen(false); Alert.alert("ask for a new owner?", "use this when the owner has left or won't hand the club over. when most officers ask, rally's team steps in. the owner isn't told who asked.", [{ text: "cancel", style: "cancel" as const }, { text: "ask", onPress: async () => { try { const r = await api.orgOwnerRequest(o.id); toast(r.asked >= r.need ? "sent to rally's team" : `noted · ${r.asked} of ${r.need} officers needed`); } catch (e) { toast(friendlyError(e)); } } }]); } }] : []),
          ...(teamRole.data === "admin" || teamRole.data === "mod" ? [{ label: "change the owner", icon: "tool" as const, onPress: () => { setMoreOpen(false); setOwnerPick(true); } }] : []),
          ...(mine?.role === "member" ? [{ label: "meeting notes", icon: "box" as const, onPress: () => { setMoreOpen(false); router.push(`/org/notes/${o.id}`); } }] : []),
          ...(o.kind === "greek" ? [{ label: "house calendar", icon: "cal" as const, onPress: () => { setMoreOpen(false); router.push(`/org/house/${o.id}`); } }] : []),
          { label: orgMuted ? "unmute" : "mute", icon: (orgMuted ? "bell" : "bellOff") as "bell" | "bellOff", onPress: async () => {
            try { const chans = await api.orgChannels(o.id); await Promise.all(chans.map((ch) => api.setChatMuted(ch.id, !orgMuted))); setOrgMuted(!orgMuted); toast(orgMuted ? "notifications on for this org" : "muted · you won't be notified about its chats"); } catch (e) { toast(friendlyError(e)); }
          } },
        ]} />
      </Sheet>
      <Sheet open={ownerPick} onClose={() => setOwnerPick(false)} title="who should run it?" sub="the current owner stays on as an officer, and both are told">
        {members.filter((m) => m.role !== "owner" && m.user).sort((a, b) => Number(b.role === "officer") - Number(a.role === "officer")).slice(0, 40).map((m) => (
          <Pressable key={m.user!.id} onPress={() => Alert.alert(`make ${m.user!.full_name} the owner?`, undefined, [{ text: "cancel", style: "cancel" as const }, { text: "make owner", onPress: async () => { try { await api.orgReassignOwner(o.id, m.user!.id); setOwnerPick(false); q.refetch(); toast("owner changed · both were told"); } catch (e) { toast(friendlyError(e)); } } }])} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 50, paddingHorizontal: 8, borderRadius: rad.md, backgroundColor: pressed ? c.press : "transparent" })}>
            <Avatar name={m.user!.full_name} path={m.user!.avatar_path} id={m.user!.id} size={34} />
            <T size={15} weight="bold" asis style={{ flex: 1 }}>{m.user!.full_name}</T>
            <T size={12.5} color={c.muted2}>{m.title ?? m.role}</T>
          </Pressable>
        ))}
      </Sheet>
      <Sheet open={peopleOpen} onClose={() => setPeopleOpen(false)} title={`${total} member${total === 1 ? "" : "s"}`}>
        <MembersList members={members} total={total} isMember={!!mine} isOfficer={!!mine && mine.role !== "member"} onGo={() => setPeopleOpen(false)} />
      </Sheet>
      <JoinSheet org={o} open={joinOpen && !mine} invited={status.data === "invited"} onClose={() => setJoinOpen(false)} onDone={() => { q.refetch(); status.refetch(); }} />
      <Sheet open={leaveAsk} onClose={() => setLeaveAsk(false)} title={`leave ${o.name}?`} sub="you'll come off the member list and out of the chat">
        <Row gap={8}>
          <Button kind="outline" label="stay" style={{ flex: 1 }} onPress={() => setLeaveAsk(false)} />
          <Button label="leave" style={{ flex: 1 }} loading={busy} onPress={async () => { setLeaveAsk(false); await join(); }} />
        </Row>
      </Sheet>
      {look ? <AskClub club={mineOpen ? { id: o.id, name: o.name } : null} onClose={() => setMineOpen(false)} /> : null}
      <OrgWelcome orgId={o.id} member={!!mine && (mine).status !== "requested" && (mine).status !== "invited"} />
    </SheetScreen>
  );
}

/** An officer's way to take a built-in part off the org page. */
function HideLink({ onPress }: { onPress: () => void }) {
  const c = useColors();
  return <Pressable accessibilityLabel="Hide this from the page" hitSlop={8} onPress={onPress}><T size={12.5} weight="bold" color={c.muted2}>hide</T></Pressable>;
}
/** What officers see where a hidden part was, so they can bring it back. Visitors see nothing. */
function HiddenRow({ what, onShow }: { what: string; onShow: () => void }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, padding: 12, borderRadius: rad.md, borderWidth: 1, borderStyle: "dashed", borderColor: c.line }}>
      <Icon name="eyeoff" size={14} color={c.muted2} /><T size={13.5} color={c.muted2} style={{ flex: 1 }}>{what} is hidden from your page</T>
      <Pressable onPress={onShow} hitSlop={8}><T size={13.5} weight="bold" color={c.roseInk}>show it</T></Pressable>
    </View>
  );
}

/** A chapter's facts, its members in their own words, and the rush chairs to message. */
function ChapterCard({ org, members }: { org: api.Org & { page?: api.OrgPage | null }; members: { role: string; title?: string | null; user: { id: string; full_name: string; avatar_path: string | null } }[] }) {
  const c = useColors();
  const toast = useToast();
  const g = org.page?.greek ?? {};
  const active = Math.max(Number((org as any).member_count ?? 0), members.length);
  const facts = [`${active} members`, g.founded ? `est. ${g.founded}` : null, g.show_gpa && g.gpa ? `${g.gpa} gpa` : null, g.house ? "has a house" : null, g.council].filter(Boolean) as string[];
  const chairs = members.filter((m) => /rush|recruit/i.test(m.title ?? ""));
  return (
    <View style={{ gap: 10 }}>
      <Row gap={6} style={{ flexWrap: "wrap" }}>{facts.map((f) => <View key={f} style={{ height: 28, paddingHorizontal: 10, borderRadius: rad.sm, justifyContent: "center", ...polished(c) }}><T size={12.5} weight="bold" asis>{f}</T></View>)}</Row>
      {(g.quotes ?? []).length ? (
        <>
          <T size={19} weight="display">life in the house</T>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
            {(g.quotes ?? []).map((q, i) => (
              <View key={i} style={{ width: 240, padding: 14, gap: 8, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
                <T size={26} weight="display" color={c.roseInk} style={{ lineHeight: 22 }}>“</T>
                <T size={14.5} asis style={{ lineHeight: 20 }}>{q.body}</T>
                {q.by ? <T size={12} weight="bold" color={c.muted2} asis>{q.by}</T> : null}
              </View>
            ))}
          </ScrollView>
        </>
      ) : null}
      {chairs.length ? chairs.slice(0, 2).map((m) => (
        <Pressable key={m.user.id} onPress={async () => { try { router.push(`/chat/${await api.startDm(m.user.id)}` as never); } catch (e) { toast(friendlyError(e)); } }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderRadius: rad.md, backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: c.div })}>
          <Avatar name={m.user.full_name} path={m.user.avatar_path} id={m.user.id} size={36} />
          <View style={{ flex: 1 }}><T size={14.5} weight="black" asis>message {m.user.full_name.split(" ")[0]}</T><T size={12} color={c.muted2} asis>{m.title}</T></View>
          <Icon name="dm" size={16} color={c.ink} />
        </Pressable>
      )) : null}
    </View>
  );
}

/** Tabs in the pinned bar that slide in once the page's own tabs have scrolled up under the bar (`at`: where their
 *  bottom edge is in the page). Until it's known, they stay hidden, so the page never shows two sets at once. */
function PinnedTabs({ at, children }: { at: number | null; children: React.ReactNode }) {
  const sy = useContext(SheetScroll);
  if (!sy || at == null) return null;
  const top = at - 64;   // the bar is about this tall: the page's tabs are under it from here
  return (
    <Animated.View style={{ overflow: "hidden", maxHeight: sy.interpolate({ inputRange: [top - 1, top + 30], outputRange: [0, 46], extrapolate: "clamp" }), opacity: sy.interpolate({ inputRange: [top, top + 24], outputRange: [0, 1], extrapolate: "clamp" }) }}>
      {children}
    </Animated.View>
  );
}
/** one of the page's buttons: its picture, or a word too. `main` is the one to press; `photo` is for sitting on a picture */
function Act({ icon, label, text, main, photo, off, onPress, style }: { icon?: IconName; label?: string; text?: string; main?: boolean; photo?: boolean; off?: boolean; onPress: () => void; style?: object }) {
  const c = useColors(), h = useWide() ? 40 : 44, ink = photo ? (main ? "#2B1C14" : fx.creamWarm) : main ? c.bg : c.ink;
  return <Pressable accessibilityRole="button" accessibilityLabel={label ?? text} accessibilityState={{ disabled: !!off }} disabled={off} {...({ title: text ? undefined : label?.toLowerCase() } as object)} onPress={onPress}
    style={(st) => ({ height: h, borderRadius: 12, flexDirection: "row", gap: 7, alignItems: "center", justifyContent: "center", ...(text ? { paddingHorizontal: 16, ...style } : { width: h }), ...(photo ? { backgroundColor: main ? "#FFFBF2" : "rgba(255,253,246,0.2)", ...(main ? null : ({ backdropFilter: "blur(10px)", WebkitBackdropFilter: "blur(10px)" } as object)) } : main ? { backgroundColor: c.ink } : polished(c)), opacity: off ? 0.55 : st.pressed || (st as { hovered?: boolean }).hovered ? 0.85 : 1 })}>
    {icon ? <Icon name={icon} size={text ? 15 : 18} color={ink} /> : null}{text ? <T size={14.5} weight="bold" color={ink} lines={1}>{text}</T> : null}
  </Pressable>;
}
