// Housing's roommates tab: a group that needs one more, people forming a group to go find a place, and someone on
// their own looking to join one. Every post says when, about what rent, and how you live; replies go to a DM.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Icon, type IconName } from "@/components/Icon";
import { Avatar, Button, Empty, Field, Loading, ModOnly, Row, Sheet, T, useCanModerate, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { ago } from "@/lib/format";
import { friendlyError, publicUrl } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";

const KINDS: { k: api.RoommateKind; label: string; sub: string; icon: IconName }[] = [
  { k: "need", label: "need one more", sub: "you have a place (or a group), and a room to fill", icon: "home" },
  { k: "forming", label: "forming a group", sub: "a few of you, looking for more to find a place with", icon: "people" },
  { k: "looking", label: "looking for a group", sub: "just you, looking for people to live with", icon: "search" },
];
/** the next few terms people sign for: this coming spring, summer and fall */
function terms() {
  const d = new Date(), y = d.getFullYear(), m = d.getMonth();
  const out: string[] = [];
  if (m < 4) out.push(`summer ${y}`, `fall ${y}`, `spring ${y + 1}`); else if (m < 8) out.push(`fall ${y}`, `spring ${y + 1}`, `summer ${y + 1}`); else out.push(`spring ${y + 1}`, `summer ${y + 1}`, `fall ${y + 1}`);
  return out;
}
const kindLine = (r: api.RoommatePost) => (r.kind === "need" ? `needs ${r.spots} more` : r.kind === "forming" ? `forming · ${r.spots} ${r.spots === 1 ? "spot" : "spots"}` : "looking for a group");

export function RoommatesTab() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const canMod = useCanModerate();
  const q = useQuery({ queryKey: ["roommates"], queryFn: api.roommates });
  const [filter, setFilter] = useState<"all" | api.RoommateKind>("all");
  const [posting, setPosting] = useState(false);
  const all = q.data ?? [];
  const list = filter === "all" ? all : all.filter((r) => r.kind === filter);
  const tone = (k: api.RoommateKind) => (k === "need" ? [c.sage, c.sageInk] : k === "forming" ? [c.butter, c.butterInk] : [c.pink, c.pinkInk]);
  const message = async (r: api.RoommatePost) => { try { router.push(`/chat/${await api.startDm(r.by.id)}` as never); } catch (e) { toast(friendlyError(e)); } };
  const close = async (r: api.RoommatePost, mod: boolean) => {
    try { if (mod) await api.modRemove("roommate", r.id); else await api.closeRoommate(r.id); qc.invalidateQueries({ queryKey: ["roommates"] }); toast(mod ? "taken down" : "closed. glad it worked out"); }
    catch (e) { toast(friendlyError(e)); }
  };
  return (
    <>
      <Pressable accessibilityRole="button" onPress={() => setPosting(true)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: rad.lg, backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: c.div })}>
        <View style={{ flexDirection: "row" }}>
          {KINDS.map((k, i) => <View key={k.k} style={{ width: 34, height: 34, borderRadius: 17, marginLeft: i ? -10 : 0, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: c.card, backgroundColor: tone(k.k)[0] }}><Icon name={k.icon} size={14} color={tone(k.k)[1]} /></View>)}
        </View>
        <View style={{ flex: 1 }}><T size={15} weight="black">post for roommates</T><T size={12.5} color={c.muted2}>need one more, forming a group, or looking for one</T></View>
        <Icon name="plus" size={16} color={c.ink} stroke={2.4} />
      </Pressable>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 6 }}>
        {([["all", `all${all.length ? ` · ${all.length}` : ""}`], ...KINDS.map((k) => [k.k, k.label])] as ["all" | api.RoommateKind, string][]).map(([k, label]) => (
          <Pressable key={k} accessibilityRole="button" accessibilityState={{ selected: filter === k }} onPress={() => setFilter(k)} style={{ height: 32, paddingHorizontal: 12, borderRadius: 16, justifyContent: "center", backgroundColor: filter === k ? c.ink : c.soft }}>
            <T size={13} weight="bold" color={filter === k ? c.bg : c.ink}>{label}</T>
          </Pressable>
        ))}
      </ScrollView>
      {q.isLoading ? <Loading /> : !list.length ? (
        <Empty title={filter === "all" ? "no roommate posts yet" : "none of these right now"} sub="need someone for your place, or people to find one with? post it here" action="post for roommates" onAction={() => setPosting(true)} />
      ) : list.map((r) => {
        const [bg, ink] = tone(r.kind);
        return (
          <View key={r.id} style={{ borderRadius: rad.lg, overflow: "hidden", backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
            {/* the place, when there is one, as the picture across the top */}
            {r.place ? (
              <Pressable onPress={() => router.push(`/housing/place/${r.place!.id}` as never)} style={{ height: 110, backgroundColor: c.soft }}>
                {publicUrl("media", r.place.photo) ? <Image source={{ uri: publicUrl("media", r.place.photo)! }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" transition={200} /> : <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}><Icon name="home" size={28} color={c.muted2} /></View>}
                <View style={{ position: "absolute", left: 10, bottom: 10, flexDirection: "row", alignItems: "center", gap: 6, height: 28, paddingHorizontal: 10, borderRadius: rad.sm, backgroundColor: "rgba(255,253,246,0.94)" }}>
                  <Icon name="pin" size={12} color={c.ink} /><T size={12.5} weight="black" asis lines={1}>{r.place.name}</T>{r.place.stars != null ? <T size={12.5} weight="black" color={c.butterInk}>★ {Number(r.place.stars).toFixed(1)}</T> : null}
                </View>
              </Pressable>
            ) : null}
            <View style={{ padding: 14, gap: 10 }}>
              <Row gap={10}>
                <Pressable onPress={() => router.push(`/u/${r.by.id}` as never)}><Avatar name={r.by.full_name} path={r.by.avatar_path} id={r.by.id} size={38} /></Pressable>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T size={14.5} weight="black" asis lines={1}>{r.mine ? "you" : r.by.full_name}</T>
                  <T size={12} color={c.muted2} asis lines={1}>{[r.by.class_year ? `'${String(r.by.class_year).slice(2)}` : null, r.by.major, ago(r.at)].filter(Boolean).join(" · ")}</T>
                </View>
                <View style={{ height: 26, paddingHorizontal: 9, borderRadius: 13, justifyContent: "center", backgroundColor: bg }}><T size={12} weight="black" color={ink}>{kindLine(r)}</T></View>
              </Row>
              <T size={15} asis style={{ lineHeight: 21 }}>{r.body}</T>
              <Row gap={6} style={{ flexWrap: "wrap" }}>
                {r.term ? <View style={{ flexDirection: "row", alignItems: "center", gap: 5, height: 26, paddingHorizontal: 9, borderRadius: rad.sm, backgroundColor: c.soft }}><Icon name="cal" size={11} color={c.ink} /><T size={12} weight="bold">{r.term}</T></View> : null}
                {r.budget_cents ? <View style={{ height: 26, paddingHorizontal: 9, borderRadius: rad.sm, justifyContent: "center", backgroundColor: c.soft }}><T size={12} weight="black" color={c.money}>${Math.round(r.budget_cents / 100)}/mo</T></View> : null}
                {r.tags.map((t) => <View key={t} style={{ height: 26, paddingHorizontal: 9, borderRadius: 13, justifyContent: "center", borderWidth: 1, borderColor: c.div }}><T size={12} weight="semi">{t}</T></View>)}
              </Row>
              {r.mine ? <Button kind="soft" icon="check" label="found someone · close it" onPress={() => close(r, false)} />
                : <Row gap={8}>
                    <View style={{ flex: 1 }}><Button icon="dm" label={`message ${r.by.full_name.split(" ")[0]}`} onPress={() => message(r)} /></View>
                    {canMod ? <Pressable accessibilityLabel="Take down, mods only" onPress={() => close(r, true)} style={{ height: 44, paddingHorizontal: 10, borderRadius: rad.md, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: c.soft }}><Icon name="trash" size={14} color={c.ink} /><ModOnly /></Pressable> : null}
                  </Row>}
            </View>
          </View>
        );
      })}
      <PostSheet open={posting} onClose={() => setPosting(false)} />
    </>
  );
}

function PostSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const T3 = terms();
  const blank = { kind: "need" as api.RoommateKind, body: "", spots: 1, term: T3[1], budget: "", place: null as api.HousingPlace | null, tags: [] as string[] };
  const [f, setF] = useState(blank);
  const [pq, setPq] = useState("");
  const [busy, setBusy] = useState(false);
  const places = useQuery({ queryKey: ["housing", "places", "top", pq], queryFn: () => api.housingPlaces("top", pq), enabled: open && f.kind === "need" });
  const save = async () => {
    if (!f.body.trim()) return toast("say a bit about it");
    setBusy(true);
    try {
      await api.postRoommate({ kind: f.kind, body: f.body, spots: f.kind === "looking" ? 1 : f.spots, term: f.term, budget_cents: f.budget ? Math.round(Number(f.budget.replace(/[^0-9.]/g, "")) * 100) || null : null, place: f.kind === "need" ? f.place?.id ?? null : null, tags: f.tags });
      qc.invalidateQueries({ queryKey: ["roommates"] }); toast("posted. people will message you"); setF(blank); onClose();
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  const chip = (on: boolean) => ({ height: 32, paddingHorizontal: 12, borderRadius: 16, justifyContent: "center" as const, backgroundColor: on ? c.ink : c.soft });
  return (
    <Sheet open={open} onClose={onClose} title="post for roommates" sub="it shows in housing for everyone at your school">
      <View style={{ gap: 14 }}>
        <View style={{ gap: 6 }}>
          {KINDS.map((k) => {
            const on = f.kind === k.k;
            return (
              <Pressable key={k.k} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => setF({ ...f, kind: k.k })} style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 11, borderRadius: rad.md, borderWidth: 1.5, borderColor: on ? c.ink : c.div, backgroundColor: on ? c.card : "transparent" }}>
                <Icon name={k.icon} size={16} color={c.ink} />
                <View style={{ flex: 1 }}><T size={14} weight="black">{k.label}</T><T size={12} color={c.muted2}>{k.sub}</T></View>
                {on ? <Icon name="check" size={14} color={c.ink} stroke={2.6} /> : null}
              </Pressable>
            );
          })}
        </View>
        <Field label={f.kind === "looking" ? "about you" : f.kind === "need" ? "about the place and the group" : "about your group"} value={f.body} onChangeText={(v) => setF({ ...f, body: v })} multiline maxLength={500}
          placeholder={f.kind === "need" ? "3 of us in a 4 bed on the hill, big kitchen, 8 min walk" : f.kind === "forming" ? "two juniors, want something walkable" : "transfer, tidy, gone most weekends"} />
        {f.kind !== "looking" ? (
          <Row gap={10}>
            <T size={14} weight="bold" style={{ flex: 1 }}>{f.kind === "need" ? "rooms to fill" : "people you need"}</T>
            <Pressable accessibilityLabel="Fewer" onPress={() => setF({ ...f, spots: Math.max(1, f.spots - 1) })} style={{ width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: c.soft }}><T size={18} weight="black">–</T></Pressable>
            <T size={18} weight="display" style={{ width: 24, textAlign: "center" }}>{f.spots}</T>
            <Pressable accessibilityLabel="More" onPress={() => setF({ ...f, spots: Math.min(6, f.spots + 1) })} style={{ width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: c.soft }}><Icon name="plus" size={14} color={c.ink} stroke={2.6} /></Pressable>
          </Row>
        ) : null}
        <View style={{ gap: 6 }}>
          <T size={13} weight="bold" color={c.muted2}>starting</T>
          <Row gap={6} style={{ flexWrap: "wrap" }}>{T3.map((t) => <Pressable key={t} onPress={() => setF({ ...f, term: t })} style={chip(f.term === t)}><T size={13} weight="bold" color={f.term === t ? c.bg : c.ink}>{t}</T></Pressable>)}</Row>
        </View>
        <Field label={f.kind === "need" ? "rent per person, a month" : "budget per person, a month"} value={f.budget} onChangeText={(v) => setF({ ...f, budget: v })} keyboardType="numeric" placeholder="$750" maxLength={7} />
        {f.kind === "need" ? (
          <View style={{ gap: 6 }}>
            <T size={13} weight="bold" color={c.muted2}>the place (optional, from rated places)</T>
            {f.place ? (
              <Row gap={8}><View style={{ flex: 1, height: 38, paddingHorizontal: 12, borderRadius: rad.sm, justifyContent: "center", backgroundColor: c.sage }}><T size={13.5} weight="black" color={c.sageInk} asis lines={1}>{f.place.name ?? f.place.address}</T></View><Pressable accessibilityLabel="Remove the place" onPress={() => setF({ ...f, place: null })} hitSlop={8}><Icon name="close" size={14} color={c.muted2} /></Pressable></Row>
            ) : (
              <>
                <Field value={pq} onChangeText={setPq} placeholder="search an address" />
                {pq.trim() ? (places.data ?? []).slice(0, 4).map((p) => <Pressable key={p.id} onPress={() => { setF({ ...f, place: p }); setPq(""); }} style={{ paddingVertical: 8 }}><T size={14} weight="bold" asis>{p.name ? `${p.name} · ${p.address}` : p.address}</T></Pressable>) : null}
              </>
            )}
          </View>
        ) : null}
        <View style={{ gap: 6 }}>
          <T size={13} weight="bold" color={c.muted2}>how you live (pick a few)</T>
          <Row gap={6} style={{ flexWrap: "wrap" }}>{api.ROOMMATE_TAGS.map((t) => { const on = f.tags.includes(t); return <Pressable key={t} onPress={() => setF({ ...f, tags: on ? f.tags.filter((x) => x !== t) : f.tags.length < 6 ? [...f.tags, t] : f.tags })} style={chip(on)}><T size={13} weight="bold" color={on ? c.bg : c.ink}>{t}</T></Pressable>; })}</Row>
        </View>
        <Button label="post it" loading={busy} onPress={save} />
      </View>
    </Sheet>
  );
}
