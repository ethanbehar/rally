import { glassBtn } from "@/lib/frost";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { useActiveTasks, useMe, useThreads } from "@/hooks/data";
import { firstName } from "@/lib/format";
import { doerView, posterView, segments, taskPay } from "@/lib/taskFlow";
import { useColors, rad, fx } from "@/lib/theme";
import { Icon } from "./Icon";
import { StepBar } from "./StepBar";
import { Avatar, T } from "./ui";

const KEY = "rally.taskbar.slim";

/** Floating bar above the tabs while a task is in progress: who, what's next, pay, progress.
 *  Tuck it into a slim pill on the tab bar while you wait; it opens back up by itself when the task moves or a message comes in. */
export function LiveTaskBar() {
  const c = useColors();
  const me = useMe();
  const tasks = useActiveTasks();
  const threads = useThreads();
  const t = (tasks.data ?? []).find((x) => x.status !== "open");
  const unread = !!t?.thread_id && (threads.data ?? []).some((x) => x.id === t.thread_id && x.unread);
  // what the bar looked like when you tucked it away; anything new and it comes back
  const sig = t ? `${t.id}|${t.status}|${t.step}|${unread ? (threads.data ?? []).find((x) => x.id === t.thread_id)?.last_message_at : ""}` : "";
  const [slimAt, setSlimAt] = useState<string | null>(null);
  useEffect(() => { AsyncStorage.getItem(KEY).then((v) => v && setSlimAt(v)).catch(() => {}); }, []);
  const slim = !!t && slimAt === sig;
  const tuck = (on: boolean) => { const v = on ? sig : null; setSlimAt(v); (v ? AsyncStorage.setItem(KEY, v) : AsyncStorage.removeItem(KEY)).catch(() => {}); };
  if (!t || !me.data) return null;
  const doer = t.claimer_id === me.data.id;
  const other = doer ? t.poster : t.claimer;
  const pay = taskPay(t as any);
  const v = doer ? doerView(t.kind, t.status, t.step, firstName(other?.full_name), pay) : posterView(t.kind, t.status, t.step, firstName(other?.full_name), pay);
  const needs = !doer && t.status === "review";
  if (slim) return (
    <View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, bottom: 84, alignItems: "center" }}>
      <Pressable accessibilityLabel={`Task in progress: ${v.status}. Show it`} onPress={() => tuck(false)} onLongPress={() => router.push(`/task/${t.id}`)}
        style={{ flexDirection: "row", alignItems: "center", gap: 7, height: 30, paddingLeft: 4, paddingRight: 10, borderRadius: rad.sm, backgroundColor: needs ? "#5a3a3d" : c.ink, shadowColor: fx.shadow, shadowOpacity: 0.22, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, maxWidth: 300 }}>
        <Avatar name={other?.full_name ?? "?"} path={other?.avatar_path} id={other?.id} size={22} />
        <T size={12.5} weight="bold" color={c.bg} asis lines={1} style={{ flexShrink: 1 }}>{v.status}</T>
        <T size={12.5} weight="black" color="#b9e6c9">{pay}</T>
        <View style={{ transform: [{ rotate: "-90deg" }] }}><Icon name="chevron" size={11} color={c.bg} stroke={2.6} /></View>
      </Pressable>
    </View>
  );
  return (
    <Pressable accessibilityLabel="Open task chat" onPress={() => router.push(`/task/${t.id}`)}
      style={{ position: "absolute", left: 12, right: 12, bottom: 100, padding: 11, paddingRight: 8, borderRadius: 18, backgroundColor: needs ? "#5a3a3d" : c.ink, gap: 9, shadowColor: fx.shadow, shadowOpacity: 0.28, shadowRadius: 16, shadowOffset: { width: 0, height: 6 } }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Avatar name={other?.full_name ?? "?"} path={other?.avatar_path} id={other?.id} size={36} />
        <View style={{ flex: 1 }}>
          <T size={12} color={c.bg} asis lines={1} style={{ opacity: 0.72 }}>{t.title}</T>
          <T size={14.5} weight="black" color={c.bg} asis lines={1}>{unread ? `new message from ${firstName(other?.full_name)}` : v.status}</T>
        </View>
        <T size={17} weight="display" color="#b9e6c9">{pay}</T>
        <Pressable accessibilityLabel="Make it smaller" hitSlop={10} onPress={(e) => { e.stopPropagation?.(); tuck(true); }} style={{ width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", ...glassBtn }}>
          <View style={{ transform: [{ rotate: "90deg" }] }}><Icon name="chevron" size={13} color={c.bg} stroke={2.6} /></View>
        </Pressable>
      </View>
      <StepBar segs={segments(t.kind, t.status, t.step)} labels={false} height={4} onDark />
    </Pressable>
  );
}
