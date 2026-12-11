import { pol } from "@/lib/frost";
// The host's sign-up sheet for an event: everyone in, then the waitlist, with whether they signed the waiver, paid,
// came, and which bus they're on. Settings for the waiver and the trip (buses, who gets the trip sheet), a CSV,
// and the trip sheet sent to campus safety.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Linking, Platform, Pressable, ScrollView, Share, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Avatar, Button, Empty, Field, Loading, Row, Screen, Sheet, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";

type Filter = "in" | "wait" | "nowaiver" | "unpaid";
const esc = (x: unknown) => `"${String(x ?? "").replace(/"/g, '""')}"`;

export default function SignupSheetScreen() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery({ queryKey: ["signupSheet", id], queryFn: () => api.signupSheet(id) });
  const [filter, setFilter] = useState<Filter>("in");
  const [busFor, setBusFor] = useState<api.SignupRow | null>(null);
  const [settings, setSettings] = useState(false);
  const d = q.data;
  if (q.isLoading) return <Screen title="sign-up sheet"><Loading /></Screen>;
  if (!d) return <Screen title="sign-up sheet"><Empty title="hosts only" /></Screen>;
  const rows = d.rows;
  const inn = rows.filter((r) => !r.waitlisted), wait = rows.filter((r) => r.waitlisted);
  const groups: Record<Filter, api.SignupRow[]> = { in: inn, wait, nowaiver: d.waiver ? inn.filter((r) => !r.waiver_at) : [], unpaid: d.ticket_cents ? inn.filter((r) => r.paid !== "paid" && r.paid !== "agreed" && r.paid !== "submitted") : [] };
  const buses = d.trip?.buses ?? [];
  const csv = () => [["name", "class", "email", "status", "bus", "waiver signed as", "waiver signed at", "emergency contact", "paid", "came", "note"].map(esc).join(","),
    ...rows.map((r) => [r.full_name, r.class_year ?? "", r.email ?? "", r.waitlisted ? (r.offered_until ? "offered a spot" : "waitlist") : "in", r.bus ?? "", r.waiver_name ?? "", r.waiver_at ? new Date(r.waiver_at).toLocaleString("en-US") : "",
      r.emergency ?? "", r.paid ?? "", r.came ? "yes" : "", r.note ?? ""].map(esc).join(","))].join("\n");
  const fname = `${d.title.replace(/[^A-Za-z0-9]+/g, "-")}-sheet-${new Date().toISOString().slice(0, 10)}.csv`;
  const download = async () => {
    const text = csv();
    if (Platform.OS === "web") { const a = document.createElement("a"); a.href = "data:text/csv;charset=utf-8," + encodeURIComponent(text); a.download = fname; document.body.appendChild(a); a.click(); a.remove(); toast(`${fname} downloaded`); }
    else await Share.share({ message: text, title: fname });
  };
  // the trip sheet as an email: who's going, on which bus, and who to call
  const sendSafety = () => {
    const to = d.trip?.safety_email ?? "";
    const when = new Date(d.starts_at).toLocaleString("en-US", { weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" });
    const lines = inn.map((r) => `${r.full_name}${r.class_year ? ` ('${String(r.class_year).slice(2)})` : ""}${r.bus ? ` · ${r.bus}` : ""}${r.emergency ? ` · emergency: ${r.emergency}` : ""}${d.waiver ? (r.waiver_at ? " · waiver signed" : " · NO WAIVER") : ""}`);
    const body = `Trip sheet: ${d.title}\n${when}\n${inn.length} going${buses.length ? ` on ${buses.length} ${buses.length === 1 ? "bus" : "buses"}` : ""}\n\n${lines.join("\n")}\n\nSent from rally.`;
    Linking.openURL(`mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(`Trip sheet: ${d.title}`)}&body=${encodeURIComponent(body)}`).catch(() => toast("couldn't open your email app · download the sheet instead"));
  };
  const busCount = (name: string) => inn.filter((r) => r.bus === name).length;
  const setBus = async (r: api.SignupRow, bus: string | null) => { try { await api.signupSetBus(id, r.user_id, bus); setBusFor(null); qc.invalidateQueries({ queryKey: ["signupSheet", id] }); } catch (e) { toast(friendlyError(e)); } };
  const shown = groups[filter];
  return (
    <Screen title={`sheet · ${d.title}`} right={<Pressable accessibilityLabel="Sheet settings" hitSlop={8} onPress={() => setSettings(true)}><Icon name="gear" size={20} color={c.ink} /></Pressable>}>
      <Row gap={8} style={{ flexWrap: "wrap" }}>
        {[[`${inn.length}${d.capacity ? ` / ${d.capacity}` : ""}`, "in"], [wait.length, "waitlist"], ...(d.waiver ? [[inn.filter((r) => r.waiver_at).length, "waivers"]] : []), ...(d.ticket_cents ? [[inn.length - groups.unpaid.length, "paid"]] : [])].map(([n, l]) => (
          <View key={String(l)} style={{ flex: 1, minWidth: 74, padding: 10, borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}><T size={20} weight="display">{n}</T><T size={12} weight="bold" color={c.muted2}>{l}</T></View>
        ))}
      </Row>
      {buses.length ? <Row gap={6} style={{ flexWrap: "wrap" }}>{buses.map((b) => <View key={b.name} style={{ height: 28, paddingHorizontal: 10, borderRadius: 14, justifyContent: "center", backgroundColor: busCount(b.name) > b.seats && b.seats ? c.pink : c.soft }}><T size={12.5} weight="bold">{b.name} · {busCount(b.name)}{b.seats ? `/${b.seats}` : ""}</T></View>)}</Row> : null}
      <Row gap={8}>
        <View style={{ flex: 1 }}><Button kind="soft" icon="box" label="download csv" onPress={download} /></View>
        {d.trip ? <View style={{ flex: 1 }}><Button kind="soft" icon="mail" label="trip sheet → safety" onPress={() => (d.trip?.safety_email ? sendSafety() : setSettings(true))} /></View> : null}
      </Row>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {([["in", `in · ${inn.length}`], ["wait", `waitlist · ${wait.length}`], ...(d.waiver ? [["nowaiver", `no waiver · ${groups.nowaiver.length}`]] : []), ...(d.ticket_cents ? [["unpaid", `unpaid · ${groups.unpaid.length}`]] : [])] as [Filter, string][]).map(([k, l]) => (
          <Pressable key={k} onPress={() => setFilter(k)} style={{ height: 32, paddingHorizontal: 12, borderRadius: 16, justifyContent: "center", ...pol(c, filter === k ? c.ink : c.soft)}}><T size={13} weight="bold" color={filter === k ? c.bg : c.ink}>{l}</T></Pressable>
        ))}
      </ScrollView>
      {filter === "wait" && wait.length ? <T size={12} color={c.muted2}>when someone drops, the next person is offered the spot and has 12 hours to take it, then it moves on.</T> : null}
      {!shown.length ? <Empty quiet title="nobody here" /> : shown.map((r, i) => (
        <View key={r.user_id} style={{ padding: 12, gap: 6, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
          <Row gap={10}>
            {filter === "wait" ? <T size={14} weight="display" color={c.muted2} style={{ width: 20 }}>{i + 1}</T> : null}
            <Pressable onPress={() => router.push(`/u/${r.user_id}` as never)}><Avatar name={r.full_name} path={r.avatar_path} id={r.user_id} size={36} /></Pressable>
            <View style={{ flex: 1, minWidth: 0 }}>
              <T size={14.5} weight="black" asis lines={1}>{r.full_name}</T>
              <T size={12} color={c.muted2} asis lines={1}>{[r.class_year ? `'${String(r.class_year).slice(2)}` : null, r.first_time ? "first time" : null, r.offered_until ? "offered a spot" : null].filter(Boolean).join(" · ") || r.email}</T>
            </View>
            {d.trip || buses.length ? <Pressable hitSlop={8} onPress={() => setBusFor(r)} style={{ height: 28, paddingHorizontal: 10, borderRadius: 14, justifyContent: "center", ...pol(c, r.bus ? c.blue : c.soft)}}><T size={12} weight="bold">{r.bus ?? "+ bus"}</T></Pressable> : null}
          </Row>
          <Row gap={6} style={{ flexWrap: "wrap" }}>
            {d.waiver ? <View style={{ height: 22, paddingHorizontal: 8, borderRadius: 11, justifyContent: "center", backgroundColor: r.waiver_at ? c.sage : c.pink }}><T size={11.5} weight="bold" color={r.waiver_at ? c.sageInk : c.pinkInk}>{r.waiver_at ? `waiver · ${r.waiver_name}` : "no waiver"}</T></View> : null}
            {d.ticket_cents ? <View style={{ height: 22, paddingHorizontal: 8, borderRadius: 11, justifyContent: "center", backgroundColor: r.paid === "paid" || r.paid === "agreed" || r.paid === "submitted" ? c.sage : c.soft }}><T size={11.5} weight="bold">{r.paid === "paid" || r.paid === "agreed" || r.paid === "submitted" ? "paid" : r.paid ? "says paid" : "unpaid"}</T></View> : null}
            {r.came ? <View style={{ height: 22, paddingHorizontal: 8, borderRadius: 11, justifyContent: "center", backgroundColor: c.blue }}><T size={11.5} weight="bold">came</T></View> : null}
          </Row>
          {r.emergency ? <T size={12.5} color={c.muted2} asis>emergency · {r.emergency}</T> : null}
          {r.note ? <T size={13} asis>{r.note}</T> : null}
        </View>
      ))}
      <Sheet open={!!busFor} onClose={() => setBusFor(null)} title={busFor ? `${busFor.full_name.split(" ")[0]}'s bus` : ""}>
        {buses.map((b) => <Button key={b.name} kind={busFor?.bus === b.name ? "ink" : "soft"} label={`${b.name} · ${busCount(b.name)}${b.seats ? ` of ${b.seats}` : ""}`} onPress={() => busFor && setBus(busFor, b.name)} />)}
        {!buses.length ? <T size={13.5} color={c.muted2}>add buses in the sheet's settings first</T> : null}
        {busFor?.bus ? <Button kind="outline" label="no bus" onPress={() => busFor && setBus(busFor, null)} /> : null}
      </Sheet>
      {settings ? <SheetSettings eventId={id} d={d} onClose={() => { setSettings(false); qc.invalidateQueries({ queryKey: ["signupSheet", id] }); qc.invalidateQueries({ queryKey: ["event", id] }); }} /> : null}
    </Screen>
  );
}

/** The waiver people agree to, and whether it's a trip: its buses, and who gets the trip sheet. */
function SheetSettings({ eventId, d, onClose }: { eventId: string; d: api.SignupSheetData; onClose: () => void }) {
  const c = useColors();
  const toast = useToast();
  const [waiver, setWaiver] = useState(d.waiver ?? "");
  const [trip, setTrip] = useState(!!d.trip);
  const [buses, setBuses] = useState(d.trip?.buses.length ? d.trip.buses.map((b) => ({ name: b.name, seats: String(b.seats || "") })) : [{ name: "bus 1", seats: "" }]);
  const [email, setEmail] = useState(d.trip?.safety_email ?? "");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (trip && !buses.length) setBuses([{ name: "bus 1", seats: "" }]); }, [trip, buses.length]);
  const save = async () => {
    setBusy(true);
    try {
      await api.eventTripSave(eventId, waiver, trip ? { buses: buses.filter((b) => b.name.trim()).map((b) => ({ name: b.name.trim(), seats: Number(b.seats) || 0 })), safety_email: email.trim() || null } : null);
      toast("saved"); onClose();
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  return (
    <Sheet open onClose={onClose} title="sheet settings" sub="changes apply to people who sign up from now on">
      <View style={{ gap: 12 }}>
        <Field label="waiver (people type their name to agree)" value={waiver} onChangeText={setWaiver} multiline maxLength={3000} placeholder="leave empty for no waiver" />
        <Pressable accessibilityRole="switch" accessibilityState={{ checked: trip }} onPress={() => setTrip(!trip)} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 }}>
          <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: trip ? c.ink : c.line, backgroundColor: trip ? c.ink : "transparent", alignItems: "center", justifyContent: "center" }}>{trip ? <Icon name="check" size={13} color={c.bg} stroke={3} /> : null}</View>
          <View style={{ flex: 1 }}><T size={14.5} weight="bold">it's a trip</T><T size={12.5} color={c.muted2}>people add an emergency contact, you put them on buses, and you can send the trip sheet</T></View>
        </Pressable>
        {trip ? (
          <>
            {buses.map((b, i) => (
              <Row key={i} gap={8}>
                <View style={{ flex: 2 }}><Field value={b.name} onChangeText={(v) => setBuses(buses.map((x, j) => (j === i ? { ...x, name: v } : x)))} maxLength={40} placeholder="bus 1" /></View>
                <View style={{ flex: 1 }}><Field value={b.seats} onChangeText={(v) => setBuses(buses.map((x, j) => (j === i ? { ...x, seats: v.replace(/\D/g, "") } : x)))} keyboardType="numeric" maxLength={3} placeholder="seats" /></View>
                <Pressable accessibilityLabel="Remove bus" hitSlop={8} onPress={() => setBuses(buses.filter((_, j) => j !== i))}><Icon name="close" size={14} color={c.muted2} /></Pressable>
              </Row>
            ))}
            {buses.length < 12 ? <Button small kind="soft" icon="plus" label="add a bus" onPress={() => setBuses([...buses, { name: `bus ${buses.length + 1}`, seats: "" }])} /> : null}
            <Field label="send the trip sheet to" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" maxLength={200} placeholder="campus safety's email" />
          </>
        ) : null}
        <Button label="save" loading={busy} onPress={save} />
      </View>
    </Sheet>
  );
}
