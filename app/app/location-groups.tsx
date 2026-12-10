import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { Avatar, Button, Card, Empty, Field, Loading, Row, Screen, Segmented, Sheet, T, useToast, Toggle as Switch } from "@/components/ui";
import { stopSharing } from "@/lib/location";
import { Icon } from "@/components/Icon";
import { useFriends, useMe, useShareGroups } from "@/hooks/data";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";

/** Groups of friends who can see where you are when location is set to "groups only". */
export default function LocationGroups() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const me = useMe();
  const groups = useShareGroups();
  const friends = useFriends();
  const [open, setOpen] = useState<api.ShareGroup | "new" | null>(null);
  const [name, setName] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [find, setFind] = useState("");
  const mode = me.data?.location_mode ?? "friends";
  const byId = Object.fromEntries((friends.data ?? []).map((f) => [f.id, f]));
  const refresh = () => qc.invalidateQueries({ queryKey: ["shareGroups"] });
  const run = async (fn: () => Promise<unknown>) => { try { await fn(); await refresh(); return true; } catch (e) { toast(friendlyError(e)); return false; } };
  const start = (g: api.ShareGroup | "new") => { setFind(""); setName(g === "new" ? "" : g.name); setPicked(new Set(g === "new" ? [] : g.members.map((m) => m.user_id))); setOpen(g); };
  const toggle = async (id: string) => {
    const on = !picked.has(id);
    const next = new Set(picked); on ? next.add(id) : next.delete(id); setPicked(next);
    if (open && open !== "new") await run(() => api.setShareGroupMember(open.id, id, on));
  };

  return (
    <Screen title="close friends">
      {/* who sees where you are, and the groups it can be narrowed to, in one place */}
      <T size={13} weight="black" color={c.muted2}>who sees where you are</T>
      {me.data ? <Segmented options={[["friends", "friends"], ["groups", "groups only"], ["off", "hidden"]]} value={me.data.location_mode} onChange={async (v) => { try { await api.updateMe({ location_mode: v }); if (v === "off") await stopSharing(); await qc.invalidateQueries({ queryKey: ["me"] }); toast(v === "off" ? "you're hidden" : "saved"); } catch (e) { toast(friendlyError(e)); } }} /> : null}
      <T size={13} color={c.muted2}>{mode === "off" ? "nobody sees you, and you won't see friends on the map." : mode === "groups" ? "only the groups switched on below see you." : "all your friends see you. switch to groups only to narrow it to the groups below."}</T>
      <T size={13} weight="black" color={c.muted2} style={{ marginTop: 6 }}>your groups</T>
      <T size={12.5} color={c.muted2} style={{ marginTop: -8 }}>a group named "close friends" is also the row of people at the top of your page. nobody is told which groups they're in.</T>
      {groups.isLoading ? <Loading /> : !(groups.data ?? []).length ? <Empty title="no lists yet" sub="private lists of who can see you on close friends mode. for a group, turn on location in its group chat" /> : (groups.data ?? []).map((g) => (
        <Card key={g.id} onPress={() => start(g)}>
          <Row>
            <View style={{ flex: 1, gap: 5 }}>
              <T size={15} weight="black" asis>{g.name}</T>
              <Row gap={8}>
                <View style={{ flexDirection: "row" }}>{g.members.slice(0, 5).map((m, i) => { const f = byId[m.user_id]; return f ? <View key={m.user_id} style={{ marginLeft: i ? -8 : 0, borderRadius: rad.md, borderWidth: 2, borderColor: c.card }}><Avatar name={f.full_name} path={f.avatar_path} id={f.id} size={22} /></View> : null; })}</View>
                <T size={12.5} color={c.muted2}>{g.members.length ? `${g.members.length} ${g.members.length === 1 ? "person" : "people"} · tap to edit` : "empty · tap to add people"}</T>
              </Row>
            </View>
            <View style={{ alignItems: "center", gap: 2, opacity: mode === "groups" ? 1 : 0.4 }}>
              <Switch accessibilityLabel={`${g.name} can see where you are`} disabled={mode !== "groups"} value={g.active} onValueChange={(v) => run(() => api.setShareGroupActive(g.id, v))} trackColor={{ true: c.money, false: c.grey1 }} />
              <T size={10.5} weight="bold" color={c.muted2}>sees me</T>
            </View>
          </Row>
        </Card>
      ))}
      <Button kind="soft" icon="plus" label="new group" onPress={() => start("new")} />

      <Sheet open={!!open} onClose={() => setOpen(null)} title={open === "new" ? "new list" : name} sub="private: nobody is told which lists they're on">
        {open === "new" ? <Field value={name} onChangeText={setName} placeholder="group name · e.g. close friends, roommates" maxLength={30} /> : null}
        {(friends.data ?? []).length > 8 ? <Field value={find} onChangeText={setFind} placeholder="search your friends" autoCapitalize="none" autoCorrect={false} /> : null}
        <T size={12.5} weight="bold" color={c.muted2}>{picked.size} in this group</T>
        {[...(friends.data ?? [])].filter((f) => !find.trim() || f.full_name.toLowerCase().includes(find.trim().toLowerCase())).sort((a, b) => Number(picked.has(b.id)) - Number(picked.has(a.id))).map((f) => (
          <Pressable key={f.id} onPress={() => toggle(f.id)} accessibilityRole="checkbox" accessibilityState={{ checked: picked.has(f.id) }} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 }}>
            <Avatar name={f.full_name} path={f.avatar_path} id={f.id} size={34} />
            <T size={15} weight="bold" asis style={{ flex: 1 }}>{f.full_name}</T>
            <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: picked.has(f.id) ? c.ink : c.line, backgroundColor: picked.has(f.id) ? c.ink : "transparent", alignItems: "center", justifyContent: "center" }}>
              {picked.has(f.id) ? <Icon name="check" size={13} color={c.bg} stroke={3} /> : null}
            </View>
          </Pressable>
        ))}
        {!(friends.data ?? []).length ? <T size={14} color={c.muted2}>add friends first</T> : null}
        {open === "new"
          ? <Button label="create" disabled={!name.trim()} onPress={() => run(() => api.createShareGroup(name.trim(), [...picked])).then((ok) => ok && setOpen(null))} />
          : <Button kind="outline" label="delete group" onPress={() => Alert.alert("delete this group?", undefined, [{ text: "cancel", style: "cancel" }, { text: "delete", style: "destructive", onPress: () => run(() => api.deleteShareGroup((open as api.ShareGroup).id)).then(() => setOpen(null)) }])} />}
      </Sheet>
    </Screen>
  );
}
