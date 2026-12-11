import { pol } from "@/lib/frost";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Image } from "expo-image";
import { Pressable, View } from "react-native";
import { useMyDateRsvps } from "@/hooks/data";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";
import { Button, Row, Sheet, T, useToast } from "./ui";
import { publicUrl } from "@/lib/supabase";

/** "the schedule" on an event that runs on several dates: one row per date, each with its own "i'm going". */
export function EventSchedule({ event, focus }: { event: api.EventRow; /** a date to open right away (from a tap on that date in the feed) */ focus?: string }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const mine = useMyDateRsvps();
  const [busy, setBusy] = useState<string | null>(null);
  const dates = api.sortedDates(event);
  const [openId, setOpenId] = useState<string | null>(focus ?? null);
  useEffect(() => { if (focus) setOpenId(focus); }, [focus]);
  const shown = dates.find((d) => d.id === openId) ?? null;
  if (dates.length < 2) return null;
  const sign = async (d: api.EventDate) => {
    const on = !!mine.data?.[d.id];
    setBusy(d.id);
    try {
      const st = await api.dateRsvp(d.id, !on);
      await Promise.all([qc.invalidateQueries({ queryKey: ["myDateRsvps"] }), qc.invalidateQueries({ queryKey: ["event", event.id] }), qc.invalidateQueries({ queryKey: ["feed"] }), qc.invalidateQueries({ queryKey: ["myWeek"] })]);
      toast(st === "going" ? `you're going to ${d.title}` : st === "waitlist" ? "that one's full · you're on the waitlist" : `you're out of ${d.title}`);
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(null); }
  };
  const now = Date.now();
  return (
    <View style={{ gap: 6 }}>
      <Row><T size={13} weight="black" color={c.muted2} style={{ flex: 1 }}>the schedule</T><T size={13} color={c.muted2}>{dates.length} dates</T></Row>
      <View style={{ borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, paddingHorizontal: 12 }}>
        {dates.map((d, i) => {
          const at = new Date(d.starts_at), st = mine.data?.[d.id], past = at.getTime() < now - 3 * 3600e3;
          return (
            <Pressable key={d.id} accessibilityRole="button" accessibilityLabel={`${d.title}, ${at.toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric" })}`} onPress={() => setOpenId(d.id)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 62, borderTopWidth: i ? 1 : 0, borderColor: c.div, opacity: past ? 0.5 : 1, backgroundColor: pressed ? c.press : "transparent", marginHorizontal: -12, paddingHorizontal: 12 })}>
              <View style={{ width: 50, alignItems: "center" }}>
                <T size={11.5} weight="bold" color={c.roseInk}>{at.toLocaleDateString("en", { weekday: "short" })}</T>
                <T size={14} weight="bold">{at.toLocaleDateString("en", { month: "short", day: "numeric" })}</T>
              </View>
              <View style={{ flex: 1 }}>
                <T size={15} weight="bold" asis lines={1}>{d.title}</T>
                {d.note ? <T size={13} color={c.muted2} asis lines={1}>{d.note}</T> : null}
              </View>
              {past ? null : (
                <Pressable accessibilityRole="button" disabled={busy === d.id} onPress={() => sign(d)} style={({ pressed }) => ({ height: 34, paddingHorizontal: 12, borderRadius: rad.sm, justifyContent: "center", borderWidth: 1.5, borderColor: st ? c.ink : c.ink, ...pol(c, st === "going" ? c.ink : st === "waitlist" ? c.soft : "transparent"), opacity: pressed || busy === d.id ? 0.6 : 1 })}>
                  <T size={13} weight="bold" color={st === "going" ? c.bg : c.ink}>{st === "going" ? "going ✓" : st === "waitlist" ? "waitlist" : "i'm going"}</T>
                </Pressable>
              )}
            </Pressable>
          );
        })}
      </View>
      {/* one date on its own: its picture, when, the note, and going */}
      <Sheet open={!!shown} onClose={() => setOpenId(null)} title={shown?.title} sub={shown ? `${new Date(shown.starts_at).toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric" }).toLowerCase()} · ${new Date(shown.starts_at).toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" }).toLowerCase()}` : undefined}>
        {shown ? (
          <View style={{ gap: 12 }}>
            {shown.cover_path ? <Image source={{ uri: publicUrl("media", shown.cover_path)! }} style={{ width: "100%", height: 200, borderRadius: rad.md }} contentFit="cover" /> : null}
            <T size={14} color={c.muted2} asis>part of {event.title} · {dates.findIndex((x) => x.id === shown.id) + 1} of {dates.length}</T>
            {shown.note ? <T size={15.5} asis>{shown.note}</T> : null}
            {shown.capacity ? <T size={13.5} color={c.muted2}>{shown.capacity} spots</T> : null}
            {new Date(shown.starts_at).getTime() < now - 3 * 3600e3 ? <T size={14} color={c.muted2}>this one's done</T> : (
              <Button label={mine.data?.[shown.id] === "going" ? "going ✓ · tap to drop out" : mine.data?.[shown.id] === "waitlist" ? "on the waitlist · tap to leave" : "i'm going"} kind={mine.data?.[shown.id] ? "soft" : "ink"} loading={busy === shown.id} onPress={() => sign(shown)} />
            )}
          </View>
        ) : null}
      </Sheet>
    </View>
  );
}
