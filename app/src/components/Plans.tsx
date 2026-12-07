// Plans with friends: "heading to commons at 6, want to come?" You pick who to ask (each gets a notification that
// opens the plan), a few seats, and whoever's in shares a chat. A group chat can make what it agreed on a plan.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Avatar, Button, Faces, Field, Row, Sheet, T, useToast } from "@/components/ui";
import { useCloseness, useFriends } from "@/hooks/data";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";

export const planWhen = (iso: string) => {
  const d = new Date(iso), now = new Date(), mins = Math.round((d.getTime() - now.getTime()) / 60000);
  const time = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).toLowerCase().replace(":00", "");
  if (mins < -5) return "now";
  if (mins < 50) return mins <= 5 ? "now" : `in ${Math.round(mins / 5) * 5} min`;
  const sameDay = d.toDateString() === now.toDateString(), tmrw = d.toDateString() === new Date(now.getTime() + 86_400_000).toDateString();
  return sameDay ? (d.getHours() >= 17 ? `tonight ${time}` : `today ${time}`) : tmrw ? `tomorrow ${time}` : `${d.toLocaleDateString("en-US", { weekday: "short" }).toLowerCase()} ${time}`;
};
export const usePlans = () => useQuery({ queryKey: ["plans"], queryFn: api.plansMine, staleTime: 60_000, refetchInterval: 120_000 });

/** Quick times to pick from: soon, then the evening's hours, then tomorrow. */
function times(): { label: string; at: Date }[] {
  const now = new Date(), out: { label: string; at: Date }[] = [];
  out.push({ label: "in 15 min", at: new Date(now.getTime() + 15 * 60000) }, { label: "in 30 min", at: new Date(now.getTime() + 30 * 60000) }, { label: "in an hour", at: new Date(now.getTime() + 60 * 60000) });
  for (const h of [12, 17, 18, 19, 20, 21, 22]) { const d = new Date(now); d.setHours(h, 0, 0, 0); if (d.getTime() > now.getTime() + 70 * 60000) out.push({ label: planWhen(d.toISOString()), at: d }); }
  for (const h of [12, 18, 20]) { const d = new Date(now.getTime() + 86_400_000); d.setHours(h, 0, 0, 0); out.push({ label: planWhen(d.toISOString()), at: d }); }
  return out;
}

