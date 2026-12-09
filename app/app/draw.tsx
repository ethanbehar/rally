// A drawing week: the prompt, everyone's drawings in their scene, drawing your own while it's open, and voting.
import { ReportSheet } from "@/components/ReportSheet";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, View, useWindowDimensions } from "react-native";
import { DrawView } from "@/components/Draw";
import { DrawField } from "@/components/DrawField";
import { Icon } from "@/components/Icon";
import { MarkMaker } from "@/components/MarkMaker";
import { Avatar, Button, Empty, Loading, Row, Screen, Sheet, T, useToast, ModOnly } from "@/components/ui";
import { useHomeLook } from "@/components/HomeExtras";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";

const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" }).toLowerCase();

export default function DrawWeek() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const { width } = useWindowDimensions();
  const { week: weekIn } = useLocalSearchParams<{ week?: string }>();
  const look = useHomeLook();
  const w = look.data?.week && (!weekIn || look.data.week.id === weekIn) ? look.data.week : null;
  const role = useQuery({ queryKey: ["myRole"], queryFn: api.myRole });
  const field = useQuery({ queryKey: ["drawField", w?.id], queryFn: () => api.drawField(w!.id), enabled: !!w });
  const [pick, setPick] = useState<api.Mark | null>(null);
  const [rep, setRep] = useState<{ id: string; name: string } | null>(null);
  const [redo, setRedo] = useState(false);
  if (look.isLoading) return <Screen title="drawing"><Loading /></Screen>;
  if (!w) return <Screen title="drawing"><Empty title="no drawing week right now" sub="when one's on, it shows at the top of home" /></Screen>;
  const marks = field.data ?? [];
  const mine = marks.find((m) => m.mine) ?? null;
  const W = Math.min(width, 520) - 32;
  const vote = async (m: api.Mark) => {
    const next = !m.voted;
    qc.setQueryData<api.Mark[]>(["drawField", w.id], (old) => (old ?? []).map((x) => (x.id === m.id ? { ...x, voted: next, votes: x.votes + (next ? 1 : -1) } : x)));
    setPick((p) => (p && p.id === m.id ? { ...p, voted: next, votes: p.votes + (next ? 1 : -1) } : p));
    try { await api.drawingVote(m.id); } catch (e) { toast(friendlyError(e)); field.refetch(); }
  };
  const col = Math.floor((W - 20) / 3);
  return (
    <Screen title={w.prompt}>
      <View style={{ borderRadius: rad.lg, overflow: "hidden", borderWidth: 1, borderColor: c.edge }}>
        <DrawField marks={marks.filter((m) => m.status === "approved" || m.mine)} scene={w.scene} width={W} height={Math.round(W * 0.62)} onPick={setPick} friends />
      </View>
      <T size={13.5} color={c.muted2}>{w.blurb ?? "everyone's drawings go in the picture. the most-liked stand at the front."}</T>
      <T size={12.5} weight="bold" color={c.muted2}>{w.open ? `drawing is open until ${day(w.closes_at)}` : "drawing is closed"} · {w.showing ? `on the home banner until ${day(w.banner_until)}` : `on the home banner from ${day(w.banner_from)}`}</T>
      {w.open && (!mine || redo) ? (
        <View style={{ padding: 14, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.edge, gap: 10 }}>
          <T size={17} weight="display">{mine ? "draw it again" : "draw yours"}</T>
          <MarkMaker week={w.id} drawOnly hint={w.prompt} label={mine ? "replace mine" : "add mine"} onDone={() => setRedo(false)} />
          {mine ? <T size={13} weight="bold" color={c.muted2} center onPress={() => setRedo(false)}>keep the one i have</T> : null}
        </View>
      ) : mine ? (
        <Row gap={12} style={{ padding: 12, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.edge }}>
          <View style={{ borderRadius: rad.md, backgroundColor: c.bg, borderWidth: 1, borderColor: c.div }}><DrawView strokes={mine.strokes} sticker={mine.sticker} color={mine.color} size={64} /></View>
          <View style={{ flex: 1 }}>
            <T size={15} weight="bold">{mine.status === "pending" ? "yours is waiting for a quick look" : "yours is in the picture"}</T>
            <T size={12.5} color={c.muted2}>{mine.status === "pending" ? "a campus mod checks drawings before everyone sees them" : `${mine.votes} like${mine.votes === 1 ? "" : "s"} so far`}</T>
          </View>
          {w.open ? <Button small kind="soft" label="redo" onPress={() => setRedo(true)} /> : null}
        </Row>
      ) : null}
      <T size={13} weight="black" color={c.muted2}>{marks.filter((m) => m.status === "approved").length ? "everyone's · tap to like" : "nobody's drawn yet. be the first"}</T>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {marks.filter((m) => m.status === "approved").map((m) => (
          <Pressable key={m.id} accessibilityLabel={`${m.name}'s drawing, ${m.votes} likes`} onPress={() => setPick(m)} style={({ pressed }) => ({ width: col, padding: 6, gap: 4, borderRadius: rad.md, backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: m.friend ? c.blueInk : c.div, alignItems: "center" })}>
            <DrawView strokes={m.strokes} sticker={m.sticker} color={m.color} who={{ name: m.name, path: m.avatar_path, id: m.user_id }} size={col - 14} />
            <Row gap={4} style={{ alignSelf: "stretch", justifyContent: "space-between" }}>
              <T size={12} weight="bold" asis lines={1} style={{ flex: 1 }}>{m.mine ? "you" : m.name}</T>
              <Row gap={3}><Icon name="heart" size={11} color={m.voted ? c.alert : c.muted2} solid={m.voted} /><T size={11.5} weight="bold" color={c.muted2}>{m.votes}</T></Row>
            </Row>
          </Pressable>
        ))}
      </View>
      <Sheet open={!!pick} onClose={() => setPick(null)} title={pick?.mine ? "your drawing" : pick ? `${pick.name}'s drawing` : ""} sub={pick ? `${pick.votes} like${pick.votes === 1 ? "" : "s"}` : undefined}>
        {pick ? (
          <>
            <View style={{ alignSelf: "center", borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.edge }}><DrawView strokes={pick.strokes} sticker={pick.sticker} color={pick.color} size={Math.min(W - 40, 280)} /></View>
            <Pressable onPress={() => { const id = pick.user_id; setPick(null); router.push(`/u/${id}`); }} style={{ flexDirection: "row", alignItems: "center", gap: 10, alignSelf: "center" }}>
              <Avatar name={pick.name} path={pick.avatar_path} id={pick.user_id} size={30} /><T size={14} weight="bold" asis>{pick.name}</T>{pick.friend ? <T size={12.5} color={c.muted2}>your friend</T> : null}
            </Pressable>
            {pick.mine || pick.status !== "approved" ? null : <Button label={pick.voted ? "liked · tap to undo" : "like it"} kind={pick.voted ? "soft" : "ink"} onPress={() => vote(pick)} />}
            {pick.mine || role.data === "admin" || role.data === "mod" ? null : <T size={13} weight="bold" color={c.muted2} center onPress={() => { const t = { id: pick.id, name: pick.name }; setPick(null); setRep(t); }}>report this</T>}
            {role.data === "admin" || role.data === "mod" ? <ModOnly /> : null}
            {role.data === "admin" || role.data === "mod" ? <Button kind="outline" label="take it down" onPress={async () => { const id = pick.id; setPick(null); try { await api.drawingReview(id, false); field.refetch(); toast("taken down · they've been told"); } catch (e) { toast(friendlyError(e)); } }} /> : null}
          </>
        ) : null}
      </Sheet>
      <ReportSheet target={rep ? { type: "drawing", id: rep.id, name: rep.name } : null} onClose={() => setRep(null)} />
    </Screen>
  );
}
