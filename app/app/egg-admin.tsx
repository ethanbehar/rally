import { pol } from "@/lib/frost";
// For Rally's team: make an egg hunt, add its eggs (each a QR sticker with a note of where it's hidden), print the
// stickers, turn it on, and see who's found how many. The first to find them all is flagged here and on home.
import { PersonRide } from "@/components/GooseRide";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Platform, Pressable, ScrollView, View } from "react-native";
import { GoldenEgg, ordinal } from "@/components/EggHunt";
import { Icon } from "@/components/Icon";
import { QR } from "@/components/QR";
import { Avatar, Button, Empty, Field, Loading, Row, Screen, Sheet, T, useToast } from "@/components/ui";
import { useIsAdmin } from "@/hooks/data";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";

const LENGTHS: [string, number | null][] = [["no end date", null], ["1 week", 7], ["2 weeks", 14], ["a month", 30]];
const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }).toLowerCase();

export default function EggAdmin() {
  const { print } = useLocalSearchParams<{ print?: string }>();
  const admin = useIsAdmin();
  if (admin.isLoading) return <Screen title="egg hunt"><Loading /></Screen>;
  if (!admin.data) return <Screen title="egg hunt"><Empty quiet title="admins only" /></Screen>;
  return print ? <Stickers id={print} /> : <Hunts />;
}

function Hunts() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["huntAdmin"], queryFn: api.huntAdminList });
  const [form, setForm] = useState<{ id?: string; title: string; prize: string; blurb: string; days: number | null } | null>(null);
  const [standings, setStandings] = useState<string | null>(null);
  const run = async (fn: () => Promise<unknown>, ok?: string) => { try { await fn(); if (ok) toast(ok); } catch (e) { toast(friendlyError(e)); } qc.invalidateQueries({ queryKey: ["huntAdmin"] }); qc.invalidateQueries({ queryKey: ["hunt"] }); };
  const save = async () => {
    if (!form) return;
    const f = form;
    await run(() => api.huntSave({ id: f.id, title: f.title.trim(), prize: f.prize.trim(), blurb: f.blurb.trim() || null, ends_at: f.days ? new Date(Date.now() + f.days * 864e5).toISOString() : null }), f.id ? "saved" : "made · add its eggs next");
    setForm(null);
  };
  return (
    <Screen title="egg hunt">
      <T size={13.5} color={c.muted2}>golden egg stickers hidden around campus. each scan fills in a piece of the big egg; the first person to find them all wins the prize. students never see the codes or your notes on where they are.</T>
      <Button icon="plus" label="new hunt" onPress={() => setForm({ title: "golden egg hunt", prize: "", blurb: "", days: 14 })} />
      {q.isLoading ? <Loading /> : !(q.data ?? []).length ? <Empty quiet title="no hunts yet" /> : (q.data ?? []).map((h) => <HuntBox key={h.id} h={h} run={run} onEdit={() => setForm({ id: h.id, title: h.title, prize: h.prize, blurb: h.blurb ?? "", days: h.ends_at ? Math.max(1, Math.round((new Date(h.ends_at).getTime() - Date.now()) / 864e5)) : null })} onStandings={() => setStandings(h.id)} />)}
      <Sheet open={!!form} onClose={() => setForm(null)} title={form?.id ? "edit the hunt" : "new hunt"}>
        {form ? (
          <>
            <Field value={form.title} onChangeText={(v) => setForm({ ...form, title: v })} maxLength={60} placeholder="what it's called" />
            <Field value={form.prize} onChangeText={(v) => setForm({ ...form, prize: v })} maxLength={120} placeholder="the prize · a $50 gift card to the bookstore" />
            <Field value={form.blurb} onChangeText={(v) => setForm({ ...form, blurb: v })} maxLength={240} placeholder="a line for students (optional) · hint: none are inside dorms" />
            <T size={13} weight="bold" color={c.muted2}>runs for</T>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {LENGTHS.map(([l, d]) => { const on = form.days === d; return <Pressable key={l} onPress={() => setForm({ ...form, days: d })} style={{ height: 34, paddingHorizontal: 12, borderRadius: rad.sm, justifyContent: "center", ...pol(c, on ? c.ink : c.soft)}}><T size={13} weight="bold" color={on ? c.bg : c.ink}>{l}</T></Pressable>; })}
            </View>
            <Button label="save" disabled={form.title.trim().length < 2 || form.prize.trim().length < 2} onPress={save} />
          </>
        ) : null}
      </Sheet>
      <StandingsSheet id={standings} onClose={() => setStandings(null)} />
    </Screen>
  );
}