/** Making one. From a group chat, the chat's people are the ones asked and there's nobody to pick. */
export function PlanSheet({ open, onClose, fromChat, start }: { open: boolean; onClose: () => void; fromChat?: { id: string; name: string; count: number } | null; start?: { what?: string; place?: string } }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const friends = useFriends();
  const close = useCloseness();
  const [what, setWhat] = useState("");
  const [place, setPlace] = useState("");
  const opts = useMemo(times, [open]);   // eslint-disable-line react-hooks/exhaustive-deps
  const [ti, setTi] = useState(1);
  const [seats, setSeats] = useState(5);
  const [ask, setAsk] = useState<Record<string, boolean>>({});
  const [everyone, setEveryone] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setWhat(start?.what ?? ""); setPlace(start?.place ?? ""); setTi(1); setSeats(fromChat ? Math.max(2, Math.min(12, fromChat.count)) : 5); setAsk({}); setEveryone(false); } }, [open]);   // eslint-disable-line react-hooks/exhaustive-deps
  // the friends you're closest to come first: they're the ones most likely to say yes
  const list = useMemo(() => ((friends.data ?? []) as any[]).slice().sort((a, b) => (close.get(b.id) ?? 0) - (close.get(a.id) ?? 0)), [friends.data, close]);
  const picked = Object.keys(ask).filter((k) => ask[k]);
  const send = async () => {
    if (what.trim().length < 2) { toast("say what the plan is"); return; }
    if (!fromChat && !everyone && !picked.length) { toast("pick who to ask"); return; }
    setBusy(true);
    try {
      const id = await api.planMake({ what: what.trim(), place: place.trim() || null, at: opts[ti].at.toISOString(), seats, ask: picked, everyone, fromChat: fromChat?.id ?? null });
      qc.invalidateQueries({ queryKey: ["plans"] });
      toast(fromChat ? "it's a plan · everyone in the chat can say they're in" : `asked ${everyone && !picked.length ? "your friends" : picked.length === 1 ? "them" : picked.length + " people"}`);
      onClose(); router.push(`/plan/${id}` as never);
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  return (
    <Sheet open={open} onClose={onClose} title={fromChat ? "make it a plan" : "ask friends along"} sub={fromChat ? `everyone in ${fromChat.name} can say they're in` : "they each get a notification, not a post"}>
      <Field value={what} onChangeText={setWhat} placeholder="dinner at commons" maxLength={80} />
      <Field value={place} onChangeText={setPlace} placeholder="where (optional)" maxLength={80} />
      <T size={13} weight="bold" color={c.muted2}>when</T>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -14 }} contentContainerStyle={{ gap: 6, paddingHorizontal: 14 }}>
        {opts.map((o, i) => <Pressable key={o.label + i} accessibilityState={{ selected: ti === i }} onPress={() => setTi(i)} style={{ height: 34, paddingHorizontal: 12, borderRadius: rad.sm, justifyContent: "center", backgroundColor: ti === i ? c.ink : c.soft }}><T size={13} weight="bold" color={ti === i ? c.bg : c.ink}>{o.label}</T></Pressable>)}
      </ScrollView>
      <Row gap={10}>
        <View style={{ flex: 1 }}><T size={13} weight="bold" color={c.muted2}>how many, counting you</T></View>
        <Pressable accessibilityLabel="Fewer" hitSlop={6} onPress={() => setSeats(Math.max(2, seats - 1))} style={{ width: 34, height: 34, borderRadius: rad.sm, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}><T size={18} weight="bold">−</T></Pressable>
        <T size={16} weight="black" style={{ width: 22, textAlign: "center" }}>{seats}</T>
        <Pressable accessibilityLabel="More" hitSlop={6} onPress={() => setSeats(Math.min(12, seats + 1))} style={{ width: 34, height: 34, borderRadius: rad.sm, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}><T size={18} weight="bold">+</T></Pressable>
      </Row>
      {fromChat ? null : (
        <>
          <Row gap={8}>
            <T size={13} weight="bold" color={c.muted2} style={{ flex: 1 }}>who to ask{picked.length ? ` · ${picked.length}` : ""}</T>
            <Pressable accessibilityRole="switch" accessibilityState={{ checked: everyone }} onPress={() => setEveryone(!everyone)} style={{ height: 28, paddingHorizontal: 10, borderRadius: rad.sm, justifyContent: "center", backgroundColor: everyone ? c.ink : c.soft }}><T size={12} weight="bold" color={everyone ? c.bg : c.ink}>{everyone ? "any friend can join" : "also let any friend join"}</T></Pressable>
          </Row>
          {list.length ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {list.slice(0, 24).map((f) => {
                const on = !!ask[f.id];
                return (
                  <Pressable key={f.id} accessibilityLabel={`Ask ${f.full_name}`} accessibilityState={{ selected: on }} onPress={() => setAsk({ ...ask, [f.id]: !on })} style={{ width: 64, alignItems: "center", gap: 4 }}>
                    <View style={{ borderRadius: 30, borderWidth: 2.5, borderColor: on ? c.ink : "transparent", padding: 2 }}><Avatar name={f.full_name} path={f.avatar_path} id={f.id} size={46} /></View>
                    <T size={11.5} weight={on ? "black" : "semi"} asis lines={1}>{String(f.full_name).split(" ")[0]}</T>
                  </Pressable>
                );
              })}
            </View>
          ) : <T size={13.5} color={c.muted2}>add some friends first, then you can ask them along.</T>}
        </>
      )}
      <Button label={fromChat ? "make it a plan" : "ask them"} loading={busy} onPress={send} />
    </Sheet>
  );
}

