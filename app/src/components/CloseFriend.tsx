import { pol } from "@/lib/frost";
// Your own mark on a friend: whether they're one of your close friends (in any of your lists), shown only to you,
// on their profile and their map card. Tap to change which of your lists they're in. They're never notified, though
// on close friends mode, seeing you on the map is how they'd guess.
import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Icon } from "./Icon";
import { Button, Sheet, T, useToast } from "./ui";
import { useShareGroups } from "@/hooks/data";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";

export function CloseFriendChip({ userId, name, height = 30 }: { userId: string; name: string; height?: number }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const groups = useShareGroups();
  const [open, setOpen] = useState(false);
  const lists = groups.data ?? [];
  const inLists = lists.filter((g) => g.members.some((m) => m.user_id === userId));
  const close = inLists.length > 0;
  const refresh = () => { qc.invalidateQueries({ queryKey: ["shareGroups"] }); groups.refetch(); };
  const first = name.split(" ")[0];
  const quickAdd = async () => {
    // no lists yet: one tap makes "close friends" with them in it
    try { await api.createShareGroup("close friends", [userId]); refresh(); toast(`${first}'s a close friend · only you can see this`); } catch (e) { toast(friendlyError(e)); }
  };
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={close ? `${first} is a close friend. Change lists` : `Add ${first} to close friends`} onPress={() => (!lists.length ? quickAdd() : setOpen(true))}
        style={({ pressed }) => ({ height, paddingHorizontal: 10, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 5, ...pol(c, close ? c.sage : pressed ? c.press : c.soft)})}>
        <Icon name="star" size={12} color={close ? c.sageInk : c.muted2} solid={close} />
        <T size={12.5} weight="bold" color={close ? c.sageInk : c.ink}>{close ? (inLists.length === 1 && inLists[0].name !== "close friends" ? inLists[0].name : "close friend") : "close friend?"}</T>
      </Pressable>
      <Sheet open={open} onClose={() => setOpen(false)} title={`which of your lists is ${first} in?`} sub={`only you see your lists · ${first} isn't told`}>
        <View style={{ gap: 8 }}>
          {lists.map((g) => {
            const on = g.members.some((m) => m.user_id === userId);
            return (
              <Pressable key={g.id} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={async () => { try { await api.setShareGroupMember(g.id, userId, !on); refresh(); } catch (e) { toast(friendlyError(e)); } }}
                style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 }}>
                <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: on ? c.ink : c.line, backgroundColor: on ? c.ink : "transparent", alignItems: "center", justifyContent: "center" }}>{on ? <Icon name="check" size={13} color={c.bg} stroke={3} /> : null}</View>
                <T size={15} weight="semi" asis style={{ flex: 1 }}>{g.name}</T>
                <T size={12.5} color={c.muted2}>{g.members.length}</T>
              </Pressable>
            );
          })}
          <T size={12.5} color={c.muted2} asis>if you share your location with only some lists, these decide who sees you on the map.</T>
          <Button kind="soft" label="manage your lists" onPress={() => { setOpen(false); router.push("/location-groups" as never); }} />
        </View>
      </Sheet>
    </>
  );
}