function HuntBox({ h, run, onEdit, onStandings }: { h: api.HuntAdmin; run: (fn: () => Promise<unknown>, ok?: string) => Promise<void>; onEdit: () => void; onStandings: () => void }) {
  const c = useColors();
  const [label, setLabel] = useState("");
  const [sure, setSure] = useState(false);
  return (
    <View style={{ padding: 12, gap: 10, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: h.live ? c.ink : c.div }}>
      <Row gap={10}>
        <GoldenEgg size={38} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <T size={16} weight="black" asis lines={1}>{h.title}</T>
          <T size={12.5} color={h.live ? c.roseInk : c.muted2} asis lines={2}>{h.live ? "live" : "not live"} · {h.eggs.length} eggs · {h.hunters} hunting{h.ends_at ? ` · ends ${day(h.ends_at)}` : ""}</T>
        </View>
        <T size={12.5} weight="bold" color={c.muted2} onPress={onEdit}>edit</T>
      </Row>
      <T size={13} asis>prize: {h.prize}</T>
      {h.won_at ? <View style={{ padding: 10, borderRadius: rad.md, backgroundColor: c.butter }}><T size={13.5} weight="bold" color={c.butterInk} asis>{h.winner_name ?? "someone"} found them all first, {day(h.won_at)}. get in touch to hand over the prize.</T></View> : null}
      {h.eggs.map((e) => (
        <Row key={e.id} gap={10} style={{ paddingVertical: 4, borderTopWidth: 1, borderTopColor: c.div }}>
          <QR value={api.eggLink(e.code)} size={56} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <T size={14} weight="bold">egg {e.position}</T>
            <T size={12.5} color={c.muted2} asis lines={2}>{e.label ?? "no note on where it is"}</T>
            <T size={12} color={c.muted2}>{e.finds} found it</T>
          </View>
          <Pressable accessibilityLabel={`Take egg ${e.position} out`} hitSlop={8} onPress={() => run(() => api.huntEggRemove(e.id), "taken out")}><Icon name="close" size={13} color={c.muted} /></Pressable>
        </Row>
      ))}
      {!h.won_at ? (
        <Row gap={8}>
          <View style={{ flex: 1 }}><Field value={label} onChangeText={setLabel} maxLength={120} placeholder="where it hides (team only)" /></View>
          <Button small label="add egg" onPress={() => { const l = label; setLabel(""); void run(() => api.huntEggAdd(h.id, l), "egg added"); }} />
        </Row>
      ) : null}
      <Row gap={8}>
        <Button small kind="soft" label="print stickers" disabled={!h.eggs.length} style={{ flex: 1 }} onPress={() => router.push(`/egg-admin?print=${h.id}` as never)} />
        <Button small kind="soft" label="who's found what" style={{ flex: 1 }} onPress={onStandings} />
      </Row>
      <Button small kind={h.live ? "outline" : "ink"} label={h.live ? "end it (turn it off)" : "go live"} onPress={() => run(() => api.huntSetLive(h.id, !h.live), h.live ? "it's off" : "it's live · it shows on home")} />
      {!h.live ? <T size={12.5} weight="bold" color={c.danger} onPress={() => { if (!sure) { setSure(true); setTimeout(() => setSure(false), 3000); return; } void run(() => api.huntDelete(h.id), "deleted"); }}>{sure ? "tap again to delete it and everyone's finds" : "delete this hunt"}</T> : null}
    </View>
  );
}

function StandingsSheet({ id, onClose }: { id: string | null; onClose: () => void }) {
  const c = useColors();
  const q = useQuery({ queryKey: ["huntStandings", id], queryFn: () => api.huntStandings(id!), enabled: !!id });
  return (
    <Sheet open={!!id} onClose={onClose} title="who's found what" sub="the rally team's own scans never count">
      {q.isLoading ? <Loading /> : !(q.data ?? []).length ? <T size={14} color={c.muted2}>nobody's found one yet</T> : (q.data ?? []).map((s) => (
        <Row key={s.user_id} gap={10} style={{ minHeight: 44 }}>
          <PersonRide name={s.full_name} path={s.avatar_path} id={s.user_id} ride={(s as any).ride} size={32} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <T size={14.5} weight="bold" asis lines={1}>{s.full_name}</T>
            <T size={12} color={s.winner ? c.roseInk : c.muted2}>{s.winner ? "won it" : s.done && s.place ? `finished ${ordinal(s.place)}` : `latest ${day(s.last_at)}`}</T>
          </View>
          <T size={14} weight="black">{s.n}</T>
        </Row>
      ))}
    </Sheet>
  );
}

/** A sheet of stickers to print: each a golden egg with its code. White paper, nothing else on the page when printed. */
function Stickers({ id }: { id: string }) {
  const q = useQuery({ queryKey: ["huntAdmin"], queryFn: api.huntAdminList });
  const h = (q.data ?? []).find((x) => x.id === id);
  useEffect(() => {
    if (Platform.OS !== "web") return;
    const st = document.createElement("style");
    st.textContent = "@media print { [data-noprint] { display: none !important; } body, html { background: #fff !important; } @page { margin: 12mm; } }";
    document.head.appendChild(st); return () => { st.remove(); };
  }, []);
  if (!h) return <Screen title="stickers"><Loading /></Screen>;
  const ink = "#3b2f28";
  return (
    <ScrollView style={{ flex: 1, backgroundColor: "#ffffff" }} contentContainerStyle={{ padding: 16, gap: 14 }}>
      <View {...({ dataSet: { noprint: "1" } } as object)} style={{ gap: 10 }}>
        <Row gap={10}>
          <Pressable accessibilityLabel="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/egg-admin" as never))}><Icon name="back" size={20} color={ink} /></Pressable>
          <T size={18} weight="display" color={ink} style={{ flex: 1 }} asis>{h.title} · {h.eggs.length} stickers</T>
        </Row>
        <T size={13} color="#6e5a50">print on sticker paper or card. each code only counts once per person, so it's fine if the same one is scanned all day.</T>
        {Platform.OS === "web" ? <Button label="print" onPress={() => window.print()} /> : <T size={13} color="#6e5a50">open this page on a computer to print it</T>}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 14, justifyContent: "center" }}>
        {h.eggs.map((e) => (
          <View key={e.id} style={{ width: 170, alignItems: "center", gap: 6, padding: 12, borderRadius: 18, borderWidth: 2, borderStyle: "dashed", borderColor: "#d9c9a8", backgroundColor: "#fffaf0", breakInside: "avoid" } as any}>
            <GoldenEgg size={54} />
            <QR value={api.eggLink(e.code)} size={140} ink={ink} paper="#fffaf0" />
            <T size={14} weight="black" color={ink}>scan me · rally</T>
            <T size={10.5} color="#8a7a6e">golden egg hunt · {e.position}</T>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}
