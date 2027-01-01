// The rally team puts an event on a page nobody has claimed yet, so it never looks empty.
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Chips } from "@/components/Chips";
import { Button, Field, Row, Sheet, T, useToast } from "@/components/ui";
import * as claims from "@/lib/api/claims";
import { friendlyError } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";

const HOURS: [number, string][] = [[12, "noon"], [15, "3pm"], [17, "5pm"], [18, "6pm"], [19, "7pm"], [20, "8pm"], [21, "9pm"]];
const dayFrom = (days: number, hour: number) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(hour, 0, 0, 0); return d; };
const BLANK = { title: "", place: "", days: 7, hour: 19 };

export function ClubEventSheet({ club, open, onClose, onAdded }: { club: { id: string; name: string } | null; open: boolean; onClose: () => void; onAdded: () => void }) {
  const c = useColors();
  const toast = useToast();
  const [e, setE] = useState(BLANK);
  const [busy, setBusy] = useState(false);
  const add = async () => {
    if (!club) return;
    setBusy(true);
    try {
      await claims.adminClubEvent({ o: club.id, title: e.title, starts_at: dayFrom(e.days, e.hour).toISOString(), ends_at: null, location_name: e.place, description: "" });
      setE(BLANK); toast("event added"); onClose(); onAdded();
    } catch (err) { toast(friendlyError(err)); } finally { setBusy(false); }
  };
  const step = (by: number, label: string, sign: string) => (
    <Pressable accessibilityLabel={label} onPress={() => setE({ ...e, days: Math.max(0, e.days + by) })} style={{ width: 38, height: 38, alignItems: "center", justifyContent: "center" }}><T size={17} weight="black">{sign}</T></Pressable>
  );
  return (
    <Sheet open={open} onClose={onClose} title="add an event" sub={club?.name} footer={<Button label="add" disabled={e.title.trim().length < 2} loading={busy} onPress={add} />}>
      <View style={{ gap: 12 }}>
        <Field label="event" value={e.title} onChangeText={(v) => setE({ ...e, title: v })} placeholder="first meeting" maxLength={80} />
        <Field label="where" value={e.place} onChangeText={(v) => setE({ ...e, place: v })} placeholder="room or building" maxLength={80} />
        <Row gap={0} style={{ height: 38, borderRadius: rad.sm, backgroundColor: c.soft, alignSelf: "flex-start" }}>
          {step(-1, "A day earlier", "−")}
          <T size={14} weight="bold" asis style={{ minWidth: 110, textAlign: "center" }}>{dayFrom(e.days, e.hour).toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric" }).toLowerCase()}</T>
          {step(1, "A day later", "+")}
        </Row>
        <Chips options={HOURS.map(([h, l]) => [String(h), l] as const)} value={String(e.hour)} onChange={(k) => setE({ ...e, hour: Number(k) })} />
        <T size={12.5} color={c.muted2}>open the event once it's up to add a photo, end time or sign-ups.</T>
      </View>
    </Sheet>
  );
}
