import { pol } from "@/lib/frost";
import { shareUrl } from "@/lib/shareUrl";
import { OrgNotifySheet, OrgRoles, RenewBanner } from "@/components/OrgExtras";
import { OrgFunds } from "@/components/FundBoostCard";
import { MonthCal } from "@/components/MonthCal";
import { EventCover } from "@/components/EventCover";
import { OrgWelcome } from "@/components/OrgWelcome";
import { LinearGradient } from "expo-linear-gradient";
import { OrgHoursSection } from "@/components/OrgHours";
import { lineFor } from "@/lib/duck";
import { BannerCycle, OrgPageBlocks, PageTabs } from "@/components/OrgBlocks";
import { openPhoto, openVideo } from "@/components/PhotoViewer";
import { openSpace } from "@/lib/openSpace";
import { IgChip } from "@/components/Instagram";
import { router, useLocalSearchParams } from "expo-router";
import { trackItem } from "@/lib/signals";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useContext, useEffect, useRef, useState } from "react";
import { track } from "@/lib/track";
import { Alert, Animated, Linking, Platform, Pressable, ScrollView, Share, View } from "react-native";
import { Image } from "expo-image";
import { OrgBanner } from "@/components/OrgBanner";
import { Icon } from "@/components/Icon";
import { ReportSheet } from "@/components/ReportSheet";
import { FollowButton } from "@/components/Engage";
import { MembersList } from "@/components/MembersList";
import { OrgChart } from "@/components/Teams";
import { JoinSheet } from "@/components/JoinSheet";
import { accentOf, navTabs } from "@/lib/orgBlocks";
import { ActionList, Avatar, BANNERS, Button, Card, Faces, Field, Sheet, Hero, Loading, Row, Screen, T, VerifiedBadge, useToast, SheetScreen, SheetLoading, OfficialTag, SheetScroll, useFirstDuck } from "@/components/ui";
import { useFriends, useIsAdmin, useMe, useOrg, useKnown } from "@/hooks/data";
import * as api from "@/lib/api";
import { when } from "@/lib/format";
import { friendlyError, publicUrl } from "@/lib/supabase";
import { Clip } from "@/components/Clip";
import { useColors, rad, fx } from "@/lib/theme";

const HEAD = 300;   // the banner the name sits on

