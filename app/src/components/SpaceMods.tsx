// Student moderators for a space's chat (a class year, a hall). Rally's team picks them, from the people who are
// most active there; everyone in the chat can see who they are.
import { useQuery } from "@tanstack/react-query";
import { View } from "react-native";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors } from "@/lib/theme";
import { Avatar, Button, Row, Sheet, T, useToast } from "./ui";

export const useSpaceMods = (threadId?: string | null, on = true) => useQuery({ queryKey: ["spaceMods", threadId], queryFn: () => api.spaceMods(threadId!), enabled: !!threadId && on, staleTime: 120_000 });

export function SpaceModsSheet({ threadId, open, onClose, team }: { threadId: string | null; open: boolean; onClose: () => void; team: boolean }) {
  const c = useColors();
  const toast = useToast();
  const q = useSpaceMods(threadId, open);
  const set = async (u: api.SpaceModRow, on: boolean) => { try { await api.spaceModSet(threadId!, u.user_id, on); await q.refetch(); toast(on ? `${u.full_name.split(" ")[0]} is a moderator here now · they've been told` : "removed"); } catch (e) { toast(friendlyError(e)); } };
  const row = (u: api.SpaceModRow, right: React.ReactNode, sub?: string) => (
    <Row key={u.user_id} gap={10} style={{ minHeight: 50 }}>
      <Avatar name={u.full_name} path={u.avatar_path} id={u.user_id} size={36} />
      <View style={{ flex: 1, minWidth: 0 }}><T size={15} weight="bold" asis lines={1}>{u.full_name}</T>{sub ? <T size={12.5} color={c.muted2}>{sub}</T> : null}</View>
      {right}
    </Row>
  );
  const mods = q.data?.mods ?? [], cands = q.data?.candidates ?? [];
  return (
    <Sheet open={open} onClose={onClose} title="moderators" sub="students who can take down a message here that breaks the rules">
      {mods.length ? mods.map((u) => row(u, team ? <Button small kind="outline" label="remove" onPress={() => set(u, false)} /> : null))
        : <T size={14} color={c.muted2}>{team ? "nobody yet. rally's team handles reports here until you pick someone." : "nobody yet. reports here go to rally's team."}</T>}
      {team ? (
        <>
          <T size={13} weight="black" color={c.muted2} style={{ marginTop: 6 }}>most active here this month</T>
          {cands.length ? cands.map((u) => row(u, <Button small label="make moderator" onPress={() => set(u, true)} />, `${u.messages} ${u.messages === 1 ? "message" : "messages"}`))
            : <T size={13.5} color={c.muted2}>nobody has posted here in the last 30 days. pick someone once it gets going.</T>}
          <T size={12.5} color={c.muted2}>pick two or three people who are around a lot and level-headed. you can take it back any time.</T>
        </>
      ) : null}
    </Sheet>
  );
}
