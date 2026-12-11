import { pol } from "@/lib/frost";
// Who's in an org or a space, the same everywhere it's shown.
//   · not a member: the friends of yours who are in it, and how many others there are
//   · a member: everyone, friends first, officers named. a big list shows the first thirty and a search box
//   · an officer: the same, with everyone's role
// At the bottom, a few people in it you might know, with a button to add them.
import { found } from "@/lib/fold";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { useFriends, useMe, useSuggestions } from "@/hooks/data";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";
import { Avatar, Field, T, useToast } from "./ui";

export type MemberRow = { user: { id: string; full_name: string; avatar_path: string | null } | null; role?: string | null; title?: string | null };
const PAGE = 30;

export function MembersList({ members, isMember, isOfficer, onGo, word = "members", total }: { members: MemberRow[]; isMember: boolean; isOfficer?: boolean; /** everyone in it, counting people the list can't show you */ total?: number; /** called before leaving for someone's profile (close the sheet) */ onGo?: () => void; word?: string }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const me = useMe();
  const friends = useFriends();
  const sugg = useSuggestions();
  const links = useQuery({ queryKey: ["friendLinks"], queryFn: api.friendLinks });
  const [q, setQ] = useState("");
  const [more, setMore] = useState(1);
  const [asked, setAsked] = useState<Record<string, boolean>>({});
  const all = useMemo(() => members.filter((m) => m.user && m.user.id !== me.data?.id) as (MemberRow & { user: NonNullable<MemberRow["user"]> })[], [members, me.data?.id]);
  const mineRow = members.find((m) => m.user && m.user.id === me.data?.id) ?? null;
  const fids = useMemo(() => new Set(((friends.data ?? []) as any[]).map((f) => f.id)), [friends.data]);
  const hit = (m: (typeof all)[number]) => found(m.user.full_name, q);
  const known = all.filter((m) => fids.has(m.user.id)).filter(hit);
  const others = all.filter((m) => !fids.has(m.user.id));
  const rest = (isMember ? others : []).filter(hit).sort((a, b) => (a.role && a.role !== "member" ? 0 : 1) - (b.role && b.role !== "member" ? 0 : 1));
  const sids = useMemo(() => new Set(((sugg.data ?? []) as any[]).map((s) => s.id)), [sugg.data]);
  const maybe = q.trim() ? [] : others.filter((m) => sids.has(m.user.id) && !links.data?.[m.user.id]).slice(0, 4);
  const maybeIds = new Set(maybe.map((m) => m.user.id));
  const shown = rest.filter((m) => !maybeIds.has(m.user.id)).slice(0, PAGE * more), hidden = rest.filter((m) => !maybeIds.has(m.user.id)).length - shown.length;
  const add = async (id: string) => { setAsked((a) => ({ ...a, [id]: true })); try { await api.requestFriend(id); qc.invalidateQueries({ queryKey: ["friendLinks"] }); toast("request sent"); } catch (e) { setAsked((a) => ({ ...a, [id]: false })); toast(friendlyError(e)); } };
  const row = (m: (typeof all)[number], addable?: boolean) => {
    const tag = m.role && m.role !== "member" ? (m.title || m.role) : isOfficer ? m.title || null : null;
    return (
      <Pressable key={m.user.id} onPress={() => { onGo?.(); router.push(`/u/${m.user.id}`); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 50, paddingHorizontal: 4, borderRadius: rad.sm, backgroundColor: pressed ? c.press : "transparent" })}>
        <Avatar name={m.user.full_name} path={m.user.avatar_path} id={m.user.id} size={36} />
        <T size={15} weight="bold" asis lines={1} style={{ flex: 1 }}>{m.user.full_name}</T>
        {tag ? <T size={12} weight="bold" color={c.muted2}>{tag}</T> : null}
        {addable ? (
          <Pressable accessibilityLabel={`Add ${m.user.full_name}`} disabled={asked[m.user.id]} hitSlop={6} onPress={() => add(m.user.id)} style={{ height: 30, paddingHorizontal: 12, borderRadius: rad.sm, ...pol(c, asked[m.user.id] ? c.soft : c.ink), justifyContent: "center" }}>
            <T size={12.5} weight="bold" color={asked[m.user.id] ? c.muted2 : c.bg}>{asked[m.user.id] ? "sent" : "add"}</T>
          </Pressable>
        ) : null}
      </Pressable>
    );
  };
  const head = (t: string, top?: boolean) => <T size={13} weight="black" color={c.muted2} style={{ marginTop: top ? 0 : 10 }}>{t}</T>;
  return (
    <View style={{ gap: 4 }}>
      {isMember && all.length > 12 ? <Field value={q} onChangeText={(v) => { setQ(v); setMore(1); }} placeholder={`search ${all.length} ${word}`} autoCapitalize="none" /> : null}
      {/* you're a member too: the list starts with you, so a club of one isn't an empty page */}
      {mineRow && !q.trim() ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 50, paddingHorizontal: 4 }}>
          <Avatar name={mineRow.user!.full_name} path={mineRow.user!.avatar_path} id={mineRow.user!.id} size={36} />
          <T size={15} weight="bold" asis lines={1} style={{ flex: 1 }}>{mineRow.user!.full_name} <T size={13} color={c.muted2}>(you)</T></T>
          {mineRow.role && mineRow.role !== "member" ? <T size={12} weight="bold" color={c.muted2}>{mineRow.title || mineRow.role}</T> : null}
        </View>
      ) : null}
      {known.length ? head(`people you know · ${known.length}`, !mineRow) : null}
      {known.map((m) => row(m))}
      {isMember ? (
        <>
          {shown.length ? head(known.length ? "everyone else" : "everyone", !known.length) : null}
          {shown.map((m) => row(m))}
          {hidden > 0 ? <Pressable onPress={() => setMore(more + 1)} style={{ height: 40, alignItems: "center", justifyContent: "center" }}><T size={13.5} weight="bold" color={c.muted2}>show {Math.min(PAGE, hidden)} more of {hidden}</T></Pressable> : null}
          {q.trim() && !known.length && !shown.length ? <T size={13.5} color={c.muted2} center style={{ paddingVertical: 14 }}>nobody by that name</T> : null}
        </>
      ) : (
        <T size={13.5} color={c.muted2} style={{ paddingVertical: known.length ? 8 : 14 }}>
          {(() => { const n = Math.max(total ?? 0, all.length); const rest_ = Math.max(n - known.length, others.length); return known.length ? `and ${rest_} ${rest_ === 1 ? "other" : "others"}. ` : `${n} ${word}. none of your friends are in it yet. `; })()}join to see everyone.
        </T>
      )}
      {maybe.length ? head("people you might know") : null}
      {maybe.map((m) => row(m, true))}
    </View>
  );
}
