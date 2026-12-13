import { showDone } from "@/components/DoneOverlay";
import { pol, polished, polishedInk } from "@/lib/frost";
import { Image } from "expo-image";
import { openVideo } from "@/components/PhotoViewer";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useRef, useState } from "react";
import { Alert, Linking, Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { ReportSheet } from "@/components/ReportSheet";
import { MapView, Marker } from "@/components/Map";
import { currentSpot } from "@/lib/location";
import { Avatar, Button, Empty, Field, Loading, Row, Screen, Segmented, Sheet, T, VerifiedBadge, useToast, useCanModerate, ModOnly } from "@/components/ui";
import { useListings, useMe } from "@/hooks/data";
import * as api from "@/lib/api";
import { ago } from "@/lib/format";
import { friendlyError, publicUrl, uploadImage } from "@/lib/supabase";
import { useColors, rad, fx } from "@/lib/theme";
import { BorrowList } from "./borrow";

const money = (cents: number, kind: api.Listing["kind"], trade?: string | null) => (trade ? (cents ? `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)} or trade` : `trade · ${trade}`) : cents ? `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}${kind === "sublet" ? "/mo" : ""}` : "free");
const day = (d: string | null) => (d ? new Date(d + "T12:00:00").toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase() : "");

/** Move-out swap (things) and housing (sublets and rooms). Students deal with each other directly. */
export default function Market() {
  const canMod = useCanModerate();   // a mod removes (marked) instead of reporting to themselves
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const me = useMe();
  const params = useLocalSearchParams<{ kind?: api.Listing["kind"]; add?: string; open?: string }>();
  // the marketplace: things (move-out swap), housing, and borrowing & lending, one page with three tabs
  const [tab, setTab] = useState<api.Listing["kind"] | "borrow">(params.kind === "sublet" ? "sublet" : (params.kind as string) === "borrow" ? "borrow" : "item");
  const kind: api.Listing["kind"] = tab === "borrow" ? "item" : tab;
  const setKind = (k: api.Listing["kind"]) => setTab(k);
  const [lend, setLend] = useState(false);
  const q = useListings(kind);
  const [open, setOpen] = useState<api.Listing | null>(null);
  // putting things you've already listed together into one "closet" listing (Dec 11)
  const [bundle, setBundle] = useState<{ ids: string[]; title: string } | null>(null);
  // from a listing in the home feed: open it as soon as the list has it
  const opened = useRef(false);
  useEffect(() => { if (opened.current || !params.open || !q.data) return; const l = q.data.find((x) => x.id === params.open); if (l) { opened.current = true; setOpen(l); } }, [q.data, params.open]);
  const [rep, setRep] = useState<api.Listing | null>(null);
  const [add, setAdd] = useState(params.add === "1");
  const [f, setF] = useState({ title: "", price: "", category: "other", description: "", where: "", from: "", to: "", video: "", landlord: "" });
  const lords = useQuery({ queryKey: ["landlords"], queryFn: api.landlords });
  const alert = useQuery({ queryKey: ["housingAlert"], queryFn: api.housingAlert });
  const [saved, setSaved] = useState<Record<string, boolean>>({});
  const [savedOnly, setSavedOnly] = useState(false);
  const [mapOn, setMapOn] = useState(false);
  const [pin, setPin] = useState<{ lat: number; lng: number } | null>(null);
  useEffect(() => { AsyncStorage.getItem("rally.listings.saved").then((v) => v && setSaved(JSON.parse(v))).catch(() => {}); }, []);
  const toggleSave = (id: string) => { const n = { ...saved, [id]: !saved[id] }; setSaved(n); AsyncStorage.setItem("rally.listings.saved", JSON.stringify(n)).catch(() => {}); };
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
      await api.createListing({ kind, title: f.title.trim(), price_cents: Math.round(Number(f.price || 0) * 100), category: cats.includes(f.category) ? f.category : cats[cats.length - 1], description: f.description.trim() || undefined, location_name: f.where.trim() || undefined, photo_paths, available_from: f.from || null, available_to: f.to || null, ...(kind === "sublet" ? { video_url: f.video.trim() ? (/^https?:/i.test(f.video.trim()) ? f.video.trim() : "https://" + f.video.trim()) : null, landlord_id: f.landlord || null, lat: pin?.lat ?? null, lng: pin?.lng ?? null } : {}) });
      await refresh(); setAdd(false); setPhoto(null); setPin(null); setF({ title: "", price: "", category: "other", description: "", where: "", from: "", to: "", video: "", landlord: "" }); showDone({ title: "listed", sub: kind === "sublet" ? "it's in housing · people message you from it" : "it's in the marketplace · people message you from it" });
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  const mine = (l: api.Listing) => l.seller_id === me.data?.id;
  const asCat = params.kind === "sublet";

  return (
    // opened as campus's housing category: the title is the category switcher and a swipe walks the loop
    <Screen title={asCat ? "sublets" : "marketplace"}>
      <Segmented look="tabs" options={[["item", "things"], ["sublet", "housing"], ["borrow", "borrow"]]} value={tab} onChange={setTab} />
      {tab === "borrow" ? <><BorrowList open={lend} setOpen={setLend} /><Button kind="soft" icon="plus" label="ask or offer something" onPress={() => setLend(true)} /></> : <>
      {kind === "sublet" ? (
        <>
          <Row gap={8}>
            <Pressable accessibilityLabel="Housing alerts" accessibilityState={{ selected: !!alert.data }} onPress={async () => { try { await api.setHousingAlert(!alert.data, null); await alert.refetch(); toast(alert.data ? "alerts off" : "we'll tell you when a place is listed"); } catch (e) { toast(friendlyError(e)); } }} style={{ flex: 1, height: 40, borderRadius: rad.md, alignItems: "center", justifyContent: "center", ...pol(c, alert.data ? c.blue : c.soft)}}><T size={13} weight="bold">{alert.data ? "alerts on" : "alert me to new places"}</T></Pressable>
            <Pressable accessibilityLabel="Saved places" accessibilityState={{ selected: savedOnly }} onPress={() => setSavedOnly(!savedOnly)} style={{ height: 40, paddingHorizontal: 14, borderRadius: rad.md, alignItems: "center", justifyContent: "center", ...pol(c, savedOnly ? c.ink : c.soft)}}><T size={13} weight="bold" color={savedOnly ? c.bg : c.ink}>saved</T></Pressable>
            <Pressable accessibilityLabel="Housing view" accessibilityState={{ selected: mapOn }} onPress={() => setMapOn(!mapOn)} style={{ height: 40, paddingHorizontal: 14, borderRadius: rad.md, alignItems: "center", justifyContent: "center", ...pol(c, mapOn ? c.ink : c.soft)}}><T size={13} weight="bold" color={mapOn ? c.bg : c.ink}>map</T></Pressable>
            <Pressable accessibilityLabel="Landlord reviews" onPress={() => router.push("/housing?tab=landlords" as never)} style={{ height: 40, paddingHorizontal: 14, borderRadius: rad.md, alignItems: "center", justifyContent: "center", ...pol(c, c.soft)}}><T size={13} weight="bold">landlords</T></Pressable>
          </Row>
        </>
      ) : null}
      {kind === "sublet" && mapOn ? (
        (() => {
          const pinned = (q.data ?? []).filter((l) => l.lat != null && l.lng != null);
          return pinned.length ? (
            <View style={{ height: 300, borderRadius: rad.xl, overflow: "hidden", backgroundColor: c.soft }}>
              <MapView style={{ flex: 1 }} initialRegion={{ latitude: pinned[0].lat!, longitude: pinned[0].lng!, latitudeDelta: 0.03, longitudeDelta: 0.03 }}>
                {pinned.map((l) => (
                  <Marker key={l.id} coordinate={{ latitude: l.lat!, longitude: l.lng! }} onPress={() => setOpen(l)}>
                    <View style={{ paddingHorizontal: 9, height: 28, borderRadius: rad.sm, backgroundColor: c.ink, justifyContent: "center", borderWidth: 2, borderColor: fx.cream }}><T size={12.5} weight="bold" color={c.bg}>${Math.round(l.price_cents / 100)}</T></View>
                  </Marker>
                ))}
              </MapView>
            </View>
          ) : <T size={14} color={c.muted2}>no places have a map pin yet · add one when you list yours</T>;
        })()
      ) : null}
      <Button kind="soft" icon="plus" label={kind === "item" ? "list something" : "list a place"} onPress={() => { setF({ ...f, category: kind === "item" ? "other" : "room" }); setAdd(true); }} />
      {q.isLoading ? <Loading /> : kind === "sublet" && savedOnly && (q.data ?? []).length && !(q.data ?? []).some((l) => saved[l.id]) ? <Empty title="nothing saved yet" sub="open a place and save it to keep it here" /> : !(q.data ?? []).length ? <Empty title="nothing listed yet" sub={kind === "item" ? "moving out? list what you're not taking" : "subletting your place? list it here"} /> : (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {(q.data ?? []).filter((l) => !(kind === "sublet" && savedOnly) || saved[l.id]).map((l) => {
            const uri = publicUrl("media", l.photo_paths[0]);
            return (
              <Pressable key={l.id} onPress={() => setOpen(l)} style={{ width: "48%", flexGrow: 1, borderRadius: rad.lg, overflow: "hidden", backgroundColor: c.card, borderWidth: 1, borderColor: c.div, opacity: l.status === "gone" ? 0.55 : 1 }}>
                <View style={{ height: 120, ...pol(c, c.soft), alignItems: "center", justifyContent: "center" }}>
                  {uri ? <Image source={{ uri }} style={{ width: "100%", height: "100%" }} contentFit="cover" /> : <Icon name={kind === "item" ? "box" : "home"} size={26} color={c.muted} />}
                </View>
                <View style={{ padding: 10, gap: 1 }}>
                  <T size={16} weight="display" color={c.money}>{l.status === "gone" ? "gone" : money(l.price_cents, l.kind, l.trade_for)}</T>
                  <T size={14} weight="black" asis lines={1}>{l.title}</T>
                  <T size={12} color={c.muted2} asis lines={1}>{kind === "sublet" && l.available_from ? `${day(l.available_from)}${l.available_to ? " – " + day(l.available_to) : ""}` : l.location_name ?? l.category}</T>
                </View>
              </Pressable>
            );
          })}
        </View>
      )}

      <Sheet open={!!bundle} onClose={() => setBundle(null)} title="combine into one listing" sub="one listing with every photo and a line per item · the originals come down">
        {bundle ? (
          <View style={{ gap: 8 }}>
            <Field label="what to call it" value={bundle.title} onChangeText={(t) => setBundle({ ...bundle, title: t })} placeholder="closet sale" />
            {(q.data ?? []).filter((l) => mine(l) && l.status === "active" && l.kind === "item").map((l) => {
              const on = bundle.ids.includes(l.id);
              return (
                <Pressable key={l.id} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => setBundle({ ...bundle, ids: on ? bundle.ids.filter((x) => x !== l.id) : [...bundle.ids, l.id] })}
                  style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, padding: 8, borderRadius: rad.md, ...(on ? polishedInk(c) : polished(c)), opacity: pressed ? 0.8 : 1 })}>
                  <View style={{ width: 40, height: 40, borderRadius: rad.sm, overflow: "hidden", backgroundColor: c.soft }}>{l.photo_paths[0] ? <Image source={{ uri: publicUrl("media", l.photo_paths[0])! }} style={{ width: 40, height: 40 }} contentFit="cover" /> : null}</View>
                  <T size={14.5} weight="bold" color={on ? c.bg : c.ink} asis lines={1} style={{ flex: 1 }}>{l.title}</T>
                  <T size={13} weight="semi" color={on ? c.bg : c.muted2}>{money(l.price_cents, l.kind, l.trade_for)}</T>
                  {on ? <Icon name="check" size={15} color={c.bg} stroke={2.6} /> : null}
                </Pressable>
              );
            })}
            <Button label={bundle.ids.length > 1 ? `combine ${bundle.ids.length} into one` : "pick at least two"} disabled={bundle.ids.length < 2} loading={busy} onPress={async () => {
              setBusy(true);
              try { await api.combineListings(bundle.ids, bundle.title); await refresh(); setBundle(null); toast("combined · one listing now"); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
            }} />
          </View>
        ) : null}
      </Sheet>
      <Sheet open={!!open} onClose={() => setOpen(null)} title={open?.title} sub={open ? `${money(open.price_cents, open.kind, open.trade_for)} · ${open.category} · ${ago(open.created_at)} ago` : undefined}>
        {open ? (
          <>
            {open.photo_paths[0] ? <Image source={{ uri: publicUrl("media", open.photo_paths[0])! }} style={{ width: "100%", aspectRatio: 4 / 3, borderRadius: rad.md }} contentFit="cover" /> : null}
            {open.description ? <T size={15} asis>{open.description}</T> : null}
            {open.video_url ? <Button kind="soft" label="watch the video tour" onPress={() => openVideo(open.video_url)} /> : null}
            {open.landlord_id ? <Pressable onPress={() => { setOpen(null); router.push(`/housing/landlord/${open.landlord_id}` as never); }}><T size={13.5} weight="bold" color={c.muted2} asis>landlord · {(lords.data ?? []).find((l) => l.id === open.landlord_id)?.name ?? "see reviews"}  ›</T></Pressable> : null}
            {kind === "sublet" && !mine(open) ? <Button kind="outline" icon="save" label={saved[open.id] ? "saved · tap to remove" : "save this place"} onPress={() => toggleSave(open.id)} /> : null}
            {open.available_from ? <T size={13.5} weight="bold">available {day(open.available_from)}{open.available_to ? " – " + day(open.available_to) : ""}</T> : null}
            {open.location_name ? <Row gap={6}><Icon name="pin" size={15} color={c.muted2} /><T size={13.5} asis>{open.location_name}</T></Row> : null}
            <Pressable onPress={() => { const id = open.seller_id; setOpen(null); router.push(`/u/${id}`); }}>
              <Row><Avatar name={open.seller?.full_name ?? ""} path={open.seller?.avatar_path} id={open.seller?.id} size={34} /><T size={15} weight="bold" asis>{open.seller?.full_name}</T>{open.seller?.verified ? <VerifiedBadge /> : null}</Row>
            </Pressable>
            {mine(open) && kind === "item" && open.status === "active" && (q.data ?? []).filter((l) => mine(l) && l.status === "active" && l.kind === "item").length > 1 ? (
              <Button kind="soft" icon="layers" label="combine with my other listings" onPress={() => { const l = open; setOpen(null); setBundle({ ids: [l.id], title: "closet sale" }); }} />
            ) : null}
            {mine(open) ? (
              <Row>
                <Button kind="outline" label="remove" style={{ flex: 1 }} onPress={() => { const l = open; Alert.alert("remove this listing?", "it comes down for good", [{ text: "keep it", style: "cancel" }, { text: "remove", style: "destructive", onPress: async () => { try { await api.deleteListing(l.id); await refresh(); setOpen(null); } catch (e) { toast(friendlyError(e)); } } }]); }} />
                {open.reserved_by ? <Button kind="soft" label="clear the hold" style={{ flex: 1 }} onPress={async () => { try { await api.reserveListing(open.id); await refresh(); setOpen(null); toast("hold cleared"); } catch (e) { toast(friendlyError(e)); } }} /> : null}
                <Button label={open.status === "gone" ? "relist" : kind === "item" ? "mark sold" : "mark taken"} style={{ flex: 1 }} onPress={async () => { try { await api.setListingStatus(open.id, open.status === "gone" ? "active" : "gone"); await refresh(); setOpen(null); } catch (e) { toast(friendlyError(e)); } }} />
              </Row>
            ) : (
              <>
                {kind === "item" ? <Button kind={open.reserved_by === me.data?.id ? "outline" : "ink"} disabled={!!open.reserved_by && open.reserved_by !== me.data?.id} label={open.reserved_by === me.data?.id ? "you reserved this · let it go" : open.reserved_by ? "someone reserved this" : "reserve it"} onPress={async () => { try { const r = await api.reserveListing(open.id); await refresh(); setOpen(null); toast(r === "reserved" ? "reserved · message them to set a pickup" : "you let it go"); } catch (e) { toast(friendlyError(e)); } }} /> : null}
                <Button kind="soft" icon="chat" label={`ask ${open.seller?.full_name?.split(" ")[0] ?? "them"} if it's still available`} loading={busy} onPress={async () => { if (busy) return; setBusy(true); try { const t = await api.startDm(open.seller_id); await api.sendMessage(t, `hi! is "${open.title}" still available?`); setOpen(null); router.push(`/chat/${t}`); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); } }} />
                <T size={12} color={c.muted2} center>meet somewhere public on campus · pay each other directly</T>
                {canMod ? (
                  <Row gap={6} style={{ justifyContent: "center" }}><ModOnly /><T size={13} weight="bold" color={c.alert} onPress={async () => { const l = open; setOpen(null); try { await api.modRemove("listing", l.id); await refresh(); toast("listing removed"); } catch (e) { toast(friendlyError(e)); } }}>remove this listing</T></Row>
                ) : <T size={13} weight="bold" color={c.muted2} center onPress={() => { setRep(open); setOpen(null); }}>report the seller</T>}
              </>
            )}
          </>
        ) : null}
      </Sheet>

      <Sheet open={add} onClose={() => setAdd(false)} title={kind === "item" ? "list something" : "list a place"}>
        <Pressable onPress={async () => { const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 }); if (!r.canceled) setPhoto(r.assets[0].uri); }} style={{ height: photo ? 170 : 64, borderRadius: rad.md, borderWidth: 1.5, borderStyle: photo ? "solid" : "dashed", borderColor: c.line, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: c.card }}>
          {photo ? <Image source={{ uri: photo }} style={{ width: "100%", height: "100%" }} contentFit="cover" /> : <Row gap={8}><Icon name="camera" color={c.muted2} /><T size={14} weight="bold" color={c.muted2}>add a photo</T></Row>}
        </Pressable>
        <Field value={f.title} onChangeText={(v) => setF({ ...f, title: v })} placeholder={kind === "item" ? "what is it? · e.g. mini fridge" : "e.g. room in a 3-bed on 15th st"} maxLength={60} />
        {kind === "sublet" ? (
          <>
            <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: !!pin }} onPress={async () => { if (pin) { setPin(null); return; } const sp = await currentSpot(); if (sp) { setPin(sp); toast("pinned to where you are now"); } else toast("turn on location to drop a pin"); }} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 }}>
              <View style={{ width: 22, height: 22, borderRadius: rad.sm, ...(pin ? polishedInk(c) : polished(c)), alignItems: "center", justifyContent: "center" }}>{pin ? <Icon name="check" size={13} color={c.bg} stroke={3} /> : null}</View>
              <View style={{ flex: 1 }}><T size={14.5} weight="bold">put it on the map</T><T size={12} color={c.muted2}>uses where you're standing now, so do this at the place</T></View>
            </Pressable>
            <Field value={f.video} onChangeText={(v) => setF({ ...f, video: v })} autoCapitalize="none" maxLength={300} placeholder="video tour link · optional" />
            {(lords.data ?? []).length ? (
              <View style={{ gap: 6 }}>
                <T size={13} weight="black" color={c.muted2}>landlord · optional</T>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                  {(lords.data ?? []).slice(0, 12).map((l) => <Pressable key={l.id} onPress={() => setF({ ...f, landlord: f.landlord === l.id ? "" : l.id })} style={{ height: 34, paddingHorizontal: 12, borderRadius: rad.sm, justifyContent: "center", ...pol(c, f.landlord === l.id ? c.ink : c.soft)}}><T size={13} weight="bold" color={f.landlord === l.id ? c.bg : c.ink} asis>{l.name}</T></Pressable>)}
                </View>
              </View>
            ) : null}
          </>
        ) : null}
        <Field value={f.price} onChangeText={(v) => setF({ ...f, price: v.replace(/[^0-9.]/g, "") })} keyboardType="decimal-pad" placeholder={kind === "item" ? "price in dollars · 0 for free" : "rent per month in dollars"} />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {cats.map((x) => <Pressable key={x} onPress={() => setF({ ...f, category: x })} style={{ minHeight: 38, paddingHorizontal: 13, borderRadius: rad.xl, justifyContent: "center", ...pol(c, f.category === x ? c.ink : c.soft)}}><T size={13} weight="bold" color={f.category === x ? c.bg : c.ink}>{x}</T></Pressable>)}
        </View>
        {kind === "sublet" ? <Row><View style={{ flex: 1 }}><Field label="from" value={f.from} onChangeText={(v) => setF({ ...f, from: v })} placeholder="2027-05-20" /></View><View style={{ flex: 1 }}><Field label="to" value={f.to} onChangeText={(v) => setF({ ...f, to: v })} placeholder="2027-08-15" /></View></Row> : null}
        <Field value={f.where} onChangeText={(v) => setF({ ...f, where: v })} placeholder={kind === "item" ? "pickup spot · optional" : "street or neighborhood"} maxLength={60} />
        <Field value={f.description} onChangeText={(v) => setF({ ...f, description: v })} placeholder="details · condition, what's included" multiline maxLength={600} />
        <Button label="list it" loading={busy} disabled={f.title.trim().length < 3} onPress={create} />
      </Sheet>
      <ReportSheet target={rep ? { type: "profile", id: rep.seller_id } : null} onClose={() => setRep(null)} />
      </>}
    </Screen>
  );
}
