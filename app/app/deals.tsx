import { Image } from "expo-image";
import { polished } from "@/lib/frost";
import { LinearGradient } from "expo-linear-gradient";
import { pickPhoto } from "@/lib/pickPhoto";
import { shareUrl } from "@/lib/shareUrl";
import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Linking, Pressable, ScrollView, Share, View, useWindowDimensions } from "react-native";
import { Icon } from "@/components/Icon";
import { Avatar, Button, Empty, Field, Loading, Row, Screen, Sheet, T, useToast, ModOnly } from "@/components/ui";
import { useDeals, useIsAdmin, useMe, useSchool } from "@/hooks/data";
import { DealCheckCard, useDealCheck } from "@/components/DealCheck";
import { CatBanner, TOWN_TABS, exitCats, goCat, nextCat, useCampusCats } from "@/components/CampusCats";
import * as api from "@/lib/api";
import { friendlyError, publicUrl, uploadImage } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";

// showing a student id is a given for a student deal: only something else (a code, the app) is worth a line
const plainId = (r?: string | null) => !r || /^\s*(show )?(your )?(student )?id\s*$/i.test(r) || /student id/i.test(r) && r.length < 26;
const BLANK = { business: "", title: "", detail: "", redeem: "", where: "", category: "food" as api.DealCat };

