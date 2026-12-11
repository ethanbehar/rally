import { pol } from "@/lib/frost";
// The pieces the housing pages share: a score badge, the category bars, tag chips, one review, and the two sheets
// (rate a place you lived in, add a place). Reviews are set questions so they stay about the place: what it scored,
// what rent was, when you lived there. Readers never see who wrote one.
import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { Icon } from "./Icon";
import { Button, Field, Row, Segmented, Sheet, T, useToast } from "./ui";
import * as api from "@/lib/api";
import { ago } from "@/lib/format";
import { friendlyError, uploadImage } from "@/lib/supabase";
import { pickPhoto } from "@/lib/pickPhoto";
import { Image } from "expo-image";
import { rad, useColors } from "@/lib/theme";

/** The score, coloured by how good it is: sage 4+, butter 3+, pink under. */
export function Score({ n, size = "md" }: { n: number | null | undefined; size?: "sm" | "md" | "lg" }) {
  const c = useColors();
  const box = size === "lg" ? 64 : size === "md" ? 46 : 34;
  const [bg, ink] = n == null ? [c.soft, c.muted2] : n >= 4 ? [c.sage, c.sageInk] : n >= 3 ? [c.butter, c.butterInk] : [c.pink, c.roseInk];
  return (
    <View accessibilityLabel={n == null ? "no reviews yet" : `${n} out of 5`} style={{ width: box, height: box, borderRadius: rad.md, backgroundColor: bg, alignItems: "center", justifyContent: "center" }}>
      <T size={size === "lg" ? 28 : size === "md" ? 19 : 14} weight="display" color={ink}>{n == null ? "–" : n.toFixed(1)}</T>
    </View>
  );
}

const CATS: [keyof api.PlaceStats, string][] = [["repairs", "repairs"], ["responsive", "gets back to you"], ["deposit", "deposit back"], ["value", "value"], ["quiet", "quiet"]];
/** The five things people rate, as short bars. */
export function CatBars({ s }: { s: api.PlaceStats }) {
  const c = useColors();
  const rows = CATS.filter(([k]) => s[k] != null);
  if (!rows.length) return null;
  return (
    <View style={{ gap: 7 }}>
      {rows.map(([k, label]) => {
        const v = Number(s[k]);
        return (
          <Row key={k} gap={10}>
            <T size={13} weight="bold" style={{ width: 118 }} lines={1}>{label}</T>
            <View style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: c.soft, overflow: "hidden" }}>
              <View style={{ width: `${(v / 5) * 100}%`, height: 8, borderRadius: 4, backgroundColor: v >= 4 ? c.sageInk : v >= 3 ? c.butterInk : c.roseInk }} />
            </View>
            <T size={12.5} weight="black" style={{ width: 26, textAlign: "right" }}>{v.toFixed(1)}</T>
          </Row>
        );
      })}
    </View>
  );
}

export function Tags({ tags, max = 4 }: { tags: string[]; max?: number }) {
  const c = useColors();
  if (!tags.length) return null;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 5 }}>
      {tags.slice(0, max).map((t) => {
        const good = api.GOOD_TAGS.has(t);
        return <View key={t} style={{ height: 24, paddingHorizontal: 8, borderRadius: rad.sm, justifyContent: "center", backgroundColor: good ? c.sage : c.pinkTint }}><T size={11.5} weight="bold" color={good ? c.sageInk : c.roseInk}>{t}</T></View>;
      })}
    </View>
  );
}

/** "would rent again" as one line with the share. */
export function Again({ pct }: { pct: number | null | undefined }) {
  const c = useColors();
  if (pct == null) return null;
  return <Row gap={5}><Icon name={pct >= 60 ? "thumb" : "flag"} size={13} color={pct >= 60 ? c.sageInk : c.roseInk} /><T size={12.5} weight="bold" color={pct >= 60 ? c.sageInk : c.roseInk}>{pct}% would rent again</T></Row>;
}

