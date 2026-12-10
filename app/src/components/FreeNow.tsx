// Home's "free right now": food pins that haven't run out, events with free food, drinks or swag that are on or about to
// start, and deals with "free" in them that end today. One card in the today strip; with more than one, "see all" opens
// the list. It goes away on its own when nothing's left.
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, View } from "react-native";
import * as api from "@/lib/api";
import { PIN_STOPS } from "@/lib/pins";
import { useColors, rad } from "@/lib/theme";
import { Icon } from "@/components/Icon";
import { Sheet, T } from "@/components/ui";
import { TodayCard } from "@/components/TodayStrip";

const FOOD = PIN_STOPS.find((s) => s.key === "food")!.icon;

/** "till 3:40" for something that runs out, "at 6:30" for an event that hasn't started. */
export function freeWhen(f: api.FreeNow, now = Date.now()) {
  if (!f.until) return null;
  const t = new Date(f.until);
  const left = t.getTime() - now;
  if (left < 60 * 60_000) return `${Math.max(1, Math.round(left / 60_000))} min left`;
  return `till ${t.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }).replace(/\s?[AP]M$/i, "").toLowerCase()}`;
}

export function useFreeNowCard(skip?: boolean) {
  const c = useColors();
  const q = useQuery({ queryKey: ["freeNow"], queryFn: api.freeNow, enabled: !skip, staleTime: 60_000, refetchInterval: 3 * 60_000 });
  const [open, setOpen] = useState(false);
  const list = q.data ?? [];
  const first = list[0];
  const card = first ? (
    <TodayCard key="free-now" tint={c.butter} thumb={<Icon d={FOOD} size={20} color={c.butterInk} />} kicker="free right now"
      title={first.what} sub={[first.where, freeWhen(first)].filter(Boolean).join(" · ") || null}
      onPress={() => router.push(first.link as never)}
      actions={list.length > 1 ? [{ label: `see all ${list.length}`, onPress: () => setOpen(true) }] : undefined} />
  ) : null;
  const sheet = (
    <Sheet open={open} onClose={() => setOpen(false)} title="free right now" sub="food, drinks and swag you can still get · it all ends on its own">
      <View style={{ gap: 8 }}>
        {list.map((f) => (
          <Pressable key={f.kind + f.id} accessibilityRole="button" onPress={() => { setOpen(false); router.push(f.link as never); }}
            style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: rad.md, backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: c.div })}>
            <View style={{ width: 36, height: 36, borderRadius: rad.sm, backgroundColor: c.butter, alignItems: "center", justifyContent: "center" }}>
              <Icon {...(f.kind === "event" ? { name: "cal" as const } : f.kind === "deal" ? { name: "dollar" as const } : { d: FOOD })} size={17} color={c.butterInk} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <T size={15} weight="bold" lines={1} asis>{f.what}</T>
              <T size={12.5} color={c.muted2} lines={1} asis>{[f.where, freeWhen(f)].filter(Boolean).join(" · ")}</T>
            </View>
            <Icon name="chevron" size={13} color={c.muted2} />
          </Pressable>
        ))}
      </View>
    </Sheet>
  );
  return { card, sheet };
}
