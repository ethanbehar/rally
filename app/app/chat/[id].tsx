import { useGutter, slideIn } from "@/lib/wide";
import { Tag } from "@/components/Tag";
import { useNavAway } from "@/lib/nav";
import { chanName, nameAmong } from "@/lib/format";
import { pol, polished } from "@/lib/frost";
import { PlanSheet, usePlans } from "@/components/Plans";
import { PhotoAlbums } from "@/components/PhotoAlbums";
import { DuckSays } from "@/components/DuckSays";
import { useSpaceMods } from "@/components/SpaceMods";
import { justSwipedOpen, usePeek } from "@/lib/peek";
import { Image } from "expo-image";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useLayoutEffect, useState } from "react";
import { Alert, Animated, Platform, Pressable, ScrollView, Share, useWindowDimensions, View } from "react-native";
import { useSideSwipe } from "@/components/gestures";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useBoardNew } from "@/lib/boardSeen";
import { ChannelSheet } from "@/components/ChannelSheet";
import { Overlay } from "@/components/Overlay";
import { ForumView } from "@/components/Forum";
import { ChatView, SharedEvents, SharedPhotos } from "@/components/ChatView";
import { MapView, Marker } from "@/components/Map";
import { Icon } from "@/components/Icon";
import { Avatar, Button, Field, GroupAvatar, Loading, Row, Sheet, T, useToast } from "@/components/ui";
import { useNicknames, useFriendLocations, useFriends, useMe, useOrgLive, useThread, useThreads } from "@/hooks/data";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad, fx } from "@/lib/theme";
import { taskPay } from "@/lib/taskFlow";

