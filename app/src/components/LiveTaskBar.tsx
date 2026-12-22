import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import * as api from "@/lib/api";
import { router } from "expo-router";
import { Icon } from "./Icon";
import { Animated, Pressable, View } from "react-native";
import { navHide } from "@/lib/nav";
import { useActiveTasks, useMe, useThreads } from "@/hooks/data";
import { firstName } from "@/lib/format";
import { doerView, posterView, taskPay } from "@/lib/taskFlow";
import { useColors, fx } from "@/lib/theme";
import { Avatar, T } from "./ui";


/** Floating bar above the tabs while a task is in progress: who, what's next, pay, progress.
 *  Tuck it into a slim pill on the tab bar while you wait; it opens back up by itself when the task moves or a message comes in. */
export function LiveTaskBar({ bottom, barBottom, show = true }: { /** on the tabs that show it: it pops in and out the way the + and search buttons do, never just appearing */ show?: boolean; /** where the + button sits */ bottom: number; /** where the page bar sits: the pill tucks down to it */ barBottom: number }) {
  const c = useColors();
  const me = useMe();
  const tasks = useActiveTasks();
  const threads = useThreads();
  // which task the circle is for (Dec 22):
  //  - one in progress, or one waiting on YOU (the poster, to confirm)
  //  - not one you already sent in and are only waiting on: there is nothing for you to do, so the circle goes away
  //    and comes back when the other person writes or confirms
  //  - a task confirmed in the last 12 hours that you haven't opened since, so you can say thanks or how it went
  const done = useQuery({ queryKey: ["justDoneTasks"], queryFn: api.myJustDoneTasks, refetchInterval: 60_000, enabled: !!me.data });
  const [seenDone, setSeenDone] = useState<string[]>(() => { try { return JSON.parse(globalThis.localStorage?.getItem("rally.doneSeen") ?? "[]") as string[]; } catch { return []; } });
  const hasNews = (x: { thread_id?: string | null }) => !!x.thread_id && (threads.data ?? []).some((y) => y.id === x.thread_id && y.unread);
  const live = (tasks.data ?? []).find((x) => x.status !== "open" && !(x.status === "review" && x.claimer_id === me.data?.id && !hasNews(x)));
  const finished = live ? undefined : (done.data ?? []).find((x) => !seenDone.includes(x.id));
  const now = live ?? finished;
  // the same pop the + and search buttons make: a spring in with a little bounce, none on the way out. the last task
  // is kept while it shrinks away, so finishing a task or leaving the tab is a pop-out and not a blink
  const kept = useRef(now);
  if (now) kept.current = now;
  const on = show && !!now;
  const shown = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => { Animated.spring(shown, { toValue: on ? 1 : 0, useNativeDriver: false, speed: 16, bounciness: on ? 7 : 0 }).start(); }, [on, shown]);
  const t = kept.current;
  const unread = !!t?.thread_id && (threads.data ?? []).some((x) => x.id === t.thread_id && x.unread);
  if (!t || !me.data) return null;
  const doer = t.claimer_id === me.data.id;
  const other = doer ? t.poster : t.claimer;
  const pay = taskPay(t);
  const v = doer ? doerView(t.kind, t.status, t.step, firstName(other?.full_name), pay) : posterView(t.kind, t.status, t.step, firstName(other?.full_name), pay);
  const needs = (!doer && t.status === "review") || t.status === "completed";
  // it rides just above the page bar, moving down with it when the bar tucks small and back up when it opens.
  // one small pill, always: who, where it stands, what it pays. tap it and you're in the task's chat (Dec 20: the
  // big card with its own shrink button is gone)
  // the + button's twin on the other side: the other person's face filling a 58 circle, moving and shrinking exactly
  // as the + does when the page bar tucks. no words; a dot when there's a new message or something waiting on you.
  // tap it and you're in the task's chat (Dec 20)
  const ink = needs ? "#5a3a3d" : c.ink;
  const fresh = unread || needs;
  return (
    <Animated.View pointerEvents={on ? "box-none" : "none"} style={{ position: "absolute", left: 18, bottom, opacity: shown, transform: [{ translateX: navHide.interpolate({ inputRange: [0, 1], outputRange: [0, -6] }) }, { translateY: navHide.interpolate({ inputRange: [0, 1], outputRange: [0, bottom - barBottom + 2] }) }, { scale: Animated.multiply(navHide.interpolate({ inputRange: [0, 1], outputRange: [1, 0.793] }), shown.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] })) }] }}>
      <Pressable accessibilityRole="link" accessibilityLabel={`Task in progress with ${firstName(other?.full_name)}: ${v.status}${fresh ? ", something new" : ""}. Open its chat`} onPress={() => { if (t.status === "completed") { const n = [...seenDone, t.id].slice(-30); setSeenDone(n); try { globalThis.localStorage?.setItem("rally.doneSeen", JSON.stringify(n)); } catch { /* private mode */ } } router.push(`/task/${t.id}`); }}
        style={({ pressed }) => ({ width: 58, height: 58, borderRadius: 29, borderWidth: 2.5, borderColor: ink, backgroundColor: ink, shadowColor: fx.shadow, shadowOpacity: 0.22, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, opacity: pressed ? 0.9 : 1 })}>
        <Avatar name={other?.full_name ?? "?"} path={other?.avatar_path} id={other?.id} size={53} />
        {/* while the bar is open: a small arrow on the edge, so it reads as "go to it" */}
        <Animated.View pointerEvents="none" style={{ position: "absolute", right: -7, bottom: 2, width: 22, height: 22, borderRadius: 11, backgroundColor: ink, borderWidth: 2, borderColor: c.bg, alignItems: "center", justifyContent: "center", opacity: navHide.interpolate({ inputRange: [0, 0.5], outputRange: [1, 0], extrapolate: "clamp" }) }}>
          <Icon name="chevron" size={9} color={c.bg} stroke={3} />
        </Animated.View>
        {fresh ? <View style={{ position: "absolute", right: -1, top: -1, width: 16, height: 16, borderRadius: 8, backgroundColor: c.rose, borderWidth: 2.5, borderColor: c.bg }} /> : null}
      </Pressable>
    </Animated.View>
  );
}
