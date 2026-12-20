import { router } from "expo-router";
import { Animated, Pressable } from "react-native";
import { navHide } from "@/lib/nav";
import { useActiveTasks, useMe, useThreads } from "@/hooks/data";
import { firstName } from "@/lib/format";
import { doerView, posterView, taskPay } from "@/lib/taskFlow";
import { useColors, fx } from "@/lib/theme";
import { Icon } from "./Icon";
import { Avatar, T } from "./ui";


/** Floating bar above the tabs while a task is in progress: who, what's next, pay, progress.
 *  Tuck it into a slim pill on the tab bar while you wait; it opens back up by itself when the task moves or a message comes in. */
export function LiveTaskBar() {
  const c = useColors();
  const me = useMe();
  const tasks = useActiveTasks();
  const threads = useThreads();
  const t = (tasks.data ?? []).find((x) => x.status !== "open");
  const unread = !!t?.thread_id && (threads.data ?? []).some((x) => x.id === t.thread_id && x.unread);
  if (!t || !me.data) return null;
  const doer = t.claimer_id === me.data.id;
  const other = doer ? t.poster : t.claimer;
  const pay = taskPay(t);
  const v = doer ? doerView(t.kind, t.status, t.step, firstName(other?.full_name), pay) : posterView(t.kind, t.status, t.step, firstName(other?.full_name), pay);
  const needs = !doer && t.status === "review";
  // it rides just above the page bar, moving down with it when the bar tucks small and back up when it opens.
  // one small pill, always: who, where it stands, what it pays. tap it and you're in the task's chat (Dec 20: the
  // big card with its own shrink button is gone)
  return (
    <Animated.View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, bottom: navHide.interpolate({ inputRange: [0, 1], outputRange: [94, 70] }), alignItems: "center" }}>
      <Pressable accessibilityRole="link" accessibilityLabel={`Task in progress: ${v.status}. Open its chat`} onPress={() => router.push(`/task/${t.id}`)}
        style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 7, height: 34, paddingLeft: 5, paddingRight: 11, borderRadius: 17, backgroundColor: needs ? "#5a3a3d" : c.ink, shadowColor: fx.shadow, shadowOpacity: 0.22, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, maxWidth: 320, opacity: pressed ? 0.9 : 1 })}>
        <Avatar name={other?.full_name ?? "?"} path={other?.avatar_path} id={other?.id} size={24} />
        <T size={13} weight="bold" color={c.bg} asis lines={1} style={{ flexShrink: 1 }}>{unread ? `new message from ${firstName(other?.full_name)}` : v.status}</T>
        <T size={13} weight="black" color="#b9e6c9">{pay}</T>
        <Icon name="chevron" size={11} color={c.bg} stroke={2.6} />
      </Pressable>
    </Animated.View>
  );
}
