import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Button, Empty, Loading, Row, Segmented, T, useToast } from "@/components/ui";
import { Stat } from "@/components/Viz";
import * as api from "@/lib/api";
import { ago } from "@/lib/format";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad, fx } from "@/lib/theme";

const LOOK: Record<api.ErrorGroup["status"], { label: string; bg: string; fg: string }> = {
  new: { label: "new", bg: "#F6D9D6", fg: fx.red }, open: { label: "still happening", bg: "#FBE7C6", fg: fx.butterInk },
  back: { label: "came back after a fix", bg: "#F6D9D6", fg: fx.red }, fixed: { label: "fixed", bg: "#DCEBDD", fg: "#3F6B48" },
};

/** Every error grouped: is it still happening, how many people it hits, since when, and was it fixed. */
export function ErrorsPanel() {
  const c = useColors();
  const toast = useToast();
  const [days, setDays] = useState<"1" | "7" | "30">("7");
  const [show, setShow] = useState<"live" | "fixed">("live");
  const [open, setOpen] = useState<string | null>(null);
  const q = useQuery({ queryKey: ["errors", days], queryFn: () => api.errorsOverview(Number(days)) });
  const all = q.data?.errors ?? [];
  const live = all.filter((e) => e.status !== "fixed"), fixed = all.filter((e) => e.status === "fixed");
  const list = show === "live" ? live : fixed;
  const hitPct = q.data && q.data.people_active ? Math.round((q.data.people_hit / q.data.people_active) * 100) : null;
  return (
    <View style={{ gap: 12 }}>
      <Segmented options={[["1", "today"], ["7", "7 days"], ["30", "30 days"]]} value={days} onChange={setDays} />
      {q.isLoading ? <Loading /> : (
        <>
          <Row gap={8}>
            <Stat n={live.length} label="still open" sub={`${live.filter((e) => e.status === "new").length} new · ${live.filter((e) => e.status === "back").length} came back`} />
            <Stat n={q.data?.people_hit ?? 0} label="people hit one" sub={hitPct != null ? `${hitPct}% of people active` : undefined} />
            <Stat n={live.filter((e) => e.fatal).length} label="crashes" sub="showed the crash screen" />
          </Row>
          <Segmented look="tabs" options={[["live", `still happening · ${live.length}`], ["fixed", `fixed · ${fixed.length}`]]} value={show} onChange={setShow} />
          {!list.length ? <Empty quiet title={show === "live" ? "nothing broken right now" : "nothing marked fixed yet"} sub={show === "live" ? "errors show up here the moment someone hits one" : "mark an error fixed once the fix is out; it moves back if it happens again"} /> : list.map((e) => {
            const look = LOOK[e.status];
            const max = Math.max(1, ...e.trend);
            return (
              <Pressable key={e.fp} onPress={() => setOpen(open === e.fp ? null : e.fp)} style={{ padding: 14, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: e.fatal && e.status !== "fixed" ? "#E7B3AD" : c.div, gap: 10 }}>
                <Row gap={6} style={{ flexWrap: "wrap" }}>
                  <View style={{ paddingHorizontal: 8, height: 22, borderRadius: rad.sm, backgroundColor: look.bg, justifyContent: "center" }}><T size={11.5} weight="black" color={look.fg}>{look.label}</T></View>
                  {e.fatal ? <View style={{ paddingHorizontal: 8, height: 22, borderRadius: rad.sm, backgroundColor: c.ink, justifyContent: "center" }}><T size={11.5} weight="black" color={c.bg}>crash</T></View> : null}
                  {e.today ? <T size={12} weight="bold" color={c.roseInk}>{e.today} today</T> : null}
                </Row>
                <T size={14.5} weight="bold" asis lines={open === e.fp ? undefined : 2}>{e.message}</T>
                {/* the last two weeks, one bar a day */}
                <View style={{ height: 30, flexDirection: "row", alignItems: "flex-end", gap: 2 }}>
                  {e.trend.map((v, i) => <View key={i} style={{ flex: 1, height: v ? Math.max(3, (v / max) * 30) : 2, borderRadius: 2, backgroundColor: v ? (i === e.trend.length - 1 ? c.roseInk : "#D7A9A4") : c.soft }} />)}
                </View>
                <Row gap={14} style={{ flexWrap: "wrap" }}>
                  <Row gap={4}><Icon name="people" size={13} color={c.muted2} /><T size={12.5} weight="bold">{e.people} {e.people === 1 ? "person" : "people"}</T></Row>
                  <T size={12.5} color={c.muted2}>{e.count} times</T>
                  <T size={12.5} color={c.muted2}>first {ago(e.first)} · last {ago(e.last)}</T>
                </Row>
                {open === e.fp ? (
                  <View style={{ gap: 6 }}>
                    <T size={12.5} color={c.muted2}>{[e.screen ? `on ${e.screen}` : null, e.platforms?.length ? e.platforms.join(", ") : null, e.version ? `version ${e.version}` : null].filter(Boolean).join(" · ")}</T>
                    {e.status === "back" ? <T size={12.5} weight="bold" color={fx.red}>happened {e.since_fix} times since it was marked fixed {e.resolved_at ? ago(e.resolved_at) : ""}</T> : null}
                    {e.note ? <T size={12.5} color={c.muted2}>note: {e.note}</T> : null}
                    {e.stack ? <View style={{ padding: 10, borderRadius: rad.sm, backgroundColor: c.soft }}><T size={11} color={c.muted2} asis lines={10}>{e.stack}</T></View> : null}
                    <Button small kind={e.status === "fixed" ? "outline" : "ink"} label={e.status === "fixed" ? "it's back · reopen" : "mark fixed"} onPress={async () => { try { await api.setErrorStatus(e.fp, e.status !== "fixed"); q.refetch(); toast(e.status === "fixed" ? "reopened" : "marked fixed · it'll come back here if it happens again"); } catch (err) { toast(friendlyError(err)); } }} />
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </>
      )}
    </View>
  );
}
