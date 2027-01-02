import { interestIcon } from "@/lib/interestIcons";
import { useOrgOrder } from "@/components/Rail";
import { pol, polished, polishedTone } from "@/lib/frost";
// Someone's profile, as the prototype's preview: banner and photo, what they're about, then what you share with
// them (friends, clubs, classes, events you both went to) and the roles they hold.
import { shareUrl } from "@/lib/shareUrl";
import { ProfileBanner } from "@/components/ProfileBanner";
import { lineOf } from "@/lib/duck";
import { PersonRide } from "@/components/GooseRide";
import { FoundingBadge } from "@/components/Founding";
import { IgChip, LinkedInChip } from "@/components/Instagram";
import { CloseFriendChip } from "@/components/CloseFriend";
import { Image } from "expo-image";
import { BucketCard } from "@/components/Bucket";
import { router, useLocalSearchParams } from "expo-router";
import { PassCheckIn } from "@/components/PassCheckIn";
import { ChallengeBadges } from "@/components/Things";
import { trackItem } from "@/lib/signals";
import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Pressable, ScrollView, View } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Icon } from "@/components/Icon";
import { OrgPeekHost, peekOrg } from "@/components/OrgPeek";
import { ReportSheet } from "@/components/ReportSheet";
import { ActionList, Avatar, Button, Field, Sheet, T, VerifiedBadge, useToast, SheetScreen, SheetLoading, Row, useCanModerate } from "@/components/ui";
import { useFriendLinks, useFriends, useKnown, useMe, useProfile, useSchool, useCloseness, useMyOrgs } from "@/hooks/data";
import { ProgramLines } from "@/components/Programs";
import * as api from "@/lib/api";
import { Song } from "@/components/Song";
import { ago } from "@/lib/format";
import { supabase, friendlyError, publicUrl, uploadImage } from "@/lib/supabase";
import { setFriendPicLocal, useFriendPic } from "@/lib/friendPics";
import { pickPhoto } from "@/lib/pickPhoto";
import { useColors, rad, fx } from "@/lib/theme";

type Peek = {
  friends?: { id: string; full_name: string; avatar_path: string | null; close: boolean; active_at: string | null }[];
  orgs?: { id: string; name: string; logo_path: string | null; color: string; title: string | null; role: string; members: number }[];
  classes?: string[];
  events?: { id: string; title: string; cover_path: string | null; starts_at: string }[];
  tasks?: number; would_again?: number | null; reply_mins?: number | null;
  positions?: { org_id: string; name: string; logo_path: string | null; color: string; title: string }[];
};
const first = (n: string) => n.split(" ")[0];
const replyText = (m: number) => (m < 20 ? "usually within minutes" : m < 90 ? "usually within the hour" : m < 6 * 60 ? "usually a few hours" : "usually within a day");

