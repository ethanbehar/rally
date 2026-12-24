// A quick poll on a feed post: tap an option to vote; once you have, each option shows its share. Tap another to change.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Pressable, View } from "react-native";
import { T, useToast } from "@/components/ui";
import { check } from "@/lib/api/core";
import { friendlyError, supabase } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";

type Poll = { options: string[]; counts: number[]; total: number; mine: number | null };
export const postPollSet = async (post: string, options: string[]) => { check(await supabase.rpc("post_poll_set", { post, options })); };

export function PostPoll({ postId, options }: { postId: string; options: string[] }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const key = ["postPoll", postId];
  const q = useQuery({ queryKey: key, queryFn: async () => check(await supabase.rpc("post_poll", { post: postId })) as Poll | null, staleTime: 30_000 });
  const p = q.data;
  const voted = p?.mine != null;
  const vote = async (i: number) => {
    // show it at once; put it back if it didn't save
    const before = p;
    if (p) { const counts = p.counts.map((n, k) => n + (k === i ? 1 : 0) - (k === p.mine ? 1 : 0)); qc.setQueryData(key, { ...p, counts, mine: i, total: p.total + (p.mine == null ? 1 : 0) }); }
    try { qc.setQueryData(key, check(await supabase.rpc("post_poll_vote", { post: postId, idx: i })) as Poll); }
    catch (e) { qc.setQueryData(key, before); toast(friendlyError(e)); }
  };
  const opts = p?.options ?? options;
  return (
    <View style={{ gap: 6 }}>
      {opts.map((o, i) => {
        const share = voted && p!.total ? p!.counts[i] / p!.total : 0;
        const mine = p?.mine === i;
        return (
          <Pressable key={i} accessibilityRole="radio" accessibilityState={{ selected: mine }} accessibilityLabel={voted ? `${o}, ${Math.round(share * 100)} percent` : o} onPress={() => vote(i)}
            style={({ pressed }) => ({ minHeight: 40, borderRadius: rad.sm, backgroundColor: c.soft, overflow: "hidden", justifyContent: "center", opacity: pressed ? 0.8 : 1 })}>
            {voted ? <View style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${Math.round(share * 100)}%`, backgroundColor: mine ? c.wheatSoft : c.div }} /> : null}
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingVertical: 8 }}>
              <T size={14.5} weight={mine ? "black" : "semi"} asis style={{ flex: 1 }}>{o}</T>
              {voted ? <T size={13} weight="bold" color={c.muted2}>{Math.round(share * 100)}%</T> : null}
            </View>
          </Pressable>
        );
      })}
      {voted ? <T size={12} color={c.muted2}>{p!.total} {p!.total === 1 ? "vote" : "votes"}</T> : null}
    </View>
  );
}
