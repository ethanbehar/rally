// The note people drop ("at folsom", "free for food") that's gone in a few hours, and the dot by friends who are here now.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Platform, Pressable, TextInput, View } from "react-native";
import { Icon } from "@/components/Icon";
import { PickButton } from "@/components/PickButton";
import { Avatar, Button, T, useToast } from "@/components/ui";
import { useMe } from "@/hooks/data";
import { check } from "@/lib/api/core";
import { friendlyError, supabase } from "@/lib/supabase";
import { fonts, fx, rad, useColors } from "@/lib/theme";

type Now = { id: string; note: string | null; on: boolean };
/** notes and who's here, for these people. the server decides what you may see */
export function usePeopleNow(ids: string[]) {
  const key = [...ids].sort().join(), q = useQuery({ queryKey: ["peopleNow", key], queryFn: async () => (check(await supabase.rpc("people_now", { ids })) ?? []) as Now[], enabled: !!ids.length, staleTime: 30_000, refetchInterval: 60_000 });
  return new Map((q.data ?? []).map((x) => [x.id, x]));
}
/** says you're here while the page is in front of you. hiding your dot stops it on the server */
export function useHere(on: boolean) {
  useEffect(() => {
    if (!on) return; const ping = () => { if (Platform.OS !== "web" || document.visibilityState === "visible") void supabase.rpc("here_ping").then(() => {}, () => {}); };
    ping(); const t = setInterval(ping, 120_000); if (Platform.OS === "web") document.addEventListener("visibilitychange", ping);
    return () => { clearInterval(t); if (Platform.OS === "web") document.removeEventListener("visibilitychange", ping); };
  }, [on]);
}
/** those who dropped a note, then who's here, then everyone else, officers before the rest. by name inside each */
export const byNow = <P extends { id: string; full_name: string; title?: string | null }>(list: P[], now: Map<string, Now>) => { const r = (p: P) => { const n = now.get(p.id); return n?.note ? 0 : n?.on ? 1 : p.title ? 2 : 3; }; return [...list].sort((a, b) => r(a) - r(b) || a.full_name.localeCompare(b.full_name)); };
export function DotAvatar({ name, path, id, size, on }: { name: string; path: string | null | undefined; id: string; size: number; on?: boolean }) {
  const c = useColors();
  return <View>{<Avatar name={name} path={path} id={id} size={size} />}{on ? <View accessibilityLabel="here now" style={{ position: "absolute", right: -1, bottom: -1, width: 11, height: 11, borderRadius: 6, backgroundColor: fx.green, borderWidth: 2, borderColor: c.bg }} /> : null}</View>;
}
/** your own, over the list: press to write one */
export function MyNote() {
  const c = useColors(), me = useMe(), qc = useQueryClient(), toast = useToast(), id = me.data?.id ?? "", mine = usePeopleNow(id ? [id] : []).get(id)?.note ?? "", [v, setV] = useState<string | null>(null), [hours, setHours] = useState("4"), [busy, setBusy] = useState(false);
  if (!me.data) return null;
  const save = async (t: string) => { setBusy(true); try { check(await supabase.rpc("note_set", { body_: t, hours: Number(hours) })); setV(null); await qc.invalidateQueries({ queryKey: ["peopleNow"] }); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); } };
  if (v === null) return (
    <Pressable accessibilityRole="button" accessibilityLabel={mine ? `Your note: ${mine}. Change it` : "Drop a note"} onPress={() => setV(mine)} style={(st) => ({ flexDirection: "row", alignItems: "center", gap: 10, height: 44, paddingHorizontal: 8, borderRadius: rad.md, backgroundColor: st.pressed || (st as { hovered?: boolean }).hovered ? c.soft : "transparent" })}>
      <Avatar name={me.data.full_name} path={me.data.avatar_path} id={id} size={30} /><T size={14.5} weight={mine ? "bold" : "semi"} asis lines={1} color={mine ? c.ink : c.muted2} style={{ flex: 1 }}>{mine || "drop a note"}</T>{mine ? <Pressable accessibilityLabel="Take your note down" hitSlop={8} onPress={() => { void save(""); }}><Icon name="close" size={12} color={c.muted2} /></Pressable> : <Icon name="edit" size={14} color={c.muted2} />}
    </Pressable>);
  return (
    <View style={{ gap: 8, padding: 8, borderRadius: rad.md, backgroundColor: c.soft }}>
      <TextInput autoFocus value={v} onChangeText={setV} maxLength={40} placeholder="free for food" placeholderTextColor={c.ph} accessibilityLabel="Your note" onSubmitEditing={() => { void save(v); }} style={{ height: 38, paddingHorizontal: 11, borderRadius: rad.sm, backgroundColor: c.card, borderWidth: 1, borderColor: c.edge, fontSize: 15, fontFamily: fonts.body, color: c.ink, outlineStyle: "none" } as object} />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}><PickButton label="for how long" options={[["1", "1 hour"], ["4", "4 hours"], ["8", "8 hours"]]} value={hours} onChange={setHours} /><View style={{ flex: 1 }} /><Button small kind="soft" label="cancel" onPress={() => setV(null)} /><Button small label="drop it" loading={busy} disabled={!v.trim()} onPress={() => { void save(v); }} /></View>
    </View>);
}
