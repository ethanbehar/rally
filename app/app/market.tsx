import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { ReportSheet } from "@/components/ReportSheet";
import { Avatar, Button, Empty, Field, Loading, Row, Screen, Segmented, Sheet, T, VerifiedBadge, useToast } from "@/components/ui";
import { useListings, useMe } from "@/hooks/data";
import * as api from "@/lib/api";
import { ago } from "@/lib/format";
import { friendlyError, publicUrl, uploadImage } from "@/lib/supabase";
import { useColors } from "@/lib/theme";

const money = (cents: number, kind: api.Listing["kind"]) => (cents ? `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}${kind === "sublet" ? "/mo" : ""}` : "free");
const day = (d: string | null) => (d ? new Date(d + "T12:00:00").toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase() : "");

/** Move-out swap (things) and housing (sublets and rooms). Students deal with each other directly. */
export default function Market() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const me = useMe();
  const params = useLocalSearchParams<{ kind?: api.Listing["kind"] }>();
  const [kind, setKind] = useState<api.Listing["kind"]>(params.kind === "sublet" ? "sublet" : "item");
  const q = useListings(kind);
  const [open, setOpen] = useState<api.Listing | null>(null);
  const [rep, setRep] = useState<api.Listing | null>(null);
  const [add, setAdd] = useState(false);
  const [f, setF] = useState({ title: "", price: "", category: "other", description: "", where: "", from: "", to: "" });
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const refresh = () => qc.invalidateQueries({ queryKey: ["listings"] });
  const cats = api.LISTING_CATEGORIES[kind] as readonly string[];
  const validDate = (v: string) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v);

  const create = async () => {
    if (!validDate(f.from) || !validDate(f.to)) { toast("dates look like 2027-05-20"); return; }
    setBusy(true);
    try {
      const photo_paths = photo ? [await uploadImage("media", photo, "listings")] : [];
      await api.createListing({ kind, title: f.title.trim(), price_cents: Math.round(Number(f.price || 0) * 100), category: cats.includes(f.category) ? f.category : cats[cats.length - 1], description: f.description.trim() || undefined, location_name: f.where.trim() || undefined, photo_paths, available_from: f.from || null, available_to: f.to || null });
      await refresh(); setAdd(false); setPhoto(null); setF({ title: "", price: "", category: "other", description: "", where: "", from: "", to: "" }); toast("listed");
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  const mine = (l: api.Listing) => l.seller_id === me.data?.id;

  return (
    <Screen title={kind === "item" ? "move-out swap" : "housing"}>
      <Segmented look="tabs" options={[["item", "things"], ["sublet", "housing"]]} value={kind} onChange={setKind} />
      <Button kind="soft" icon="plus" label={kind === "item" ? "list something" : "list a place"} onPress={() => { setF({ ...f, category: kind === "item" ? "other" : "room" }); setAdd(true); }} />
      {q.isLoading ? <Loading /> : !(q.data ?? []).length ? <Empty title="nothing listed yet" sub={kind === "item" ? "moving out? list what you're not taking" : "subletting your place? list it here"} /> : (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {(q.data ?? []).map((l) => {
            const uri = publicUrl("media", l.photo_paths[0]);
            return (
              <Pressable key={l.id} onPress={() => setOpen(l)} style={{ width: "48%", flexGrow: 1, borderRadius: 16, overflow: "hidden", backgroundColor: c.card, borderWidth: 1, borderColor: c.div, opacity: l.status === "gone" ? 0.55 : 1 }}>
                <View style={{ height: 120, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}>
                  {uri ? <Image source={{ uri }} style={{ width: "100%", height: "100%" }} contentFit="cover" /> : <Icon name={kind === "item" ? "box" : "home"} size={26} color={c.muted} />}
                </View>
                <View style={{ padding: 10, gap: 1 }}>
                  <T size={16} weight="display" color={c.money}>{l.status === "gone" ? "gone" : money(l.price_cents, l.kind)}</T>
                  <T size={14} weight="black" asis lines={1}>{l.title}</T>
                  <T size={12} color={c.muted2} asis lines={1}>{kind === "sublet" && l.available_from ? `${day(l.available_from)}${l.available_to ? " – " + day(l.available_to) : ""}` : l.location_name ?? l.category}</T>
                </View>
              </Pressable>
            );
          })}
        </View>
      )}

      <Sheet open={!!open} onClose={() => setOpen(null)} title={open?.title} sub={open ? `${money(open.price_cents, open.kind)} · ${open.category} · ${ago(open.created_at)} ago` : undefined}>
        {open ? (
          <>
            {open.photo_paths[0] ? <Image source={{ uri: publicUrl("media", open.photo_paths[0])! }} style={{ width: "100%", aspectRatio: 4 / 3, borderRadius: 14 }} contentFit="cover" /> : null}
            {open.description ? <T size={15} asis>{open.description}</T> : null}
            {open.available_from ? <T size={13.5} weight="bold">available {day(open.available_from)}{open.available_to ? " – " + day(open.available_to) : ""}</T> : null}
            {open.location_name ? <Row gap={6}><Icon name="pin" size={15} color={c.muted2} /><T size={13.5} asis>{open.location_name}</T></Row> : null}
            <Pressable onPress={() => { const id = open.seller_id; setOpen(null); router.push(`/u/${id}`); }}>
              <Row><Avatar name={open.seller?.full_name ?? ""} path={open.seller?.avatar_path} size={34} /><T size={15} weight="bold" asis>{open.seller?.full_name}</T>{open.seller?.verified ? <VerifiedBadge /> : null}</Row>
            </Pressable>
            {mine(open) ? (
              <Row>
                <Button kind="outline" label="remove" style={{ flex: 1 }} onPress={async () => { try { await api.deleteListing(open.id); await refresh(); setOpen(null); } catch (e) { toast(friendlyError(e)); } }} />
                {open.reserved_by ? <Button kind="soft" label="clear the hold" style={{ flex: 1 }} onPress={async () => { try { await api.reserveListing(open.id); await refresh(); setOpen(null); toast("hold cleared"); } catch (e) { toast(friendlyError(e)); } }} /> : null}
                <Button label={open.status === "gone" ? "relist" : kind === "item" ? "mark sold" : "mark taken"} style={{ flex: 1 }} onPress={async () => { try { await api.setListingStatus(open.id, open.status === "gone" ? "active" : "gone"); await refresh(); setOpen(null); } catch (e) { toast(friendlyError(e)); } }} />
              </Row>
            ) : (
              <>
                {kind === "item" ? <Button kind={open.reserved_by === me.data?.id ? "outline" : "ink"} disabled={!!open.reserved_by && open.reserved_by !== me.data?.id} label={open.reserved_by === me.data?.id ? "you reserved this · let it go" : open.reserved_by ? "someone reserved this" : "reserve it"} onPress={async () => { try { const r = await api.reserveListing(open.id); await refresh(); setOpen(null); toast(r === "reserved" ? "reserved · message them to set a pickup" : "you let it go"); } catch (e) { toast(friendlyError(e)); } }} /> : null}
                <Button kind="soft" icon="chat" label={`message ${open.seller?.full_name?.split(" ")[0] ?? ""}`} onPress={async () => { try { const t = await api.startDm(open.seller_id); await api.sendMessage(t, `hi! is "${open.title}" still available?`); setOpen(null); router.push(`/chat/${t}`); } catch (e) { toast(friendlyError(e)); } }} />
                <T size={12} color={c.muted2} center>meet somewhere public on campus · pay each other directly</T>
                <T size={13} weight="bold" color={c.muted2} center onPress={() => { setRep(open); setOpen(null); }}>report this listing</T>
              </>
            )}
          </>
        ) : null}
      </Sheet>

      <Sheet open={add} onClose={() => setAdd(false)} title={kind === "item" ? "list something" : "list a place"}>
        <Pressable onPress={async () => { const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 }); if (!r.canceled) setPhoto(r.assets[0].uri); }} style={{ height: photo ? 170 : 64, borderRadius: 14, borderWidth: 1.5, borderStyle: photo ? "solid" : "dashed", borderColor: c.line, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: c.card }}>
          {photo ? <Image source={{ uri: photo }} style={{ width: "100%", height: "100%" }} contentFit="cover" /> : <Row gap={8}><Icon name="camera" color={c.muted2} /><T size={14} weight="bold" color={c.muted2}>add a photo</T></Row>}
        </Pressable>
        <Field value={f.title} onChangeText={(v) => setF({ ...f, title: v })} placeholder={kind === "item" ? "what is it? · e.g. mini fridge" : "e.g. room in a 3-bed on 15th st"} maxLength={60} />
        <Field value={f.price} onChangeText={(v) => setF({ ...f, price: v.replace(/[^0-9.]/g, "") })} keyboardType="decimal-pad" placeholder={kind === "item" ? "price in dollars · 0 for free" : "rent per month in dollars"} />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {cats.map((x) => <Pressable key={x} onPress={() => setF({ ...f, category: x })} style={{ minHeight: 38, paddingHorizontal: 13, borderRadius: 19, justifyContent: "center", backgroundColor: f.category === x ? c.ink : c.soft }}><T size={13} weight="bold" color={f.category === x ? c.bg : c.ink}>{x}</T></Pressable>)}
        </View>
        {kind === "sublet" ? <Row><View style={{ flex: 1 }}><Field label="from" value={f.from} onChangeText={(v) => setF({ ...f, from: v })} placeholder="2027-05-20" /></View><View style={{ flex: 1 }}><Field label="to" value={f.to} onChangeText={(v) => setF({ ...f, to: v })} placeholder="2027-08-15" /></View></Row> : null}
        <Field value={f.where} onChangeText={(v) => setF({ ...f, where: v })} placeholder={kind === "item" ? "pickup spot · optional" : "street or neighborhood"} maxLength={60} />
        <Field value={f.description} onChangeText={(v) => setF({ ...f, description: v })} placeholder="details · condition, what's included" multiline maxLength={600} />
        <Button label="list it" loading={busy} disabled={f.title.trim().length < 3} onPress={create} />
      </Sheet>
      <ReportSheet target={rep ? { type: "profile", id: rep.seller_id } : null} onClose={() => setRep(null)} />
    </Screen>
  );
}
