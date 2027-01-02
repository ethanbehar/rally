// Handing the club over: who runs it next, whether people renew each year, and the binder the next board reads. One page of the
// dashboard, so it isn't spread over the people list, a notification setting and a folder.
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { PopMenu } from "@/components/PopMenu";
import { Icon } from "@/components/Icon";
import { Avatar, T, Toggle, useToast } from "@/components/ui";
import { useMe, useOrg } from "@/hooks/data";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";

type M = { role: string; title: string | null; user: { id: string; full_name: string; avatar_path: string | null } | null };
export function ClubPass({ o }: { o: string }) {
  const c = useColors(), toast = useToast(), qc = useQueryClient(), q = useOrg(o), me = useMe(), [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const org = q.data?.org as { name: string; renew_yearly?: boolean } | undefined, people = ((q.data?.members ?? []) as M[]).filter((m) => m.user), boss = people.find((m) => m.role === "owner"), mine = people.find((m) => m.user!.id === me.data?.id), next = people.filter((m) => m.role === "officer");
  if (!org) return null;
  const again = () => qc.invalidateQueries({ queryKey: ["org", o] });
  const give = (m: M) => Alert.alert(`hand ${org.name} to ${m.user!.full_name}?`, "you stay on as an officer. only they can hand it on after that.", [{ text: "cancel", style: "cancel" }, { text: "hand it over", onPress: async () => { try { await api.handOverOrg(o, m.user!.id); await again(); qc.invalidateQueries({ predicate: (x) => String(x.queryKey[0]).startsWith("ws") }); toast(`${m.user!.full_name.split(" ")[0]} runs it now`); } catch (e) { toast(friendlyError(e)); } } }]);
  const ask = () => Alert.alert("ask for a new owner?", "use this when the owner has left or won't hand the club over. when most officers ask, rally's team steps in. the owner isn't told who asked.", [{ text: "cancel", style: "cancel" }, { text: "ask", onPress: async () => { try { const r = await api.orgOwnerRequest(o); toast(r.asked >= r.need ? "sent to rally's team" : `noted · ${r.asked} of ${r.need} officers needed`); } catch (e) { toast(friendlyError(e)); } } }]);
  const row = (title: string, right: React.ReactNode, first?: boolean) => <View style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52, paddingHorizontal: 14, borderTopWidth: first ? 0 : 1, borderTopColor: c.div }}><T size={15} weight="bold" style={{ flex: 1 }}>{title}</T>{right}</View>;
  const act = (label: string, go: (e: { nativeEvent: { pageX: number; pageY: number } }) => void) => <Pressable accessibilityRole="button" onPress={go as never} style={(st) => ({ height: 34, paddingHorizontal: 12, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 7, backgroundColor: st.pressed || (st as { hovered?: boolean }).hovered ? c.press : c.soft })}><T size={14} weight="bold">{label}</T></Pressable>;
  return (
    <>
      <View style={{ borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, overflow: "hidden" }}>
        {row("runs it now", boss ? <><Avatar name={boss.user!.full_name} path={boss.user!.avatar_path} id={boss.user!.id} size={26} /><T size={15} asis>{boss.user!.id === me.data?.id ? "you" : boss.user!.full_name}</T></> : <T size={15} color={c.muted2}>nobody</T>, true)}
        {mine?.role === "owner" ? row("who's next", next.length ? act("pick an officer", (e) => setAt({ x: e.nativeEvent.pageX, y: e.nativeEvent.pageY })) : <T size={14} color={c.muted2}>make someone an officer first</T>)
          : row("the owner left or won't hand it over", act("ask for a new one", ask))}
        {row("members renew every september", <Toggle accessibilityLabel="Members renew every september" value={!!org.renew_yearly} onValueChange={async (on) => { try { await api.setOrgRenewal(o, on); await again(); toast(on ? "on · they follow until they renew" : "off"); } catch (e) { toast(friendlyError(e)); } }} />)}
      </View>
      <PopMenu at={at} onClose={() => setAt(null)} items={next.map((m) => ({ label: m.user!.full_name, right: m.title ?? undefined, onPress: () => give(m) }))} />
    </>);
}
