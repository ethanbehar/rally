// A small card about someone, for a computer: it opens right where you clicked their face or name (the way Discord's
// does) instead of a whole page coming up. Who they are, what you share, and a box to write to them. A phone goes to
// their profile. Also used down the right side of a chat with one person.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Dimensions, Platform, Pressable, TextInput, View } from "react-native";
import { createPortal } from "react-dom";
import { Icon } from "@/components/Icon";
import { ProfileBanner } from "@/components/ProfileBanner";
import { Avatar, Button, Row, T, useToast } from "@/components/ui";
import { useFriendLinks, useFriendLocations, useMe, useProfile } from "@/hooks/data";
import * as api from "@/lib/api";
import { polished } from "@/lib/frost";
import { whereText, useLive } from "@/lib/live";
import { friendlyError, supabase } from "@/lib/supabase";
import { fonts, rad, useColors } from "@/lib/theme";
import { WIDE_FROM } from "@/lib/wide";

type Open = { id: string; x: number; y: number } | null;
let now: Open = null, at = { x: 0, y: 0 };
const subs = new Set<() => void>();
const put = (v: Open) => { now = v; subs.forEach((f) => f()); };
if (Platform.OS === "web" && typeof window !== "undefined") window.addEventListener("pointerdown", (e) => { at = { x: e.clientX, y: e.clientY }; }, true);
/** Someone was picked: their card on a computer, their profile on a phone. */
export function openPerson(id: string) {
  if (Platform.OS === "web" && Dimensions.get("window").width >= WIDE_FROM) put({ id, ...at });
  else router.push(`/u/${id}` as never);
}

const W = 312;
export function PersonCardHost() {
  const open = useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => now, () => null);
  const [h, setH] = useState(380);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); put(null); } };
    window.addEventListener("keydown", key, true); return () => window.removeEventListener("keydown", key, true);
  }, [open]);
  const c = useColors();
  if (!open || typeof document === "undefined") return null;
  const vw = window.innerWidth, vh = window.innerHeight;
  // beside the pointer, on whichever side has the room, and always whole
  const left = open.x + 16 + W < vw - 10 ? open.x + 16 : Math.max(10, open.x - W - 16), top = Math.max(10, Math.min(open.y - 60, vh - h - 10));
  return createPortal(
    <View style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, zIndex: 10050 } as object}>
      <Pressable accessibilityLabel="Close" onPress={() => put(null)} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, cursor: "auto" } as object} />
      <View {...({ role: "dialog", "aria-label": "about them" } as object)} onLayout={(e) => setH(e.nativeEvent.layout.height)} style={{ position: "absolute", left, top, width: W, borderRadius: rad.lg, overflow: "hidden", backgroundColor: c.card, borderWidth: 1, borderColor: c.edge, shadowColor: "#2b1c10", shadowOpacity: 0.2, shadowRadius: 30, shadowOffset: { width: 0, height: 12 } }}>
        <PersonCard id={open.id} onLeave={() => put(null)} write />
      </View>
    </View>, document.body);
}