export default function OrgScreen() {
  const [blocksAt, setBlocksAt] = useState<number | null>(null);
  const [tabsAt, setTabsAt] = useState<number | null>(null);
  const c = useColors();
  const toast = useToast();
  const firstDuck = useFirstDuck();
  const qc = useQueryClient();
  const [bidBusy, setBidBusy] = useState(false);
  const { id: orgId, edit: editParam } = useLocalSearchParams<{ id: string; edit?: string }>();
  useEffect(() => { trackItem(`org:${orgId}`); }, [orgId]);   // what you open shapes your order and what trends
  const board = useQuery({ queryKey: ["orgPosts", orgId], queryFn: () => api.orgPosts(orgId), enabled: !!orgId });
  const admin = useIsAdmin();
  const [boardOpen, setBoardOpen] = useState(false);
  const [orgMuted, setOrgMuted] = useState(false);
  useEffect(() => { if (orgId) api.orgChannels(orgId).then(async (chs) => { if (chs[0]) setOrgMuted(await api.chatMuted(chs[0].id)); }).catch(() => {}); }, [orgId]);
  const [askOpen, setAskOpen] = useState(false);
  const [askBody, setAskBody] = useState("");
  const [claim, setClaim] = useState("");
  const [bTitle, setBTitle] = useState("");
  const [bBody, setBBody] = useState("");
  const { id, report, join: joinParam } = useLocalSearchParams<{ id: string; report?: string; join?: string }>();
  const [joinOpen, setJoinOpen] = useState(false);
  const cameToJoin = useRef(joinParam === "1");
  const [leaveAsk, setLeaveAsk] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [notifyOpen, setNotifyOpen] = useState(false);
  const [ownerPick, setOwnerPick] = useState(false);
  const teamRole = useQuery({ queryKey: ["myRole"], queryFn: api.myRole, staleTime: 600_000 });
  const [peopleOpen, setPeopleOpen] = useState(false);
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
  if (!q.data) return <SheetLoading {...known} square />;
  const { org: o, members, events } = q.data;
  const mine = members.find((m) => m.user?.id === me.data?.id);
  const fids = new Set((friends.data ?? []).map((f) => f.id));
  const friendMembers = members.filter((m) => fids.has(m.user?.id));
  const officers = members.filter((m) => m.role !== "member");
  // everyone in it, including people you can't see on the list (they keep their orgs to friends)
  const total = Math.max(Number((o as any).member_count ?? 0), members.length);
  const pg = (((o as any).page ?? {}) as api.OrgPage);
  const navs = navTabs(pg);
  const accent = accentOf(pg.accent);
  const officer = !!mine && mine.role !== "member";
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

  return (
    <SheetScreen pad={false} pinAt={HEAD} pinned={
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
      <View style={{ height: HEAD + 60, overflow: "hidden" }}>
        <BannerCycle paths={[pg.banner_path, ...(pg.banners ?? [])].filter(Boolean) as string[]} fallback={<OrgBanner org={o as any} banner={null} />} />
        {/* the same shading as an event card, so the name reads in cream over any picture or colour */}
        <LinearGradient colors={["rgba(30,20,15,0.34)", "rgba(30,20,15,0)", "rgba(30,20,15,0.12)", "rgba(30,20,15,0.72)"]} locations={[0, 0.25, 0.48, 0.8]} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
      </View>
    } over={
        <Row style={{ position: "absolute", top: 18, left: 14, right: 14, justifyContent: "space-between" }}>
          <Pressable accessibilityLabel="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/campus"))} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(30,20,15,0.28)", alignItems: "center", justifyContent: "center" }}><Icon name="back" size={19} color={fx.creamWarm} /></Pressable>
          <Pressable accessibilityLabel="Report" onPress={() => setRep(true)} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(30,20,15,0.28)", alignItems: "center", justifyContent: "center" }}><Icon name="flag" size={17} color={fx.creamWarm} /></Pressable>
        </Row>
    }>
      {/* like an event card: the org's name in cream right on its banner (or its colour), shaded from below */}
      <View style={{ height: HEAD, justifyContent: "flex-end", paddingHorizontal: 16, paddingBottom: 18, gap: 8 }}>
        <Row gap={12}>
          <View style={{ borderRadius: Math.round(56 * 0.28) + 2, borderWidth: 2, borderColor: "rgba(255,253,246,0.85)" }}><Avatar name={o.name} path={o.logo_path} id={o.id} size={56} square bg={o.color} /></View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Row gap={6}><T size={26} weight="display" asis lines={2} color={fx.creamWarm} style={{ flexShrink: 1, lineHeight: 30 }}>{o.name}</T>{o.kind === "official" ? <OfficialTag /> : null}</Row>
            <T size={13.5} weight="bold" color="rgba(255,253,246,0.85)">{o.category}{o.status === "pending" ? " · waiting on review" : ""}</T>
          </View>
        </Row>
        {o.tagline ? <T size={15} weight="semi" asis color={fx.creamWarm}>{o.tagline}</T> : null}
        {/* who's in, small, on the banner: the count and any friends' faces */}
        <Pressable accessibilityRole="button" accessibilityLabel={`${total} members`} onPress={() => setPeopleOpen(true)} hitSlop={6} style={{ flexDirection: "row", alignItems: "center", gap: 8, alignSelf: "flex-start" }}>
          {friendMembers.length ? <Faces names={friendMembers.map((m) => m.user.full_name)} paths={friendMembers.map((m) => m.user.avatar_path)} size={20} /> : <Icon name="people" size={14} color="rgba(255,253,246,0.85)" />}
          <T size={13} weight="bold" asis color="rgba(255,253,246,0.9)">{total} member{total === 1 ? "" : "s"}{friendMembers.length ? ` · ${friendMembers[0].user.full_name.split(" ")[0]}${friendMembers.length > 1 ? ` +${friendMembers.length - 1}` : ""}` : ""}</T>
          <Icon name="chevron" size={10} color="rgba(255,253,246,0.7)" />
        </Pressable>
      </View>
      <View style={{ backgroundColor: c.bg, paddingBottom: 56, flexGrow: 1 }}>
      <View style={{ paddingHorizontal: 16, paddingTop: 16, gap: 14 }}>
      {mine ? null : cy ? (
        <Button label={applied ? (applied.status === "accepted" ? "you're in" : "your application") : cy.state === "open" ? "apply" : "applications closed"} kind={applied ? "soft" : "ink"} disabled={!applied && cy.state !== "open"} onPress={() => router.push(`/apply/${cy.id}` as never)} />
      ) : <Button label={status.data === "invited" ? "accept invite" : status.data === "requested" ? "request sent" : o.join_policy === "request" ? "ask to join" : o.join_policy === "invite" ? "invite only" : "join"} kind="ink" loading={busy} disabled={status.data === "requested" || (o.join_policy === "invite" && status.data !== "invited")} onPress={join} />}
      <Row gap={8}>
        {mine ? <Button small kind="ink" icon="check" label="member" style={{ flex: 1 }} onPress={() => (((o as any).is_rally || String((o as any).slug ?? "").startsWith("rally-team-")) ? toast("you're in this one because you're on rally's team") : setLeaveAsk(true))} /> : <FollowButton kind="org" id={o.id} />}
        <Button small kind="ink" icon="dm" label="message" style={{ flex: 1 }} onPress={() => setAskOpen(true)} />
        <Button small kind="ink" icon="share" label="share" style={{ flex: 1 }} onPress={async () => {
          trackItem(`org:${o.id}`, "share");
          // just the link: it pastes cleanly into a browser, a bio or a chat (the preview card shows the name)
          shareUrl(await api.clubShareUrl(o as any, (me.data as any)?.ref_code));
        }} />
        {mine ? <Pressable accessibilityLabel="More" onPress={() => setMoreOpen(true)} style={({ pressed }) => ({ width: 40, height: 40, borderRadius: rad.sm, backgroundColor: pressed ? fx.inkDeep : c.ink, alignItems: "center", justifyContent: "center" })}><Icon name="more" size={18} color={c.bg} /></Pressable> : null}
      </Row>
      {mine ? null : <T size={12.5} color={c.muted2} style={{ marginTop: -6 }}>join to be a member. get updates just puts their events and news in your feed.</T>}
      {o.about ? <View style={{ gap: 4 }}><T size={13} weight="black" color={c.muted2}>about</T><T size={15} asis>{o.about}</T></View> : null}
      {/* the club's own page: blocks (and sub-pages) its officers build right here */}
      <View onLayout={(e) => setBlocksAt(e.nativeEvent.layout.y)}>
      <OrgPageBlocks officers={(members as any[]).filter((m) => m.user && (m.role !== "member" || m.title)).sort((a, b) => (a.role === "owner" ? 0 : a.role === "officer" ? 1 : 2) - (b.role === "owner" ? 0 : b.role === "officer" ? 1 : 2)).map((m) => ({ id: m.user.id, full_name: m.user.full_name, avatar_path: m.user.avatar_path, title: m.title ?? (m.role === "owner" ? "president" : m.role === "officer" ? "officer" : null) }))} onTabsAt={setTabsAt} tab={pageTab} onTab={setPageTab} org={o} page={pg} events={events} editable={!!mine && mine.role !== "member"} startEditing={editParam === "1"} onJoin={mine ? undefined : cy ? () => router.push(`/apply/${cy.id}` as never) : join}
        onSave={async (next) => { await api.updateOrgPage(o.id, o.tagline ?? "", o.about ?? "", next); qc.invalidateQueries({ queryKey: ["org", o.id] }); }} />
      </View>
      {/* below the club's own page, on its first tab only: the live stuff (what's next, who runs it, the board) */}
      {(pageTab ?? navs[0]?.id) === navs[0]?.id ? <>
      {o.kind === "greek" ? <ChapterCard org={o as any} members={members as any} /> : null}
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
                <Pressable key={ev.id} accessibilityLabel={ev.title} onPress={() => router.push(`/event/${ev.id}`)} style={({ pressed }) => ({ width: 140, height: 176, borderRadius: rad.lg, overflow: "hidden", ...pol(c, c.soft), opacity: pressed ? 0.88 : 1 })}>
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
      <OrgChart orgId={o.id} members={members as any} meId={me.data?.id} noLeaders={(pg.sections ?? []).some((x) => x.kind === "team")} />
      {pg.cta_label && pg.cta_url ? <Button label={pg.cta_label} onPress={() => Linking.openURL(pg.cta_url!).catch(() => {})} /> : null}
      {pg.video_path ? <Clip uri={publicUrl("media", pg.video_path)!} /> : null}
      {pg.video_url ? <Pressable accessibilityLabel="About-us video" onPress={() => openVideo(pg.video_url)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: rad.lg, backgroundColor: pressed ? c.warm : c.card, borderWidth: 1, borderColor: c.div })}><View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.pink, alignItems: "center", justifyContent: "center" }}><View style={{ marginLeft: 3 }}><Icon name="chevron" size={16} color={c.ink} stroke={3} /></View></View><View style={{ flex: 1 }}><T size={15} weight="black">watch our video</T><T size={12.5} color={c.muted2}>a quick look at what we do</T></View></Pressable> : null}
      {pg.instagram ? <View style={{ flexDirection: "row" }}><IgChip handle={pg.instagram} height={36} /></View> : null}
      {pg.gallery?.length ? <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>{pg.gallery.map((g, gi) => <Pressable key={g} accessibilityLabel={`Photo ${gi + 1}`} onPress={() => openPhoto(pg.gallery!.map((x) => publicUrl("media", x)!), gi)}><Image source={{ uri: publicUrl("media", g)! }} style={{ width: 150, height: 150, borderRadius: rad.lg, ...pol(c, c.soft)}} contentFit="cover" /></Pressable>)}</ScrollView> : null}
      {!officers.length ? (
        <View style={{ padding: 14, borderRadius: rad.lg, ...pol(c, c.soft), gap: 8 }}>
          <T size={15} weight="black">do you run this org?</T>
          <T size={13} color={c.muted2}>the union listed it but nobody has claimed it yet. enter the code they gave you to take it over.</T>
          {admin.data ? <Button small kind="outline" label="admin · set this as the claim code" disabled={claim.trim().length < 4} onPress={async () => { try { await api.setOrgClaimCode(o.id, claim); toast(`code set · give "${claim.trim()}" to the person who runs it`); setClaim(""); } catch (e) { toast(friendlyError(e)); } }} /> : null}
          <Row gap={8}><View style={{ flex: 1 }}><Field value={claim} onChangeText={setClaim} placeholder="claim code" autoCapitalize="none" maxLength={20} /></View><Button label="claim" disabled={claim.trim().length < 4} onPress={async () => { try { await api.claimOrg(o.id, claim); setClaim(""); toast("it's yours · set up the page next"); qc.invalidateQueries({ queryKey: ["org", o.id] }); qc.invalidateQueries({ queryKey: ["myOrgs"] }); router.push(`/org/tools/${o.id}`); } catch (e) { toast(friendlyError(e)); } }} /></Row>
        </View>
      ) : null}
      {/* the board is optional: officers can take it off; visitors don't see an empty one */}
      {hidden("board") ? (officer ? <HiddenRow what="board" onShow={() => toggleHide("board")} /> : null) : !(board.data ?? []).length && !officer ? null : <>
      <Row style={{ marginTop: 10 }}><T size={19} weight="display" style={{ flex: 1 }}>board</T>{officer ? <HideLink onPress={() => toggleHide("board")} /> : null}{mine && mine.role !== "member" ? <Pressable accessibilityLabel="New board post" hitSlop={8} onPress={() => setBoardOpen(true)}><T size={13} weight="bold" color={c.roseInk}>new post</T></Pressable> : null}</Row>
      {(board.data ?? []).map((bp: any) => (
        <Pressable key={bp.id} onPress={() => router.push(`/post/${bp.id}`)} style={({ pressed }) => ({ padding: 12, borderRadius: rad.lg, backgroundColor: pressed ? c.warm : c.card, borderWidth: 1, borderColor: c.div, gap: 3 })}>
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
      </View>
      </View>
      <ReportSheet target={rep ? { type: "org", id: o.id, name: o.name } : null} onClose={() => setRep(false)} />
      {/* everything a member can do here that isn't the main thing, behind the three dots */}
      <OrgNotifySheet orgId={o.id} mode={((mine as any)?.notify_mode ?? "now") as api.NotifyMode} renew={!!(o as any).renew_yearly} open={notifyOpen} onClose={() => setNotifyOpen(false)} />
      <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title={o.name}>
        <ActionList items={[
          ...(mine && mine.role !== "member" ? [
            { label: "manage", icon: "tool" as const, onPress: () => { setMoreOpen(false); router.push(`/org/manage/${o.id}`); } },
            { label: "dashboard", icon: "poll" as const, onPress: () => { setMoreOpen(false); router.push(`/organize/${o.id}`); } },
            { label: "start a club challenge", icon: "chart" as const, onPress: () => { setMoreOpen(false); router.push(`/challenge/new?org=${o.id}` as never); } },
            { label: `notifications · ${({ now: "as it happens", daily: "daily summary", all: "everything" } as const)[((mine as any)?.notify_mode ?? "now") as api.NotifyMode]}`, icon: "bell" as const, onPress: () => { setMoreOpen(false); setNotifyOpen(true); } },
            { label: "page, inbox and announcements", icon: "edit" as const, onPress: () => { setMoreOpen(false); router.push(`/org/tools/${o.id}`); } },
            { label: cycle.data ? `applications · ${cycle.data.applicants ?? 0} applied` : "take applications", icon: "idcard" as const, onPress: () => { setMoreOpen(false); router.push(`/org/apps/${o.id}` as never); } },
          ] : []),
          { label: "elections", icon: "poll" as const, onPress: () => { setMoreOpen(false); router.push(`/org/elections/${o.id}`); } },
          // an owner who has gone quiet or won't pass the club on: officers ask, and rally's team can change who runs it
          ...(mine?.role === "officer" ? [{ label: "ask rally for a new owner", icon: "flag" as const, onPress: () => { setMoreOpen(false); Alert.alert("ask for a new owner?", "use this when the owner has left or won't hand the club over. when most officers ask, rally's team steps in. the owner isn't told who asked.", [{ text: "cancel", style: "cancel" as const }, { text: "ask", onPress: async () => { try { const r = await api.orgOwnerRequest(o.id); toast(r.asked >= r.need ? "sent to rally's team" : `noted · ${r.asked} of ${r.need} officers needed`); } catch (e) { toast(friendlyError(e)); } } }]); } }] : []),
          ...(teamRole.data === "admin" || teamRole.data === "mod" ? [{ label: "change the owner (rally team)", icon: "tool" as const, onPress: () => { setMoreOpen(false); setOwnerPick(true); } }] : []),
          { label: mine?.role === "member" ? "meeting notes" : "notes & handoff binder", icon: "box" as const, onPress: () => { setMoreOpen(false); router.push(`/org/notes/${o.id}`); } },
          ...(o.kind === "greek" ? [{ label: "house calendar", icon: "cal" as const, onPress: () => { setMoreOpen(false); router.push(`/org/house/${o.id}`); } }] : []),
          { label: orgMuted ? "turn chat notifications back on" : "mute this org's chats", icon: (orgMuted ? "bell" : "bellOff") as "bell" | "bellOff", onPress: async () => {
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
        <MembersList members={members as any} total={total} isMember={!!mine} isOfficer={!!mine && mine.role !== "member"} onGo={() => setPeopleOpen(false)} />
      </Sheet>
      <JoinSheet org={o as any} open={joinOpen && !mine} invited={status.data === "invited"} onClose={() => setJoinOpen(false)} onDone={() => { q.refetch(); status.refetch(); }} />
      <Sheet open={leaveAsk} onClose={() => setLeaveAsk(false)} title={`leave ${o.name}?`} sub="you'll come off the member list and out of the chat">
        <Row gap={8}>
          <Button kind="outline" label="stay" style={{ flex: 1 }} onPress={() => setLeaveAsk(false)} />
          <Button label="leave" style={{ flex: 1 }} loading={busy} onPress={async () => { setLeaveAsk(false); await join(); }} />
        </Row>
      </Sheet>
      <OrgWelcome orgId={o.id} member={!!mine && (mine as any).status !== "requested" && (mine as any).status !== "invited"} />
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
  const firstDuck = useFirstDuck();
  const g = org.page?.greek ?? {};
  const active = Math.max(Number((org as any).member_count ?? 0), members.length);
  const facts = [`${active} members`, g.founded ? `est. ${g.founded}` : null, g.show_gpa && g.gpa ? `${g.gpa} gpa` : null, g.house ? "has a house" : null, g.council].filter(Boolean) as string[];
  const chairs = members.filter((m) => /rush|recruit/i.test(m.title ?? ""));
  return (
    <View style={{ gap: 10 }}>
      <Row gap={6} style={{ flexWrap: "wrap" }}>{facts.map((f) => <View key={f} style={{ height: 28, paddingHorizontal: 10, borderRadius: rad.sm, justifyContent: "center", backgroundColor: c.soft }}><T size={12.5} weight="bold" asis>{f}</T></View>)}</Row>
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
