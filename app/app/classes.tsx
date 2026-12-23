// Classes at local studios, at a student price (Dec 22, from the local business playbook). A studio gives rally the
// empty spots in its quieter classes; you book and pay here, and show the ticket at the door. Your tickets sit at the
// top. The list is every date you can still book, featured ones first, grouped by day.
import { Image } from "expo-image";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { QR } from "@/components/QR";
import { Button, Empty, Faces, Loading, Row, Screen, Sheet, T, useToast } from "@/components/ui";
import { useBalance } from "@/hooks/data";
import * as api from "@/lib/api";
import { friendlyError, publicUrl } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";

const pic = (p: string | null) => (p ? (/^https?:/.test(p) ? p : publicUrl("media", p)) : null);
const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).toLowerCase().replace(":00", "").replace(" ", "");
/** "today", "tomorrow", or "thursday, dec 24" */
export const dayOf = (iso: string) => {
  const d = new Date(iso), n = new Date();
  const days = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime()) / 864e5);
  return days === 0 ? "today" : days === 1 ? "tomorrow" : d.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" }).toLowerCase();
};

export default function Classes() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ["classes"], queryFn: api.classesList, staleTime: 30_000 });
  const mine = useQuery({ queryKey: ["classTickets"], queryFn: api.myClassBookings, staleTime: 30_000 });
  const bal = useBalance();
  const [open, setOpen] = useState<api.ClassSession | null>(null);
  const [ticket, setTicket] = useState<api.ClassTicket | null>(null);
  const [busy, setBusy] = useState(false);
  const again = () => { qc.invalidateQueries({ queryKey: ["classes"] }); qc.invalidateQueries({ queryKey: ["classTickets"] }); qc.invalidateQueries({ queryKey: ["balance"] }); };

  const book = async (s: api.ClassSession) => {
    setBusy(true);
    try {
      await api.bookClass(s.session_id);
      setOpen(null); again();
      const t = (await api.myClassBookings()).find((x) => x.title === s.title && x.starts_at === s.starts_at);
      if (t) setTicket(t); else toast("you're in · your ticket is at the top");
    } catch (e) { toast(friendlyError(e)); }
    setBusy(false);
  };
  const cancel = async (t: api.ClassTicket) => {
    setBusy(true);
    try { await api.cancelClassBooking(t.id); setTicket(null); again(); toast(`cancelled · ${api.usd(t.paid_cents)} is back in your balance`); } catch (e) { toast(friendlyError(e)); }
    setBusy(false);
  };

  const rows = list.data ?? [];
  const days: [string, api.ClassSession[]][] = [];
  for (const s of rows.filter((x) => !x.promoted)) { const d = dayOf(s.starts_at); const hit = days.find((x) => x[0] === d); if (hit) hit[1].push(s); else days.push([d, [s]]); }
  days.forEach((d) => d[1].sort((a, b) => a.starts_at.localeCompare(b.starts_at)));
  const featured = rows.filter((x) => x.promoted);
  const balance = bal.data ?? 0;

  const card = (s: api.ClassSession) => {
    const uri = pic(s.cover_path);
    return (
      <Pressable key={s.session_id} accessibilityRole="button" accessibilityLabel={`${s.title} at ${s.business}`} onPress={() => setOpen(s)}
        style={({ pressed }) => ({ flexDirection: "row", gap: 12, padding: 10, borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, opacity: pressed ? 0.85 : 1 })}>
        <View style={{ width: 84, height: 84, borderRadius: rad.md, overflow: "hidden", backgroundColor: c.wheatSoft, alignItems: "center", justifyContent: "center" }}>
          {uri ? <Image source={{ uri }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" /> : <Icon name="compass" size={22} color={c.wheatInk} />}
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 2, justifyContent: "center" }}>
          <T size={12.5} weight="bold" color={s.promoted ? c.roseInk : c.muted2} asis lines={1}>{s.promoted ? `featured · ${dayOf(s.starts_at)} ${clock(s.starts_at)}` : clock(s.starts_at)}</T>
          <T size={16} weight="bold" asis lines={1}>{s.title}</T>
          <T size={13} color={c.muted2} asis lines={1}>{s.business}</T>
          <Row gap={8} style={{ marginTop: 2 }}>
            <T size={14} weight="black">{api.usd(s.price_cents)}</T>
            {s.normal_cents > s.price_cents ? <T size={13} color={c.muted} style={{ textDecorationLine: "line-through" }}>{api.usd(s.normal_cents)}</T> : null}
            <View style={{ flex: 1 }} />
            {s.mine ? <T size={12.5} weight="bold" color={c.denim}>you're in</T> : s.friends.length ? <Faces names={s.friends.slice(0, 3).map((f) => f.full_name)} paths={s.friends.slice(0, 3).map((f) => f.avatar_path)} size={20} /> : <T size={12.5} color={s.left <= 2 ? c.roseInk : c.muted2}>{s.left ? `${s.left} left` : "full"}</T>}
          </Row>
        </View>
      </Pressable>
    );
  };

  return (
    <Screen title="classes">
      {(mine.data ?? []).length ? (
        <View style={{ gap: 8 }}>
          <T size={13} weight="black" color={c.muted2}>your tickets</T>
          {(mine.data ?? []).map((t) => (
            <Pressable key={t.id} accessibilityRole="button" accessibilityLabel={`Ticket for ${t.title}`} onPress={() => setTicket(t)}
              style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: rad.lg, backgroundColor: c.ink, opacity: pressed ? 0.9 : 1 })}>
              <Icon name="qr" size={22} color={c.bg} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <T size={15} weight="bold" color={c.bg} asis lines={1}>{t.title} · {t.business}</T>
                <T size={12.5} color={c.bg} asis lines={1} style={{ opacity: 0.85 }}>{dayOf(t.starts_at)} {clock(t.starts_at)}{t.status === "attended" ? " · checked in" : ""}</T>
              </View>
              <Icon name="chevron" size={14} color={c.bg} />
            </Pressable>
          ))}
        </View>
      ) : null}
      {list.isLoading ? <Loading /> : !rows.length ? (
        <Empty title="no classes yet" says={["i asked. they're thinking about it.", "nothing to book. i'll keep knocking."]} />
      ) : (
        <>
          {featured.length ? <View style={{ gap: 8 }}>{featured.map(card)}</View> : null}
          {days.map(([d, items]) => (
            <View key={d} style={{ gap: 8 }}>
              <T size={13} weight="black" color={c.muted2}>{d}</T>
              {items.map(card)}
            </View>
          ))}
        </>
      )}

      {/* one class: what it is, who's going, the price, and the one button */}
      <Sheet open={!!open} onClose={() => setOpen(null)} title={open?.title}
        footer={open && !open.mine ? (
          <Button label={open.been ? "first visit only" : !open.left ? "student spots are gone" : balance < open.price_cents ? `needs ${api.usd(open.price_cents)} in your balance` : `book · ${api.usd(open.price_cents)}`}
            loading={busy} disabled={open.been || !open.left || balance < open.price_cents} onPress={() => book(open)} />
        ) : undefined}>
        {open ? (
          <View style={{ gap: 12 }}>
            {pic(open.cover_path) ? <Image source={{ uri: pic(open.cover_path)! }} style={{ height: 170, borderRadius: rad.lg }} contentFit="cover" /> : null}
            <View style={{ gap: 3 }}>
              <T size={14} weight="bold" color={c.roseInk} asis>{dayOf(open.starts_at)} · {clock(open.starts_at)} · {open.minutes} min</T>
              <T size={15} weight="bold" asis>{open.business}{open.address ? ` · ${open.address}` : ""}</T>
              {open.about ? <T size={14.5} color={c.muted2} asis style={{ lineHeight: 21 }}>{open.about}</T> : null}
            </View>
            <Row gap={10}>
              <T size={24} weight="display">{api.usd(open.price_cents)}</T>
              {open.normal_cents > open.price_cents ? <T size={15} color={c.muted} style={{ textDecorationLine: "line-through" }}>{api.usd(open.normal_cents)}</T> : null}
              <View style={{ flex: 1 }} />
              <T size={13} weight="bold" color={open.left <= 2 ? c.roseInk : c.muted2}>{open.left ? `${open.left} student spots left` : "student spots are gone"}</T>
            </Row>
            {open.friends.length ? (
              <Row gap={8}>
                <Faces names={open.friends.slice(0, 4).map((f) => f.full_name)} paths={open.friends.slice(0, 4).map((f) => f.avatar_path)} size={24} />
                <T size={13.5} color={c.muted2} asis>{open.friends.length === 1 ? `${open.friends[0].full_name.split(" ")[0]} is going` : `${open.friends.length} friends are going`}</T>
              </Row>
            ) : null}
            <View style={{ gap: 4, padding: 12, borderRadius: rad.md, backgroundColor: c.soft }}>
              <T size={13} color={c.muted2}>paid from your rally balance ({api.usd(balance)})</T>
              <T size={13} color={c.muted2}>full refund up to 24 hours before</T>
              {open.first_visit_only ? <T size={13} color={c.muted2} asis>the student price is for your first visit to {open.business}</T> : null}
            </View>
            {open.mine ? <Button label="you're in · show my ticket" kind="soft" onPress={() => { const t = (mine.data ?? []).find((x) => x.title === open.title && x.starts_at === open.starts_at); setOpen(null); if (t) setTicket(t); }} /> : null}
          </View>
        ) : null}
      </Sheet>

      {/* the ticket you show at the door */}
      <Sheet open={!!ticket} onClose={() => setTicket(null)} title={ticket?.title}>
        {ticket ? (
          <View style={{ gap: 12, alignItems: "center" }}>
            <T size={14} weight="bold" color={c.roseInk} asis>{dayOf(ticket.starts_at)} · {clock(ticket.starts_at)}</T>
            <T size={15} weight="bold" asis center>{ticket.business}{ticket.address ? ` · ${ticket.address}` : ""}</T>
            <View style={{ padding: 14, borderRadius: rad.lg, backgroundColor: "#FFFDF6" }}><QR value={ticket.code} size={200} /></View>
            <T size={22} weight="display" asis style={{ letterSpacing: 3 }}>{ticket.code}</T>
            <T size={13} color={c.muted2}>{ticket.status === "attended" ? "checked in" : "show this at the door"}</T>
            {ticket.status === "booked" && ticket.refundable ? <Button label={`cancel · ${api.usd(ticket.paid_cents)} back`} kind="danger" loading={busy} onPress={() => cancel(ticket)} style={{ alignSelf: "stretch" }} /> : null}
          </View>
        ) : null}
      </Sheet>
    </Screen>
  );
}