/** On home: plans you're in or were asked to, one tap to answer, and the way to make one. */
export function PlansRow() {
  const c = useColors();
  const toast = useToast();
  const plans = usePlans();
  const [making, setMaking] = useState(false);
  const rows = plans.data ?? [];
  const answer = async (p: api.Plan, yes: boolean) => { try { await api.planAnswer(p.id, yes); plans.refetch(); toast(yes ? "you're in · there's a chat for it" : "no worries"); } catch (e) { toast(friendlyError(e)); plans.refetch(); } };
  return (
    <View style={{ marginBottom: 10 }}>
      {rows.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingHorizontal: 14 }}>
          {rows.map((p) => {
            const inn = p.people.filter((x) => x.status === "in");
            return (
              <Pressable key={p.id} accessibilityLabel={`${p.host.full_name}: ${p.what}`} onPress={() => router.push(`/plan/${p.id}` as never)} style={({ pressed }) => ({ width: 250, padding: 12, gap: 8, borderRadius: rad.lg, backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: p.me === "asked" ? c.ink : c.edge })}>
                <Row gap={8}>
                  <Avatar name={p.host.full_name} path={p.host.avatar_path} id={p.host.id} size={30} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <T size={14.5} weight="black" asis lines={1}>{p.what}</T>
                    <T size={12} color={c.muted2} asis lines={1}>{p.mine ? "your plan" : p.host.full_name.split(" ")[0]} · {planWhen(p.at)}{p.place ? ` · ${p.place}` : ""}</T>
                  </View>
                </Row>
                <Row gap={8}>
                  <Faces names={inn.map((x) => x.full_name)} paths={inn.map((x) => x.avatar_path)} size={22} />
                  <T size={12.5} weight="bold" color={c.muted2} style={{ flex: 1 }}>{inn.length} of {p.seats} in</T>
                  {p.me === "asked" || (!p.me && !p.mine) ? (
                    <>
                      <Pressable accessibilityLabel="Can't make it" hitSlop={6} onPress={() => answer(p, false)} style={{ height: 30, paddingHorizontal: 10, borderRadius: rad.sm, justifyContent: "center", backgroundColor: c.soft }}><T size={12.5} weight="bold">can't</T></Pressable>
                      <Pressable accessibilityLabel="I'm in" hitSlop={6} onPress={() => answer(p, true)} style={{ height: 30, paddingHorizontal: 12, borderRadius: rad.sm, justifyContent: "center", backgroundColor: c.ink }}><T size={12.5} weight="bold" color={c.bg}>i'm in</T></Pressable>
                    </>
                  ) : <T size={12.5} weight="bold" color={c.muted2}>{p.mine ? "" : "you're in"}</T>}
                </Row>
              </Pressable>
            );
          })}
          <Pressable accessibilityLabel="Make a plan" onPress={() => setMaking(true)} style={({ pressed }) => ({ width: 96, borderRadius: rad.lg, alignItems: "center", justifyContent: "center", gap: 4, backgroundColor: pressed ? c.press : c.soft })}><Icon name="plus" size={18} color={c.ink} /><T size={12} weight="bold">new plan</T></Pressable>
        </ScrollView>
      ) : (
        <Pressable accessibilityRole="button" onPress={() => setMaking(true)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, marginHorizontal: 14, height: 46, paddingHorizontal: 12, borderRadius: rad.lg, backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: c.edge })}>
          <Icon name="walk" size={17} color={c.ink} />
          <T size={14} weight="bold" style={{ flex: 1 }}>heading somewhere? ask friends along</T>
          <Icon name="chevron" size={12} color={c.muted2} />
        </Pressable>
      )}
      <PlanSheet open={making} onClose={() => setMaking(false)} />
    </View>
  );
}
