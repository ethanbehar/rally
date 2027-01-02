import { pol, polished, polishedTone } from "@/lib/frost";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import * as api from "@/lib/api";
import { shortCount } from "@/lib/format";
import { friendlyError } from "@/lib/supabase";
import { fonts, useColors, rad, fx } from "@/lib/theme";
import { Icon } from "./Icon";
import { Avatar, T, useToast } from "./ui";

type Tally = { count: number; mine: boolean };
/** A count you can flip on and off; it changes on tap and quietly corrects itself if the save fails. */
function useFlip(key: unknown[], read: () => Promise<Tally>, write: (on: boolean) => Promise<void>) {
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: key, queryFn: read });
  const v = q.data ?? { count: 0, mine: false };
  const flip = async () => {
    const next = { count: v.count + (v.mine ? -1 : 1), mine: !v.mine };
    qc.setQueryData(key, next);
    try { await write(next.mine); } catch (e) { qc.setQueryData(key, v); toast(friendlyError(e)); }
  };
  return { ...v, flip };
}

export function Upvote({ postId }: { postId: string }) {
  const c = useColors();
  const v = useFlip(["postVotes", postId], () => api.postVotes(postId), (on) => api.votePost(postId, on));
  return (
    <Pressable accessibilityLabel={v.count ? `Upvote, ${v.count}` : "Upvote"} accessibilityState={{ selected: v.mine }} hitSlop={8} onPress={v.flip} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 6, height: 36, paddingHorizontal: 13, borderRadius: rad.sm, ...(v.mine ? polishedTone(c, c.oxblood) : polished(c)), transform: [{ scale: pressed ? 0.985 : 1 }] })}>
      <View style={{ transform: [{ rotate: "-90deg" }] }}><Icon name="chevron" size={13} color={v.mine ? fx.cream : c.ink} stroke={2.8} /></View>
      <T size={13.5} weight="black" color={v.mine ? fx.cream : c.ink}>{v.count ? shortCount(v.count) : "upvote"}</T>
    </Pressable>
  );
}

export function FollowButton({ kind, id, h = 40, photo }: { /** on a picture */ photo?: boolean; kind: "org" | "provider"; id: string; h?: number }) {
  const c = useColors();
  const v = useFlip([kind + "Follow", id], () => (kind === "org" ? api.orgFollow(id) : api.providerFollow(id)), (on) => (kind === "org" ? api.followOrg(id, on) : api.followProvider(id, on)));
  return (
    <Pressable accessibilityLabel={kind === "org" ? (v.mine ? "Getting updates" : "Get updates") : v.mine ? "Following" : "Follow"} accessibilityState={{ selected: v.mine }} onPress={v.flip} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, height: h, paddingHorizontal: 16, borderRadius: 12, ...pol(c, kind === "org" ? c.soft : v.mine ? c.soft : c.ink), borderWidth: 1, borderColor: kind === "org" ? (v.mine ? c.line : c.soft) : v.mine ? c.line : c.ink, opacity: pressed ? 0.8 : 1, ...(photo ? { backgroundColor: "rgba(255,253,246,0.2)", borderWidth: 0, boxShadow: "none", backgroundImage: "none" } : null) }) as never}>
      {kind === "org" ? <Icon name={v.mine ? "check" : "bell"} size={14} color={photo ? "#FFFBF2" : c.ink} stroke={v.mine ? 2.6 : undefined} /> : v.mine ? <Icon name="check" size={14} color={c.ink} stroke={2.6} /> : null}
      <T size={14} weight="bold" color={photo ? "#FFFBF2" : kind === "org" || v.mine ? c.ink : c.bg}>{kind === "org" ? (v.mine ? "following" : "follow") : v.mine ? "following" : "follow"}{kind !== "org" && v.count > 1 ? ` · ${v.count}` : ""}</T>
    </Pressable>
  );
}

/** Stars + reviews for a service. Anyone but the provider can leave one; posting again replaces yours. */
export function ServiceReviews({ serviceId, canReview }: { serviceId: string; canReview: boolean }) {
  const c = useColors();
  const toast = useToast();
  const q = useQuery({ queryKey: ["serviceReviews", serviceId], queryFn: () => api.serviceReviews(serviceId) });
  const [stars, setStars] = useState(0);
  const [body, setBody] = useState("");
  const rows = q.data ?? [];
  const avg = rows.length ? rows.reduce((a, r) => a + r.stars, 0) / rows.length : 0;
  const Stars = ({ n, size = 14, onPick }: { n: number; size?: number; onPick?: (n: number) => void }) => (
    <View style={{ flexDirection: "row", gap: onPick ? 8 : 2 }}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Pressable key={i} accessibilityLabel={`${i} star${i > 1 ? "s" : ""}`} disabled={!onPick} hitSlop={6} onPress={() => onPick?.(i)}><Icon name="star" size={size} color={i <= n ? c.rose : c.line} fill={i <= n ? c.rose : "none"} /></Pressable>
      ))}
    </View>
  );
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <T size={13} weight="black" color={c.muted2} style={{ flex: 1 }}>reviews{rows.length ? ` · ${rows.length}` : ""}</T>
        {rows.length ? <><Stars n={Math.round(avg)} /><T size={13} weight="bold">{avg.toFixed(1)}</T></> : null}
      </View>
      {rows.map((r) => (
        <View key={r.author_id} style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
          <Avatar name={r.author?.full_name ?? "?"} path={r.author?.avatar_path} id={r.author?.id} size={30} />
          <View style={{ flex: 1, gap: 2 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><T size={13.5} weight="bold" asis>{r.author?.full_name}</T><Stars n={r.stars} size={11} /></View>
            {r.body ? <T size={14} asis>{r.body}</T> : null}
          </View>
        </View>
      ))}
      {!rows.length ? <T size={13.5} color={c.muted2}>no reviews yet</T> : null}
      {canReview ? (
        <View style={{ gap: 10, padding: 12, borderRadius: rad.lg, backgroundColor: c.soft }}>
          <T size={13} weight="bold">how was it?</T>
          <Stars n={stars} size={26} onPick={setStars} />
          {stars ? (
            <>
              <TextInput maxFontSizeMultiplier={1.3} value={body} onChangeText={setBody} placeholder="your review · optional" placeholderTextColor={c.ph} maxLength={600} multiline style={{ minHeight: 60, padding: 10, borderRadius: rad.md, backgroundColor: c.card, fontSize: 16, color: c.ink, fontFamily: fonts.body }} />
              <Pressable accessibilityLabel="Post review" onPress={async () => { try { await api.reviewService(serviceId, stars, body); setStars(0); setBody(""); q.refetch(); toast("review posted"); } catch (e) { toast(friendlyError(e)); } }} style={{ height: 42, borderRadius: rad.md, ...pol(c, c.ink), alignItems: "center", justifyContent: "center" }}><T size={14} weight="bold" color={c.bg}>post review</T></Pressable>
            </>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
