// The button beside the bell: everything you have out right now (tasks waiting on someone, events you're putting
// on, pins still up, this week's posts), one tap from anywhere on home. Saved events are on your calendar instead.
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Icon, type IconName } from "@/components/Icon";
import { Sheet, T } from "@/components/ui";
import * as api from "@/lib/api";
import { ago } from "@/lib/format";
import { useColors, rad, fx } from "@/lib/theme";

const TASK_STATUS: Record<string, string> = { open: "waiting for someone", claimed: "someone's on it", proof: "they say it's done · check it", review: "check it's done", disputed: "being sorted out" };

export function YourStuffButton({ ink }: { ink: boolean }) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  const q = useQuery({ queryKey: ["myOut"], queryFn: api.myOut, staleTime: 30_000 });
  const d = q.data;
  const n = d ? d.tasks.length + d.events.length + d.pins.length + d.posts.length : 0;
  const go = (to: string) => { setOpen(false); setTimeout(() => router.push(to as never), 200); };
  const row = (key: string, icon: IconName, tint: { bg: string; ink: string }, title: string, sub: string, to: string) => (
    <Pressable key={key} accessibilityRole="button" onPress={() => go(to)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 58, paddingHorizontal: 12, borderRadius: rad.md, backgroundColor: pressed ? c.press : "transparent" })}>
      <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: tint.bg, alignItems: "center", justifyContent: "center" }}><Icon name={icon} size={16} color={tint.ink} /></View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T size={15} weight="semi" asis lines={1}>{title}</T>
        <T size={12.5} color={c.muted2} lines={1}>{sub}</T>
      </View>
      <Icon name="chevron" size={12} color={c.muted} />
    </Pressable>
  );
  const when = (iso: string) => new Date(iso).toLocaleString("en", { weekday: "short", hour: "numeric", minute: "2-digit" }).toLowerCase();
  return (
    <>
      <Pressable accessibilityLabel={n ? `What you have out, ${n}` : "What you have out"} onPress={() => { q.refetch(); setOpen(true); }} hitSlop={10} style={{ padding: 6 }}>
        <Icon name="layers" size={23} color={ink ? c.ink : fx.cream} />
        {n ? <View style={{ position: "absolute", top: 0, right: -2, minWidth: 17, height: 17, paddingHorizontal: 4, borderRadius: 9, backgroundColor: ink ? c.ink : fx.cream, alignItems: "center", justifyContent: "center" }}><T size={10} weight="semi" color={ink ? c.bg : c.ink}>{n > 9 ? "9+" : n}</T></View> : null}
      </Pressable>
      <Sheet open={open} onClose={() => setOpen(false)} title="what you have out" sub="saved events are on your calendar">
        {!d ? <T size={14} color={c.muted2}>loading</T> : !n ? (
          <View style={{ paddingVertical: 18, gap: 4, alignItems: "center" }}>
            <T size={15} weight="semi">nothing out right now</T>
            <T size={13} color={c.muted2} center>tasks, events, pins and posts you put up show here</T>
          </View>
        ) : (
          <View style={{ gap: 2 }}>
            {d.tasks.map((t) => row("t" + t.id, "dollar", { bg: c.sage, ink: c.sageInk }, t.title, `${TASK_STATUS[t.status] ?? t.status}${t.pay_cents ? ` · $${Math.round(t.pay_cents / 100)}` : ""}`, `/task/${t.id}`))}
            {d.events.map((e) => row("e" + e.id, "star", { bg: c.pink, ink: c.pinkInk }, e.title, `${when(e.starts_at)}${e.location_name ? ` · ${e.location_name}` : ""}`, `/event/${e.id}`))}
            {d.pins.map((p) => row("p" + p.id, "pin", { bg: c.butter, ink: c.butterInk }, p.body, p.expires_at ? `up till ${new Date(p.expires_at).toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" }).toLowerCase()}` : "up until it's resolved", "/map"))}
            {d.posts.map((p) => row("x" + p.id, "chat", { bg: c.blue, ink: c.blueInk }, p.title ?? p.body ?? "your post", `${p.tag ? api.postTagLabel(p.tag) + " · " : ""}${ago(p.created_at)}`, `/post/${p.id}`))}
          </View>
        )}
      </Sheet>
    </>
  );
}