type Peek = { friends?: { full_name: string }[]; orgs?: { name: string }[]; classes?: string[] };
export function PersonCard({ id, onLeave, write }: { id: string; onLeave?: () => void; /** a box to write to them (not beside a chat with them) */ write?: boolean }) {
  const c = useColors(), toast = useToast(), qc = useQueryClient();
  const q = useProfile(id), me = useMe(), links = useFriendLinks();
  const pk = useQuery({ queryKey: ["profilePeek", id], queryFn: async () => ((await supabase.rpc("profile_peek", { uid: id })).data ?? {}) as Peek });
  const loc = (useLive(useFriendLocations().data as never[] | undefined) as { user_id: string }[]).find((l) => l.user_id === id);
  const [text, setText] = useState(""), [busy, setBusy] = useState(false), [asked, setAsked] = useState(false);
  const u = q.data as { full_name: string; avatar_path: string | null; banner_path: string | null; class_year?: number | null; major?: string | null; interests?: string[] | null } | undefined;
  if (!u) return <View style={{ height: 300, backgroundColor: c.card }}><View style={{ height: 84, backgroundColor: c.soft }} /></View>;
  const mine = me.data?.id === id, state = (links.data ?? {})[id] ?? "none", first = u.full_name.split(" ")[0];
  const n = (k: number, one: string) => (k ? `${k} ${one}${k > 1 ? (one === "class" ? "es" : "s") : ""}` : "");
  const share = [n(pk.data?.friends?.length ?? 0, "friend"), n(pk.data?.orgs?.length ?? 0, "org"), n(pk.data?.classes?.length ?? 0, "class")].filter(Boolean).join(", ");
  const go = (to: string) => { onLeave?.(); router.push(to as never); };
  const send = async () => {
    const t = text.trim(); if (!t || busy) return; setBusy(true);
    try { const th = await api.startDm(id); await api.sendMessage(th, t); qc.invalidateQueries({ queryKey: ["threads"] }); qc.invalidateQueries({ queryKey: ["messages", th] }); setText(""); toast(`sent to ${first}`, { label: "open", onPress: () => router.push(`/chat/${th}` as never) }); onLeave?.(); }
    catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  return (
    <View>
      <View style={{ height: 84, overflow: "hidden" }}><ProfileBanner path={u.banner_path} name={u.full_name} /></View>
      <View style={{ paddingHorizontal: 16, paddingBottom: 16, gap: 12 }}>
        <View style={{ alignSelf: "flex-start", marginTop: -38, marginBottom: -4, borderRadius: 44, borderWidth: 4, borderColor: c.card }}><Avatar name={u.full_name} path={u.avatar_path} id={id} size={76} /></View>
        <View style={{ gap: 2 }}>
          <T size={21} weight="display" asis lines={2}>{u.full_name}</T>
          <T size={14} color={c.muted2} asis>{[u.class_year ? `class of '${String(u.class_year).slice(2)}` : null, u.major].filter(Boolean).join(" · ")}</T>
        </View>
        {loc ? <Row gap={6}><Icon name="pin" size={14} color={c.roseInk} /><T size={14} weight="bold" color={c.roseInk} asis lines={1}>{whereText(loc as never)}</T></Row> : null}
        {share && !mine ? <Row gap={6}><Icon name="people" size={14} color={c.muted2} /><T size={14} asis style={{ flex: 1 }}>{share} in common</T></Row> : null}
        {u.interests?.length ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 5 }}>{u.interests.slice(0, 5).map((x) => <View key={x} style={{ height: 27, paddingHorizontal: 9, borderRadius: rad.sm, backgroundColor: c.soft, justifyContent: "center" }}><T size={13} asis>{x}</T></View>)}</View> : null}
        {mine || !write ? null : (
          <Row gap={0} style={{ height: 44, borderRadius: rad.md, paddingLeft: 13, ...polished(c) }}>
            <TextInput value={text} onChangeText={setText} onSubmitEditing={() => { void send(); }} placeholder={`message ${first}`} placeholderTextColor={c.ph} maxLength={2000} style={{ flex: 1, minWidth: 0, height: 44, fontSize: 15, color: c.ink, fontFamily: fonts.body }} />
            <Pressable accessibilityLabel="Send" disabled={!text.trim() || busy} onPress={() => { void send(); }} style={{ width: 42, height: 44, alignItems: "center", justifyContent: "center", opacity: text.trim() ? 1 : 0.35 }}><Icon name="send" size={17} color={c.ink} /></Pressable>
          </Row>
        )}
        <Row gap={8}>
          {mine || state === "friends" ? null : <Button small label={asked || state === "sent" ? "asked" : "add friend"} disabled={asked || state === "sent"} onPress={async () => { setAsked(true); try { await api.requestFriend(id); qc.invalidateQueries({ queryKey: ["friendLinks"] }); } catch (e) { setAsked(false); toast(friendlyError(e)); } }} style={{ flex: 1 }} />}
          <Button small kind="soft" label="full profile" onPress={() => go(`/u/${id}`)} style={{ flex: 1 }} />
        </Row>
      </View>
    </View>
  );
}
