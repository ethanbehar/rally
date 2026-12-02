import { taskPay } from "@/lib/taskFlow";
import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { useActiveTasks, useMe } from "@/hooks/data";
import { firstName } from "@/lib/format";
import { doerView, dollars, posterView, segments } from "@/lib/taskFlow";
import { useColors } from "@/lib/theme";
import { Icon } from "./Icon";
import { StepBar } from "./StepBar";
import { Avatar, T } from "./ui";

/** Floating bar above the tabs while a task is in progress: who, what's next, pay, progress. */
export function LiveTaskBar() {
  const c = useColors();
  const me = useMe();
  const tasks = useActiveTasks();
  const t = (tasks.data ?? []).find((x) => x.status !== "open");
  if (!t || !me.data) return null;
  const doer = t.claimer_id === me.data.id;
  const other = doer ? t.poster : t.claimer;
  const pay = taskPay(t as any);
  const v = doer ? doerView(t.kind, t.status, t.step, firstName(other?.full_name), pay) : posterView(t.kind, t.status, t.step, firstName(other?.full_name), pay);
  const needs = !doer && t.status === "review";
  return (
    <Pressable accessibilityLabel="Open task chat" onPress={() => router.push(`/task/${t.id}`)}
      style={{ position: "absolute", left: 12, right: 12, bottom: 100, padding: 11, paddingRight: 14, borderRadius: 18, backgroundColor: needs ? "#5a3a3d" : c.ink, gap: 9, shadowColor: "#28140a", shadowOpacity: 0.28, shadowRadius: 14, shadowOffset: { width: 0, height: 10 } }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <Avatar name={other?.full_name ?? "?"} path={other?.avatar_path} size={36} />
        <View style={{ flex: 1 }}>
          <T size={12} color={c.bg} asis lines={1} style={{ opacity: 0.72 }}>{t.title}</T>
          <T size={14.5} weight="black" color={c.bg} asis lines={1}>{v.status}</T>
        </View>
        <T size={17} weight="display" color="#b9e6c9">{pay}</T>
        <Icon name="chevron" size={14} color={c.bg} />
      </View>
      <StepBar segs={segments(t.kind, t.status, t.step)} labels={false} height={4} onDark />
    </Pressable>
  );
}
