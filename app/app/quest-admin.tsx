// Admin: make, edit and delete quests. A quest is a title, a cover, how long it runs, and its stops (places).
// Stops need to be on the map so people can check in at them; any that aren't can be found by address here.
import { Image } from "expo-image";
import { polished } from "@/lib/frost";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Button, Empty, Loading, Row, Screen, Segmented, Sheet, T, useToast } from "@/components/ui";
import { useIsAdmin } from "@/hooks/data";
import * as api from "@/lib/api";
import { friendlyError, publicUrl, uploadImage } from "@/lib/supabase";
import { fonts, useColors, rad, fx } from "@/lib/theme";

const LENGTHS: [string, number | null][] = [["1 week", 7], ["2 weeks", 14], ["30 days", 30], ["60 days", 60], ["no end", null]];
const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" }).toLowerCase() : "no end");

export default function QuestAdmin() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const admin = useIsAdmin();
  if (admin.isLoading) return <Screen title="quests"><Loading /></Screen>;
  if (!admin.data) return <Screen title="quests"><Empty quiet title="admins only" /></Screen>;
  return id ? <Editor id={id === "new" ? null : id} /> : <All />;
}

function All() {
  const c = useColors();
  const q = useQuery({ queryKey: ["adminQuests"], queryFn: api.adminQuests });
  const now = Date.now();
  return (
    <Screen title="quests">
      <Schedule />
      <T size={17} weight="display" style={{ marginTop: 6 }}>every quest</T>
      <Button icon="plus" label="new quest" onPress={() => router.push("/quest-admin?id=new" as never)} />
      {q.isLoading ? <Loading /> : !(q.data ?? []).length ? <Empty quiet title="no quests yet" /> : (q.data ?? []).map((x) => {
        const over = x.ends_at && new Date(x.ends_at).getTime() < now;
        return (
          <Pressable key={x.id} onPress={() => router.push(`/quest-admin?id=${x.id}` as never)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 10, borderRadius: rad.lg, backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: c.div })}>
            <View style={{ width: 54, height: 54, borderRadius: rad.md, overflow: "hidden", backgroundColor: c.rose }}>{publicUrl("media", x.cover_path) ? <Image source={{ uri: publicUrl("media", x.cover_path)! }} style={{ flex: 1 }} contentFit="cover" /> : null}</View>
            <View style={{ flex: 1 }}>
              <T size={15.5} weight="black" asis lines={1}>{x.title}</T>
              <T size={12.5} color={x.hidden ? c.roseInk : c.muted2}>{x.hidden ? "draft · only admins see it" : over ? `ended ${day(x.ends_at)}` : `live · ends ${day(x.ends_at)}`}</T>
            </View>
            <Icon name="chevron" size={14} color={c.muted} />
          </Pressable>
        );
      })}
    </Screen>
  );
}

