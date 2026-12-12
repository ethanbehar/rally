import { cardFill } from "@/lib/frost";
// "When's everyone free?": for a group chat, a week of hours shaded by how many people are free, from the classes
// and busy times people added on rally. Only counts, never whose schedule is whose. Tap a slot to suggest it.
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Button, Loading, Row, Sheet, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";

const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const hr = (h: number) => (h === 12 ? "12pm" : h > 12 ? `${h - 12}pm` : `${h}am`);

export function FreeGrid({ threadId, open, onClose }: { threadId: string; open: boolean; onClose: () => void }) {
  const c = useColors();
  const toast = useToast();
  const q = useQuery({ queryKey: ["freeGrid", threadId], queryFn: () => api.threadFreeGrid(threadId), enabled: open });
  const [pick, setPick] = useState<[number, number] | null>(null);
  const g = q.data;
  // the week starting today, so the first column is today
  const today = new Date().getDay();
  const order = Array.from({ length: 7 }, (_, i) => (today + i) % 7);
  const max = g ? Math.max(1, g.with_schedule) : 1;
  const suggest = async () => {
    if (!g || !pick) return;
    const [d, h] = pick, n = g.free[d][h - g.first_hour];
    try { await api.sendMessage(threadId, `how about ${DAYS[d]} at ${hr(h)}? ${n} of ${g.with_schedule} are free then`); toast("sent to the chat"); onClose(); } catch (e) { toast(friendlyError(e)); }
  };
  return (
    <Sheet open={open} onClose={onClose} title="when's everyone free?" sub="from the classes and busy times people added · darker = more people free">
      {q.isLoading || !g ? <Loading /> : (
        <View style={{ gap: 10 }}>
          <T size={13} color={c.muted2}>{g.with_schedule} of {g.people} in this chat added a schedule{g.with_schedule < g.people ? " · everyone else isn't counted" : ""}</T>
          <View style={{ flexDirection: "row", gap: 3 }}>
            <View style={{ width: 34, gap: 3, paddingTop: 20 }}>
              {g.free[0].map((_, i) => <View key={i} style={{ height: 20, justifyContent: "center" }}>{i % 2 === 0 ? <T size={10} weight="bold" color={c.muted2}>{hr(g.first_hour + i)}</T> : null}</View>)}
            </View>
            {order.map((d, ci) => (
              <View key={d} style={{ flex: 1, gap: 3 }}>
                <T size={11} weight="black" color={ci === 0 ? c.roseInk : c.muted2} center style={{ height: 17 }}>{ci === 0 ? "today" : DAYS[d]}</T>
                {g.free[d].map((n, i) => {
                  const sel = pick?.[0] === d && pick?.[1] === g.first_hour + i;
                  return <Pressable key={i} accessibilityLabel={`${DAYS[d]} ${hr(g.first_hour + i)}: ${n} free`} onPress={() => setPick([d, g.first_hour + i])}
                    style={{ height: 20, borderRadius: 4, backgroundColor: c.sageInk, opacity: n ? 0.12 + 0.88 * (n / max) : 0.06, borderWidth: sel ? 2 : 0, borderColor: c.ink }} />;
                })}
              </View>
            ))}
          </View>
          {pick ? (
            <Row gap={8}>
              <T size={14} weight="bold" style={{ flex: 1 }}>{DAYS[pick[0]]} {hr(pick[1])} · {g.free[pick[0]][pick[1] - g.first_hour]} of {g.with_schedule} free</T>
              <Button small label="suggest it" onPress={suggest} />
            </Row>
          ) : <T size={13} color={c.muted2}>tap an hour to suggest it in the chat</T>}
          {!g.mine ? <Pressable onPress={() => { onClose(); router.push("/schedule" as never); }} style={{ padding: 12, borderRadius: rad.md, ...cardFill(c) }}>
            <T size={13.5} weight="bold" color={c.butterInk}>add your classes so you count too ›</T>
          </Pressable> : null}
        </View>
      )}
    </Sheet>
  );
}
