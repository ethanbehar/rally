// Rally's team handing a club to somebody else in it, from admin › clubs: when its owner has gone quiet and its officers asked. Mods only.
import { Alert, Pressable, View } from "react-native";
import { Avatar, Loading, T, useToast } from "@/components/ui";
import { useOrg } from "@/hooks/data";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";

export function OwnerPick({ id, onDone }: { id: string; onDone: () => void }) {
  const c = useColors(), toast = useToast(), q = useOrg(id);
  const people = ((q.data?.members ?? []) as { role: string; title?: string | null; user?: { id: string; full_name: string; avatar_path: string | null } | null }[]).filter((m) => m.role !== "owner" && m.user).sort((a, b) => Number(b.role === "officer") - Number(a.role === "officer")).slice(0, 40);
  if (q.isLoading) return <Loading />;
  return <View>
    <T size={14} weight="bold" color={c.muted2}>{people.length ? "change the owner" : "nobody else is in it yet"}</T>
    {people.map((m) => (
      <Pressable key={m.user!.id} accessibilityRole="button" onPress={() => Alert.alert(`make ${m.user!.full_name} the owner?`, "the owner now stays on as an officer, and both are told.", [{ text: "cancel", style: "cancel" as const }, { text: "make owner", onPress: async () => { try { await api.orgReassignOwner(id, m.user!.id); await q.refetch(); toast("owner changed · both were told"); onDone(); } catch (e) { toast(friendlyError(e)); } } }])} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 50, borderRadius: rad.md, backgroundColor: pressed ? c.press : "transparent" })}>
        <Avatar name={m.user!.full_name} path={m.user!.avatar_path} id={m.user!.id} size={34} /><T size={15} weight="bold" asis style={{ flex: 1 }}>{m.user!.full_name}</T><T size={12.5} color={c.muted2}>{m.title ?? m.role}</T>
      </Pressable>))}
  </View>;
}