function Editor({ id }: { id: string | null }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const all = useQuery({ queryKey: ["adminQuests"], queryFn: api.adminQuests });
  const places = useQuery({ queryKey: ["localPlaces"], queryFn: api.localPlaces });
  const [f, setF] = useState<Partial<api.QuestRow>>({ title: "", blurb: "", verb: "rate", hidden: true, cover_path: null, ends_at: new Date(Date.now() + 30 * 864e5).toISOString() });
  const [stops, setStops] = useState<string[]>([]);
  const [find, setFind] = useState("");
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const [locating, setLocating] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(!id);
  useEffect(() => {
    if (!id || loaded || !all.data) return;
    const x = all.data.find((y) => y.id === id); if (!x) return;
    setF(x); api.adminQuestStops(id).then((s) => { setStops(s.map((y) => y.place_id)); setLoaded(true); }).catch(() => setLoaded(true));
  }, [id, all.data, loaded]);
  const byId = new Map((places.data ?? []).map((p) => [p.id, p]));
  const hits = find.trim().length >= 2 ? (places.data ?? []).filter((p) => !stops.includes(p.id) && `${p.name} ${p.kind ?? ""} ${p.tags.join(" ")}`.toLowerCase().includes(find.trim().toLowerCase())).slice(0, 6) : [];
  const move = (i: number, by: number) => setStops((s) => { const n = [...s]; const j = i + by; if (j < 0 || j >= n.length) return s; [n[i], n[j]] = [n[j], n[i]]; return n; });
  const input = { minHeight: 48, borderRadius: rad.md, paddingHorizontal: 12, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, fontSize: 16, color: c.ink, fontFamily: fonts.body } as const;
  // put a stop on the map from its name and address (OpenStreetMap)
  const locate = async (p: api.LocalPlace) => {
    setLocating(p.id);
    try {
      const q = [p.name, /\d/.test(p.area ?? "") ? p.area : null, "Troy NY"].filter(Boolean).join(" ");
      const r = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&lat=42.73&lon=-73.68&limit=1`).then((x) => x.json());
      const ft = r.features?.[0];
      if (!ft) { toast("couldn't find it · try adding the street address to the place"); return; }
      const [lng, lat] = ft.geometry.coordinates;
      await api.setPlaceLocation(p.id, lat, lng);
      qc.invalidateQueries({ queryKey: ["localPlaces"] });
      toast(`on the map · ${[ft.properties.street, ft.properties.city].filter(Boolean).join(", ")}`);
    } catch (e) { toast(friendlyError(e)); } finally { setLocating(null); }
  };
  const save = async () => {
    if ((f.title ?? "").trim().length < 3) { toast("give it a title"); return; }
    if (stops.length < 2) { toast("add at least two stops"); return; }
    setBusy(true);
    try {
      const qid = await api.saveQuest({ ...f, title: f.title!.trim() }, stops);
      ["adminQuests", "quests", "quest"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
      toast(f.hidden ? "saved as a draft" : "saved · it's live");
      router.replace(`/quest/${qid}`);
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  if (!loaded) return <Screen title="quest"><Loading /></Screen>;
  const cover = publicUrl("media", f.cover_path);
  const daysOut = f.ends_at ? Math.round((new Date(f.ends_at).getTime() - Date.now()) / 864e5) : null;
  return (
    <Screen title={id ? "edit quest" : "new quest"}>
      <Pressable accessibilityLabel="Change the cover" onPress={async () => {
        const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [16, 9], quality: 0.85 });
        if (r.canceled) return;
        try { setF({ ...f, cover_path: await uploadImage("media", r.assets[0].uri, "quests") }); } catch (e) { toast(friendlyError(e)); }
      }} style={{ height: 150, borderRadius: rad.lg, overflow: "hidden", backgroundColor: c.rose, alignItems: "center", justifyContent: "center" }}>
        {cover ? <Image source={{ uri: cover }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" /> : null}
        <View style={{ paddingHorizontal: 12, height: 32, borderRadius: rad.sm, backgroundColor: "rgba(255,253,246,0.9)", flexDirection: "row", alignItems: "center", gap: 6 }}><Icon name="camera" size={14} color={fx.ink} /><T size={13} weight="bold" color={fx.ink}>{cover ? "change cover" : "add a cover"}</T></View>
      </Pressable>
      <TextInput maxFontSizeMultiplier={1.3} value={f.title ?? ""} onChangeText={(v) => setF({ ...f, title: v })} maxLength={60} placeholder="title · every pizza in Troy" placeholderTextColor={c.ph} style={input} />
      <TextInput maxFontSizeMultiplier={1.3} value={f.blurb ?? ""} onChangeText={(v) => setF({ ...f, blurb: v })} maxLength={240} multiline placeholder="what to do and why it's fun" placeholderTextColor={c.ph} style={[input, { minHeight: 80, paddingTop: 12 }]} />
      <T size={13} weight="bold" color={c.muted2}>at each stop, people</T>
      <Segmented options={[["rate", "rate it 1 to 10"], ["visit", "just get there"]]} value={(f.verb ?? "rate") as "rate" | "visit"} onChange={(v) => setF({ ...f, verb: v })} />
      <T size={13} weight="bold" color={c.muted2}>runs for · {f.ends_at ? `ends ${day(f.ends_at)}` : "no end date"}</T>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {LENGTHS.map(([l, d]) => { const on = d == null ? !f.ends_at : daysOut === d; return (
          <Pressable key={l} onPress={() => setF({ ...f, ends_at: d == null ? null : new Date(new Date(f.starts_at ?? Date.now()).getTime() + d * 864e5).toISOString() })} style={{ height: 34, paddingHorizontal: 12, borderRadius: rad.sm, justifyContent: "center", backgroundColor: on ? c.ink : c.soft }}>
            <T size={13} weight="bold" color={on ? c.bg : c.ink}>{l}</T>
          </Pressable>
        ); })}
      </View>
      <Pressable accessibilityRole="switch" accessibilityState={{ checked: !f.hidden }} onPress={() => setF({ ...f, hidden: !f.hidden })} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
        <View style={{ flex: 1 }}><T size={15} weight="bold">{f.hidden ? "draft" : "live"}</T><T size={12.5} color={c.muted2}>{f.hidden ? "only admins can see it" : "everyone at your school sees it on campus"}</T></View>
        <View style={{ width: 46, height: 28, borderRadius: 14, padding: 3, backgroundColor: !f.hidden ? c.ink : c.line, alignItems: !f.hidden ? "flex-end" : "flex-start" }}><View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: fx.cream }} /></View>
      </Pressable>

      <T size={17} weight="display" style={{ marginTop: 6 }}>stops · {stops.length}</T>
      {stops.map((pid, i) => {
        const p = byId.get(pid);
        return (
          <View key={pid} style={{ flexDirection: "row", alignItems: "center", gap: 8, padding: 10, borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: p && p.lat == null ? c.pink : c.div }}>
            <T size={15} weight="display" color={c.muted2} style={{ width: 20 }}>{i + 1}</T>
            <View style={{ flex: 1, minWidth: 0 }}>
              <T size={15} weight="bold" asis lines={1}>{p?.name ?? "a place"}</T>
              {p && p.lat == null ? <T size={12} weight="bold" color={c.roseInk} onPress={() => locate(p)}>{locating === p.id ? "finding it…" : "not on the map yet · find it"}</T> : <T size={12} color={c.muted2} asis lines={1}>{p?.area}</T>}
            </View>
            <Pressable accessibilityLabel="Move up" hitSlop={6} onPress={() => move(i, -1)} style={{ padding: 4, transform: [{ rotate: "-90deg" }] }}><Icon name="chevron" size={13} color={i ? c.ink : c.line} /></Pressable>
            <Pressable accessibilityLabel="Move down" hitSlop={6} onPress={() => move(i, 1)} style={{ padding: 4, transform: [{ rotate: "90deg" }] }}><Icon name="chevron" size={13} color={i < stops.length - 1 ? c.ink : c.line} /></Pressable>
            <Pressable accessibilityLabel="Remove this stop" hitSlop={6} onPress={() => setStops((s) => s.filter((x) => x !== pid))} style={{ padding: 4 }}><Icon name="close" size={13} color={c.muted} /></Pressable>
          </View>
        );
      })}
      <TextInput maxFontSizeMultiplier={1.3} value={find} onChangeText={setFind} placeholder="add a stop · search places" placeholderTextColor={c.ph} style={input} />
      {hits.map((p) => (
        <Pressable key={p.id} onPress={() => { setStops((s) => [...s, p.id]); setFind(""); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderRadius: rad.md, ...(pressed ? { backgroundColor: c.press } : polished(c)) })}>
          <Icon name="plus" size={14} color={c.ink} /><View style={{ flex: 1 }}><T size={14.5} weight="bold" asis>{p.name}</T><T size={12} color={c.muted2} asis>{[p.kind, p.area].filter(Boolean).join(" · ")}</T></View>
        </Pressable>
      ))}
      {find.trim().length >= 2 && !hits.length ? <T size={12.5} color={c.muted2}>no place by that name · add it from the + button on campus first</T> : null}

      <Button label={id ? "save changes" : f.hidden ? "save draft" : "make it live"} loading={busy} onPress={save} />
      {id ? (
        <Button kind="soft" label={sure ? "tap again to delete it for good" : "delete this quest"} onPress={async () => {
          if (!sure) { setSure(true); setTimeout(() => setSure(false), 3000); return; }
          try { await api.deleteQuest(id); ["adminQuests", "quests", "quest"].forEach((k) => qc.invalidateQueries({ queryKey: [k] })); toast("deleted"); router.replace("/quest-admin" as never); } catch (e) { toast(friendlyError(e)); }
        }} />
      ) : null}
      <Row gap={6}><Icon name="pin" size={12} color={c.muted2} /><T size={12} color={c.muted2} style={{ flex: 1 }}>stops only count when someone is there, so each one needs to be on the map.</T></Row>
    </Screen>
  );
}

const longDay = (iso: string) => { const d = new Date(iso); return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }).toLowerCase(); };
const EVERY: [string, number][] = [["every week", 7], ["every 2 weeks", 14], ["every 3 weeks", 21], ["every month", 30]];
const MINS = [0, 25, 50, 100, 200];

/** The release list: quests line up once and one goes out every couple of weeks. Three days before each, the team gets
 *  a heads-up on home so they can swap or skip it. Nothing goes out while the school is under its minimum. */
function Schedule() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["questSchedule"], queryFn: api.questSchedule });
  const [adding, setAdding] = useState(false);
  const [settings, setSettings] = useState(false);
  const s = q.data;
  if (!s) return q.isLoading ? <Loading /> : null;
  const run = async (fn: () => Promise<unknown>, ok?: string) => { try { await fn(); if (ok) toast(ok); } catch (e) { toast(friendlyError(e)); } qc.invalidateQueries({ queryKey: ["questSchedule"] }); qc.invalidateQueries({ queryKey: ["adminQuests"] }); };
  const every = EVERY.find((e) => e[1] === s.every_days)?.[0] ?? `every ${s.every_days} days`;
  const line = s.holding === "paused" ? "paused · nothing goes out until you turn it back on"
    : s.holding === "empty" ? "the list is empty · add a draft below"
    : s.holding === "few" ? `holding · ${s.active} of ${s.min_active} active people this week`
    : `one ${every.replace("every ", "every ")} · next: ${s.next_at ? longDay(s.next_at) : "in a few days"}`;
  const small = (label: string, onPress: () => void, danger?: boolean) => <T size={12.5} weight="bold" color={danger ? c.danger : c.muted2} onPress={onPress} style={{ paddingVertical: 4 }}>{label}</T>;
  return (
    <View style={{ gap: 8 }}>
      <View style={{ padding: 12, gap: 4, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
        <Row gap={8}>
          <T size={17} weight="display" style={{ flex: 1 }}>release list · <T size={17} weight="display" asis>{s.school}</T></T>
          <T size={12.5} weight="bold" color={c.muted2} onPress={() => setSettings(true)}>settings</T>
        </Row>
        <T size={13} weight="bold" color={s.holding ? c.roseInk : c.muted2} asis>{line}</T>
        <T size={12} color={c.muted2}>you get a heads-up on home three days before each one, to swap or skip it.</T>
      </View>
      {s.queue.map((x, i) => (
        <View key={x.id} style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: i === 0 ? c.ink : c.div }}>
          <T size={15} weight="display" color={c.muted2} style={{ width: 20 }}>{i + 1}</T>
          <View style={{ flex: 1, minWidth: 0 }}>
            <T size={15} weight="bold" asis lines={1}>{x.title}</T>
            <T size={12} color={i === 0 ? c.ink : c.muted2} weight={i === 0 ? "bold" : undefined}>{i === 0 ? (s.next_at && !s.holding ? `goes out ${longDay(s.next_at)} · ${x.stops} stops` : `next up · ${x.stops} stops`) : `${x.stops} stops`}</T>
            <Row gap={12}>
              {i === 0 ? small("skip", () => run(api.questQueueSkip, "skipped · it's at the back now")) : null}
              {small("put out now", () => run(() => api.questReleaseNow(x.id), "it's live"))}
              {small("take off", () => run(() => api.questQueueRemove(x.id), "off the list · still a draft"), true)}
            </Row>
          </View>
          <Pressable accessibilityLabel="Move up" hitSlop={6} onPress={() => run(() => api.questQueueMove(x.id, -1))} style={{ padding: 4, transform: [{ rotate: "-90deg" }] }}><Icon name="chevron" size={13} color={i ? c.ink : c.line} /></Pressable>
          <Pressable accessibilityLabel="Move down" hitSlop={6} onPress={() => run(() => api.questQueueMove(x.id, 1))} style={{ padding: 4, transform: [{ rotate: "90deg" }] }}><Icon name="chevron" size={13} color={i < s.queue.length - 1 ? c.ink : c.line} /></Pressable>
        </View>
      ))}
      <Button kind="soft" icon="plus" label={s.drafts.length ? "add a draft to the list" : "no drafts to add · make a new quest below"} disabled={!s.drafts.length} onPress={() => setAdding(true)} />
      {s.released.length ? <T size={12} color={c.muted2} asis>last out: {s.released.slice(0, 3).map((r) => `${r.title} (${longDay(r.released_at)}${r.by_hand ? ", by hand" : ""})`).join(" · ")}</T> : null}
      <Sheet open={adding} onClose={() => setAdding(false)} title="add to the list" sub="it goes to the end. drafts need two stops">
        {s.drafts.map((d) => (
          <Pressable key={d.id} onPress={() => { setAdding(false); void run(() => api.questQueueAdd(d.id), "on the list"); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderRadius: rad.md, ...(pressed ? { backgroundColor: c.press } : polished(c)) })}>
            <Icon name="plus" size={14} color={c.ink} /><T size={14.5} weight="bold" asis style={{ flex: 1 }} lines={1}>{d.title}</T><T size={12} color={c.muted2}>{d.stops} stops</T>
          </Pressable>
        ))}
      </Sheet>
      <Sheet open={settings} onClose={() => setSettings(false)} title="release settings">
        <T size={13} weight="bold" color={c.muted2}>how often</T>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {EVERY.map(([l, d]) => { const on = s.every_days === d; return <Pressable key={l} onPress={() => run(() => api.questScheduleSet({ every: d }))} style={{ height: 34, paddingHorizontal: 12, borderRadius: rad.sm, justifyContent: "center", backgroundColor: on ? c.ink : c.soft }}><T size={13} weight="bold" color={on ? c.bg : c.ink}>{l}</T></Pressable>; })}
        </View>
        <T size={13} weight="bold" color={c.muted2}>hold until this many people were active in a week · now {s.active}</T>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {MINS.map((m) => { const on = s.min_active === m; return <Pressable key={m} onPress={() => run(() => api.questScheduleSet({ min: m }))} style={{ height: 34, paddingHorizontal: 12, borderRadius: rad.sm, justifyContent: "center", backgroundColor: on ? c.ink : c.soft }}><T size={13} weight="bold" color={on ? c.bg : c.ink}>{m ? String(m) : "don't hold"}</T></Pressable>; })}
        </View>
        <Button kind={s.paused ? "ink" : "soft"} label={s.paused ? "turn releases back on" : "pause releases"} onPress={() => run(() => api.questScheduleSet({ paused: !s.paused }), s.paused ? "releases are on" : "paused")} />
      </Sheet>
    </View>
  );
}