export default function Chat() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  // drawn inside the social tab's swipe preview, it takes its chat from there and skips its own frame and slide-in
  const peek = usePeek();
  const docked = !!peek?.docked, preview = !!peek && !docked;   // beside the list on a computer, or a swipe preview
  const routeParams = useLocalSearchParams<{ id: string; open?: string; post?: string; new?: string; via?: string; reply?: string }>();
  const { id, open, post: forumPost, new: forumNew, via, reply: replyStart } = (peek?.params ?? routeParams) as typeof routeParams;
  const th = useThread(id);
  const me = useMe();
  const nicks = useNicknames(), roomW = useWindowDimensions().width;
  useNavAway(!!peek);
  const friends = useFriends();
  const all = useThreads();
  // with the keyboard up the page fits the part of the screen you can see (no sliding, no gap)
  const insets = useSafeAreaInsets();
  const gutterW = useGutter(), gutter = peek ? 0 : gutterW;
  // sideways moves between pages: on to campus, or back to the chat list. pulling the chat down is what goes to the next unread chat
  const side = useSideSwipe(() => { router.dismissAll?.(); router.navigate("/campus"); }, () => (router.canGoBack() ? router.back() : router.replace("/social")), false, { next: true }, true);
  const locs = useFriendLocations();
  const aboutId = (th.data)?.about_task as string | null | undefined;
  const about = useQuery({ queryKey: ["task", aboutId], queryFn: () => api.task(aboutId!), enabled: !!aboutId });
  // the chat slides in from the right when it opens (it used to just appear). swiped in, your finger already
  // brought it across, so it's simply there
  useLayoutEffect(() => { if (via === "swipe" || peek || justSwipedOpen()) return; slideIn(side.x); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  const [menu, setMenu] = useState(false);
  const [planning, setPlanning] = useState(false);
  const [chan, setChan] = useState(false);
  const [sw, setSw] = useState(false);
  const [pinsTick, setPinsTick] = useState(0);
  const chanOrgId = (th.data)?.org_id as string | null | undefined;
  const chanOrgQ = useQuery({ queryKey: ["org", chanOrgId], queryFn: () => api.org(chanOrgId!), enabled: !!chanOrgId });
  const chanOrg = chanOrgQ.data?.org as { name: string } | undefined;
  // the org has something on right now (or within the hour): its chats say so at the top, so the main chat is the
  // live chat for the event and nobody needs a separate one
  const orgLive = useOrgLive();
  const liveHere = chanOrgId ? orgLive.data?.[chanOrgId] ?? null : null;
  // titles beside names in an org's channels (president, treasurer…), and new board posts since you last looked
  const roles = new Map<string, string>(((chanOrgQ.data?.members ?? []) as any[]).filter((m) => m.user && (m.title || m.role !== "member")).map((m) => [m.user.id, (m.title || (m.role === "owner" ? "owner" : "officer")).toLowerCase()]));
  const boardNewIn = useBoardNew();
  const boardNew = chanOrgId ? boardNewIn(chanOrgId) : 0;
  // opened from a channel's menu in the list: bring up what was asked for
  useEffect(() => { const t = setTimeout(() => { if (open === "events") setEvents(true); else if (open === "shared") setShared(true); else if (open === "pins") setPinsTick((n) => n + 1); }, 450); return () => clearTimeout(t); }, [open]);   // eslint-disable-line react-hooks/exhaustive-deps
  const muted = useQuery({ queryKey: ["thread", id, "muted"], queryFn: () => api.chatMuted(id) });
  const homeId = (th.data)?.home_id as string | null | undefined;
  const ras = useQuery({ queryKey: ["thread", id, "ras"], queryFn: () => api.threadRAs(id), enabled: !!homeId });
  const spaceMods = useSpaceMods(id, !!th.data && !(th.data).org_id && (th.data).kind !== "dm");
  const guides = useQuery({ queryKey: ["thread", id, "guides"], queryFn: () => api.threadGuides(id), enabled: !!(th.data)?.class_year });
  const [rename, setRename] = useState(false);
  const [shared, setShared] = useState(false);
  const [events, setEvents] = useState(false);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  // when i'd last read this chat before opening it now (opening it marks it read), for the "catch me up" line
  // (the chat's own messages hook reads it from the server before marking the chat read)
  const since = useQuery<string | null>({ queryKey: ["readBefore", id], queryFn: () => null, enabled: false, staleTime: Infinity }).data;
  const plansQ = usePlans();
  if (!th.data || !me.data) return <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}><Loading /></SafeAreaView>;
  const t = th.data;
  // your nicknames stand in for names here, except in an org's channels
  const people = t.members.map((m) => (!t.org_id && nicks.data?.[m.user.id] ? { ...m.user, full_name: nicks.data[m.user.id] } : m.user));
  const others = people.filter((p) => p.id !== me.data!.id);
  if (t.kind === "task" && t.task_id) return <Redirect href={`/task/${t.task_id}`} />;
  const title = t.name ? (t.kind === "org_channel" || homeId ? "# " + t.name : t.name) : others.map((o) => o.full_name).join(", ");
  const dm = t.kind === "dm" ? others[0] : null;
  // a chat that began with "ask" on a task keeps that task at the top for both of you
  const aboutCard = about.data ? (
    <Pressable accessibilityLabel="Open the task" onPress={() => router.push(`/task/${about.data!.id}`)} style={({ pressed }) => ({ margin: 12, marginBottom: 0, padding: 12, borderRadius: rad.md, flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: c.div })}>
      <View style={{ width: 38, height: 38, borderRadius: rad.md, backgroundColor: c.butter, alignItems: "center", justifyContent: "center" }}><Icon name={taskPay(about.data).startsWith("$") ? "dollar" : "heart"} size={17} color={c.butterInk} /></View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T size={11.5} weight="bold" color={c.muted2}>{about.data.poster_id === me.data?.id ? "asking about your task" : "you asked about this task"}{about.data.status !== "open" ? " · no longer open" : ""}</T>
        <T size={14.5} weight="bold" asis lines={1}>{about.data.title}</T>
      </View>
      <T size={14} weight="black" color={c.money}>{taskPay(about.data)}</T>
      <Icon name="chevron" size={12} color={c.muted} />
    </Pressable>
  ) : null;
  // pull down: the next unread chat, or if you're caught up, the next one down your list
  const listed = (all.data ?? []).filter((x) => x.kind !== "task" && !x.home_id && !(x).request && (x.last || x.org_id)).sort((a, b) => b.last_message_at.localeCompare(a.last_message_at));
  const at = listed.findIndex((x) => x.id === t.id);
  const next = listed.find((x) => x.unread && x.id !== t.id) ?? (listed.length > 1 ? listed[(at + 1) % listed.length] : undefined);
  const nextName = next ? (next.name ? (next.kind === "org_channel" ? "# " + next.name : next.name) : next.members.map((m) => m.user).filter((u) => u.id !== me.data!.id).map((u, _i, all) => nameAmong(u, all)).join(", ")) : "";
  const group = t.kind === "group" && !(t).class_year && !homeId;
  const raSet = new Set(ras.data ?? []);
  const guideTags = new Map((guides.data ?? []).map((g) => [g.user_id, `guide${g.class_year ? " · '" + String(g.class_year).slice(2) : ""}`]));
  for (const mdr of spaceMods.data?.mods ?? []) guideTags.set(mdr.user_id, "moderator");
  const iModerate = (spaceMods.data?.mods ?? []).some((mdr) => mdr.user_id === me.data!.id);
  const locked = (t as any).ra_only && !raSet.has(me.data.id) ? "only your RA posts here" : null;
  const unreadElse = (all.data ?? []).filter((x) => x.unread && x.id !== t.id && x.kind !== "task").length;
  // every channel (an org's, your hall's, your class's) opens the same channel menu; a dm opens the person
  const isChannel = !!t.org_id || !!homeId || !!(t).class_year || t.id === (all.data ?? []).find((x) => (x).class_year)?.id;
  // in an org or a hall with more than this one place to be, the name is a quick switcher: the board and the other
  // channels drop down under it, and the channel's own menu (mute, pins, photos) stays behind the dots
  const siblings = (all.data ?? []).filter((x) => (t.org_id ? x.org_id === t.org_id : homeId ? x.home_id === homeId : false) && x.kind !== "task")
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0) || Number(b.name === "general") - Number(a.name === "general") || (a.name ?? "").localeCompare(b.name ?? ""));
  const canSwitch = !peek && (!!t.org_id || siblings.length > 1);
  const openInfo = () => (dm ? router.push(`/u/${dm.id}`) : canSwitch ? setSw((v) => !v) : isChannel ? setChan(true) : setMenu(true));
  const outNow = ((locs.data ?? []) as any[]).filter((l) => people.some((p) => p.id === l.user_id));
  const inIt = new Set(people.map((p) => p.id));
  const canAdd = (friends.data ?? []).filter((f) => !inIt.has(f.id));
  const tile = { flex: 1, flexBasis: 0, minWidth: 0, height: 62, borderRadius: rad.md, backgroundColor: c.div, alignItems: "center", justifyContent: "center", gap: 5 } as const;
  const Frame = docked ? DockFrame : peek ? PeekFrame : Overlay;
  const run = async (fn: () => Promise<unknown>, ok?: string) => {
    try { await fn(); qc.invalidateQueries({ queryKey: ["thread", id] }); qc.invalidateQueries({ queryKey: ["threads"] }); if (ok) toast(ok); } catch (e) { toast(friendlyError(e)); }
  };
  return (
    <Frame onClose={() => (router.canGoBack() ? router.back() : router.replace("/social"))}>
      {/* the chat is its own card: dragged right, the page it came from shows underneath */}
      <Animated.View {...(docked ? {} : side.handlers)} style={{ flex: 1, paddingTop: Math.max(insets.top - 5, 0), paddingHorizontal: gutter, backgroundColor: c.bg, shadowColor: fx.shadow, shadowOpacity: 0.16, shadowRadius: 18, shadowOffset: { width: -6, height: 0 }, transform: [{ translateX: side.x }] }}>
      {/* the header: tap the name for what this chat or channel offers. a faint line underneath, like Discord */}
      <Row gap={6} style={{ paddingLeft: 2, paddingRight: docked ? 14 : 8, height: docked ? 68 : 46, ...(docked ? { paddingTop: 6 } : null) }}>
        {docked ? <View style={{ width: 8 }} /> : <Pressable accessibilityLabel={unreadElse ? `Back, ${unreadElse} unread` : "Back"} hitSlop={6} onPress={() => (router.canGoBack() ? router.back() : router.replace("/social"))} style={({ pressed }) => ({ height: 44, paddingHorizontal: 8, flexDirection: "row", alignItems: "center", gap: 2, borderRadius: rad.md, backgroundColor: pressed ? c.press : "transparent" })}>
          <Icon name="back" size={21} color={c.ink} stroke={2.2} />
          {unreadElse ? <Tag bg={c.alert} fg={fx.cream} style={{ marginLeft: -2 }}>{unreadElse > 9 ? "9+" : unreadElse}</Tag> : null}
        </Pressable>}
        <Pressable accessibilityRole="button" accessibilityLabel={`${title}, details`} onPress={openInfo} style={({ pressed }) => ({ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 10, height: 48, paddingHorizontal: 4, borderRadius: rad.md, backgroundColor: pressed ? c.press : "transparent" })}>
          {t.kind === "org_channel" ? null : group && others.length > 1 ? <GroupAvatar people={others} size={36} /> : <Avatar name={title} path={dm?.avatar_path} size={36} />}
          <View style={{ flex: 1, minWidth: 0 }}>
            <Row gap={4}>
              {(t).forum ? <Icon name="chat" size={17} color={c.muted} /> : t.photos ? <Icon name="camera" size={18} color={c.muted} /> : t.kind === "org_channel" ? <Icon name="hash" size={18} stroke={2} color={c.muted} /> : null}
              <T size={t.kind === "org_channel" ? 17 : 16} weight="black" asis lines={1} style={{ flexShrink: 1 }}>{t.kind === "org_channel" ? chanName(t.name) : title}</T>
              {(t).officers_only ? <Icon name="lock" size={12} color={c.muted} /> : null}
              <View style={canSwitch ? { transform: [{ rotate: sw ? "-90deg" : "90deg" }] } : undefined}><Icon name="chevron" size={11} color={c.muted} stroke={2.6} /></View>
            </Row>
            {t.kind === "dm" ? null : <T size={12} color={c.muted2} asis lines={1}>{/* who it is or where it lives, never a head count */}{t.kind === "org_channel" ? (chanOrg?.name ?? "channel") : group ? others.map((o, _i, all) => nameAmong(o, all)).join(", ") : homeId ? "your hall" : (t).class_year ? "your class" : "group chat"}{muted.data ? " · muted" : ""}</T>}
          </View>
        </Pressable>
        {t.org_id && boardNew ? (
          <Pressable accessibilityLabel={`${boardNew} new on the board`} onPress={() => router.push(`/board/${t.org_id}` as never)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 5, height: 32, paddingHorizontal: 11, borderRadius: rad.sm, backgroundColor: c.alert, transform: [{ scale: pressed ? 0.985 : 1 }] })}>
            <Icon name="save" size={12} color={fx.cream} solid /><T size={13} weight="black" color={fx.cream}>{boardNew} new</T>
          </Pressable>
        ) : null}
        {t.photos && t.org_id ? <Pressable accessibilityLabel="See every photo" onPress={() => router.push(`/org/photos/${t.org_id}?all=1` as never)} hitSlop={4} style={({ pressed }) => ({ height: 36, paddingHorizontal: 11, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: pressed ? c.press : c.soft })}><Icon name="grid" size={15} color={c.ink} /><T size={13.5} weight="bold">all</T></Pressable> : <Pressable accessibilityLabel="Events in this chat" onPress={() => setEvents(true)} hitSlop={4} style={({ pressed }) => ({ width: 40, height: 40, borderRadius: rad.md, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? c.press : "transparent" })}><Icon name="cal" size={20} color={c.ink} /></Pressable>}
        <Pressable accessibilityLabel="Chat details" onPress={() => (isChannel ? setChan(true) : setMenu(true))} hitSlop={4} style={({ pressed }) => ({ width: 40, height: 40, borderRadius: rad.md, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? c.press : "transparent" })}><Icon name="more" size={20} color={c.ink} /></Pressable>
      </Row>
      {liveHere && !preview ? (
        <Pressable accessibilityRole="link" accessibilityLabel={`${liveHere.now ? "Happening now" : "Starting soon"}: ${liveHere.event.title}`} onPress={() => router.push(`/event/${liveHere.event.id}` as never)}
          style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 40, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: c.div, backgroundColor: pressed ? c.press : c.bg })}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: liveHere.now ? c.rose : c.muted }} />
          <T size={13} weight="black" color={liveHere.now ? c.roseInk : c.muted2}>{liveHere.now ? "happening now" : "starting soon"}</T>
          <T size={14} weight="bold" asis lines={1} style={{ flex: 1 }}>{liveHere.event.title}</T>
          {liveHere.going ? <T size={12.5} color={c.muted2}>{liveHere.going} going</T> : null}
          <Icon name="chevron" size={11} color={c.muted2} />
        </Pressable>
      ) : null}
      {t.photos && t.org_id && !preview && !(docked && roomW >= 1240) ? <PhotoAlbums threadId={t.id} orgId={t.org_id} /> : null}
      {(t).forum ? <ForumView threadId={t.id} openPost={forumPost} startNew={forumNew === "1"} myId={me.data.id} canModerate={roles.has(me.data.id)} /> : <ChatView photos={!!t.photos} bubbles={t.kind === "dm" || (group && people.length <= 12)} canGame={!preview && !t.org_id && !homeId && !(t).class_year} planChat={(plansQ.data ?? []).some((p) => p.thread_id === t.id)} canAsk={!preview && (group || (t.kind === "org_channel" && roles.has(me.data.id)) || (t.kind === "group" && !(t).class_year && !homeId))} since={peek ? null : since} replyStart={replyStart ?? null} canRemove={iModerate} boardOf={t.org_id} roles={roles} pinsTick={pinsTick} threadId={t.id} people={people} ras={raSet} tags={guideTags} locked={locked}
        intro={
          // Discord-style: an empty chat says who it's with and that this is the start, instead of a blank page
          <View style={{ gap: 6, paddingBottom: 18 }}>
            {dm ? <Avatar name={dm.full_name} path={dm.avatar_path} id={dm.id} size={72} /> : others.length ? <GroupAvatar people={others} size={72} /> : null}
            <T size={24} weight="display" asis style={{ marginTop: 6 }}>{dm ? dm.full_name : title}</T>
            {dm ? null : <View style={{ marginTop: 10, marginBottom: 2 }}><DuckSays pose="peek" spot="emptyChat" size="sm" center={false} /></View>}
            {dm ? <T size={14} color={c.muted2} asis>{`this is the start of your messages with ${dm.full_name.split(" ")[0]}. say hi!`}</T> : null}
            {/* like discord's "wave to say hi": one tap, and the duck waves for you */}
            {dm ? (
              <Pressable accessibilityLabel={`Wave at ${dm.full_name}`} onPress={async () => { try { await api.sendMessage(t.id, "waved at you"); qc.invalidateQueries({ queryKey: ["messages", t.id] }); qc.invalidateQueries({ queryKey: ["threads"] }); } catch (e) { toast(friendlyError(e)); } }}
                style={({ pressed }) => ({ alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 10, marginTop: 8, paddingLeft: 6, paddingRight: 14, height: 48, borderRadius: rad.md, backgroundColor: pressed ? c.press : c.pinkTint })}>
                <Image source={require("../../assets/goose.png")} style={{ width: 38, height: 37 }} contentFit="contain" />
                <T size={14.5} weight="bold" color={c.roseInk}>wave to say hi</T>
              </Pressable>
            ) : null}
          </View>
        }
        top={<>{aboutCard}{(t).fades_at ? (
          <Pressable accessibilityRole="button" onPress={async () => { try { await api.chatKeep(t.id); th.refetch(); qc.invalidateQueries({ queryKey: ["threads"] }); toast("kept · it's a regular group chat now"); } catch (e) { toast(friendlyError(e)); } }} style={{ marginHorizontal: 12, marginTop: 6, flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 8, paddingHorizontal: 12, borderRadius: rad.md, ...pol(c, c.soft)}}>
            <Icon name="clock" size={13} color={c.muted2} />
            <T size={12.5} color={c.muted2} style={{ flex: 1 }} asis>this plan's chat leaves your messages {new Date((t).fades_at) < new Date() ? "now" : new Date((t).fades_at).toLocaleDateString("en-US", { weekday: "long" }).toLowerCase()}, unless you keep talking</T>
            <T size={12.5} weight="bold" color={c.roseInk}>keep it</T>
          </Pressable>
        ) : null}{dm && (t as api.ThreadRow).request ? (
          // a request to you: nothing is shared back until you answer. replying accepts it too.
          <View style={{ margin: 12, padding: 12, gap: 9, borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
            <T size={14} weight="bold" asis>{dm.full_name.split(" ")[0]} isn't someone you know yet</T>
            <T size={12.5} color={c.muted2}>accept to chat (replying does the same), or delete it and they won't be told.</T>
            <Row gap={8}>
              <Button small kind="outline" label="delete" style={{ flex: 1 }} onPress={async () => { try { await api.declineRequest(t.id); qc.invalidateQueries({ queryKey: ["threads"] }); router.back(); } catch (e) { toast(friendlyError(e)); } }} />
              <Button small kind="outline" label="block" style={{ flex: 1 }} onPress={async () => { try { await api.blockUser(dm.id); qc.invalidateQueries({ queryKey: ["threads"] }); router.back(); } catch (e) { toast(friendlyError(e)); } }} />
              <Button small label="accept" style={{ flex: 1 }} onPress={async () => { try { await api.acceptRequest(t.id); th.refetch(); qc.invalidateQueries({ queryKey: ["threads"] }); } catch (e) { toast(friendlyError(e)); } }} />
            </Row>
          </View>
        ) : dm && (t as api.ThreadRow).pending ? (
          <View style={{ margin: 12, padding: 12, borderRadius: rad.md, backgroundColor: c.soft }}>
            <T size={13} weight="bold" asis>this goes to {dm.full_name.split(" ")[0]} as a message request</T>
            <T size={12.5} color={c.muted2}>you can send up to 3 messages until they accept.</T>
          </View>
        ) : null}</>}
        onPullNext={next ? () => router.replace(`/chat/${next.id}`) : null} pullLabel={next ? nextName : undefined} placeholder={`message ${dm ? dm.full_name.split(" ")[0] : t.name ?? "the group"}`} />}
      {/* the quick switcher: drops from under the header, over the messages */}
      {sw && canSwitch ? (
        <>
          <Pressable accessibilityLabel="Close" onPress={() => setSw(false)} style={{ position: "absolute", top: insets.top + 56, left: 0, right: 0, bottom: 0, backgroundColor: c.scrimSoft }} />
          <View style={[{ position: "absolute", top: insets.top + 60, left: 10, right: 10, maxHeight: 420, padding: 6, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, shadowColor: fx.shadowDeep, shadowOpacity: 0.18, shadowRadius: 24, shadowOffset: { width: 0, height: 10 } }, Platform.OS === "web" ? ({ animationName: "rl-fadein", animationDuration: "160ms" } as object) : null]}>
            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              {t.org_id ? (
                <Pressable accessibilityRole="button" onPress={() => { setSw(false); router.replace(`/board/${t.org_id}` as never); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, height: 46, paddingHorizontal: 12, borderRadius: rad.md, backgroundColor: pressed ? c.press : "transparent" })}>
                  <Icon name="save" size={16} color={c.muted} /><T size={15.5} weight="semi" style={{ flex: 1 }}>board</T>
                  {boardNew ? <Tag bg={c.alert} fg={fx.cream}>{boardNew > 9 ? "9+" : boardNew}</Tag> : null}
                </Pressable>
              ) : null}
              {siblings.map((x) => {
                const on = x.id === t.id;
                return (
                  <Pressable key={x.id} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => { setSw(false); if (!on) router.replace(`/chat/${x.id}` as never); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, height: 46, paddingHorizontal: 12, borderRadius: rad.md, ...pol(c, on ? c.soft : pressed ? c.press : "transparent")})}>
                    {(x).officers_only ? <Icon name="lock" size={15} color={c.muted} /> : (x).forum ? <Icon name="chat" size={15} color={c.muted} /> : <Icon name="hash" size={15} stroke={2} color={c.muted} />}
                    <T size={15.5} weight={x.unread && !on ? "black" : "semi"} asis lines={1} style={{ flex: 1 }}>{chanName(x.name)}</T>
                    {x.unread && !on ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.alert }} /> : null}
                  </Pressable>
                );
              })}
              <View style={{ height: 1, backgroundColor: c.div, marginVertical: 5, marginHorizontal: 8 }} />
              <Pressable accessibilityRole="button" onPress={() => { setSw(false); setChan(true); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, height: 44, paddingHorizontal: 12, borderRadius: rad.md, backgroundColor: pressed ? c.press : "transparent" })}>
                <Icon name="gear" size={15} color={c.muted} /><T size={14.5} weight="semi" color={c.muted2}>channel settings</T>
              </Pressable>
            </ScrollView>
          </View>
        </>
      ) : null}
      </Animated.View>

      <Sheet open={events} onClose={() => setEvents(false)} title="events in this chat" sub="everything that's been shared here">
        {events ? <SharedEvents threadId={t.id} onOpen={() => setEvents(false)} /> : null}
        <Button kind="soft" icon="plus" label="make a plan" onPress={() => { setEvents(false); router.push("/compose?kind=event"); }} />
      </Sheet>
      <ChannelSheet channel={chan ? { id: t.id, name: t.name, org_id: t.org_id, officers_only: (t).officers_only } : null} onClose={() => setChan(false)}
        onPins={() => setPinsTick((n) => n + 1)} onEvents={() => setEvents(true)} onShared={() => setShared(true)} />
      <PlanSheet open={planning} onClose={() => setPlanning(false)} fromChat={group ? { id: t.id, name: title, count: people.length } : null} />
      <Sheet open={menu} onClose={() => setMenu(false)}>
        <View style={{ alignItems: "center", gap: 6, paddingTop: 2 }}>
          <Row gap={0}>{(group ? people.slice(0, 3) : people.slice(0, 1)).map((p, i) => <View key={p.id} style={{ marginLeft: i ? -16 : 0, borderRadius: 34, borderWidth: 3, borderColor: c.bg }}><Avatar name={p.full_name} path={p.avatar_path} id={p.id} size={60} /></View>)}</Row>
          <T size={21} weight="display" asis center onPress={group ? () => { setName(t.name ?? ""); setMenu(false); setRename(true); } : undefined}>{title}</T>
          <T size={13} color={c.muted2}>{group ? "group chat" : t.kind === "org_channel" ? "channel" : "chat"} · {people.length} people</T>
        </View>
        <Row gap={8}>
          {group ? <Pressable onPress={() => { setMenu(false); setAdding(true); }} style={({ pressed }) => [tile, { opacity: pressed ? 0.8 : 1 }]}><Icon name="addfriend" size={19} color={c.ink} /><T size={12} weight="semi" lines={1}>add</T></Pressable> : null}
          {group ? <Pressable onPress={() => { setMenu(false); setPlanning(true); }} style={({ pressed }) => [tile, { opacity: pressed ? 0.8 : 1 }]}><Icon name="cal" size={19} color={c.ink} /><T size={12} weight="semi" lines={1}>plan</T></Pressable> : null}
          {group ? <Pressable onPress={async () => { try { const code = await api.groupInviteCode(t.id); const url = `https://${process.env.EXPO_PUBLIC_DOMAIN}/g/${code}`; if (Platform.OS === "web" && navigator.clipboard) { await navigator.clipboard.writeText(url); toast("invite link copied · anyone at your school can join with it"); } else await Share.share({ message: url }); } catch (e) { toast(friendlyError(e)); } }} style={({ pressed }) => [tile, { opacity: pressed ? 0.8 : 1 }]}><Icon name="link" size={19} color={c.ink} /><T size={12} weight="semi" lines={1}>invite</T></Pressable> : null}
          <Pressable onPress={async () => { const was = !!muted.data; qc.setQueryData(["thread", id, "muted"], !was); try { await api.setChatMuted(id, !was); toast(was ? "notifications on for this chat" : "muted · you won't be notified"); } catch (e) { qc.setQueryData(["thread", id, "muted"], was); toast(friendlyError(e)); } }} style={({ pressed }) => [tile, { opacity: pressed ? 0.8 : 1 }]}><Icon name="bell" size={19} color={c.ink} /><T size={12} weight="semi" lines={1}>{muted.data ? "muted" : "alerts"}</T></Pressable>
          <Pressable onPress={() => { setMenu(false); setShared(true); }} style={({ pressed }) => [tile, { opacity: pressed ? 0.8 : 1 }]}><Icon name="camera" size={19} color={c.ink} /><T size={12} weight="semi" lines={1}>photos</T></Pressable>
        </Row>
        {/* your location in this chat: off until you turn it on; leaving the chat ends it */}
        {group ? (() => {
          const on = !!((t).members ?? []).find((m: any) => m.user_id === me.data!.id)?.share_location;
          const all = me.data!.location_mode === "friends", off = me.data!.location_mode === "off";
          return (
            <Pressable accessibilityRole="switch" accessibilityState={{ checked: on || all }} disabled={all} onPress={() => run(async () => { await api.setChatLocation(t.id, !on); await th.refetch(); qc.invalidateQueries({ queryKey: ["threads"] }); }, on ? "your location is off for this chat" : off ? "on · you're on ghost right now, so nobody sees you yet" : "friends in this chat can see you on the map")}
              style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: rad.md, borderWidth: 1, borderColor: c.div, backgroundColor: c.card }}>
              <Icon name="pin" size={18} color={c.ink} />
              <View style={{ flex: 1 }}>
                <T size={14.5} weight="bold">share my location here</T>
                <T size={12} color={c.muted2} asis>{all ? "friends here already see you" : "only friends in this chat see you"}</T>
              </View>
              <View style={{ width: 42, height: 26, borderRadius: 13, padding: 3, backgroundColor: on || all ? c.sageInk : c.soft, alignItems: on || all ? "flex-end" : "flex-start", opacity: all ? 0.5 : 1 }}><View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: "#fff" }} /></View>
            </Pressable>
          );
        })() : null}
        {/* a real little map of where everyone here is (who shares it with you), then what's been shared */}
        <Pressable onPress={() => { setMenu(false); router.push("/map"); }} style={{ height: 170, borderRadius: rad.lg, overflow: "hidden", backgroundColor: c.map }}>
          <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}>
            <MapView style={{ flex: 1 }} scrollEnabled={false} zoomEnabled={false}
              initialRegion={{ latitude: outNow.length ? outNow.reduce((a: number, l: any) => a + l.lat, 0) / outNow.length : 42.7302, longitude: outNow.length ? outNow.reduce((a: number, l: any) => a + l.lng, 0) / outNow.length : -73.6788, latitudeDelta: 0.014, longitudeDelta: 0.014 }}>
              {outNow.map((l: any) => (
                <Marker key={l.user_id} coordinate={{ latitude: l.lat, longitude: l.lng }}>
                  <View style={{ borderRadius: rad.lg, borderWidth: 2.5, borderColor: fx.cream }}><Avatar name={l.user?.full_name ?? "?"} path={l.user?.avatar_path} id={l.user?.id} size={30} /></View>
                </Marker>
              ))}
            </MapView>
          </View>
          <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 12, paddingVertical: 10, flexDirection: "row", justifyContent: "space-between", backgroundColor: "rgba(30,22,18,0.55)" }}>
            <T size={13.5} weight="bold" color={fx.cream} asis lines={1} style={{ flex: 1 }}>{outNow.length ? `out now · ${outNow.map((l: any) => (l.user?.full_name ?? "").split(" ")[0]).slice(0, 3).join(", ")}` : "nobody here is out right now"}</T>
            <T size={13} weight="bold" color={fx.cream}>open map ›</T>
          </View>
        </Pressable>
        <SharedEvents threadId={t.id} onOpen={() => setMenu(false)} heading />
        {group ? (
          <Pressable onPress={() => { setMenu(false); router.push(`/org/new?from=${t.id}&name=${encodeURIComponent(t.name ?? "")}` as never); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: rad.md, ...polished(c), opacity: pressed ? 0.8 : 1 })}>
            <Icon name="plus" size={18} color={c.ink} />
            <View style={{ flex: 1 }}><T size={14.5} weight="bold">add channels & a board</T><T size={12} color={c.muted2}>turn this chat into a group</T></View>
            <Icon name="chevron" size={14} color={c.muted} />
          </Pressable>
        ) : null}
        {/* photo albums for this chat: everyone here is in them */}
        {t.kind === "dm" || group ? <Button kind="soft" icon="camera" label="photo albums" onPress={() => { setMenu(false); router.push(`/albums?chat=${t.id}` as never); }} /> : null}
        <View style={{ borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, overflow: "hidden" }}>
          {people.map((p, i) => (
            <Pressable key={p.id} onPress={() => { setMenu(false); router.push(`/u/${p.id}`); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 50, paddingHorizontal: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.div, backgroundColor: pressed ? c.press : "transparent" })}>
              <Avatar name={p.full_name} path={p.avatar_path} id={p.id} size={32} /><T size={14.5} weight="bold" asis style={{ flex: 1 }}>{p.full_name}</T>{p.id === me.data!.id ? <T size={12} color={c.muted2}>you</T> : (t).created_by === p.id ? <T size={12} color={c.muted2}>started it</T> : null}
              {group && (t).created_by === me.data!.id && p.id !== me.data!.id ? <T size={12.5} weight="bold" color={c.danger} onPress={() => run(() => api.removeFromGroup(t.id, p.id), `${p.full_name.split(" ")[0]} removed`)}>remove</T> : null}
            </Pressable>
          ))}
        </View>
        {group ? <Pressable onPress={() => Alert.alert("leave this group?", undefined, [{ text: "cancel", style: "cancel" as const }, { text: "leave", style: "destructive" as const, onPress: async () => { setMenu(false); await run(() => api.leaveGroup(t.id)); router.replace("/social"); } }])} style={{ height: 44, borderRadius: rad.md, alignItems: "center", justifyContent: "center", ...polished(c) }}><T size={14.5} weight="bold" color={c.danger}>leave group</T></Pressable> : null}
      </Sheet>
      <Sheet open={shared} onClose={() => setShared(false)} title="shared in this chat">
        <SharedPhotos threadId={t.id} />
      </Sheet>
      <Sheet open={rename} onClose={() => setRename(false)} title="rename group">
        <Field value={name} onChangeText={setName} maxLength={40} placeholder="group name" />
        <Button label="save" disabled={!name.trim()} onPress={() => run(() => api.renameGroup(t.id, name.trim())).then(() => setRename(false))} />
      </Sheet>
      <Sheet open={adding} onClose={() => setAdding(false)} title="add a friend">
        {canAdd.length ? canAdd.map((f) => (
          <Pressable key={f.id} onPress={() => run(() => api.addToGroup(t.id, f.id), `${f.full_name.split(" ")[0]} added`)} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 }}>
            <Avatar name={f.full_name} path={f.avatar_path} id={f.id} size={34} /><T size={15} weight="bold" asis style={{ flex: 1 }}>{f.full_name}</T><T size={13} weight="black" color={c.blueInk}>add</T>
          </Pressable>
        )) : <T size={14} color={c.muted2}>all your friends are already here</T>}
      </Sheet>
    </Frame>
  );
}

// in a swipe preview: just the page, not touchable, no pop-over layer
/** beside the list on a computer: fills its space and takes clicks */
export function DockFrame({ children }: { children: React.ReactNode; onClose?: () => void }) { return <View style={{ flex: 1 }}>{children}</View>; }
function PeekFrame({ children }: { children: React.ReactNode; onClose?: () => void }) {
  return <View pointerEvents="none" style={{ flex: 1 }}>{children}</View>;
}
