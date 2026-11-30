import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Alert, Pressable, Switch, View } from "react-native";
import { Avatar, Button, Card, Empty, Field, Loading, Row, Screen, Sheet, T, useToast } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { useFriends, useMe, useShareGroups } from "@/hooks/data";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors } from "@/lib/theme";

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
  const refresh = () => qc.invalidateQueries({ queryKey: ["shareGroups"] });
  const run = async (fn: () => Promise<unknown>) => { try { await fn(); await refresh(); return true; } catch (e) { toast(friendlyError(e)); return false; } };
  const start = (g: api.ShareGroup | "new") => { setName(g === "new" ? "" : g.name); setPicked(new Set(g === "new" ? [] : g.members.map((m) => m.user_id))); setOpen(g); };
  const toggle = async (id: string) => {
    const on = !picked.has(id);
    const next = new Set(picked); on ? next.add(id) : next.delete(id); setPicked(next);
    if (open && open !== "new") await run(() => api.setShareGroupMember(open.id, id, on));
  };

  return (
    <Screen title="location groups">
      <T size={14} color={c.muted2}>{me.data?.location_mode === "groups" ? "only people in a switched-on group can see where you are" : "these apply when location is set to groups only in settings"}</T>
      {groups.isLoading ? <Loading /> : !(groups.data ?? []).length ? <Empty title="no groups yet" sub="make one for roommates, your team, close friends" /> : (groups.data ?? []).map((g) => (
        <Card key={g.id} onPress={() => start(g)}>
          <Row>
            <View style={{ flex: 1 }}><T size={15} weight="black" asis>{g.name}</T><T size={12.5} color={c.muted2}>{g.members.length} {g.members.length === 1 ? "person" : "people"}</T></View>
            <Switch accessibilityLabel={`Share with ${g.name}`} value={g.active} onValueChange={(v) => run(() => api.setShareGroupActive(g.id, v))} trackColor={{ true: c.money, false: c.grey1 }} />
          </Row>
        </Card>
      ))}
      <Button kind="soft" icon="plus" label="new group" onPress={() => start("new")} />

      <Sheet open={!!open} onClose={() => setOpen(null)} title={open === "new" ? "new group" : name} sub="nobody is told which groups they're in">
        {open === "new" ? <Field value={name} onChangeText={setName} placeholder="group name" maxLength={30} /> : null}
        {(friends.data ?? []).map((f) => (
          <Pressable key={f.id} onPress={() => toggle(f.id)} accessibilityRole="checkbox" accessibilityState={{ checked: picked.has(f.id) }} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 }}>
            <Avatar name={f.full_name} path={f.avatar_path} size={34} />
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