/** Student deals from local spots: the top few as big coupons, then everything in a grid (the prototype's deals page). */
export default function Deals() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useDeals();
  const check = useDealCheck();
  const admin = useIsAdmin();
  const me = useMe();
  const school = useSchool();
  const { width } = useWindowDimensions();
  const [open, setOpen] = useState(false);
  const [cat, setCat] = useState<"all" | api.DealCat>("all");
  const [sel, setSel] = useState<api.Deal | null>(null);
  const [f, setF] = useState(BLANK);
  const [busy, setBusy] = useState(false);
  const refresh = () => qc.invalidateQueries({ queryKey: ["deals"] });
  const all = q.data ?? [];
  const top = [...all].sort((a, b) => (b.uses ?? 0) - (a.uses ?? 0)).slice(0, 3);
  const list = all.filter((d) => cat === "all" || (d.category ?? "food") === cat);
  const cats = ["all", ...api.DEAL_CATS.filter((k) => all.some((d) => (d.category ?? "food") === k))] as ("all" | api.DealCat)[];
  const cardW = Math.min(width, 520) - 28 - 32;
  const [dealPhoto, setDealPhoto] = useState<string | null>(null);
  const add = async () => {
    setBusy(true);
    try {
      const image_path = dealPhoto ? await uploadImage("media", dealPhoto, "deals") : null;
      await api.createDeal({ business: f.business.trim(), title: f.title.trim(), detail: f.detail.trim() || undefined, redeem: f.redeem.trim() || undefined, location_name: f.where.trim() || undefined, category: f.category, image_path });
      setDealPhoto(null);
      await refresh(); setOpen(false); setF(BLANK); toast("deal added");
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  const used = async (d: api.Deal) => { try { await api.useDeal(d.id); refresh(); toast("nice · counted"); } catch (e) { toast(friendlyError(e)); } };
  const share = (_d?: api.Deal) => shareUrl(`https://${process.env.EXPO_PUBLIC_DOMAIN}/deals`);
  const remove = (d: api.Deal) => Alert.alert("remove this deal?", d.business, [{ text: "cancel", style: "cancel" }, { text: "remove", style: "destructive", onPress: async () => { try { await api.deleteDeal(d.id); setSel(null); refresh(); } catch (e) { toast(friendlyError(e)); } } }]);
  const campusCats = useCampusCats();
  const usedLine = (d: api.Deal) => (d.uses ? `used ${d.uses} time${d.uses === 1 ? "" : "s"}` : "new");

  return (
    <Screen next={() => goCat(nextCat(campusCats, "places"), true)} onLeave={exitCats} hero={<CatBanner current="places" places={"around " + (school.data?.city ?? "town").split(",")[0].toLowerCase()} sub="student discounts near campus" onBack={exitCats}
        // deals are a page of around town now: its tabs sit on this banner too
        tabs={{ options: TOWN_TABS, value: "deals", onChange: (v) => { if (v !== "deals") { router.dismissAll?.(); router.navigate({ pathname: "/campus", params: { seg: "places", town: v, t: String(Date.now()) } } as never); } } }}
        stats={[`${all.length} deals`, ...(all.filter((d) => new Date(d.created_at).getTime() > Date.now() - 30 * 864e5).length ? [`${all.filter((d) => new Date(d.created_at).getTime() > Date.now() - 30 * 864e5).length} new this month`] : [])]}
        action={{ label: admin.data ? "add one · team" : "add one", onPress: () => (admin.data ? setOpen(true) : router.push("/compose?kind=list&what=deal" as never)) }} />}>
            <Row gap={6} style={{ justifyContent: "flex-end", marginTop: -4 }}>
        <Pressable accessibilityLabel="Share deals" onPress={() => share()} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 6, height: 32, paddingHorizontal: 11, borderRadius: rad.sm, ...(pressed ? { backgroundColor: c.press } : polished(c)) })}><Icon name="share" size={13} color={c.ink} /><T size={12.5} weight="bold">share deals</T></Pressable>
      </Row>
      {q.isLoading ? <Loading /> : !all.length ? <Empty title="no deals yet" sub="student discounts from local spots will show up here" /> : (
        <>
          <Row gap={6}><Icon name="star" size={15} color={c.ink} /><T size={15} weight="black">most used</T></Row>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={cardW + 8} decelerationRate="fast" style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 10, gap: 8 }}>
            {top.map((d, i) => (
              <Pressable key={d.id} onPress={() => setSel(d)} style={{ width: cardW, height: 300, borderRadius: rad.lg, overflow: "hidden", backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
                {/* the place or the food, with the deal on it in cream; no photo: the deal big in rose on the card */}
                <View style={{ flex: 1, justifyContent: "flex-end", gap: 7, paddingHorizontal: 18, paddingBottom: 14, paddingTop: 14, borderBottomWidth: 1, borderBottomColor: c.div }}>
                  {publicUrl("media", d.image_path) ? <><Image source={{ uri: publicUrl("media", d.image_path)! }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" transition={200} />
                    <LinearGradient colors={["rgba(20,14,10,0.1)", "rgba(20,14,10,0.7)"]} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} /></> : null}
                  <View style={{ alignSelf: "flex-start", height: 22, paddingHorizontal: 8, borderRadius: 6, justifyContent: "center", backgroundColor: c.soft }}><T size={11.5} weight="black" color={c.muted2}>#{i + 1} · {d.category ?? "food"}</T></View>
                  <T size={32} weight="display" color={d.image_path ? "#FFFDF6" : c.roseInk} asis style={{ lineHeight: 34, letterSpacing: -0.5 }}>{d.title}</T>
                  <T size={15} weight="bold" color={d.image_path ? "#FFFDF6" : c.ink} asis>at {d.business}</T>
                </View>
                <View style={{ gap: 9, padding: 14 }}>
                  {d.detail ? <T size={14} asis lines={2} style={{ lineHeight: 19 }}>{d.detail}</T> : null}
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                    {[usedLine(d), plainId(d.redeem) ? null : d.redeem, d.location_name].filter(Boolean).map((x) => <View key={x as string} style={{ height: 24, paddingHorizontal: 8, borderRadius: 6, backgroundColor: c.grey3, justifyContent: "center" }}><T size={12} weight="bold" asis>{x}</T></View>)}
                  </View>
                  <Row gap={8}>
                    <Pressable onPress={() => setSel(d)} style={{ flex: 1, height: 42, borderRadius: rad.sm, borderWidth: 1.5, borderColor: c.ink, backgroundColor: c.ink, alignItems: "center", justifyContent: "center" }}><T size={14} weight="bold" color={c.bg}>how to get it</T></Pressable>
                    <Pressable accessibilityLabel="I used this" onPress={() => { api.dealTap(d.id).catch(() => {}); used(d); }} style={{ minWidth: 44, height: 42, borderRadius: rad.sm, borderWidth: 1.5, borderColor: c.line, alignItems: "center", justifyContent: "center" }}><Icon name="check" size={16} color={c.ink} /></Pressable>
                    <Pressable accessibilityLabel="Share this deal" onPress={() => share(d)} style={{ minWidth: 44, height: 42, borderRadius: rad.sm, borderWidth: 1.5, borderColor: c.line, alignItems: "center", justifyContent: "center" }}><Icon name="share" size={15} color={c.ink} /></Pressable>
                  </Row>
                </View>
              </Pressable>
            ))}
          </ScrollView>
          {check.data ? <DealCheckCard deal={check.data} onDone={() => { qc.setQueryData(["dealToCheck"], null); refresh(); }} /> : null}
          <T size={15} weight="black" style={{ paddingTop: 14, borderTopWidth: 1, borderTopColor: c.div }}>all deals</T>
          {cats.length > 2 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 6 }}>
              {cats.map((k) => <Pressable key={k} accessibilityState={{ selected: cat === k }} onPress={() => setCat(k)} style={{ height: 32, paddingHorizontal: 12, borderRadius: rad.sm, borderWidth: 1, borderColor: cat === k ? c.ink : c.line, backgroundColor: cat === k ? c.ink : "transparent", justifyContent: "center" }}><T size={13} weight="bold" color={cat === k ? c.bg : c.ink}>{k}</T></Pressable>)}
            </ScrollView>
          ) : null}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginHorizontal: -4 }}>
            {list.map((d) => (
              <Pressable key={d.id} onPress={() => setSel(d)} style={({ pressed }) => ({ width: (Math.min(width, 520) - 24 - 8) / 2, minHeight: 132, padding: 12, paddingTop: d.image_path ? 104 : 12, gap: 14, overflow: "hidden", justifyContent: "space-between", borderRadius: rad.md, borderWidth: 1, borderColor: c.div, backgroundColor: pressed ? c.warm : c.card })}>
                {publicUrl("media", d.image_path) ? <Image source={{ uri: publicUrl("media", d.image_path)! }} style={{ position: "absolute", top: 0, left: 0, right: 0, height: 92 }} contentFit="cover" transition={200} /> : null}
                <Row style={{ justifyContent: "space-between" }}>
                  <View style={{ paddingVertical: 3, paddingHorizontal: 9, borderRadius: 999, backgroundColor: c.soft }}><T size={11} weight="black">{d.category ?? "food"}</T></View>
                  {d.location_name ? <T size={11} color={c.muted2} asis lines={1} style={{ flexShrink: 1, marginLeft: 6 }}>{d.location_name}</T> : null}
                </Row>
                <T size={22} weight="display" color={c.roseInk} asis style={{ lineHeight: 24, letterSpacing: -0.4 }}>{d.title}</T>
                <View><T size={13.5} weight="bold" asis lines={1}>{d.business}</T><T size={11.5} color={c.muted2} asis lines={1}>{plainId(d.redeem) ? d.location_name ?? "" : d.redeem}</T></View>
              </Pressable>
            ))}
          </View>
        </>
      )}
      <Sheet open={!!sel} onClose={() => setSel(null)} title={sel?.title} sub={sel ? `at ${sel.business}` : undefined}>
        {sel ? (
          <>
            {sel.detail ? <T size={14.5} asis style={{ lineHeight: 20 }}>{sel.detail}</T> : null}
            <View style={{ padding: 14, borderRadius: rad.md, borderWidth: 1.5, borderStyle: "dashed", borderColor: c.butterInk, gap: 2 }}>
              <T size={10.5} weight="black" color={c.butterInk} style={{ letterSpacing: 1 }}>to redeem</T>
              <T size={15} weight="black">{plainId(sel.redeem) ? "show your student id at the counter" : sel.redeem}</T>
              <T size={12.5} color={c.muted2} asis>{[sel.location_name, usedLine(sel), sel.ends_at ? "ends " + new Date(sel.ends_at).toLocaleDateString("en", { month: "short", day: "numeric" }) : null].filter(Boolean).join(" · ")}</T>
            </View>
            {/* no in-app card: counters want the real student id, so the deal just says what to show. "i used it" counts
                it and, a few hours later, asks whether it actually worked */}
            <Row gap={8}>
              <View style={{ flex: 1 }}><Button icon="check" label="i used it" onPress={() => { api.dealTap(sel.id).catch(() => {}); used(sel); setSel(null); }} /></View>
              <View style={{ flex: 1 }}><Button kind="soft" icon="share" label="share" onPress={() => share(sel)} /></View>
            </Row>
            {/* how sure we are it's still on, and a way to say it isn't */}
            <View style={{ gap: 2 }}>
              <T size={12.5} color={c.muted2} asis>{(sel as any).standing ? "the place's own student discount, not one arranged with rally. " : ""}last checked {new Date((sel as any).checked_at ?? sel.created_at).toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase()}{(sel as any).source_url ? " · " : ""}{(sel as any).source_url ? <T size={12.5} weight="bold" color={c.muted2} onPress={() => Linking.openURL((sel as any).source_url)} style={{ textDecorationLine: "underline" }}>where it's from</T> : null}</T>
              <T size={12.5} weight="bold" color={c.roseInk} onPress={async () => { const d = sel; setSel(null); try { await api.dealAnswer(d.id, false); toast("thanks · we'll check on it"); } catch (e) { toast(friendlyError(e)); } }} style={{ paddingVertical: 4 }}>not active any more? tell us</T>
            </View>
            {admin.data ? <Row gap={8}><ModOnly /><View style={{ flex: 1 }}><Button kind="outline" icon="trash" label="remove this deal" onPress={() => remove(sel)} /></View></Row> : null}
          </>
        ) : null}
      </Sheet>
      <Sheet open={open} onClose={() => setOpen(false)} title="add a deal" sub="everyone at your school sees it">
        <Field label="business" value={f.business} onChangeText={(v) => setF({ ...f, business: v })} placeholder="e.g. Collar City Bagels" autoCapitalize="words" maxLength={60} />
        <Field label="the deal" value={f.title} onChangeText={(v) => setF({ ...f, title: v })} placeholder="e.g. 15% off" maxLength={40} />
        {dealPhoto ? <Pressable accessibilityLabel="Remove the photo" onPress={() => setDealPhoto(null)}><Image source={{ uri: dealPhoto }} style={{ height: 120, borderRadius: rad.md }} contentFit="cover" /></Pressable>
          : <Button kind="soft" icon="camera" label="a photo of the place or the food" onPress={async () => { try { const u = await pickPhoto([4, 3]); if (u) setDealPhoto(u); } catch (e) { toast(friendlyError(e)); } }} />}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {api.DEAL_CATS.map((k) => <Pressable key={k} onPress={() => setF({ ...f, category: k })} style={{ height: 34, paddingHorizontal: 12, borderRadius: rad.sm, backgroundColor: f.category === k ? c.ink : c.soft, justifyContent: "center" }}><T size={13} weight="bold" color={f.category === k ? c.bg : c.ink}>{k}</T></Pressable>)}
        </View>
        <Field label="details" value={f.detail} onChangeText={(v) => setF({ ...f, detail: v })} placeholder="optional" maxLength={200} />
        <Field label="how to redeem · only if it's more than a student id" placeholder="like a code: RALLY10" value={f.redeem} onChangeText={(v) => setF({ ...f, redeem: v })} maxLength={80} />
        <Field label="where" value={f.where} onChangeText={(v) => setF({ ...f, where: v })} placeholder="optional" maxLength={60} />
        <Button label="add deal" loading={busy} disabled={f.business.trim().length < 2 || f.title.trim().length < 2} onPress={add} />
      </Sheet>
    </Screen>
  );
}
