// The card at the top of a booking chat: what was asked for (date, event, where, hours, budget) and the message. The
// rest is a normal conversation. When the creator agrees they tap "mark booked", which turns the date red on their
// calendar; nothing is confirmed or charged by the app.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { View } from "react-native";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";
import { Button, Row, T, useToast } from "./ui";

export type BookMeta = { request_id: string; creator_id: string; requester_id: string; day?: string | null; event_type?: string | null; location?: string | null; hours?: string | null; budget?: string | null; note?: string | null };
export function BookRequestCard({ meta, myId }: { meta: BookMeta; myId: string }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["bookingRequest", meta.request_id], queryFn: () => api.bookingRequest(meta.request_id), staleTime: 30_000 });
  const [busy, setBusy] = useState(false);
  const booked = q.data?.status === "booked";
  const rows = ([["event", meta.event_type], ["where", meta.location], ["hours", meta.hours], ["budget", meta.budget]] as [string, string | null | undefined][]).filter((r) => r[1]);
  return (
    <View style={{ marginHorizontal: 14, marginVertical: 8, padding: 14, borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, gap: 8 }}>
      <Row gap={8}>
        <T size={12.5} weight="black" color={booked ? "#B5484F" : c.roseInk} style={{ flex: 1 }}>{booked ? "booked" : "asking for a date"}</T>
        {meta.day ? <T size={14} weight="bold">{new Date(meta.day + "T12:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }).toLowerCase()}</T> : null}
      </Row>
      {rows.length ? (
        <View style={{ gap: 4 }}>
          {rows.map(([k, v]) => <Row key={k} gap={10}><T size={13.5} color={c.muted2} style={{ width: 54 }}>{k}</T><T size={14.5} asis style={{ flex: 1 }}>{v}</T></Row>)}
        </View>
      ) : null}
      {meta.note ? <T size={15} asis style={{ lineHeight: 21 }}>{meta.note}</T> : null}
      {meta.creator_id === myId && q.data && !booked ? (
        <Button small label="mark booked" loading={busy} style={{ alignSelf: "flex-start" }} onPress={async () => {
          setBusy(true);
          try { await api.markBooked(meta.request_id); qc.invalidateQueries({ queryKey: ["bookingRequest", meta.request_id] }); qc.invalidateQueries({ queryKey: ["creator"] }); toast("booked · the date is red on your calendar"); } catch (e) { toast(friendlyError(e)); }
          setBusy(false);
        }} />
      ) : null}
    </View>
  );
}
