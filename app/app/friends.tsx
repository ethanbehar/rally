import { polished, polishedInk } from "@/lib/frost";
import { found } from "@/lib/fold";
import { router } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { ContactsFind } from "@/components/ContactsFind";
import { PhotoHero } from "@/components/PhotoHero";
import { Icon } from "@/components/Icon";
import { Avatar, Empty, Loading, Screen, T, useToast, SEARCH_BOX } from "@/components/ui";
import { useFriends, useShareGroups } from "@/hooks/data";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { fonts, useColors, rad } from "@/lib/theme";

/** Who's asking, a few people you may know, then your friends (close friends marked, only for you), then the rest. */
export default function Friends() { return <FriendsBody page />; }
/** everything about finding and keeping friends: in the popup, or (from a link) as a page */
export function FriendsBody({ page }: { page?: boolean }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const friends = useFriends();
  // friends at the community on screen are listed; the rest are a quiet count
  const elsewhere = useQuery({ queryKey: ["friendsElsewhere"], queryFn: api.friendsElsewhere, staleTime: 5 * 60_000 });
  const reqs = useQuery({ queryKey: ["friendRequests"], queryFn: api.friendRequests });
  const out = useQuery({ queryKey: ["sentRequests"], queryFn: api.sentRequests });
  const sugg = useQuery({ queryKey: ["suggestions"], queryFn: api.suggestions });
  const [q, setQ] = useState("");
  const meet = useQuery({ queryKey: ["openToMeet"], queryFn: api.openToMeet });
  const [sent, setSent] = useState<Record<string, boolean>>({});
  const [allReqs, setAllReqs] = useState(false);
  const [showSent, setShowSent] = useState(false);
  const groups = useShareGroups();
  const refresh = () => { reqs.refetch(); out.refetch(); qc.invalidateQueries({ queryKey: ["friends"] }); qc.invalidateQueries({ queryKey: ["friendLinks"] }); };
  const act = async (fn: () => Promise<unknown>, ok: string) => { try { await fn(); toast(ok); refresh(); } catch (e) { toast(friendlyError(e)); } };
  const match = (n?: string | null) => found(n, q);
  const pill = (ink: boolean) => ({ height: 34, paddingHorizontal: 13, borderRadius: rad.sm, justifyContent: "center" as const, ...(ink ? polishedInk(c) : polished(c)) });
  const row = (u: any, right: React.ReactNode, sub?: string) => (
    <Pressable key={u.id} onPress={() => router.push(`/u/${u.id}`)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 7, paddingHorizontal: 6, marginHorizontal: -6, borderRadius: rad.md, backgroundColor: pressed ? c.press : "transparent" })}>
      <Avatar name={u.full_name} path={u.avatar_path} id={u.id} size={44} />
      <View style={{ flex: 1 }}><T size={15} weight="bold" asis lines={1}>{u.full_name}</T>{sub ? <T size={12.5} color={c.muted2} asis lines={1}>{sub}</T> : null}</View>
      {right}
    </Pressable>
  );
  const list = (friends.data ?? []).filter((f) => match(f.full_name));
  const pool = ((sugg.data ?? []) as any[]).filter((u) => match(u.full_name)), today = new Date().toDateString();
  // five a day, people there's a reason for, and adding one doesn't deal you another: it's for spotting who you know, not for adding everybody.
  // searching finds anyone
  const [day, setDay] = useState<string[] | null>(null);
  useEffect(() => { if (day || !sugg.data?.length) return; let had: { day?: string; people?: any[] } = {}; try { had = JSON.parse(localStorage.getItem("rally.maybeToday") || "{}"); } catch { /* fine */ }
    const ids = had.day === today && had.people?.length ? had.people as string[] : (sugg.data as any[]).filter((u) => u.mutual > 0 || u.joined || u.why).slice(0, 5).map((u) => u.id as string); setDay(ids); try { localStorage.setItem("rally.maybeToday", JSON.stringify({ day: today, people: ids })); } catch { /* fine */ } }, [sugg.data, day, today]);
  const maybe = q.trim() ? pool.filter((u) => !sent[u.id]).slice(0, 20) : pool.filter((u) => day?.includes(u.id));
  const requests = (reqs.data ?? []) as any[];
  const sentList = ((out.data ?? []) as any[]).filter((r) => r.addressee);
  const meetList = (meet.data ?? []).filter((u) => match(u.full_name) && !sent[u.id]);
  const closeIds = new Set((groups.data ?? []).flatMap((g) => g.members.map((m) => m.user_id)));
  const head = (title: string, n?: number, tone?: string, right?: React.ReactNode) => (
    <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6, marginTop: 6, marginBottom: 2 }}>
      <T size={16} weight="display" color={tone}>{title}</T>{n ? <T size={13} weight="bold" color={c.muted2}>{n}</T> : null}
      <View style={{ flex: 1 }} />{right}
    </View>
  );
  const more = (open: boolean, set: (v: boolean) => void, left: number) => left > 0 || open ? <Pressable hitSlop={6} onPress={() => set(!open)} style={{ paddingVertical: 6 }}><T size={13} weight="bold" color={c.muted2}>{open ? "show fewer" : `${left} more`}</T></Pressable> : null;
  const add = async (u: any) => { setSent({ ...sent, [u.id]: true }); try { await api.requestFriend(u.id); toast("request sent"); out.refetch(); qc.invalidateQueries({ queryKey: ["friendLinks"] }); } catch (e) { setSent({ ...sent, [u.id]: false }); toast(friendlyError(e)); } };
  const iconBtn = (label: string, icon: any, on: () => void) => (
    <Pressable accessibilityLabel={label} hitSlop={4} onPress={on} style={({ pressed }) => ({ width: 38, height: 34, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", ...polished(c), ...(pressed ? { backgroundColor: c.press } : null) })}><Icon name={icon} size={15} color={c.ink} /></Pressable>
  );
  return (
    <Around page={!!page}>
      <View style={[SEARCH_BOX, { backgroundColor: c.glassBar }]}>
        <Icon name="search" size={18} color={c.muted2} />
        <TextInput maxFontSizeMultiplier={1.3} value={q} onChangeText={setQ} placeholder="search friends and people you may know" placeholderTextColor={c.ph} autoCapitalize="none" style={{ flex: 1, fontSize: 16, color: c.ink, fontFamily: fonts.body }} />
      </View>

      {/* who's asking you: first, since they're waiting */}
      {requests.length ? (
        <View>
          {head("requests", requests.length, c.roseInk)}
          {(allReqs ? requests : requests.slice(0, 3)).map((r) => row({ id: r.requester_id, ...r.requester }, (
            <View style={{ flexDirection: "row", gap: 6 }}>
              <Pressable accessibilityLabel="Decline" onPress={() => act(() => api.removeFriend(r.requester_id), "request removed")} style={pill(false)}><T size={13} weight="bold" color={c.muted2}>decline</T></Pressable>
              <Pressable accessibilityLabel="Accept" onPress={() => act(() => api.requestFriend(r.requester_id), "you're friends now")} style={pill(true)}><T size={13} weight="bold" color={c.bg}>accept</T></Pressable>
            </View>
          ), "wants to be friends"))}
          {more(allReqs, setAllReqs, requests.length - 3)}
        </View>
      ) : null}

      {/* a few people you may know above your friends */}
      {maybe.length ? (
        <View>
          {head("people you may know")}
          {maybe.map((u) => row(u, (
            sent[u.id] ? <T size={13} weight="bold" color={c.muted2}>asked</T> : <Pressable accessibilityLabel={`Add ${u.full_name}`} onPress={() => add(u)} style={pill(true)}><T size={13} weight="bold" color={c.bg}>add</T></Pressable>
          ), u.why ?? u.major ?? (u.class_year ? `class of '${String(u.class_year).slice(2)}` : undefined)))}
        </View>
      ) : null}
      {q.trim() ? null : <ContactsFind />}

      <View>
        {head("your friends", friends.data?.length)}
        {friends.isLoading ? <Loading /> : !list.length ? <Empty title={q ? "nobody by that name" : "no friends yet"} sub={q ? undefined : "add a few people from above"} /> : list.map((f) => row(f, (
          iconBtn(`Message ${f.full_name}`, "dm", async () => { try { router.push(`/chat/${await api.startDm(f.id)}`); } catch (e) { toast(friendlyError(e)); } })
        ), closeIds.has(f.id) ? "★ close friend" : undefined))}
        {elsewhere.data ? <T size={12.5} color={c.muted2} style={{ marginTop: 6 }}>{elsewhere.data} {elsewhere.data === 1 ? "friend" : "friends"} in other communities</T> : null}
      </View>

      {meetList.length ? (
        <View>
          {head("open to meeting people", meetList.length)}
          {meetList.slice(0, 10).map((u) => row(u, (
            <Pressable accessibilityLabel={`Say hi to ${u.full_name}`} onPress={async () => { try { router.push(`/chat/${await api.startDm(u.id)}`); } catch (e) { toast(friendlyError(e)); } }} style={pill(false)}><T size={13} weight="bold">say hi</T></Pressable>
          ), u.major ?? (u.class_year ? `class of '${String(u.class_year).slice(2)}` : undefined)))}
        </View>
      ) : null}

      {/* the ones you've sent: folded into one line, since there's nothing to do but wait (or take one back) */}
      {sentList.length ? (
        <View>
          <Pressable onPress={() => setShowSent(!showSent)} style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 10 }}>
            <T size={13.5} weight="bold" color={c.muted2} style={{ flex: 1 }}>{sentList.length} {sentList.length === 1 ? "request" : "requests"} you sent · waiting on them</T>
            <View style={{ transform: [{ rotate: showSent ? "-90deg" : "90deg" }] }}><Icon name="chevron" size={11} color={c.muted2} stroke={2.6} /></View>
          </Pressable>
          {showSent ? sentList.map((r) => row({ id: r.addressee_id, ...r.addressee }, (
            <Pressable accessibilityLabel="Take the request back" onPress={() => act(() => api.removeFriend(r.addressee_id), "request taken back")} style={pill(false)}><T size={13} weight="bold" color={c.muted2}>take back</T></Pressable>
          ), "requested")) : null}
        </View>
      ) : null}
    </Around>
  );
}

function Around({ page, children }: { page: boolean; children: React.ReactNode }) { return page ? <Screen hero={<PhotoHero photo="ev/trivia2.jpg" title="friends" />}>{children}</Screen> : <View style={{ gap: 14 }}>{children}</View>; }
