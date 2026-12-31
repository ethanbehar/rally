import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import { router } from "expo-router";
import { useState } from "react";
import { Platform, Pressable, TextInput, View } from "react-native";
import { Icon } from "@/components/Icon";
import { SaveField } from "@/components/SaveField";
import { Avatar, Button, Empty, Loading, Row, Screen, Sheet, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { fonts, rad, useColors } from "@/lib/theme";

const DAY = 86400e3;
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const at = (day: string) => new Date(day + "T12:00:00");
const nice = (day: string) => at(day).toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric" }).toLowerCase();
/** "feb 14", "2/14", "2027-02-14" → a day. A date already gone this year means next year. */
function readDay(text: string): string | null {
  const t = text.trim().toLowerCase(); if (!t) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const now = new Date(), y = now.getFullYear();
  const md = t.match(/^(\d{1,2})[\/.-](\d{1,2})$/);
  let d = md ? new Date(y, Number(md[1]) - 1, Number(md[2])) : new Date(`${t} ${y}`);
  if (isNaN(d.getTime())) return null;
  if (d.getTime() < now.getTime() - 90 * DAY) d = new Date(d.getFullYear() + 1, d.getMonth(), d.getDate());
  return iso(d);
}
/** the first number in "$280", "280 + tip", "$1,200" */
const dollars = (s: string | null) => { const m = (s ?? "").replace(/,/g, "").match(/\d+(\.\d+)?/); return m ? Number(m[0]) : 0; };

/** A calendar file for one gig, so it can go into Google or Apple Calendar (all-day on its date). */
function calendarFile(g: api.Gig) {
  const d = g.day!.replace(/-/g, ""), next = iso(new Date(at(g.day!).getTime() + DAY)).replace(/-/g, "");
  const esc = (s: string) => s.replace(/([,;\\])/g, "\\$1").replace(/\n/g, "\\n");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//rally//gigs//EN", "BEGIN:VEVENT", `UID:${g.id}@rallyu.app`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`,
    `DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${next}`, `SUMMARY:${esc(`${g.event_type ?? "gig"} · ${g.name}`)}`,
    g.location ? `LOCATION:${esc(g.location)}` : "", `DESCRIPTION:${esc([g.hours, g.price ?? g.budget, g.contact, g.note].filter(Boolean).join(" · "))}`, "END:VEVENT", "END:VCALENDAR"].filter(Boolean);
  return lines.join("\r\n");
}

/** A creator's tracker: every booking request and gig in one place. New ones to answer, what's coming up, what's done
 *  and whether it's been paid, with the price agreed and a private note on each. Only the creator ever sees this. */
