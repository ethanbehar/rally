// When a host scans someone's pass (with the in-app scanner, or the phone's camera, which opens their profile with a
// pass token), the profile offers to check them in to whatever the host has check-in open for.
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { Button, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";

export function PassCheckIn({ userId, token, name }: { userId: string; token: string; name: string }) {
  const c = useColors();
  const toast = useToast();
  const open = useQuery({ queryKey: ["myOpenCheckins"], queryFn: api.myOpenCheckins });
  const [done, setDone] = useState<Record<string, boolean>>({});
  const evs = open.data ?? [];
  // with only one event open, check them in straight away: that's what scanning at the door means
  useEffect(() => {
    if (evs.length !== 1 || done[evs[0].id]) return;
    api.hostCheckIn(evs[0].id, userId, token).then(() => { setDone({ [evs[0].id]: true }); toast(`${name.split(" ")[0]} is checked in`); }, (e) => toast(friendlyError(e)));
  }, [evs.length]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!evs.length) return null;
  return (
    <View style={{ marginHorizontal: 16, marginTop: 12, padding: 12, gap: 8, borderRadius: rad.lg, backgroundColor: c.sage }}>
      <T size={13} weight="black" color={c.sageInk}>you're running check-in</T>
      {evs.map((e) => done[e.id]
        ? <T key={e.id} size={14.5} weight="bold" color={c.sageInk}>✓ checked in to {e.title}</T>
        : <Button key={e.id} small label={`check ${name.split(" ")[0]} in to ${e.title}`} onPress={async () => { try { await api.hostCheckIn(e.id, userId, token); setDone({ ...done, [e.id]: true }); toast("checked in"); } catch (er) { toast(friendlyError(er)); } }} />)}
    </View>
  );
}

/** My pass's token: changes every minute, so a screenshot of someone's pass stops working. */
export function usePassToken(on: boolean) {
  const q = useQuery({ queryKey: ["passToken"], queryFn: api.passToken, enabled: on, refetchInterval: on ? 20_000 : false, staleTime: 15_000 });
  return q.data?.token ?? null;
}
