import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";
import { SoftField, Stepper, Chip } from "./compose/kit";
import { Icon } from "./Icon";
import { Avatar, Button, Card, Faces, Field, Row, Sheet, T, useToast } from "./ui";

/** The fields for "people can sign up to take part": what they'd do, how many spots, one question. Shared by the event
 *  page (hosts) and the composer. */
export function PartFields({ label, setLabel, spots, setSpots, ask, setAsk }: { label: string; setLabel: (s: string) => void; spots: number | null; setSpots: (n: number | null) => void; ask: string; setAsk: (s: string) => void }) {
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {api.PART_KINDS.map((k) => <Chip key={k} label={k} on={label === k} onPress={() => setLabel(label === k ? "" : k)} />)}
      </View>
      <SoftField accessibilityLabel="What people sign up to do" value={label} onChangeText={(s) => setLabel(s.toLowerCase())} maxLength={24} placeholder="or type your own" autoCapitalize="none" />
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <T size={14} weight="bold">spots</T>
        <Stepper label="spots to take part" value={spots ? String(spots) : "any"} onMinus={() => setSpots(spots && spots > 1 ? spots - 1 : null)} onPlus={() => setSpots(Math.min(500, (spots ?? 0) + 1))} minusOff={!spots} />
      </View>
      <SoftField accessibilityLabel="A question for them" value={ask} onChangeText={setAsk} maxLength={80} placeholder="a question for them (optional)" />
    </View>
  );
}

/** On an event's page: the second way to come. Everyone can still just say "i'm going"; this is the line-up of people
 *  taking part, with a sign-up while spots last. Hosts set it up and see what each person wrote. */
export function EventPart({ eventId, canEdit, past, onChange }: { eventId: string; canEdit: boolean; past?: boolean; onChange?: () => void }) {
  const c = useColors();
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: ["eventPart", eventId], queryFn: () => api.eventPart(eventId) });
  const p = q.data;
  const [open, setOpen] = useState<"take" | "setup" | "list" | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [label, setLabel] = useState(""); const [spots, setSpots] = useState<number | null>(8); const [ask, setAsk] = useState("");
  useEffect(() => { if (p) { setLabel(p.label); setSpots(p.spots); setAsk(p.ask ?? ""); setNote(p.people.find((x) => x.note != null && p.mine)?.note ?? ""); } }, [p?.label, p?.spots, p?.ask, p?.mine]);
  const done = () => { qc.invalidateQueries({ queryKey: ["eventPart", eventId] }); onChange?.(); };
  const run = async (f: () => Promise<unknown>, said?: string) => { setBusy(true); try { await f(); done(); setOpen(null); if (said) toast(said); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); } };

  const setup = (
    <Sheet open={open === "setup"} onClose={() => setOpen(null)} title="sign up to take part" sub={'everyone else can still just say "i\'m going"'}>
      <View style={{ gap: 14 }}>
        <PartFields label={label} setLabel={setLabel} spots={spots} setSpots={setSpots} ask={ask} setAsk={setAsk} />
        <Row style={{ gap: 8 }}>
          {p ? <Button kind="outline" label="turn off" loading={busy} onPress={() => run(() => api.eventPartSave(eventId, null, null, null))} /> : null}
          <Button label="save" style={{ flex: 1 }} disabled={!label.trim()} loading={busy} onPress={() => run(() => api.eventPartSave(eventId, label.trim(), spots, ask.trim() || null))} />
        </Row>
      </View>
    </Sheet>
  );
  if (!p) {
    if (!canEdit || past) return null;
    return (
      <>
        <Pressable accessibilityRole="button" onPress={() => setOpen("setup")} style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 4 }}>
          <Icon name="plus" size={14} color={c.muted2} /><T size={13.5} color={c.muted2}>let people sign up to pitch, perform or play</T>
        </Pressable>
        {setup}
      </>
    );
  }
  const left = p.spots == null ? null : Math.max(0, p.spots - p.taken);
  const full = left === 0;
  const line = p.taken ? `${p.taken} signed up${left == null ? "" : full ? " · full" : ` · ${left} ${left === 1 ? "spot" : "spots"} left`}` : left == null ? "nobody yet" : `${left} ${left === 1 ? "spot" : "spots"}`;
  return (
    <>
      <Card style={{ borderRadius: rad.md, gap: 10 }} onPress={p.people.length ? () => setOpen("list") : undefined}>
        <Row style={{ gap: 10 }}>
          {p.people.length ? <Faces names={p.people.slice(0, 3).map((x) => x.name)} paths={p.people.slice(0, 3).map((x) => x.avatar_path)} size={28} /> : null}
          <View style={{ flex: 1, minWidth: 0 }}>
            <T size={14} weight="bold" asis>{p.mine ? `you're signed up to ${p.label}` : `sign up to ${p.label}`}</T>
            <T size={12.5} color={c.muted2}>{line}</T>
          </View>
          {p.host ? <Button small kind="soft" label="edit" onPress={() => setOpen("setup")} />
            : p.mine ? <Button small kind="soft" label="change" onPress={() => setOpen("take")} />
            : p.closed || full ? null : <Button small label="sign up" onPress={() => (p.ask ? setOpen("take") : run(() => api.partTake(eventId, null), "you're in · you're marked as going too"))} loading={busy} />}
        </Row>
      </Card>
      {setup}
      <Sheet open={open === "take"} onClose={() => setOpen(null)} title={`sign up to ${p.label}`} sub={p.spots ? `${p.spots} spots · you'll be marked as going too` : "you'll be marked as going too"}>
        <View style={{ gap: 14 }}>
          {p.ask ? <Field label={p.ask} value={note} onChangeText={setNote} maxLength={300} multiline autoFocus placeholder="only the hosts see this" /> : null}
          <Row style={{ gap: 8 }}>
            {p.mine ? <Button kind="outline" label="give up my spot" loading={busy} onPress={() => run(() => api.partLeave(eventId), "spot given up · you're still going")} /> : null}
            <Button label={p.mine ? "save" : "sign up"} style={{ flex: 1 }} loading={busy} onPress={() => run(() => api.partTake(eventId, note.trim() || null), p.mine ? "saved" : "you're in")} />
          </Row>
        </View>
      </Sheet>
      <Sheet open={open === "list"} onClose={() => setOpen(null)} title={`signed up to ${p.label}`} sub={line}>
        <View style={{ gap: 12 }}>
          {p.people.map((x) => (
            <Row key={x.id} style={{ gap: 10, alignItems: "center" }}>
              <Avatar name={x.name} path={x.avatar_path} id={x.id} size={34} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <T size={14} weight="bold" asis>{x.name}</T>
                {x.note ? <T size={12.5} color={c.muted2} asis>{x.note}</T> : null}
              </View>
              {p.host ? <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${x.name}`} hitSlop={10} onPress={() => run(() => api.partLeave(eventId, x.id))}><Icon name="close" size={14} color={c.muted2} /></Pressable> : null}
            </Row>
          ))}
        </View>
      </Sheet>
    </>
  );
}
