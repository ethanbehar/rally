import { PhotoHero } from "@/components/PhotoHero";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Button, Card, Empty, Faces, Field, Loading, Row, Screen, Segmented, Sheet, T, useToast } from "@/components/ui";
import { useIsAdmin, useStudySpots } from "@/hooks/data";
import * as api from "@/lib/api";
import { clock, firstName } from "@/lib/format";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";

const VIBE: Record<api.StudySpot["vibe"], string> = { quiet: "quiet", group: "group work", cafe: "cafe", late: "open late", outside: "outside" };
const LENGTHS: [number, string][] = [[60, "1 hour"], [120, "2 hours"], [180, "3 hours"], [300, "all night"]];

/** Places to study, how busy each is, and which friends are there now. */
export default function Study() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useStudySpots();
  const admin = useIsAdmin();
  const [pick, setPick] = useState<api.StudySpot | null>(null);
  const [mins, setMins] = useState(120);
  const [about, setAbout] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [f, setF] = useState({ name: "", building: "", vibe: "quiet" as api.StudySpot["vibe"], note: "" });
  const refresh = () => qc.invalidateQueries({ queryKey: ["studySpots"] });
  const run = async (fn: () => Promise<unknown>, ok?: string) => { try { await fn(); await refresh(); if (ok) toast(ok); return true; } catch (e) { toast(friendlyError(e)); return false; } };
  const mine = q.data?.mine;
  const mySpot = q.data?.spots.find((s) => s.id === mine?.spot_id);
  const spots = [...(q.data?.spots ?? [])].sort((a, b) => b.friends.length - a.friends.length || b.people - a.people);

  return (
    <Screen hero={<PhotoHero photo="ev/news2.jpg" title="study spots" />}>
      {mine && mySpot ? (
        <Card>
          <Row><Icon name="check" color={c.money} /><View style={{ flex: 1 }}><T size={15} weight="black" asis>you're at {mySpot.name}</T><T size={12.5} color={c.muted2}>friends can see this until {clock(new Date(mine.until))}</T></View></Row>
          <Button small kind="outline" label="i'm done" onPress={() => run(() => api.studyCheckOut(), "checked out")} />
        </Card>
      ) : null}
      {admin.data ? <Button kind="soft" icon="plus" label="add a spot" onPress={() => setAddOpen(true)} /> : null}
      {q.isLoading ? <Loading /> : !spots.length ? <Empty title="no spots yet" sub="study spots for your campus will show up here" /> : spots.map((s) => (
        <Pressable key={s.id} onPress={() => { setPick(s); setAbout(""); }} style={{ padding: 14, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: s.id === mine?.spot_id ? c.ink : c.div, gap: 6 }}>
          <Row>
            <View style={{ flex: 1 }}>
              <T size={16} weight="black" asis>{s.name}</T>
              <T size={12.5} color={c.muted2} asis>{[s.building, VIBE[s.vibe]].filter(Boolean).join(" · ")}</T>
            </View>
            <View style={{ alignItems: "flex-end" }}><T size={18} weight="display">{s.people}</T><T size={11} color={c.muted2}>here now</T></View>
          </Row>
          {s.note ? <T size={13.5} asis>{s.note}</T> : null}
          {s.friends.length ? <Row gap={6}><Faces names={s.friends.map((x) => x.full_name)} paths={s.friends.map((x) => x.avatar_path)} size={22} /><T size={13} weight="bold" color={c.muted2} asis>{firstName(s.friends[0].full_name)}{s.friends.length > 1 ? ` +${s.friends.length - 1}` : ""} {s.friends.length > 1 ? "are" : "is"} here</T></Row> : null}
        </Pressable>
      ))}
      <Sheet open={!!pick} onClose={() => setPick(null)} title={pick?.name} sub="let friends know you're here">
        <Segmented options={LENGTHS.map(([m, l]) => [String(m), l] as [string, string])} value={String(mins)} onChange={(v) => setMins(Number(v))} />
        <Field value={about} onChangeText={setAbout} placeholder="working on · optional" maxLength={80} />
        <Button label="check in" onPress={() => run(() => api.studyCheckIn(pick!.id, mins, about.trim() || undefined), "checked in · friends can see you").then((ok) => ok && setPick(null))} />
      </Sheet>
      <Sheet open={addOpen} onClose={() => setAddOpen(false)} title="add a spot">
        <Field label="name" value={f.name} onChangeText={(v) => setF({ ...f, name: v })} placeholder="e.g. Folsom 3rd floor" maxLength={60} />
        <Field label="building" value={f.building} onChangeText={(v) => setF({ ...f, building: v })} placeholder="optional" maxLength={40} />
        <Segmented options={[["quiet", "quiet"], ["group", "group"], ["cafe", "cafe"], ["late", "late"], ["outside", "outside"]]} value={f.vibe} onChange={(v) => setF({ ...f, vibe: v })} />
        <Field label="good to know" value={f.note} onChangeText={(v) => setF({ ...f, note: v })} placeholder="outlets, hours · optional" maxLength={140} />
        <Button label="add" disabled={f.name.trim().length < 2} onPress={() => run(() => api.addStudySpot({ name: f.name.trim(), building: f.building.trim() || undefined, vibe: f.vibe, note: f.note.trim() || undefined }), "spot added").then((ok) => { if (ok) { setAddOpen(false); setF({ name: "", building: "", vibe: "quiet", note: "" }); } })} />
      </Sheet>
    </Screen>
  );
}
