import { router } from "expo-router";
import { Animated, Pressable, View } from "react-native";
import { navHide } from "@/lib/nav";
import { useActiveTasks, useMe, useThreads } from "@/hooks/data";
import { firstName } from "@/lib/format";
import { doerView, posterView, taskPay } from "@/lib/taskFlow";
import { useColors, fx } from "@/lib/theme";
import { Icon } from "./Icon";
import { Avatar, T } from "./ui";


/** Floating bar above the tabs while a task is in progress: who, what's next, pay, progress.
 *  Tuck it into a slim pill on the tab bar while you wait; it opens back up by itself when the task moves or a message comes in. */
export function LiveTaskBar({ bottom, barBottom }: { /** where the + button sits */ bottom: number; /** where the page bar sits: the pill tucks down to it */ barBottom: number }) {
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
  // the + button's twin on the other side: a 58 circle showing what the task pays, moving and shrinking exactly as
  // the + does when the page bar tucks. while the bar is open it has a tail: the other person's face (with a dot if
  // there's something new) and an arrow. tap any of it and you're in the task's chat (Dec 20)
  const ink = needs ? "#5a3a3d" : c.ink;
  const fresh = unread || needs;
  return (
    <Animated.View pointerEvents="box-none" style={{ position: "absolute", left: 18, bottom, transform: [{ translateX: navHide.interpolate({ inputRange: [0, 1], outputRange: [0, -6] }) }, { translateY: navHide.interpolate({ inputRange: [0, 1], outputRange: [0, bottom - barBottom + 2] }) }] }}>
      <Pressable accessibilityRole="link" accessibilityLabel={`Task in progress, ${pay}: ${v.status}. Open its chat`} onPress={() => router.push(`/task/${t.id}`)} style={{ flexDirection: "row", alignItems: "center" }}>
        {/* the tail, tucked behind the circle and folding away with the bar */}
        <Animated.View style={{ position: "absolute", left: 0, top: 0, height: 58, borderRadius: 29, backgroundColor: ink, flexDirection: "row", alignItems: "center", gap: 8, paddingLeft: 64, paddingRight: 14, overflow: "hidden", shadowColor: fx.shadow, shadowOpacity: 0.2, shadowRadius: 8, shadowOffset: { width: 0, height: 3 },
          opacity: navHide.interpolate({ inputRange: [0, 0.5], outputRange: [1, 0], extrapolate: "clamp" }), transform: [{ scaleX: navHide.interpolate({ inputRange: [0, 1], outputRange: [1, 0.5] }) }, { translateX: navHide.interpolate({ inputRange: [0, 1], outputRange: [0, -40] }) }] }}>
          <View>
            <Avatar name={other?.full_name ?? "?"} path={other?.avatar_path} id={other?.id} size={36} />
            {fresh ? <View style={{ position: "absolute", right: -2, top: -2, width: 13, height: 13, borderRadius: 7, backgroundColor: c.rose, borderWidth: 2, borderColor: ink }} /> : null}
          </View>
          <Icon name="chevron" size={12} color={c.bg} stroke={2.6} />
        </Animated.View>
        <Animated.View style={{ width: 58, height: 58, borderRadius: 29, backgroundColor: ink, alignItems: "center", justifyContent: "center", shadowColor: fx.shadow, shadowOpacity: 0.22, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, transform: [{ scale: navHide.interpolate({ inputRange: [0, 1], outputRange: [1, 0.793] }) }] }}>
          <T size={pay.length > 3 ? 14 : 17} weight="black" color="#b9e6c9" asis lines={1}>{pay}</T>
          {fresh ? <Animated.View style={{ position: "absolute", right: 2, top: 2, width: 13, height: 13, borderRadius: 7, backgroundColor: c.rose, borderWidth: 2, borderColor: ink, opacity: navHide }} /> : null}
        </Animated.View>
        {/* keeps the tail's area tappable while it shows */}
        <Animated.View style={{ width: navHide.interpolate({ inputRange: [0, 1], outputRange: [72, 0] }), height: 58 }} />
      </Pressable>
    </Animated.View>
  );
}
