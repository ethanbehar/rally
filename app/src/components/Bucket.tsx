import { Image } from "expo-image";
import { router } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Platform, Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { TOWN_INK } from "@/components/Local";
import { Row, Sheet, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { openOutside } from "@/lib/outside";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad, fx } from "@/lib/theme";

// quiet white cards and a square gold check. (the link out to Sprints, our to-do app, and its page on the site were
// taken out Dec 20: too much for now. it's in git history if it comes back)
const GOLD = "#C4A25E";
export function Check({ on, size = 19 }: { on: boolean; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: 5, borderWidth: on ? 0 : 1.5, borderColor: "rgba(55,53,47,0.45)", backgroundColor: on ? GOLD : "transparent", alignItems: "center", justifyContent: "center" }}>
      {on ? <Icon name="check" size={size * 0.6} color={fx.white} stroke={3} /> : null}
    </View>
  );
}
const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" }).toLowerCase();

/** The bucket list on a profile: what they've done (and, on your own, what's next). Replaces recommendations. */
export function BucketCard({ userId, own, boxed }: { userId: string; own?: boolean; boxed?: boolean }) {
  const c = useColors();
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: own ? ["bucket"] : ["bucketOf", userId], queryFn: () => (own ? api.bucket() : api.bucketOf(userId)) });
  const list = q.data ?? [];
  const done = list.filter((b) => b.done_at), todo = list.filter((b) => !b.done_at);
  if (!own && !done.length) return null;
  const shown = own ? [...todo.slice(0, 3), ...done.slice(0, 3)] : done.slice(0, 6);
  return (
    <View style={[{ gap: 8 }, boxed ? { padding: 14, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div } : null]}>
      <Row style={{ justifyContent: "space-between" }}>
        <T size={13} weight="black">{own ? "your list" : "crossed off"}{list.length ? ` · ${done.length} done` : ""}</T>
        {own ? <Pressable hitSlop={10} onPress={() => router.push("/list")}><T size={12} weight="bold" color={c.muted2}>{list.length ? "see all" : "start one"}</T></Pressable> : null}
      </Row>
      {shown.length ? shown.map((b) => (
        <Row key={b.id} gap={10} style={{ minHeight: 30 }}>
          <Pressable disabled={!own} accessibilityRole="checkbox" accessibilityState={{ checked: !!b.done_at }} accessibilityLabel={b.label}
            onPress={async () => { try { await api.tickBucket(b.id, !b.done_at); qc.invalidateQueries({ queryKey: ["bucket"] }); if (!b.done_at) toast("crossed off"); } catch (e) { toast(friendlyError(e)); } }}
            hitSlop={6}>
            <Check on={!!b.done_at} size={18} />
          </Pressable>
          <T size={14} weight="semi" asis lines={1} style={{ flex: 1 }}>{b.label}</T>
          {b.done_at ? <T size={11.5} color={TOWN_INK}>{day(b.done_at)}</T> : null}
        </Row>
      )) : <T size={13.5} color={c.muted2}>places and things you want to do while you're here. add some</T>}
    </View>
  );
}
