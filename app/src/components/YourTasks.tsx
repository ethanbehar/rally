// "your tasks": everything assigned to you across the clubs you help run, grouped overdue / this week / later.
// Sits at the top of "orgs you run". `useTasksNeedYou` drives the red dot (a task of yours is due by tomorrow).
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { T } from "@/components/ui";
import * as ws from "@/lib/api/workspace";
import { rad, useColors } from "@/lib/theme";

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export function useOfficerTasks(on = true) { return useQuery({ queryKey: ["wsMine"], queryFn: ws.wsMine, staleTime: 60_000, enabled: on }); }
export function useTasksNeedYou(on = true) {
  const q = useOfficerTasks(on); const t = new Date(); t.setDate(t.getDate() + 1); const tm = iso(t);
  return (q.data?.tasks ?? []).some((x) => x.due_on && x.due_on <= tm) || (q.data?.clubs ?? []).some((x) => x.needs);
}
export function YourTasks({ onGo }: { onGo?: () => void }) {
  const c = useColors();
  const qc = useQueryClient();
  const q = useOfficerTasks();
  const tasks = q.data?.tasks ?? [];
  if (!tasks.length) return null;
  const today = iso(new Date()); const w = new Date(); w.setDate(w.getDate() + 7); const wk = iso(w);
  const groups: [string, ws.WsTask[]][] = [["overdue", tasks.filter((t) => t.due_on && t.due_on < today)], ["this week", tasks.filter((t) => t.due_on && t.due_on >= today && t.due_on <= wk)], ["later", tasks.filter((t) => !t.due_on || t.due_on > wk)]];
  return (
    <View style={{ gap: 8, padding: 12, borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card }}>
      <Pressable onPress={() => { onGo?.(); router.push("/org/workspace/all" as never); }} style={{ flexDirection: "row", alignItems: "center" }}>
        <T size={15} weight="black" style={{ flex: 1 }}>your tasks</T><Icon name="chevron" size={13} color={c.muted} />
      </Pressable>
      {groups.filter(([, g]) => g.length).map(([label, g]) => (
        <View key={label} style={{ gap: 4 }}>
          <T size={12} weight="black" color={label === "overdue" ? c.roseInk : c.muted2}>{label} · {g.length}</T>
          {g.slice(0, 4).map((t) => (
            <View key={t.id} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 34 }}>
              <Pressable accessibilityRole="checkbox" accessibilityLabel={`Done: ${t.title}`} hitSlop={10} onPress={async () => { try { await ws.wsTaskDone(t.id, true); qc.invalidateQueries({ queryKey: ["wsMine"] }); } catch { /* stays as it was */ } }}
                style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: c.grey2 }} />
              <Pressable style={{ flex: 1, minWidth: 0 }} onPress={() => { onGo?.(); router.push(`/org/workspace/${t.org_id}?tab=tasks` as never); }}>
                <T size={14.5} weight="bold" asis lines={1}>{t.title}</T>
                <T size={12} color={c.muted2} asis lines={1}>{t.club}{t.event ? ` · ${t.event}` : ""}</T>
              </Pressable>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}
