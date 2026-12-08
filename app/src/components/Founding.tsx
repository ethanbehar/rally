// The founding member badge, tappable wherever it shows: it opens the list of everyone who has it at the school, in
// the order they got it. For the team, a fuller list with how and when each one got it.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Avatar, Founding, Loading, Row, Sheet, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";

/** The badge; tap it for the list. */
export function FoundingBadge() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel="Founding member. See everyone who has it" hitSlop={6} onPress={() => setOpen(true)} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}><Founding /></Pressable>
      <FoundingSheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}

export function FoundingSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const c = useColors();
  const q = useQuery({ queryKey: ["foundingMembers"], queryFn: api.foundingMembers, enabled: open, staleTime: 5 * 60_000 });
  const d = q.data;
  return (
    <Sheet open={open} onClose={onClose} title="founding members" sub={d ? `the first people at ${d.school} to join rally. there are only ever ${d.cap}` : undefined}>
      {!d ? <Loading /> : !d.people.length ? <T size={14} color={c.muted2}>nobody has it yet</T> : (
        <View style={{ borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, overflow: "hidden" }}>
          {d.people.map((p, i) => (
            <Pressable key={p.id} onPress={() => { onClose(); if (!p.me) router.push(`/u/${p.id}` as never); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52, paddingHorizontal: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.div, backgroundColor: pressed ? c.press : "transparent" })}>
              <T size={13} weight="black" color={c.muted2} style={{ width: 34 }}>no. {p.n}</T>
              <Avatar name={p.full_name} path={p.avatar_path} id={p.id} size={32} />
              <T size={14.5} weight="bold" asis lines={1} style={{ flex: 1 }}>{p.full_name}</T>
              {p.me ? <T size={12.5} color={c.muted2}>you</T> : null}
            </Pressable>
          ))}
        </View>
      )}
      {d && d.people.length < d.cap ? <T size={12.5} color={c.muted2}>{d.cap - d.people.length} still to go</T> : null}
    </Sheet>
  );
}

/** For the team, in the admin screen: who has it here, how and when they got it, and taking one back. */
export function FoundingAdmin() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["foundingAdmin"], queryFn: () => api.foundingAdminList(null) });
  const d = q.data;
  if (!d) return q.isLoading ? <Loading /> : null;
  const take = async (p: api.FoundingAdminRow) => { try { await api.foundingSet(p.id, false); toast(`taken back from ${p.full_name.split(" ")[0]}`); } catch (e) { toast(friendlyError(e)); } qc.invalidateQueries({ queryKey: ["foundingAdmin"] }); qc.invalidateQueries({ queryKey: ["foundingMembers"] }); };
  const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" }).toLowerCase();
  return (
    <View style={{ gap: 8 }}>
      <T size={13} color={c.muted2} asis>{d.people.length} of {d.cap} at {d.school} · the first {d.auto} to join get it automatically · give one by hand from someone's profile</T>
      <View style={{ borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, overflow: "hidden" }}>
        {d.people.map((p, i) => (
          <Row key={p.id} gap={10} style={{ minHeight: 54, paddingHorizontal: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.div }}>
            <T size={13} weight="black" color={c.muted2} style={{ width: 22 }}>{i + 1}</T>
            <Avatar name={p.full_name} path={p.avatar_path} id={p.id} size={30} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <T size={14} weight="bold" asis lines={1}>{p.full_name}{p.gone ? " (gone)" : ""}</T>
              <T size={12} color={c.muted2} asis lines={1}>{p.how === "hand" ? `by hand${p.by ? `, ${p.by}` : ""}` : "automatic"} · {day(p.at)}</T>
            </View>
            <T size={12.5} weight="bold" color={c.danger} onPress={() => take(p)}>take back</T>
          </Row>
        ))}
      </View>
    </View>
  );
}
