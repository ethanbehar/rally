// The dashboard's log: who did what in the club, newest first. The server writes it as things happen, so it can't be edited or skipped.
import { useInfiniteQuery } from "@tanstack/react-query";
import { useState } from "react";
import { View } from "react-native";
import { Chips } from "@/components/Chips";
import { CountBar, SideCard, Two } from "@/components/DashRow";
import { useWide } from "@/lib/wide";
import { Avatar, Button, Empty, Loading, T } from "@/components/ui";
import * as ws from "@/lib/api/workspace";
import { rad, useColors } from "@/lib/theme";

const KINDS = [["", "everything"], ["people", "people"], ["money", "money"], ["tasks", "tasks"], ["events", "events"], ["posts", "posts"], ["notes", "notes"], ["page", "the page"]] as const;
const dayOf = (at: string) => { const d = new Date(at), n = Math.round((new Date(new Date().toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 864e5); return n === 0 ? "today" : n === 1 ? "yesterday" : d.toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric" }).toLowerCase().replace(",", ""); };
export function ClubLog({ o }: { o: string }) {
  const c = useColors(), [kind, setKind] = useState<(typeof KINDS)[number][0]>("");
  const q = useInfiniteQuery({ queryKey: ["wsLog", o, kind], queryFn: ({ pageParam }) => ws.wsLog(o, kind || null, pageParam), initialPageParam: null as number | null, getNextPageParam: (l) => (l.length === 50 ? l[49].id : undefined) });
  const list = q.data?.pages.flat() ?? [], days: [string, ws.WsLog[]][] = [];
  for (const x of list) { const d = dayOf(x.at); if (days[days.length - 1]?.[0] === d) days[days.length - 1][1].push(x); else days.push([d, [x]]); }
  const wide = useWide(), who = Object.entries(list.reduce<Record<string, number>>((a, x) => ({ ...a, [x.name ?? "rally"]: (a[x.name ?? "rally"] ?? 0) + 1 }), {})).sort((a, b) => b[1] - a[1]).slice(0, 8), what = KINDS.filter((k) => k[0]).map((k) => [k[0], k[1], list.filter((x) => x.area === k[0]).length] as const).filter((x) => x[2]).sort((a, b) => b[2] - a[2]);
  return (
    <>
      <Chips options={KINDS} value={kind} onChange={setKind} />
      {q.isLoading ? <Loading /> : !list.length ? <Empty quiet title="nothing yet" /> : <Two main={days.map(([d, g]) => (
        <View key={d} style={{ gap: 8 }}>
          <T size={13} weight="black" color={c.muted2}>{d}</T>
          <View style={{ borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, overflow: "hidden" }}>{g.map((x, i) => (
            <View key={x.id} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44, paddingVertical: 8, paddingHorizontal: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.div }}>
              <Avatar name={x.name ?? "rally"} path={x.avatar} id={x.who ?? undefined} size={24} />
              <T size={14.5} asis lines={2} style={{ flex: 1 }}><T size={14.5} weight="bold" asis>{x.name ?? "someone"}</T> {x.did.replace(/:$/, "")}{x.what ? " " : ""}{x.what ? <T size={14.5} weight="bold" asis>{x.what}</T> : null}</T>
              <T size={13} color={c.muted2}>{new Date(x.at).toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" }).toLowerCase().replace(" ", "")}</T>
            </View>))}</View>
        </View>))} side={wide ? <><SideCard title="who did it"><View>{who.map(([n, k]) => <CountBar key={n} label={n} n={k} of={who[0][1]} />)}</View></SideCard>{kind ? null : <SideCard title="what it was"><View>{what.map(([k, l, n]) => <CountBar key={k} label={l} n={n} of={list.length} onPress={() => setKind(k)} />)}</View></SideCard>}</> : null} />}
      {q.hasNextPage ? <View style={{ flexDirection: "row" }}><Button small kind="soft" label="show more" loading={q.isFetchingNextPage} onPress={() => void q.fetchNextPage()} /></View> : null}
    </>);
}
