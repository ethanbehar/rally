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
import { Icon } from "./Icon";
import { DatePick } from "./DatePick";
import { spotsLine, useDateCounts } from "./FeedCards";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { publicUrl } from "@/lib/supabase";

/** "the schedule" on an event that runs on several dates: one row per date, each with its own "i'm going". */
export function EventSchedule({ event, focus, host }: { event: api.EventRow; /** a date to open right away (from a tap on that date in the feed) */ focus?: string; /** the host sees the switches for each date */ host?: boolean }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const mine = useMyDateRsvps();
  const [busy, setBusy] = useState<string | null>(null);
  const counts = useDateCounts(event.id);
  const [pickAt, setPickAt] = useState<null | "open_at" | "announce_at">(null);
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
  const flip = async (d: api.EventDate, what: "closed" | "hidden" | "open_at" | "announce_at", val?: boolean | null, at?: string | null) => {
    try {
      await api.setDateSwitch(d.id, what, val, at);
      await Promise.all([qc.invalidateQueries({ queryKey: ["event", event.id] }), qc.invalidateQueries({ queryKey: ["feed"] })]);
    } catch (e) { toast(friendlyError(e)); }
  };
  const stateLine = (d: api.EventDate) => {
    const st = api.dateSignup(d);
    return st.state === "hidden" ? (d.announce_at && !d.hidden ? `announced ${new Date(d.announce_at).toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric" }).toLowerCase()}` : "hidden · details soon")
      : st.state === "soon" ? `sign-ups open ${new Date(st.at).toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric" }).toLowerCase()}`
      : st.state === "closed" ? "sign-ups closed" : null;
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
                <T size={15} weight="bold" asis lines={1}>{api.dateShown(d) || host ? d.title : "details soon"}</T>
                {/* the note, then where sign-ups stand and how full it is */}
                <T size={12.5} color={c.muted2} asis lines={1}>{[api.dateShown(d) || host ? d.note : null, stateLine(d), spotsLine(d, counts.data?.[d.id])].filter(Boolean).join(" · ")}</T>
              </View>
              {host ? <Icon name="tune" size={15} color={c.muted2} /> : past || (api.dateSignup(d).state !== "open" && !st) ? null : (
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
            {shown.capacity || counts.data?.[shown.id] ? <T size={13.5} color={c.muted2}>{[counts.data?.[shown.id]?.going ? `${counts.data[shown.id].going} going` : null, shown.capacity ? `${shown.capacity} spots` : null, counts.data?.[shown.id]?.waitlist ? `${counts.data[shown.id].waitlist} on the waitlist` : null].filter(Boolean).join(" · ")}</T> : null}
            {host ? (
              // the host's switches for this one date (ski club opens sign-ups before each trip, and announces each one)
              <View style={{ gap: 10, padding: 12, borderRadius: rad.md, backgroundColor: c.tanTint }}>
                <T size={13} weight="black">for you as the host</T>
                <Row gap={8}>
                  <View style={{ flex: 1 }}><T size={14} weight="bold">sign-ups</T><T size={12} color={c.muted2}>{api.dateSignup(shown).state === "soon" ? stateLine(shown) : shown.signups_closed ? "closed · nobody new can sign up" : "open"}</T></View>
                  <Button small kind={shown.signups_closed ? "ink" : "soft"} label={shown.signups_closed ? "open them" : "close them"} onPress={() => flip(shown, "closed", !shown.signups_closed)} />
                </Row>
                <Row gap={8}>
                  <View style={{ flex: 1 }}><T size={14} weight="bold">open sign-ups at a set time</T><T size={12} color={c.muted2}>{shown.signups_open_at ? new Date(shown.signups_open_at).toLocaleString("en", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).toLowerCase() : "not set"}</T></View>
                  {shown.signups_open_at ? <Button small kind="soft" label="clear" onPress={() => flip(shown, "open_at", null, null)} /> : null}
                  <Button small kind="soft" icon="clock" label="pick" onPress={() => setPickAt(pickAt === "open_at" ? null : "open_at")} />
                </Row>
                {pickAt === "open_at" ? <DatePick value={shown.signups_open_at ? new Date(shown.signups_open_at) : new Date(Math.max(Date.now() + 864e5, new Date(shown.starts_at).getTime() - 7 * 864e5))} onChange={(v) => flip(shown, "open_at", null, v.toISOString())} onClose={() => setPickAt(null)} /> : null}
                <Row gap={8}>
                  <View style={{ flex: 1 }}><T size={14} weight="bold">details</T><T size={12} color={c.muted2}>{api.dateShown(shown) ? "shown to everyone" : "hidden · people see the day and \"details soon\""}</T></View>
                  <Button small kind={api.dateShown(shown) ? "soft" : "ink"} label={api.dateShown(shown) ? "hide" : "announce now"} onPress={() => flip(shown, "hidden", api.dateShown(shown))} />
                </Row>
                <Row gap={8}>
                  <View style={{ flex: 1 }}><T size={14} weight="bold">announce it at a set time</T><T size={12} color={c.muted2}>{shown.announce_at ? new Date(shown.announce_at).toLocaleString("en", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).toLowerCase() : "not set"}</T></View>
                  {shown.announce_at ? <Button small kind="soft" label="clear" onPress={() => flip(shown, "announce_at", null, null)} /> : null}
                  <Button small kind="soft" icon="clock" label="pick" onPress={() => setPickAt(pickAt === "announce_at" ? null : "announce_at")} />
                </Row>
                {pickAt === "announce_at" ? <DatePick value={shown.announce_at ? new Date(shown.announce_at) : new Date(Math.max(Date.now() + 864e5, new Date(shown.starts_at).getTime() - 14 * 864e5))} onChange={(v) => flip(shown, "announce_at", null, v.toISOString())} onClose={() => setPickAt(null)} /> : null}
                <T size={11.5} color={c.muted}>when it's announced it posts in the feed on its own too, a few days before</T>
              </View>
            ) : null}
            {new Date(shown.starts_at).getTime() < now - 3 * 3600e3 ? <T size={14} color={c.muted2}>this one's done</T> : !mine.data?.[shown.id] && api.dateSignup(shown).state !== "open" ? <T size={14} weight="bold" color={c.muted2}>{stateLine(shown)}</T> : (
              <Button label={mine.data?.[shown.id] === "going" ? "going ✓ · tap to drop out" : mine.data?.[shown.id] === "waitlist" ? "on the waitlist · tap to leave" : "i'm going"} kind={mine.data?.[shown.id] ? "soft" : "ink"} loading={busy === shown.id} onPress={() => sign(shown)} />
            )}
          </View>
        ) : null}
      </Sheet>
    </View>
  );
}

