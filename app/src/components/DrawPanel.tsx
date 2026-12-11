import { pol } from "@/lib/frost";
// The team's side of drawings: look at what's waiting (every drawing is seen by a person before it shows), and set
// up drawing weeks: the prompt, the scene, and the four times that matter.
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { DrawView } from "@/components/Draw";
import { SCENES } from "@/components/DrawField";
import { Icon } from "@/components/Icon";
import { Button, Field, Loading, Row, Sheet, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";

const DAY = 86_400_000;
const at = (d: Date, h: number, m = 0) => { const x = new Date(d); x.setHours(h, m, 0, 0); return x; };
const show = (iso: string) => new Date(iso).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }).toLowerCase();
/** Ready-made weeks to start from. Each can be changed before saving. */
const STARTS: { label: string; prompt: string; scene: string; blurb: string }[] = [
  { label: "pumpkins", prompt: "draw your best pumpkin", scene: "pumpkins", blurb: "every pumpkin goes in the field. the most-liked sit up front." },
  { label: "snowmen", prompt: "build a snowman", scene: "snow", blurb: "everyone's snowman goes on the hill. the most-liked stand at the front." },
  { label: "hearts", prompt: "draw a heart for someone", scene: "hearts", blurb: "every heart goes up. the most-liked sit up front." },
  { label: "flowers", prompt: "plant a flower", scene: "flowers", blurb: "every flower goes in the garden. the most-liked grow at the front." },
  { label: "your dorm", prompt: "draw your dorm room", scene: "meadow", blurb: "every room goes in the picture. the most-liked sit up front." },
  { label: "finals", prompt: "draw how finals feel", scene: "night", blurb: "everyone's goes up in the night sky. the most-liked sit up front." },
];
type Form = { id?: string; prompt: string; blurb: string; scene: string; opens: Date; closes: Date; from: Date; until: Date; live: boolean; every: boolean };
const fresh = (): Form => { const t = new Date(Date.now() + DAY); return { prompt: "", blurb: "", scene: "meadow", opens: at(t, 9), closes: at(new Date(t.getTime() + 4 * DAY), 23, 59), from: at(new Date(t.getTime() + 5 * DAY), 6), until: at(new Date(t.getTime() + 11 * DAY), 23, 59), live: true, every: false }; };