export function ReviewCard({ r, onEdit }: { r: api.PlaceReview; onEdit?: () => void }) {
  const c = useColors();
  const facts = [r.years ? `lived there ${r.years}` : null, r.rent_cents != null ? `$${Math.round(r.rent_cents / 100)}/mo each` : null, r.beds != null ? `${r.beds} bed` : null].filter(Boolean).join(" · ");
  return (
    <View style={{ padding: 14, gap: 8, borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
      <Row gap={10}>
        <Score n={r.overall} size="sm" />
        <View style={{ flex: 1, minWidth: 0 }}>
          {r.place ? <T size={13.5} weight="black" asis lines={1}>{r.place}</T> : null}
          <T size={12.5} color={c.muted2} asis lines={2}>{r.mine ? "your review" : `a ${r.verified ? "verified " : ""}student${r.year ? ` · class of '${String(r.year).slice(2)}` : ""}`} · {ago(r.at)}</T>
        </View>
        {r.would_again != null ? <T size={12} weight="black" color={r.would_again ? c.sageInk : c.roseInk}>{r.would_again ? "would again" : "wouldn't again"}</T> : null}
      </Row>
      {facts ? <T size={12.5} weight="bold" color={c.muted2} asis>{facts}</T> : null}
      {r.body ? <T size={14.5} asis style={{ lineHeight: 20 }}>{r.body}</T> : null}
      <Tags tags={r.tags} max={6} />
      {r.mine && onEdit ? <T size={12.5} weight="bold" color={c.muted2} onPress={onEdit} style={{ textDecorationLine: "underline" }}>edit</T> : null}
    </View>
  );
}

/** Five taps, 1 to 5. */
function Five({ label, v, set }: { label: string; v: number | null; set: (n: number) => void }) {
  const c = useColors();
  return (
    <Row gap={8}>
      <T size={13.5} weight="bold" style={{ width: 118 }}>{label}</T>
      <Row gap={5} style={{ flex: 1 }}>
        {[1, 2, 3, 4, 5].map((n) => {
          const on = v != null && n <= v;
          return (
            <Pressable key={n} accessibilityRole="button" accessibilityLabel={`${label} ${n}`} accessibilityState={{ selected: v === n }} onPress={() => set(n)}
              style={{ flex: 1, height: 34, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", ...pol(c, on ? c.ink : c.soft)}}>
              <T size={13} weight="black" color={on ? c.bg : c.muted2}>{n}</T>
            </Pressable>
          );
        })}
      </Row>
    </Row>
  );
}

/** Rate a place you lived in. Opens with your old answers if you already did. */
export function ReviewSheet({ open, onClose, place, mine }: { open: boolean; onClose: () => void; place: { id: string; address: string } | null; mine?: api.PlaceReview | null }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const blank = { overall: null as number | null, repairs: null as number | null, responsive: null as number | null, deposit: null as number | null, value: null as number | null, quiet: null as number | null,
    again: null as boolean | null, rent: "", beds: "", years: "", tags: [] as string[], body: "" };
  const [f, setF] = useState(blank);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setF(mine ? { overall: mine.overall, repairs: mine.repairs, responsive: mine.responsive, deposit: mine.deposit, value: mine.value, quiet: mine.quiet, again: mine.would_again,
      rent: mine.rent_cents != null ? String(Math.round(mine.rent_cents / 100)) : "", beds: mine.beds != null ? String(mine.beds) : "", years: mine.years ?? "", tags: mine.tags, body: mine.body ?? "" } : blank);
  }, [open]);   // eslint-disable-line react-hooks/exhaustive-deps
  const y = new Date().getFullYear();
  const yearOpts: [string, string][] = [0, 1, 2, 3].map((k) => { const a = y - k - (new Date().getMonth() < 7 ? 1 : 0); const s = `${a}–${String(a + 1).slice(2)}`; return [s, s]; });
  const send = async () => {
    if (!place || !f.overall) return;
    setBusy(true);
    try {
      await api.housingReview(place.id, { overall: f.overall, repairs: f.repairs, responsive: f.responsive, deposit: f.deposit, value: f.value, quiet: f.quiet, would_again: f.again,
        rent_cents: f.rent ? Math.round(Number(f.rent) * 100) : null, beds: f.beds ? Number(f.beds) : null, years: f.years || null, tags: f.tags, body: f.body });
      qc.invalidateQueries({ queryKey: ["housing"] });
      toast("thanks · it helps the next person"); onClose();
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  return (
    <Sheet open={open} onClose={onClose} title={mine ? "your review" : "rate where you lived"} sub={place?.address}>
      <View style={{ gap: 14 }}>
        <View style={{ gap: 8 }}>
          <Five label="overall" v={f.overall} set={(n) => setF({ ...f, overall: n })} />
          <Five label="repairs" v={f.repairs} set={(n) => setF({ ...f, repairs: n })} />
          <Five label="gets back to you" v={f.responsive} set={(n) => setF({ ...f, responsive: n })} />
          <Five label="deposit back" v={f.deposit} set={(n) => setF({ ...f, deposit: n })} />
          <Five label="value" v={f.value} set={(n) => setF({ ...f, value: n })} />
          <Five label="quiet" v={f.quiet} set={(n) => setF({ ...f, quiet: n })} />
        </View>
        <Row gap={8}>
          <T size={13.5} weight="bold" style={{ width: 118 }}>rent there again?</T>
          <View style={{ flex: 1 }}><Segmented options={[["yes", "yes"], ["no", "no"]]} value={(f.again == null ? "" : f.again ? "yes" : "no") as "yes"} onChange={(v) => setF({ ...f, again: v === "yes" })} /></View>
        </Row>
        <Row gap={8}>
          <View style={{ flex: 1 }}><Field label="rent, each, a month ($)" value={f.rent} onChangeText={(v) => setF({ ...f, rent: v.replace(/[^0-9]/g, "") })} keyboardType="number-pad" placeholder="650" /></View>
          <View style={{ width: 92 }}><Field label="bedrooms" value={f.beds} onChangeText={(v) => setF({ ...f, beds: v.replace(/\D/g, "").slice(0, 2) })} keyboardType="number-pad" placeholder="3" /></View>
        </Row>
        <View style={{ gap: 6 }}>
          <T size={13.5} weight="bold">when you lived there</T>
          <Segmented options={yearOpts} value={f.years as string} onChange={(v) => setF({ ...f, years: v })} />
        </View>
        <View style={{ gap: 6 }}>
          <T size={13.5} weight="bold">what's true about it</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {api.HOUSING_TAGS.map((t) => {
              const on = f.tags.includes(t);
              return (
                <Pressable key={t} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => setF({ ...f, tags: on ? f.tags.filter((x) => x !== t) : [...f.tags, t] })}
                  style={{ height: 32, paddingHorizontal: 11, borderRadius: rad.sm, justifyContent: "center", borderWidth: 1, borderColor: on ? c.ink : c.line, backgroundColor: on ? c.ink : "transparent" }}>
                  <T size={12.5} weight="bold" color={on ? c.bg : c.ink}>{t}</T>
                </Pressable>
              );
            })}
          </View>
        </View>
        <Field label="anything the next person should know (optional)" value={f.body} onChangeText={(v) => setF({ ...f, body: v })} multiline maxLength={600} placeholder="about the place, not about people" />
        <T size={12} color={c.muted2}>only students at your school see reviews, and never your name.</T>
        <Button label={mine ? "save" : "post review"} loading={busy} disabled={!f.overall} onPress={send} />
      </View>
    </Sheet>
  );
}

/** Add a place that isn't here yet (an address, and who rents it). Adding one that's already here opens it. */
export function AddPlaceSheet({ open, onClose, landlords }: { open: boolean; onClose: () => void; landlords: api.HousingLandlord[] }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const [f, setF] = useState({ address: "", name: "", area: "", kind: "apartment", landlord: "" });
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const match = f.landlord.trim() ? landlords.filter((l) => l.name.toLowerCase().includes(f.landlord.trim().toLowerCase())).slice(0, 3) : [];
  const add = async () => {
    setBusy(true);
    try {
      const known = landlords.find((l) => l.name.toLowerCase() === f.landlord.trim().toLowerCase());
      const path = photo ? await uploadImage("media", photo, "places") : null;
      const id = await api.housingAddPlace({ address: f.address, name: f.name, area: f.area, kind: f.kind, landlord: known?.id ?? null, landlordName: known ? undefined : f.landlord, photo: path });
      setPhoto(null);
      qc.invalidateQueries({ queryKey: ["housing"] });
      setF({ address: "", name: "", area: "", kind: "apartment", landlord: "" }); onClose();
      setTimeout(() => router.push(`/housing/place/${id}?rate=1` as never), 250);
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  return (
    <Sheet open={open} onClose={onClose} title="add a place" sub="somewhere students live that isn't here yet">
      <View style={{ gap: 12 }}>
        <Field label="address" value={f.address} onChangeText={(v) => setF({ ...f, address: v })} placeholder="e.g. 2104 15th St" maxLength={120} />
        <Segmented options={[["apartment", "apartment"], ["house", "house"], ["building", "building"]]} value={f.kind as "apartment"} onChange={(v) => setF({ ...f, kind: v })} />
        <Row gap={8}>
          <View style={{ flex: 1 }}><Field label="name, if it has one" value={f.name} onChangeText={(v) => setF({ ...f, name: v })} placeholder="optional" maxLength={60} /></View>
          <View style={{ flex: 1 }}><Field label="area" value={f.area} onChangeText={(v) => setF({ ...f, area: v })} placeholder="e.g. the hill" maxLength={60} /></View>
        </Row>
        <Field label="landlord or company" value={f.landlord} onChangeText={(v) => setF({ ...f, landlord: v })} placeholder="who you pay rent to" maxLength={60} />
        {match.length && !match.some((l) => l.name.toLowerCase() === f.landlord.trim().toLowerCase()) ? (
          <Row gap={6} style={{ flexWrap: "wrap", marginTop: -4 }}>
            {match.map((l) => <Pressable key={l.id} onPress={() => setF({ ...f, landlord: l.name })} style={{ height: 30, paddingHorizontal: 10, borderRadius: rad.sm, justifyContent: "center", ...pol(c, c.soft)}}><T size={12.5} weight="bold" asis>{l.name}</T></Pressable>)}
          </Row>
        ) : null}
        {photo ? (
          <Pressable accessibilityLabel="Remove the photo" onPress={() => setPhoto(null)}><Image source={{ uri: photo }} style={{ height: 140, borderRadius: rad.md }} contentFit="cover" /></Pressable>
        ) : <Button kind="soft" icon="camera" label="add a photo of it" onPress={async () => { try { const u = await pickPhoto([4, 3]); if (u) setPhoto(u); } catch (e) { toast(friendlyError(e)); } }} />}
        <Button label="add it, then rate it" loading={busy} disabled={f.address.trim().length < 3} onPress={add} />
      </View>
    </Sheet>
  );
}
