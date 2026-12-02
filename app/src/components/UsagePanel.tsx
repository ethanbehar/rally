import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { View } from "react-native";
import { Card, Empty, Loading, Row, Segmented, T } from "@/components/ui";
import * as api from "@/lib/api";
import { useColors } from "@/lib/theme";

/** What people are doing in rally: actives, screens, actions, searches and errors. Admins only. */
export function UsagePanel() {
  const c = useColors();
  const [days, setDays] = useState<"1" | "7" | "30">("7");
  const q = useQuery({ queryKey: ["usage", days], queryFn: () => api.analyticsSummary(Number(days)) });
  const d = q.data;
  const list = (title: string, rows: { left: string; right: string }[], empty: string) => (
    <Card>
      <T size={13} weight="black" color={c.muted2}>{title}</T>
      {rows.length ? rows.map((r, i) => (
        <Row key={i} style={{ paddingVertical: 3 }}><T size={14} asis lines={1} style={{ flex: 1 }}>{r.left}</T><T size={13} weight="bold" color={c.muted2}>{r.right}</T></Row>
      )) : <T size={13.5} color={c.muted2}>{empty}</T>}
    </Card>
  );
  return (
    <View style={{ gap: 12 }}>
      <Segmented options={[["1", "today"], ["7", "7 days"], ["30", "30 days"]]} value={days} onChange={setDays} />
      {q.isLoading ? <Loading /> : !d ? <Empty title="no numbers yet" sub="they show up as people use rally" /> : (
        <>
          <Row gap={8}>
            {[["people", d.people], ["today", d.today], ["visits", d.sessions]].map(([k, v]) => (
              <View key={k as string} style={{ flex: 1, padding: 12, borderRadius: 16, backgroundColor: c.card, borderWidth: 1, borderColor: c.line }}>
                <T size={24} weight="display">{String(v)}</T><T size={12.5} color={c.muted2}>{k as string}</T>
              </View>
            ))}
          </Row>
          {list("people each day", d.daily.map((x) => ({ left: new Date(x.day + "T12:00:00").toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric" }).toLowerCase(), right: String(x.people) })), "nothing yet")}
          {list("most used screens", d.screens.map((x) => ({ left: x.name, right: `${x.views} · ${x.people} people` })), "nothing yet")}
          {list("what people do", d.actions.map((x) => ({ left: x.name.replace(/_/g, " "), right: `${x.count} · ${x.people} people` })), "nothing yet")}
          {list("what people search for", d.searches.map((x) => ({ left: x.q, right: `${x.count} · ${x.people} people` })), "no searches yet")}
          {list("errors", d.errors.map((x) => ({ left: x.message, right: `${x.count} · ${x.people} people` })), "no errors")}
        </>
      )}
    </View>
  );
}