export default function Gigs() {
  const c = useColors();
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: ["creatorGigs"], queryFn: api.creatorGigs });
  const [openId, setOpenId] = useState<string | null>(null);
  const [add, setAdd] = useState<{ name: string; day: string; event_type: string; location: string; hours: string; price: string } | null>(null);
  const [showPassed, setShowPassed] = useState(false);
  const [busy, setBusy] = useState(false);
  const gigs = q.data ?? [];
  const g = gigs.find((x) => x.id === openId) ?? null;
  const today = iso(new Date());
  const fresh = gigs.filter((x) => x.status === "requested");
  const coming = gigs.filter((x) => x.status === "booked" && (!x.day || x.day >= today));
  const done = gigs.filter((x) => x.status === "done" || (x.status === "booked" && !!x.day && x.day < today)).reverse();
  const passed = gigs.filter((x) => x.status === "passed");
  const booked$ = coming.reduce((n, x) => n + dollars(x.price ?? x.budget), 0), owed$ = done.filter((x) => !x.paid).reduce((n, x) => n + dollars(x.price ?? x.budget), 0);
  const box = { height: 46, borderRadius: rad.sm, backgroundColor: c.soft, paddingHorizontal: 12, fontSize: 16, fontFamily: fonts.body, color: c.ink } as const;
  const refresh = () => qc.invalidateQueries({ queryKey: ["creatorGigs"] });
  const save = async (id: string, patch: Parameters<typeof api.gigSave>[1], said?: string, close = false) => {
    setBusy(true);
    try { await api.gigSave(id, patch); await refresh(); if (said) toast(said); if (close) setOpenId(null); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  const row = (x: api.Gig) => (
    <Pressable key={x.id} accessibilityRole="button" onPress={() => setOpenId(x.id)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 60, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: c.div, opacity: pressed ? 0.7 : 1 })}>
      <View style={{ width: 46, alignItems: "center" }}>
        {x.day ? (<><T size={11} weight="black" color={c.muted2}>{at(x.day).toLocaleDateString("en", { month: "short" }).toLowerCase()}</T><T size={20} weight="display">{at(x.day).getDate()}</T></>) : <T size={11.5} weight="bold" color={c.muted2}>no date</T>}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T size={15.5} weight="bold" asis lines={1}>{x.name}</T>
        <T size={13} color={c.muted2} asis lines={1}>{[x.event_type, x.location, x.hours].filter(Boolean).join(" · ") || (x.manual ? "added by you" : "no details yet")}</T>
      </View>
      <View style={{ alignItems: "flex-end", gap: 2 }}>
        {x.price ?? x.budget ? <T size={14.5} weight="bold" asis>{x.price ?? x.budget}</T> : null}
        {x.status === "done" || (x.status === "booked" && x.day && x.day < today) ? <T size={11.5} weight="black" color={x.paid ? c.muted2 : c.roseInk}>{x.paid ? "paid" : "not paid yet"}</T> : null}
      </View>
    </Pressable>
  );
  const section = (title: string, list: api.Gig[], empty?: string) => (list.length || empty ? (
    <View>
      <T size={13} weight="black" color={c.muted2} style={{ marginBottom: 2 }}>{title}{list.length ? ` · ${list.length}` : ""}</T>
      {list.length ? list.map(row) : <T size={13.5} color={c.muted2} style={{ paddingVertical: 10 }}>{empty}</T>}
    </View>
  ) : null);

  return (
    <Screen title="gigs" right={<T size={14} weight="bold" color={c.roseInk} onPress={() => setAdd({ name: "", day: "", event_type: "", location: "", hours: "", price: "" })}>add one</T>}>
      {q.isLoading ? <Loading /> : !gigs.length ? (
        <Empty title="no gigs yet" sub="requests from your page land here. add one you booked somewhere else to keep them all in one place" action="add a gig" onAction={() => setAdd({ name: "", day: "", event_type: "", location: "", hours: "", price: "" })} />
      ) : (
        <>
          {booked$ || owed$ ? <T size={13.5} color={c.muted2} asis>{[booked$ ? `$${booked$} coming up` : null, owed$ ? `$${owed$} not paid yet` : null].filter(Boolean).join(" · ")}</T> : null}
          {section("new", fresh)}
          {section("coming up", coming, "nothing booked yet")}
          {section("done", done)}
          {passed.length ? (showPassed ? section("passed", passed) : <Pressable accessibilityRole="button" onPress={() => setShowPassed(true)} style={{ minHeight: 40, justifyContent: "center" }}><T size={13} weight="bold" color={c.muted2}>passed · {passed.length}</T></Pressable>) : null}
        </>
      )}

      <Sheet open={!!g} onClose={() => setOpenId(null)} title={g?.name ?? ""} sub={g ? [g.day ? nice(g.day) : "no date", g.status === "requested" ? "new" : g.status].join(" · ") : undefined}>
        {g ? (
          <View style={{ gap: 14 }}>
            <Row gap={10}>
              {g.user_id ? <Avatar name={g.name} path={g.avatar_path} id={g.user_id} size={38} /> : null}
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                {([["event", g.event_type], ["where", g.location], ["hours", g.hours], ["their budget", g.budget]] as const).filter(([, v]) => v).map(([l, v]) => (
                  <T key={l} size={14} asis><T size={14} color={c.muted2}>{l} </T>{v}</T>
                ))}
                {g.note ? <T size={14} color={c.muted2} asis style={{ marginTop: 4 }}>"{g.note}"</T> : null}
              </View>
            </Row>
            {g.thread_id ? <Button kind="soft" icon="chat" label="open the chat" onPress={() => { setOpenId(null); router.push(`/chat/${g.thread_id}` as never); }} />
              : g.contact ? <Button kind="soft" icon="copy" label={g.contact} asis onPress={async () => { try { await Clipboard.setStringAsync(g.contact!); toast("copied · they have no rally account, so reply there"); } catch { toast(g.contact!); } }} /> : null}
            <View style={{ gap: 5 }}>
              <T size={12} weight="black" color={c.muted2}>price agreed</T>
              <SaveField key={"p" + g.id} accessibilityLabel="Price agreed" value={g.price ?? ""} onSave={(t) => save(g.id, { price: t })} placeholder={g.budget ?? "$250"} placeholderTextColor={c.ph} maxLength={40} style={box} />
            </View>
            <View style={{ gap: 5 }}>
              <T size={12} weight="black" color={c.muted2}>your notes · only you see these</T>
              <SaveField key={"n" + g.id} accessibilityLabel="Your notes" value={g.creator_note ?? ""} onSave={(t) => save(g.id, { creator_note: t })} multiline maxLength={1000} placeholder="set list, load-in, who to ask for" placeholderTextColor={c.ph} style={{ ...box, height: 84, paddingTop: 12, textAlignVertical: "top" }} />
            </View>
            <Row gap={8} style={{ flexWrap: "wrap" }}>
              {g.status === "requested" ? <Button label="book it" style={{ flex: 1 }} loading={busy} onPress={() => save(g.id, { status: "booked" }, "booked · the day is marked on your page")} /> : null}
              {g.status === "booked" ? <Button label="it's done" style={{ flex: 1 }} loading={busy} onPress={() => save(g.id, { status: "done" }, "done")} /> : null}
              {g.status === "done" || g.status === "booked" ? <Button kind="soft" label={g.paid ? "paid · undo" : "got paid"} style={{ flex: 1 }} loading={busy} onPress={() => save(g.id, { paid: !g.paid }, g.paid ? "marked not paid" : "paid")} /> : null}
              {g.status === "requested" || g.status === "booked" ? <Button kind="outline" label="pass" loading={busy} onPress={() => save(g.id, { status: "passed" }, "passed", true)} /> : null}
              {g.status === "passed" ? <Button kind="soft" label="bring it back" style={{ flex: 1 }} loading={busy} onPress={() => save(g.id, { status: "requested" })} /> : null}
            </Row>
            <Row gap={8} style={{ flexWrap: "wrap" }}>
              {g.day && Platform.OS === "web" ? <Button small kind="soft" icon="cal" label="add to my calendar" onPress={() => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([calendarFile(g)], { type: "text/calendar" })); a.download = "gig.ics"; document.body.appendChild(a); a.click(); a.remove(); }} /> : null}
              {/* only if it's open to people: the show gets the event and place, never the client's name or the price */}
              {g.day && g.day >= today && g.status === "booked" ? <Button small kind="soft" icon="megaphone" label="post it as an event" onPress={() => { setOpenId(null); router.push({ pathname: "/compose", params: { kind: "event", creator: "1", title: g.event_type ?? "", day: g.day!, at: g.hours ?? "", place: g.location ?? "" } } as never); }} /> : null}
              {g.manual ? <Button small kind="soft" label="remove" onPress={async () => { try { await api.gigRemove(g.id); setOpenId(null); refresh(); } catch (e) { toast(friendlyError(e)); } }} /> : null}
            </Row>
          </View>
        ) : null}
      </Sheet>

      <Sheet open={!!add} onClose={() => setAdd(null)} title="add a gig" sub="one you booked somewhere else"
        footer={<Button label="add" loading={busy} disabled={!add || add.name.trim().length < 2 || (!!add.day.trim() && !readDay(add.day))} onPress={async () => {
          if (!add) return; setBusy(true);
          try { await api.gigAdd({ ...add, day: readDay(add.day) }); setAdd(null); await refresh(); toast("added"); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
        }} />}>
        {add ? (
          <View style={{ gap: 12 }}>
            {([["who it's for", "name", "delta phi formal"], ["date", "day", "feb 14"], ["event", "event_type", "formal"], ["where", "location", "the armory"], ["hours", "hours", "8pm to midnight"], ["price", "price", "$250"]] as const).map(([l, k, ph]) => (
              <View key={k} style={{ gap: 5 }}>
                <T size={12} weight="black" color={c.muted2}>{l}{k === "day" && add.day.trim() ? ` · ${readDay(add.day) ? nice(readDay(add.day)!) : "try feb 14 or 2/14"}` : ""}</T>
                <TextInput accessibilityLabel={l} value={add[k]} onChangeText={(t) => setAdd({ ...add, [k]: t })} placeholder={ph} placeholderTextColor={c.ph} maxLength={k === "name" || k === "location" ? 80 : 40} style={box} />
              </View>
            ))}
          </View>
        ) : null}
      </Sheet>
    </Screen>
  );
}