export default function ProfileScreen() {
  const canMod = useCanModerate();   // a mod removes (marked) instead of reporting to themselves
  const c = useColors();
  const toast = useToast();
  const { id, share, pass } = useLocalSearchParams<{ id: string; share?: string; pass?: string }>();
  useEffect(() => { trackItem(`person:${id}`); }, [id]);   // what you open shapes your order and what trends
  const p = useProfile(id);
  const creatorPages = useQuery({ queryKey: ["creatorPagesOf", id], queryFn: () => api.creatorPagesOf(String(id)), enabled: !!id, staleTime: 120_000 });
  const known = useKnown(id);
  const me = useMe();
  const school = useSchool();
  const progs = useQuery({ queryKey: ["programs", id], queryFn: () => api.programs(id as string), enabled: !!id, staleTime: 300_000 });
  const founding = useQuery({ queryKey: ["foundingLeft"], queryFn: api.foundingLeft, staleTime: 60_000 });
  const spotted = useQuery({ queryKey: ["spotted", id], queryFn: () => api.spottedCount(id as string), enabled: !!id, staleTime: 300_000 });
  const friends = useFriends();
  const myPic = useFriendPic(id);
  const links = useFriendLinks();
  const qc = useQueryClient();
  // "remove" / "take it back" asks twice in place: the button changes, and goes back by itself if you leave it
  const [armed, setArmed] = useState(false);
  const armW = useRef(new Animated.Value(0)).current;
  const armT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const arm = (on: boolean) => {
    if (armT.current) clearTimeout(armT.current);
    setArmed(on);
    Animated.timing(armW, { toValue: on ? 1 : 0, duration: 200, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    if (on) armT.current = setTimeout(() => arm(false), 4000);
  };
  const [frBusy, setFrBusy] = useState(false);
  const [menu, setMenu] = useState(false);
  const [rep, setRep] = useState(false);
  const [all, setAll] = useState(false);
  const [tab, setTab] = useState<"friends" | "orgs">("friends");
  // mutuals come in the order that means most to you: your closest friends, and your clubs in the order you keep them
  const closeTo = useCloseness();
  const myOrgs = useMyOrgs();
  const [myOrgList] = useOrgOrder(((myOrgs.data ?? []) as any[]).filter((m) => m?.org));
  const orgRank = (oid: string) => { const i = myOrgList.findIndex((m: any) => m.org.id === oid); return i < 0 ? 1e6 : i; };
  const note = useQuery({ queryKey: ["personNote", id], queryFn: () => api.personNote(id), enabled: !!id });
  const peek = useQuery({ queryKey: ["profilePeek", id], enabled: !!id, queryFn: async () => ((await supabase.rpc("profile_peek", { uid: id })).data ?? {}) as Peek });
  const [noteOpen, setNoteOpen] = useState(false);
  const [nick, setNick] = useState("");
  const [memo, setMemo] = useState("");
  const shareName = (p.data)?.full_name;
  useEffect(() => {
    if (share === "1" && shareName) shareUrl(`https://${process.env.EXPO_PUBLIC_DOMAIN}/u/${id}`).catch(() => {});
  }, [share, shareName, id]);
  if (!p.data || !me.data) return <SheetLoading {...known} lower={72} />;
  const u = p.data;
  const isMe = u.id === me.data.id;
  const isFriend = !isMe && ((friends.data ?? []) as { id: string }[]).some((f) => f.id === u.id);
  const state = (links.data ?? {})[u.id] ?? ((friends.data ?? []).some((f) => f.id === u.id) ? "friends" : "none");
  const slim = { height: 36, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 } as const;
  const friendDo = async (fn: () => Promise<unknown>, ok: string) => {
    setFrBusy(true);
    try { const st = await fn(); toast(st === "accepted" ? "you're friends now" : ok); await Promise.all([links.refetch(), friends.refetch()]); qc.invalidateQueries({ queryKey: ["friendRequests"] }); qc.invalidateQueries({ queryKey: ["sentRequests"] }); }
    catch (e) { toast(friendlyError(e)); } finally { setFrBusy(false); }
  };
  const pk = peek.data ?? {};
  const mf = pk.friends ?? [], mo = pk.orgs ?? [], mc = pk.classes ?? [], evs = (pk.events ?? []).filter((e) => new Date(e.starts_at).getTime() < Date.now()), pos = pk.positions ?? [];
  const mfTop = api.byCloseness(mf, (f: any) => f.id, closeTo).slice(0, 3);
  const moTop = [...mo].sort((a, b) => orgRank(a.id) - orgRank(b.id)).slice(0, 3);
  const more = (n: number, go: () => void, square?: boolean) => (
    <Pressable key={"more" + (square ? "o" : "f")} accessibilityLabel={`${n} more`} onPress={go} style={{ width: tile + 14, alignItems: "center", gap: 5 }}>
      <View style={{ width: tile, height: tile, borderRadius: square ? rad.md : tile / 2, ...polished(c), alignItems: "center", justifyContent: "center" }}><T size={15} weight="black">+{n}</T></View>
      <T size={12} weight="bold" color={c.muted2}>more</T>
    </Pressable>
  );   // only ones that have happened, and you both said going
  const myInts: string[] = (me.data).interests ?? [];
  const shared: string[] = ((u.interests ?? []) as string[]).filter((x) => myInts.includes(x));
  const ints: string[] = [...shared, ...((u.interests ?? []) as string[]).filter((x) => !shared.includes(x))];
  const mutualLine = [mf.length ? `${mf.length} friend${mf.length > 1 ? "s" : ""}` : "", mo.length ? `${mo.length} org${mo.length > 1 ? "s" : ""}` : "", mc.length ? `${mc.length} class${mc.length > 1 ? "es" : ""}` : ""].filter(Boolean).join(" · ");
  const stats = [
    pk.tasks ? { icon: "star" as const, top: `${pk.tasks} task${pk.tasks > 1 ? "s" : ""} done`, sub: pk.would_again != null ? `${pk.would_again}% would ask again` : "on rally" } : null,
    pk.reply_mins != null ? { icon: "chat" as const, top: pk.reply_mins < 90 ? "replies fast" : "replies", sub: replyText(pk.reply_mins) } : null,
  ].filter(Boolean) as { icon: "star" | "chat"; top: string; sub: string }[];
  const tile = 54;

  return (
    <SheetScreen pad={false} lower={72} under={
      <View style={{ height: 120, overflow: "hidden" }}>
        <ProfileBanner path={u.banner_path} name={u.full_name} />
      </View>
    } over={!isMe ? (
      <Pressable accessibilityLabel="More" onPress={() => setMenu(true)} style={{ position: "absolute", right: 14, top: 14, width: 42, height: 42, borderRadius: 21, backgroundColor: "rgba(255,253,246,0.6)", alignItems: "center", justifyContent: "center" }}>
        <Icon name="more" size={18} color={c.ink} />
      </Pressable>
    ) : undefined}>
      {/* the banner is pinned to the top of the sheet; everything below slides up over it */}
      {pass && !isMe ? <PassCheckIn userId={u.id} token={String(pass)} name={u.full_name} /> : null}
      <View style={{ height: 120 }} />
      <View style={{ backgroundColor: c.bg, paddingHorizontal: 16, paddingBottom: 56, gap: 14, flexGrow: 1 }}>
      <View style={{ alignSelf: "flex-start", marginTop: -52, borderRadius: 52, borderWidth: 4, borderColor: c.bg }}><Avatar name={u.full_name} path={u.avatar_path} id={u.id} size={96} /></View>
      <View style={{ gap: 6, marginTop: -2 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          <T size={30} weight="display" asis>{u.full_name}</T>{u.verified ? <VerifiedBadge size={18} /> : null}{u.founding ? <FoundingBadge /> : null}{(u).ride ? <View style={{ marginLeft: 4 }}><PersonRide name={u.full_name} path={u.avatar_path} id={u.id} ride={(u).ride} size={30} /></View> : null}
        </View>
        {note.data?.nickname && !isMe ? <T size={12.5} weight="bold" color={c.muted2} asis>you call them {note.data.nickname}</T> : null}
        {u.bio ? <T size={15.5} asis color={c.muted2}>{u.bio}</T> : <T size={13.5} color={c.faint}>{lineOf("emptyBio", u.id)}</T>}
        {u.album_url ? (
          <View style={{ gap: 4 }}>
            <Row gap={6}><T size={12} weight="black" color={u.album_mine ? c.roseInk : c.muted2} style={{ flex: 1 }}>{u.album_mine ? `${(u.full_name ?? "").split(" ")[0].toLowerCase()} made this` : "the album on repeat"}</T><T size={12} weight="bold" color={c.muted2} onPress={() => router.push("/albums" as never)}>everyone's albums ›</T></Row>
            <Song url={u.album_url} />
          </View>
        ) : null}
        <ProgramLines userId={u.id} schoolName={school.data?.name} shortName={school.data?.short_name} major={u.major} />
        {spotted.data ? <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}><Icon name="eye" size={13} color={c.muted2} /><T size={13.5} color={c.muted2}>spotted {spotted.data} {spotted.data === 1 ? "event" : "events"} for campus</T></View> : null}
        {/* class and major are a line of text under the bio; the one row of pills below is what they're into (Dec 11) */}
        {u.major || u.class_year ? (
          <Row gap={8}>
            {u.major && (progs.data ?? []).length < 2 ? <T size={14} weight="bold" color={c.muted2} asis lines={1} style={{ flexShrink: 1 }}>{u.major}</T> : null}
            {u.class_year ? <Pressable accessibilityLabel={`Class of ${u.class_year}`} disabled={me.data?.class_year !== u.class_year} onPress={() => router.push("/social?space=class" as never)} style={({ pressed }) => (me.data?.class_year === u.class_year ? { height: 24, paddingHorizontal: 8, borderRadius: rad.sm, backgroundColor: c.wheatSoft, justifyContent: "center", opacity: pressed ? 0.7 : 1 } : { height: 24, paddingHorizontal: 8, borderRadius: rad.sm, borderWidth: 1, borderColor: c.div, justifyContent: "center" })}><T size={12.5} weight="bold" color={me.data?.class_year === u.class_year ? c.wheatInk : c.muted2} asis>{(u).role === "alum" ? "alum " : ""}'{String(u.class_year).slice(2)}</T></Pressable> : null}
          </Row>
        ) : null}
        <ChallengeBadges userId={u.id} />
      </View>
      {/* the creator pages they're behind: theirs, and any they're part of (a band is five people) */}
      {(creatorPages.data ?? []).map((k) => (
        <Pressable key={k.id} accessibilityRole="button" onPress={() => router.push(`/c/${k.handle}` as never)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 50, paddingHorizontal: 10, borderRadius: rad.md, backgroundColor: c.soft, opacity: pressed ? 0.7 : 1 })}>
          <Avatar name={k.name} path={k.photo} size={34} />
          <View style={{ flex: 1, minWidth: 0 }}><T size={14.5} weight="bold" asis lines={1}>{k.name}</T><T size={12.5} color={c.muted2} asis lines={1}>{[k.role, api.doesLabel(k)].filter(Boolean).join(" · ")}</T></View>
          <Icon name="chevron" size={13} color={c.muted2} />
        </Pressable>
      ))}
      {!isMe ? (
        // one row, slim, same shape as the buttons on an event. the second button follows where you two stand:
        // add friend → requested (tap to take it back) → friends (a small icon; tap for remove). if they asked you: accept.
        <View style={{ flexDirection: "row", gap: 8, zIndex: 3 }}>
          {armed ? <Pressable accessibilityLabel="Never mind" onPress={() => arm(false)} style={{ position: "absolute", top: -1200, bottom: -2400, left: -40, right: -40 }} /> : null}
          <Pressable accessibilityRole="button" onPress={async () => { try { router.push(`/chat/${await api.startDm(u.id)}`); } catch (e) { toast(friendlyError(e)); } }} style={({ pressed }) => ({ ...slim, flex: 1, flexBasis: 0, minWidth: 0, ...pol(c, pressed ? fx.inkDeep : c.ink)})}>
            <Icon name="dm" size={14} color={c.bg} /><T size={13} weight="bold" color={c.bg}>message</T>
          </Pressable>
          {state === "friends" ? (
            // one "friends" button (a star once they're a close friend): its sheet has your lists and "remove friend"
            <View style={{ flex: 1, flexBasis: 0, minWidth: 0 }}><CloseFriendChip userId={u.id} name={u.full_name} height={slim.height} grow onRemove={() => friendDo(() => api.removeFriend(u.id), "removed from friends")} /></View>
          ) : state === "incoming" ? (
            <>
              <Pressable accessibilityRole="button" disabled={frBusy} onPress={() => friendDo(() => api.requestFriend(u.id), "you're friends now")} style={({ pressed }) => ({ ...slim, flex: 1, flexBasis: 0, minWidth: 0, ...polishedTone(c, c.denim), opacity: pressed ? 0.8 : 1 })}>
                <Icon name="check" size={14} color={c.bg} stroke={2.6} /><T size={13} weight="bold" color={c.bg}>accept</T>
              </Pressable>
              <Pressable accessibilityLabel="Decline the request" disabled={frBusy} onPress={() => friendDo(() => api.removeFriend(u.id), "request declined")} style={({ pressed }) => ({ ...slim, width: 44, ...polished(c), ...(pressed ? { backgroundColor: c.press } : null) })}>
                <Icon name="close" size={14} color={c.ink} />
              </Pressable>
            </>
          ) : state === "sent" ? (
            <Pressable accessibilityLabel={armed ? "Take the request back" : "Requested"} disabled={frBusy} onPress={() => (armed ? (arm(false), friendDo(() => api.removeFriend(u.id), "request taken back")) : arm(true))} style={({ pressed }) => ({ ...slim, flex: 1, flexBasis: 0, minWidth: 0, zIndex: 3, ...pol(c, armed ? c.danger : pressed ? c.line : c.soft)})}>
              <Icon name={armed ? "close" : "clock"} size={14} color={armed ? fx.cream : c.muted2} /><T size={13} weight="bold" color={armed ? fx.cream : c.muted2}>{armed ? "take it back" : "requested"}</T>
            </Pressable>
          ) : (
            <Pressable accessibilityRole="button" disabled={frBusy} onPress={() => friendDo(() => api.requestFriend(u.id), "request sent")} style={({ pressed }) => ({ ...slim, flex: 1, flexBasis: 0, minWidth: 0, ...polished(c), ...(pressed ? { backgroundColor: c.press } : null) })}>
              <Icon name="addfriend" size={15} color={c.ink} /><T size={13} weight="bold">add friend</T>
            </Pressable>
          )}
        </View>
      ) : (
        <View style={{ flexDirection: "row", gap: 8 }}>
          <Pressable accessibilityRole="button" onPress={() => router.push("/account")} style={({ pressed }) => ({ ...slim, flex: 1, flexBasis: 0, minWidth: 0, ...pol(c, pressed ? fx.inkDeep : c.ink)})}>
            <Icon name="edit" size={14} color={c.bg} /><T size={13} weight="bold" color={c.bg}>edit</T>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => shareUrl(`https://${process.env.EXPO_PUBLIC_DOMAIN}/u/${u.id}`, u.full_name).catch(() => {})} style={({ pressed }) => ({ ...slim, flex: 1, flexBasis: 0, minWidth: 0, ...polished(c), ...(pressed ? { backgroundColor: c.press } : null) })}>
            <Icon name="send" size={14} color={c.ink} /><T size={13} weight="bold">share</T>
          </Pressable>
        </View>
      )}
      {/* what they're into. ones you share come first and say so; each opens that interest's page */}
      {ints.length || u.class_year || u.instagram || (u).linkedin ? (
        <View style={{ gap: 8, marginTop: 2 }}>
          {ints.length ? <T size={17} weight="display">interests</T> : null}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {ints.map((x) => {
              const both = !isMe && shared.includes(x);
              return (
                <Pressable key={x} onPress={() => router.push(`/interest/${encodeURIComponent(x)}` as never)} style={({ pressed }) => ({ height: 28, paddingHorizontal: 9, borderRadius: rad.sm, justifyContent: "center", backgroundColor: both ? c.oxblood : c.div, opacity: pressed ? 0.7 : 1 })}>
                  <Row gap={5}><Icon name={interestIcon(x)} size={13} color={both ? fx.cream : c.ink} /><T size={13} weight="bold" color={both ? fx.cream : c.ink}>{x}</T></Row>
                </Pressable>
              );
            })}
            <IgChip handle={u.instagram} height={30} />
            <LinkedInChip slug={(u).linkedin} height={30} />
          </View>
        </View>
      ) : null}
      {stats.length ? (
        <View style={{ flexDirection: "row", borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, paddingVertical: 14 }}>
          {stats.map((s, i) => (
            <View key={s.icon} style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, borderLeftWidth: i ? 1 : 0, borderLeftColor: c.div }}>
              <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}><Icon name={s.icon} size={16} color={c.ink} /></View>
              <View style={{ flex: 1, minWidth: 0 }}><T size={15} weight="bold" lines={1}>{s.top}</T><T size={12.5} color={c.muted2} lines={2}>{s.sub}</T></View>
            </View>
          ))}
        </View>
      ) : null}
      {!isMe && mutualLine ? (
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
            <T size={17} weight="display">mutuals</T>
            <T size={13} weight="bold" color={c.muted2} style={{ flex: 1 }} lines={1}>{mutualLine}</T>
            {mf.length || mo.length ? <T size={13} weight="bold" onPress={() => { setTab(mf.length ? "friends" : "orgs"); setAll(true); }}>see all</T> : null}
          </View>
          {/* three of each at most, then +N: your closest friends first and your favourite clubs first, so "oh, they know my
              best friend" or "they're in my club" shows straight away (Dec 11) */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8, alignItems: "flex-start" }}>
            {mfTop.map((f) => (
              <Pressable key={f.id} onPress={() => router.push(`/u/${f.id}`)} style={{ width: tile + 14, alignItems: "center", gap: 5 }}>
                <Avatar name={f.full_name} path={f.avatar_path} id={f.id} size={tile} />
                <T size={12} weight="bold" asis lines={1}>{first(f.full_name)}</T>
              </Pressable>
            ))}
            {mf.length > 3 ? more(mf.length - 3, () => { setTab("friends"); setAll(true); }) : null}
            {mf.length && (mo.length || mc.length) ? <View style={{ width: 1.5, height: 38, marginTop: 8, marginHorizontal: 4, backgroundColor: c.grey1 }} /> : null}
            {moTop.map((o) => (
              <Pressable key={o.id} onPress={() => peekOrg({ id: o.id, name: o.name, logo_path: o.logo_path, color: o.color })} style={{ width: tile + 30, alignItems: "center", gap: 5 }}>
                <Avatar name={o.name} path={o.logo_path} id={o.id} size={tile} square bg={o.color} />
                <T size={12} weight="bold" asis lines={2} center style={{ lineHeight: 15 }}>{o.name}</T>
              </Pressable>
            ))}
            {mo.length > 3 ? more(mo.length - 3, () => { setTab("orgs"); setAll(true); }, true) : null}
            {(mo.length ? [] : mc.slice(0, 2)).map((k) => (
              <View key={k} style={{ width: tile + 30, alignItems: "center", gap: 5 }}>
                <View style={{ width: tile, height: tile, borderRadius: rad.md, backgroundColor: c.butter, alignItems: "center", justifyContent: "center" }}><Icon name="cap" size={22} color={c.ink} /></View>
                <T size={12} weight="bold" asis lines={2} center style={{ lineHeight: 15 }}>{k}</T>
              </View>
            ))}
          </ScrollView>
        </View>
      ) : null}
      {evs.length ? (
        <View style={{ gap: 10 }}>
          <T size={17} weight="display">{evs.length} event{evs.length > 1 ? "s" : ""} you both went to</T>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}>
            {evs.map((e) => (
              <Pressable key={e.id} onPress={() => router.push(`/event/${e.id}`)} style={{ width: 120, gap: 6 }}>
                <View style={{ width: 120, height: 120, borderRadius: rad.md, overflow: "hidden", backgroundColor: c.pink }}>{e.cover_path ? <Image source={{ uri: publicUrl("media", e.cover_path)! }} style={{ flex: 1 }} contentFit="cover" /> : null}</View>
                <View><T size={14.5} weight="bold" asis lines={1}>{e.title}</T><T size={12.5} color={c.muted2}>{new Date(e.starts_at).toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase()}</T></View>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}
      {pos.length ? (
        // one slim line per role: the club's logo, the role, the club (Dec 11: was a big card each)
        <View style={{ gap: 2 }}>
          <T size={17} weight="display" style={{ marginBottom: 4 }}>positions</T>
          {pos.map((o) => (
            <Pressable key={o.org_id} onPress={() => router.push(`/org/${o.org_id}`)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, height: 44, paddingHorizontal: 6, marginHorizontal: -6, borderRadius: rad.md, backgroundColor: pressed ? c.press : "transparent" })}>
              <Avatar name={o.name} path={o.logo_path} id={o.org_id} size={28} square bg={o.color} />
              <T size={15} weight="bold" asis lines={1} style={{ flexShrink: 1 }}>{o.title.replace(/^owner$/, "president")}</T>
              <T size={14} weight="semi" color={c.muted2} asis lines={1} style={{ flex: 1 }}>{o.name}</T>
              <Icon name="chevron" size={12} color={c.muted} />
            </Pressable>
          ))}
        </View>
      ) : null}
      {!isMe && note.data?.note ? <Pressable onPress={() => { setNick(note.data?.nickname ?? ""); setMemo(note.data?.note ?? ""); setNoteOpen(true); }} style={{ padding: 12, borderRadius: rad.md, ...pol(c, c.soft)}}><T size={11.5} weight="bold" color={c.muted2}>your note · only you see this</T><T size={14} asis>{note.data.note}</T></Pressable> : null}
      <BucketCard userId={u.id} own={isMe} boxed />
      </View>
      <Sheet open={all} onClose={() => setAll(false)}>
        <View style={{ alignItems: "center", gap: 2 }}>
          <T size={20} weight="display" asis>you & {first(u.full_name)}</T>
          <T size={13} weight="bold" color={c.muted2}>{[mf.length ? `${mf.length} friends` : "", mo.length ? `${mo.length} orgs` : ""].filter(Boolean).join(" · ")} in common</T>
        </View>
        <View style={{ flexDirection: "row", borderBottomWidth: 1, borderBottomColor: c.div }}>
          {([["friends", `${mf.length} friends`], ["orgs", `${mo.length} orgs`]] as const).map(([k, l]) => (
            <Pressable key={k} onPress={() => setTab(k)} style={{ flex: 1, alignItems: "center", paddingVertical: 12, borderBottomWidth: 3, borderBottomColor: tab === k ? c.ink : "transparent", marginBottom: -1 }}>
              <T size={15} weight="bold" color={tab === k ? c.ink : c.muted}>{l}</T>
            </Pressable>
          ))}
        </View>
        <ScrollView style={{ height: 340 }} showsVerticalScrollIndicator={false}>
        {tab === "friends" ? mf.map((f, i) => (
          <Pressable key={f.id} onPress={() => { setAll(false); router.push(`/u/${f.id}`); }} style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: c.div }}>
            <View><Avatar name={f.full_name} path={f.avatar_path} id={f.id} size={44} />{f.close ? <View style={{ position: "absolute", right: -2, bottom: -2, width: 22, height: 22, borderRadius: 11, backgroundColor: c.pink, borderWidth: 2, borderColor: c.bg, alignItems: "center", justifyContent: "center" }}><Icon name="heart" size={10} color={c.pinkInk} /></View> : null}</View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <T size={16} weight="bold" asis lines={1}>{f.full_name}</T>
              <T size={13} color={c.muted2} lines={1}>{f.close ? "your close friend" : "your friend"}{f.active_at ? ` · active ${ago(f.active_at)}` : ""}</T>
            </View>
            <Icon name="chevron" size={13} color={c.muted} />
          </Pressable>
        )) : mo.map((o, i) => (
          <Pressable key={o.id} onPress={() => { setAll(false); peekOrg({ id: o.id, name: o.name, logo_path: o.logo_path, color: o.color }); }} style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.div }}>
            <Avatar name={o.name} path={o.logo_path} id={o.id} size={44} square bg={o.color} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <T size={16} weight="bold" asis lines={1}>{o.name}</T>
              <T size={13} color={c.muted2} lines={1}>{o.title ? `they're ${o.title.toLowerCase()}` : o.role !== "member" ? "they help run it" : "you're both members"} · {o.members} members</T>
            </View>
            <Icon name="chevron" size={13} color={c.muted} />
          </Pressable>
        ))}
        {!(tab === "friends" ? mf : mo).length ? <T size={14} color={c.muted2} center style={{ paddingVertical: 40 }}>{tab === "friends" ? "no friends in common yet" : "no orgs in common yet"}</T> : null}
        </ScrollView>
      </Sheet>
      <Sheet open={menu} onClose={() => setMenu(false)}>
        <ActionList items={[
          { label: note.data?.nickname || note.data?.note ? "edit nickname and note" : "add a nickname or note", icon: "edit" as const, onPress: () => { setMenu(false); setNick(note.data?.nickname ?? ""); setMemo(note.data?.note ?? ""); setNoteOpen(true); } },
          // your own picture for a friend: like the nickname, only you ever see it
          ...(isFriend ? [myPic
            ? { label: "remove your photo for them", icon: "image" as const, onPress: async () => { setMenu(false); try { await api.saveFriendPic(u.id, null); setFriendPicLocal(u.id, null); toast("back to their own photo"); } catch (e) { toast(friendlyError(e)); } } }
            : { label: "set your own photo for them", icon: "image" as const, onPress: async () => { setMenu(false); try { const uri = await pickPhoto([1, 1]); if (!uri) return; const path = await uploadImage("avatars", uri, "friends"); await api.saveFriendPic(u.id, path); setFriendPicLocal(u.id, path); toast("done · only you see it"); } catch (e) { toast(friendlyError(e)); } } }] : []),
          { label: "share profile", icon: "share" as const, onPress: () => { setMenu(false); shareUrl(`https://${process.env.EXPO_PUBLIC_DOMAIN}/u/${u.id}`, u.full_name).catch(() => {}); } },
          ...(founding.data ? [{ label: (u).founding ? "take back the founding badge" : `make a founding member · ${Math.max(0, founding.data.cap - founding.data.used)} of ${founding.data.cap} left`, icon: "star" as const, onPress: async () => { setMenu(false); try { await api.foundingSet(u.id, !(u).founding); founding.refetch(); p.refetch(); toast((u).founding ? "badge removed" : "founding member · they've been told"); } catch (e) { toast(friendlyError(e)); } } }] : []),
          { label: canMod ? "take their photo down · mods only" : "report", icon: (canMod ? "trash" : "flag") as "flag", onPress: () => { setMenu(false); setRep(true); } },
          { label: "block", icon: "close" as const, danger: true, onPress: async () => { setMenu(false); try { await api.blockUser(u.id); toast("blocked · they can't see you or message you"); qc.invalidateQueries(); router.back(); } catch (e) { toast(friendlyError(e)); } } },
        ]} />
      </Sheet>
      <Sheet open={noteOpen} onClose={() => setNoteOpen(false)} title="just for you">
        <Field label="nickname" value={nick} onChangeText={setNick} maxLength={40} placeholder="what you call them" />
        <Field label="note" value={memo} onChangeText={setMemo} maxLength={500} multiline placeholder="how you met, their dorm, anything" />
        <T size={12.5} color={c.muted2}>only you can see these</T>
        <Button label="save" onPress={async () => { try { await api.savePersonNote(u.id, nick, memo); setNoteOpen(false); note.refetch(); qc.invalidateQueries({ queryKey: ["nicknames"] }); toast("saved"); } catch (e) { toast(friendlyError(e)); } }} />
      </Sheet>
      <ReportSheet target={rep ? { type: "profile", id: u.id, name: u.full_name } : null} onClose={() => setRep(false)} />
      <OrgPeekHost />
    </SheetScreen>
  );
}
