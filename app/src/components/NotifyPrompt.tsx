import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { useMe } from "@/hooks/data";
import * as api from "@/lib/api";
import { registerForPush } from "@/lib/push";
import { useColors, rad, fx } from "@/lib/theme";
import { Icon } from "./Icon";
import { Button, Logo, Sheet, T } from "./ui";

const KEY = "rally.askedNotify";
let ask: (() => void) | null = null;
/** Call after someone saves or signs up for something: the first time, they're asked what they want to hear about. */
export function maybeAskNotify() {
  AsyncStorage.getItem(KEY).then((v) => { if (!v) setTimeout(() => ask?.(), 700); }).catch(() => {});
}

// each row switches a few kinds of notification on or off together
const ROWS: { key: string; title: string; sub: string; kinds: string[]; on: boolean }[] = [
  { key: "messages", title: "messages", sub: "dms and friend requests", kinds: ["message", "friend"], on: true },
  { key: "clubs", title: "your orgs", sub: "announcements and required stuff", kinds: ["org_invite", "election", "rush", "org_announce", "org_task"], on: true },
  { key: "food", title: "free food", sub: "when it shows up near you", kinds: ["free_food"], on: true },
  { key: "events", title: "events & tasks", sub: "friends going, or paid tasks nearby", kinds: ["event_update", "comment", "task", "guest"], on: false },
];

/** "only get the good stuff": mounted once near the top of the app. */
export function NotifyPromptHost() {
  const c = useColors();
  const qc = useQueryClient();
  const me = useMe();
  const [open, setOpen] = useState(false);
  const [on, setOn] = useState<Record<string, boolean>>(() => Object.fromEntries(ROWS.map((r) => [r.key, r.on])));
  useEffect(() => { ask = () => setOpen(true); return () => { ask = null; }; }, []);
  const done = async (save: boolean) => {
    setOpen(false);
    AsyncStorage.setItem(KEY, "1").catch(() => {});
    if (!save) return;
    const off = ROWS.filter((r) => !on[r.key]).flatMap((r) => r.kinds);
    const keep = (me.data?.muted_kinds ?? []).filter((k) => !ROWS.some((r) => r.kinds.includes(k)));
    try { await api.updateMe({ muted_kinds: [...keep, ...off] } as never); qc.invalidateQueries({ queryKey: ["me"] }); } catch { /* they can set it later in settings */ }
    registerForPush().catch(() => {});
  };
  return (
    <Sheet open={open} onClose={() => done(false)}>
      <Logo height={54} />
      <View style={{ gap: 4 }}>
        <T size={24} weight="display">only get the good stuff</T>
        <T size={14.5} color={c.muted2}>you pick what pings you. change it anytime.</T>
      </View>
      <View style={{ borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
        {ROWS.map((r, i) => (
          <Pressable key={r.key} accessibilityRole="checkbox" accessibilityState={{ checked: on[r.key] }} onPress={() => setOn({ ...on, [r.key]: !on[r.key] })} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 62, paddingHorizontal: 14, borderTopWidth: i ? 1 : 0, borderColor: c.div }}>
            <View style={{ flex: 1 }}><T size={15} weight="bold">{r.title}</T><T size={13} color={c.muted2}>{r.sub}</T></View>
            <View style={{ width: 26, height: 26, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", backgroundColor: on[r.key] ? c.money : "transparent", borderWidth: on[r.key] ? 0 : 1.5, borderColor: c.line }}>{on[r.key] ? <Icon name="check" size={14} color={fx.cream} stroke={3} /> : null}</View>
          </Pressable>
        ))}
      </View>
      <Button kind="outline" label="sounds good" onPress={() => done(true)} />
      <Pressable onPress={() => done(false)} style={{ alignSelf: "center", padding: 6 }}><T size={13} color={c.muted2}>not now</T></Pressable>
    </Sheet>
  );
}
