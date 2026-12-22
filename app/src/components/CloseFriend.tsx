import { polished, polishedInk, polishedTone } from "@/lib/frost";
import { tap } from "@/lib/haptics";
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

export function CloseFriendChip({ userId, name, height = 30, onRemove, grow }: { userId: string; name: string; height?: number; /** on a profile: the one "friends" button, whose sheet also removes them */ onRemove?: () => void; grow?: boolean }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const groups = useShareGroups();
  const [open, setOpen] = useState(false);
  const [sure, setSure] = useState<string | null>(null);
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
      <Pressable accessibilityRole="button" accessibilityLabel={close ? `${first} is a close friend. Change lists` : `Add ${first} to close friends`} onPress={() => (!lists.length && !onRemove ? quickAdd() : setOpen(true))}
        style={({ pressed }) => ({ height, paddingHorizontal: 12, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, ...(grow ? { flex: 1 } : null), ...(close && !onRemove ? polishedTone(c, c.denim) : polished(c)), opacity: pressed ? 0.8 : 1 })}>
        <Icon name={onRemove ? "isfriend" : "star"} size={onRemove ? 14 : 12} color={onRemove ? c.ink : close ? c.bg : c.muted2} solid={close && !onRemove} />
        <T size={onRemove ? 13 : 12.5} weight="bold" color={close && !onRemove ? c.bg : c.ink}>{onRemove ? "friends" : close ? (inLists.length === 1 && inLists[0].name !== "close friends" ? inLists[0].name : "close friend") : onRemove ? "friends" : "close friend?"}</T>
      </Pressable>
      <Sheet open={open} onClose={() => setOpen(false)} title={onRemove ? `you and ${first} are friends` : `which of your lists is ${first} in?`} sub={`only you see your lists · ${first} isn't told`}>
        <View style={{ gap: 8 }}>
          {onRemove && !lists.length ? <Button kind="soft" icon="star" label={`make ${first} a close friend`} onPress={() => { void quickAdd(); }} /> : null}
          {lists.map((g) => {
            const on = g.members.some((m) => m.user_id === userId);
            return (
              <Pressable key={g.id} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={async () => {
                if (on && sure !== g.id) { setSure(g.id); return; }
                setSure(null);
                // ticks the moment you tap; the save happens behind it and a failure unticks it
                const prev = qc.getQueryData(["shareGroups"]);
                qc.setQueryData(["shareGroups"], (gs: any) => (gs ?? []).map((x: any) => x.id !== g.id ? x : { ...x, members: on ? x.members.filter((m: any) => m.user_id !== userId) : [...x.members, { user_id: userId }] }));
                tap();
                try { await api.setShareGroupMember(g.id, userId, !on); qc.invalidateQueries({ queryKey: ["shareGroups"] }); } catch (e) { qc.setQueryData(["shareGroups"], prev); toast(friendlyError(e)); }
              }}
                style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 }}>
                <View style={{ width: 22, height: 22, borderRadius: 6, ...(on ? polishedInk(c) : polished(c)), alignItems: "center", justifyContent: "center" }}>{on ? <Icon name="check" size={13} color={c.bg} stroke={3} /> : null}</View>
                <T size={15} weight="semi" asis style={{ flex: 1 }}>{g.name}</T>
                <T size={12.5} weight={sure === g.id ? "bold" : "body"} color={sure === g.id ? c.danger : c.muted2}>{sure === g.id ? "tap again to take out" : g.members.length}</T>
              </Pressable>
            );
          })}
          <T size={12.5} color={c.muted2} asis>if you share your location with only some lists, these decide who sees you on the map.</T>
          <Button kind="soft" label="manage your lists" onPress={() => { setOpen(false); router.push("/location-groups" as never); }} />
          {onRemove ? <RemoveRow first={first} onRemove={() => { setOpen(false); onRemove(); }} /> : null}
        </View>
      </Sheet>
    </>
  );
}

/** "remove friend", asking once: the first tap turns it red and says so, the second goes through. */
function RemoveRow({ first, onRemove }: { first: string; onRemove: () => void }) {
  const [sure, setSure] = useState(false);
  return <Button kind={sure ? "danger" : "soft"} icon="close" label={sure ? `tap again to remove ${first}` : "remove friend"} onPress={() => (sure ? onRemove() : setSure(true))} />;
}