export function DrawPanel({ isAdmin }: { isAdmin: boolean }) {
  const c = useColors();
  const toast = useToast();
  const pending = useQuery({ queryKey: ["drawingsPending"], queryFn: api.drawingsPending });
  const weeks = useQuery({ queryKey: ["drawWeeks"], queryFn: api.drawWeeksList });
  const [f, setF] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);
  const review = async (id: string, ok: boolean) => { try { await api.drawingReview(id, ok); pending.refetch(); toast(ok ? "it's up" : "taken down · they've been told"); } catch (e) { toast(friendlyError(e)); } };
  const save = async () => {
    if (!f) return;
    if (f.prompt.trim().length < 3) { toast("give it a prompt"); return; }
    if (f.closes <= f.opens || f.until <= f.from) { toast("each end has to come after its start"); return; }
    setBusy(true);
    try {
      await api.drawWeekSave({ id: f.id, prompt: f.prompt.trim(), blurb: f.blurb.trim() || null, scene: f.scene, opens_at: f.opens.toISOString(), closes_at: f.closes.toISOString(), banner_from: f.from.toISOString(), banner_until: f.until.toISOString(), live: f.live, every: f.every });
      setF(null); weeks.refetch(); toast("saved");
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  const state = (w: api.DrawWeekRow) => { const n = Date.now(), o = +new Date(w.opens_at), cl = +new Date(w.closes_at), bf = +new Date(w.banner_from), bu = +new Date(w.banner_until); return !w.live ? "off" : n < Math.min(o, bf) ? "coming up" : n > Math.max(cl, bu) ? "over" : n >= bf && n <= bu ? "on the banner" : n >= o && n <= cl ? "open for drawing" : "between"; };
  const dateRow = (label: string, sub: string, k: "opens" | "closes" | "from" | "until") => (
    <Row gap={8}>
      <View style={{ flex: 1 }}><T size={14} weight="bold">{label}</T><T size={12} color={c.muted2}>{sub}</T></View>
      <Pressable accessibilityLabel={`${label}: a day earlier`} hitSlop={6} onPress={() => setF((x) => x && { ...x, [k]: new Date(x[k].getTime() - DAY) })} style={{ width: 34, height: 34, borderRadius: rad.sm, ...pol(c, c.soft), alignItems: "center", justifyContent: "center" }}><Icon name="back" size={13} color={c.ink} /></Pressable>
      <T size={13.5} weight="bold" asis style={{ width: 96, textAlign: "center" }}>{f ? show(f[k].toISOString()) : ""}</T>
      <Pressable accessibilityLabel={`${label}: a day later`} hitSlop={6} onPress={() => setF((x) => x && { ...x, [k]: new Date(x[k].getTime() + DAY) })} style={{ width: 34, height: 34, borderRadius: rad.sm, ...pol(c, c.soft), alignItems: "center", justifyContent: "center" }}><Icon name="chevron" size={13} color={c.ink} /></Pressable>
    </Row>
  );
  return (
    <View style={{ gap: 14 }}>
      <T size={13} color={c.muted2}>a drawing week swaps the photo of the week for a prompt. everyone's drawings go into one picture, and that picture is the home banner. every drawing waits here until someone on the team has looked at it. stickers don't need a look.</T>
      <T size={13} weight="black" color={c.muted2}>waiting for a look{pending.data?.length ? ` · ${pending.data.length}` : ""}</T>
      {pending.isLoading ? <Loading /> : pending.data?.length ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {pending.data.map((d) => (
            <View key={d.id} style={{ width: 164, padding: 8, gap: 6, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.edge, alignItems: "center" }}>
              <View style={{ borderRadius: rad.md, backgroundColor: c.bg }}><DrawView strokes={d.strokes} sticker={d.sticker} color={d.color} who={{ name: d.name, path: null, id: d.user_id }} size={140} /></View>
              <T size={13} weight="bold" asis lines={1}>{d.name}</T>
              <T size={11.5} color={c.muted2} asis lines={1}>for {d.where}</T>
              <Row gap={6} style={{ alignSelf: "stretch" }}>
                <View style={{ flex: 1 }}><Button small kind="outline" label="no" onPress={() => review(d.id, false)} /></View>
                <View style={{ flex: 1 }}><Button small label="put up" onPress={() => review(d.id, true)} /></View>
              </Row>
            </View>
          ))}
        </View>
      ) : <T size={14} color={c.muted2}>nothing waiting.</T>}

      <Row><T size={13} weight="black" color={c.muted2} style={{ flex: 1 }}>drawing weeks</T><Button small label="new one" onPress={() => setF(fresh())} /></Row>
      {weeks.isLoading ? <Loading /> : (weeks.data ?? []).length ? (weeks.data ?? []).map((w) => (
        <View key={w.id} style={{ padding: 12, gap: 6, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.edge }}>
          <Row gap={8}>
            <T size={15.5} weight="black" asis style={{ flex: 1 }}>{w.prompt}</T>
            <View style={{ height: 22, paddingHorizontal: 8, borderRadius: 6, justifyContent: "center", backgroundColor: state(w) === "on the banner" || state(w) === "open for drawing" ? c.butter : c.soft }}><T size={11} weight="black" color={c.muted}>{state(w)}</T></View>
          </Row>
          <T size={12.5} color={c.muted2} asis>{SCENES[w.scene]?.label ?? w.scene} · {w.n} drawing{w.n === 1 ? "" : "s"}{w.school_id ? "" : " · every school"}</T>
          <T size={12.5} color={c.muted2} asis>drawing {show(w.opens_at)} to {show(w.closes_at)} · banner {show(w.banner_from)} to {show(w.banner_until)}</T>
          <Row gap={8}>
            <Button small kind="soft" label="change" onPress={() => setF({ id: w.id, prompt: w.prompt, blurb: w.blurb ?? "", scene: w.scene, opens: new Date(w.opens_at), closes: new Date(w.closes_at), from: new Date(w.banner_from), until: new Date(w.banner_until), live: w.live, every: !w.school_id })} />
            <Button small kind="outline" label="delete" onPress={async () => { try { await api.drawWeekDelete(w.id); weeks.refetch(); toast("deleted, with its drawings"); } catch (e) { toast(friendlyError(e)); } }} />
          </Row>
        </View>
      )) : <T size={14} color={c.muted2}>none yet. halloween, the first snow and move-in week are good ones to start with.</T>}

      <Sheet open={!!f} onClose={() => setF(null)} title={f?.id ? "change this week" : "new drawing week"}>
        {f ? (
          <>
            {f.id ? null : (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {STARTS.map((s) => <Pressable key={s.label} onPress={() => setF({ ...f, prompt: s.prompt, scene: s.scene, blurb: s.blurb })} style={{ height: 32, paddingHorizontal: 11, borderRadius: rad.sm, justifyContent: "center", ...pol(c, f.prompt === s.prompt ? c.ink : c.soft)}}><T size={13} weight="bold" color={f.prompt === s.prompt ? c.bg : c.ink}>{s.label}</T></Pressable>)}
              </View>
            )}
            <T size={13} weight="bold" color={c.muted2}>the prompt</T>
            <Field value={f.prompt} onChangeText={(v) => setF({ ...f, prompt: v })} placeholder="draw your best pumpkin" maxLength={80} />
            <T size={13} weight="bold" color={c.muted2}>one line under it (optional)</T>
            <Field value={f.blurb} onChangeText={(v) => setF({ ...f, blurb: v })} placeholder="every pumpkin goes in the field" maxLength={200} />
            <T size={13} weight="bold" color={c.muted2}>the picture they go in</T>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {Object.entries(SCENES).map(([k, s]) => <Pressable key={k} accessibilityState={{ selected: f.scene === k }} onPress={() => setF({ ...f, scene: k })} style={{ height: 34, paddingHorizontal: 11, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 7, borderWidth: 1.5, borderColor: f.scene === k ? c.ink : c.edge, backgroundColor: c.card }}><View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: s.sky, borderWidth: 1, borderColor: c.edge }} /><T size={13} weight="bold">{s.label}</T></Pressable>)}
            </View>
            <T size={13} weight="bold" color={c.muted2}>timing</T>
            {dateRow("drawing opens", "9 am that day", "opens")}
            {dateRow("drawing closes", "end of that day", "closes")}
            {dateRow("banner goes up", "6 am that day", "from")}
            {dateRow("banner comes down", "end of that day", "until")}
            <T size={12} color={c.muted2}>for a holiday, put the banner up a few days before it. the banner can go up while drawing is still open.</T>
            <Row gap={8}>
              <Pressable accessibilityRole="switch" accessibilityState={{ checked: f.live }} onPress={() => setF({ ...f, live: !f.live })} style={{ flex: 1, height: 40, borderRadius: rad.md, alignItems: "center", justifyContent: "center", ...pol(c, f.live ? c.sage : c.soft)}}><T size={13} weight="bold">{f.live ? "on" : "off (hidden)"}</T></Pressable>
              {isAdmin ? <Pressable accessibilityRole="switch" accessibilityState={{ checked: f.every }} onPress={() => setF({ ...f, every: !f.every })} style={{ flex: 1, height: 40, borderRadius: rad.md, alignItems: "center", justifyContent: "center", ...pol(c, f.every ? c.blue : c.soft)}}><T size={13} weight="bold">{f.every ? "every school" : "this school only"}</T></Pressable> : null}
            </Row>
            <Button label="save" loading={busy} onPress={save} />
          </>
        ) : null}
      </Sheet>
    </View>
  );
}
