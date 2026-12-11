import { pol } from "@/lib/frost";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Avatar, Button, Card, Empty, Field, Loading, Row, Screen, Sheet, T, useToast } from "@/components/ui";
import { useMe, useOrg } from "@/hooks/data";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";

/** Officer elections: run for a position, vote once in secret, see the count when it closes. */
export default function Elections() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const { id } = useLocalSearchParams<{ id: string }>();
  const org = useOrg(id);
  const me = useMe();
  const q = useQuery({ queryKey: ["org", id, "elections"], queryFn: () => api.elections(id), refetchInterval: 15000 });
  const [startOpen, setStartOpen] = useState(false);
  const [pos, setPos] = useState("");
  const [runIn, setRunIn] = useState<api.Election | null>(null);
  const [why, setWhy] = useState("");
  if (!org.data || !me.data) return <Screen title="elections"><Loading /></Screen>;
  const myId = me.data.id;
  const mine = (org.data.members as any[]).find((m) => m.user?.id === myId);
  const officer = !!mine && mine.role !== "member";
  const run = async (fn: () => Promise<unknown>, ok?: string) => { try { await fn(); await qc.invalidateQueries({ queryKey: ["org", id, "elections"] }); if (ok) toast(ok); return true; } catch (e) { toast(friendlyError(e)); return false; } };

  return (
    <Screen title="elections">
      {officer ? <Button kind="soft" icon="plus" label="open an election" onPress={() => { setPos(""); setStartOpen(true); }} /> : null}
      {q.isLoading ? <Loading /> : !(q.data ?? []).length ? <Empty title="no elections yet" sub={officer ? "open one for each position" : "officers open elections here"} /> : (q.data ?? []).map((e) => {
        const running = e.candidates.some((x) => x.user_id === myId);
        const total = e.results ? Object.values(e.results).reduce((a, b) => a + b, 0) : 0;
        const top = e.results ? Math.max(0, ...Object.values(e.results)) : 0;
        return (
          <Card key={e.id}>
            <Row><T size={19} weight="display" asis style={{ flex: 1 }}>{e.position}</T><T size={12.5} weight="black" color={e.open ? c.roseInk : c.muted2}>{e.open ? "open" : "closed"}</T></Row>
            <T size={12.5} color={c.muted2}>{e.open ? `${e.turnout} ${e.turnout === 1 ? "member has" : "members have"} voted · votes are secret · counts show when it closes` : `${total} ${total === 1 ? "vote" : "votes"}`}</T>
            {!e.candidates.length ? <T size={14} color={c.muted2}>nobody's running yet</T> : e.candidates.map((x) => {
              const picked = e.mine === x.user_id;
              const n = e.results?.[x.user_id] ?? 0;
              const won = !e.open && top > 0 && n === top;
              return (
                <Pressable key={x.user_id} disabled={!e.open} accessibilityRole="button" accessibilityLabel={`Vote for ${x.user.full_name}`} onPress={() => run(() => api.castBallot(e.id, x.user_id))} style={{ borderRadius: rad.md, borderWidth: 1.5, borderColor: picked || won ? c.ink : c.line, overflow: "hidden" }}>
                  {e.results ? <View style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${total ? (n / total) * 100 : 0}%`, ...pol(c, won ? c.blue : c.soft)}} /> : null}
                  <Row style={{ padding: 10 }}>
                    <Pressable onPress={() => router.push(`/u/${x.user_id}`)}><Avatar name={x.user.full_name} path={x.user.avatar_path} id={x.user.id} size={38} /></Pressable>
                    <View style={{ flex: 1 }}>
                      <T size={15} weight="black" asis>{x.user.full_name}{won ? "  · elected" : ""}</T>
                      {x.statement ? <T size={13} color={c.muted2} asis>{x.statement}</T> : null}
                    </View>
                    {e.results ? <T size={16} weight="display">{n}</T> : picked ? <Icon name="check" size={18} color={c.ink} /> : null}
                  </Row>
                </Pressable>
              );
            })}
            {e.open ? (
              <Row>
                {running ? <Button small kind="outline" label="withdraw" style={{ flex: 1 }} onPress={() => run(() => api.withdrawFrom(e.id), "you're out of the running")} />
                  : <Button small kind="soft" label="run for this" style={{ flex: 1 }} onPress={() => { setWhy(""); setRunIn(e); }} />}
                {officer ? <Button small label="close & count" style={{ flex: 1 }} onPress={() => run(() => api.closeElection(e.id), "closed · results are in")} /> : null}
              </Row>
            ) : null}
            {e.open && e.mine ? <T size={12} color={c.muted2}>your vote is in · tap someone else to change it</T> : null}
          </Card>
        );
      })}
      <Sheet open={startOpen} onClose={() => setStartOpen(false)} title="open an election" sub="every member is notified · anyone in the org can run">
        <Field value={pos} onChangeText={setPos} placeholder="position · e.g. treasurer" maxLength={40} />
        <Button label="open it" disabled={pos.trim().length < 2} onPress={() => run(() => api.startElection(id, pos.trim()), "election open").then((ok) => ok && setStartOpen(false))} />
      </Sheet>
      <Sheet open={!!runIn} onClose={() => setRunIn(null)} title={`run for ${runIn?.position ?? ""}`}>
        <Field value={why} onChangeText={setWhy} placeholder="why you · optional" multiline maxLength={280} />
        <Button label="i'm running" onPress={() => run(() => api.runFor(runIn!.id, why.trim() || undefined), "you're on the ballot").then((ok) => ok && setRunIn(null))} />
      </Sheet>
    </Screen>
  );
}