/** "combine with your other events": pick events you're hosting and they become dates of this one. Everyone going to
 *  them moves over; the old posts close and point here. (Dec 11) */
export function CombineEvents({ eventId, series }: { eventId: string; series: boolean }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const list = useQuery({ queryKey: ["combinable", eventId], queryFn: () => api.combinable(eventId), enabled: open });
  const go = async () => {
    setBusy(true);
    try {
      const n = await api.mergeEvents(eventId, picked);
      await Promise.all([qc.invalidateQueries({ queryKey: ["event", eventId] }), qc.invalidateQueries({ queryKey: ["feed"] })]);
      toast(`combined ${n} ${n === 1 ? "event" : "events"} into this one`);
      setOpen(false); setPicked([]);
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  return (
    <>
      <Pressable accessibilityRole="button" onPress={() => setOpen(true)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: rad.md, ...pol(c, pressed ? c.press : c.soft) })}>
        <Icon name="cal" size={16} color={c.ink} />
        <View style={{ flex: 1 }}>
          <T size={14} weight="bold">{series ? "add your other events to this schedule" : "combine with your other events"}</T>
          <T size={12} color={c.muted2}>a run of trips or meetings as one post, with a date for each · mods and hosts only</T>
        </View>
        <Icon name="chevron" size={13} color={c.muted2} />
      </Pressable>
      <Sheet open={open} onClose={() => setOpen(false)} title="combine events" sub="the ones you pick become dates of this event. people going to them move over, and the old posts close">
        <View style={{ gap: 8 }}>
          {list.isLoading ? <T size={13} color={c.muted2}>looking…</T> : !list.data?.length ? <T size={13.5} color={c.muted2}>nothing else coming up from the same host to combine</T> : list.data.map((x) => {
            const on = picked.includes(x.id);
            return (
              <Pressable key={x.id} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => setPicked(on ? picked.filter((k) => k !== x.id) : [...picked, x.id])}
                style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderRadius: rad.md, ...pol(c, on ? c.ink : pressed ? c.press : c.soft) })}>
                {x.cover_path ? <Image source={{ uri: publicUrl("media", x.cover_path)! }} style={{ width: 40, height: 40, borderRadius: 8 }} contentFit="cover" /> : <View style={{ width: 40, height: 40, borderRadius: 8, backgroundColor: c.tanTint }} />}
                <View style={{ flex: 1 }}>
                  <T size={14.5} weight="bold" color={on ? c.bg : c.ink} asis lines={1}>{x.title}</T>
                  <T size={12} color={on ? c.bg : c.muted2}>{new Date(x.starts_at).toLocaleString("en", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).toLowerCase()}</T>
                </View>
                {on ? <Icon name="check" size={15} color={c.bg} stroke={2.8} /> : null}
              </Pressable>
            );
          })}
          <Button label={picked.length ? `combine ${picked.length} into this event` : "pick events to combine"} kind="ink" disabled={!picked.length} loading={busy} onPress={go} />
        </View>
      </Sheet>
    </>
  );
}
