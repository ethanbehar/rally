import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Image, Linking, Pressable, ScrollView, Share, View, useWindowDimensions } from "react-native";
import { Icon } from "@/components/Icon";
import { Avatar, Button, Empty, Field, Loading, Row, Screen, Sheet, T, useToast } from "@/components/ui";
import { useDeals, useIsAdmin, useMe } from "@/hooks/data";
import { DealCheckCard, useDealCheck } from "@/components/DealCheck";
import { SuggestRow, SuggestSheet } from "@/components/SuggestSheet";
import { QR } from "@/components/QR";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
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
  const { width } = useWindowDimensions();
  const [open, setOpen] = useState(false);
  const [card, setCard] = useState(false);
  const [cat, setCat] = useState<"all" | api.DealCat>("all");
  const [sel, setSel] = useState<api.Deal | null>(null);
  const [f, setF] = useState(BLANK);
  const [busy, setBusy] = useState(false);
  const refresh = () => qc.invalidateQueries({ queryKey: ["deals"] });
  const all = q.data ?? [];
  const top = [...all].sort((a, b) => (b.uses ?? 0) - (a.uses ?? 0)).slice(0, 3);
  const list = all.filter((d) => cat === "all" || (d.category ?? "food") === cat);
  const cats = ["all", ...api.DEAL_CATS.filter((k) => all.some((d) => (d.category ?? "food") === k))] as ("all" | api.DealCat)[];
  const washes = [c.pinkTint, c.blueTint, c.tanTint];
  const cardW = Math.min(width, 520) - 28 - 32;
  const add = async () => {
    setBusy(true);
    try {
      await api.createDeal({ business: f.business.trim(), title: f.title.trim(), detail: f.detail.trim() || undefined, redeem: f.redeem.trim() || undefined, location_name: f.where.trim() || undefined, category: f.category });
      await refresh(); setOpen(false); setF(BLANK); toast("deal added");
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  const used = async (d: api.Deal) => { try { await api.useDeal(d.id); refresh(); toast("nice · counted"); } catch (e) { toast(friendlyError(e)); } };
  const share = (d?: api.Deal) => Share.share({ message: d ? `${d.title} at ${d.business} · student deal on rally · https://${process.env.EXPO_PUBLIC_DOMAIN}/deals` : `student deals near campus · https://${process.env.EXPO_PUBLIC_DOMAIN}/deals` }).catch(() => {});
  const remove = (d: api.Deal) => Alert.alert("remove this deal?", d.business, [{ text: "cancel", style: "cancel" }, { text: "remove", style: "destructive", onPress: async () => { try { await api.deleteDeal(d.id); setSel(null); refresh(); } catch (e) { toast(friendlyError(e)); } } }]);
  const [suggest, setSuggest] = useState(false);
  const usedLine = (d: api.Deal) => (d.uses ? `used by ${d.uses} this month` : "new this month");

  return (
    <Screen title="deals" right={
      <Row gap={6} style={{ paddingRight: 4 }}>
        {/* students suggest a deal and rally's team checks it before it goes up. the team adds one directly, and the
            button says so */}
        <Pressable accessibilityLabel={admin.data ? "Add a deal" : "Suggest a deal"} onPress={() => (admin.data ? setOpen(true) : setSuggest(true))} style={{ height: 32, paddingHorizontal: 11, borderRadius: rad.sm, borderWidth: 1, borderColor: c.edge, flexDirection: "row", alignItems: "center", gap: 5 }}>
          <Icon name="plus" size={12} color={c.ink} /><T size={13} weight="bold">{admin.data ? "add one" : "suggest one"}</T>
          {admin.data ? <View style={{ height: 17, paddingHorizontal: 5, borderRadius: 4, backgroundColor: c.ink, justifyContent: "center" }}><T size={9.5} weight="black" color={c.bg}>team</T></View> : null}
        </Pressable>
        <Pressable accessibilityLabel="Share deals" onPress={() => share()} style={{ width: 32, height: 32, borderRadius: rad.sm, borderWidth: 1, borderColor: c.line, alignItems: "center", justifyContent: "center" }}><Icon name="share" size={14} color={c.ink} /></Pressable>
      </Row>}>
      {q.isLoading ? <Loading /> : !all.length ? <Empty title="no deals yet" sub="student discounts from local spots will show up here" /> : (
        <>
          <Row gap={6}><Icon name="star" size={15} color={c.ink} /><T size={15} weight="black">trending this week</T></Row>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={cardW + 8} decelerationRate="fast" style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 10, gap: 8 }}>
            {top.map((d, i) => (
              <Pressable key={d.id} onPress={() => setSel(d)} style={{ width: cardW, height: 380, borderRadius: rad.lg, overflow: "hidden", backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
                <View style={{ flex: 1, backgroundColor: washes[i % 3], justifyContent: "center", gap: 7, padding: 22 }}>
                  <View style={{ position: "absolute", top: 10, left: 10, right: 10, bottom: 10, borderRadius: rad.sm, borderWidth: 1.5, borderStyle: "dashed", borderColor: "rgba(78,68,64,0.22)" }} />
                  <T size={11.5} weight="black" color={c.muted2} style={{ letterSpacing: 0.3 }}>#{i + 1} · {d.category ?? "food"}</T>
                  <T size={32} weight="display" asis style={{ lineHeight: 34, letterSpacing: -0.5 }}>{d.title}</T>
                  <T size={15} weight="bold" asis>at {d.business}</T>
                </View>
                <View style={{ gap: 9, padding: 14 }}>
                  {d.detail ? <T size={14} asis lines={2} style={{ lineHeight: 19 }}>{d.detail}</T> : null}
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                    {[usedLine(d), plainId(d.redeem) ? null : d.redeem, d.location_name].filter(Boolean).map((x) => <View key={x as string} style={{ height: 24, paddingHorizontal: 8, borderRadius: 6, backgroundColor: c.grey3, justifyContent: "center" }}><T size={12} weight="bold" asis>{x}</T></View>)}
                  </View>
                  <Row gap={8}>
                    <Pressable onPress={() => { api.dealTap(d.id).catch(() => {}); setCard(true); }} style={{ flex: 1, height: 42, borderRadius: rad.sm, borderWidth: 1.5, borderColor: c.ink, backgroundColor: c.ink, alignItems: "center", justifyContent: "center" }}><T size={14} weight="bold" color={c.bg}>show my card</T></Pressable>
                    <Pressable accessibilityLabel="I used this" onPress={() => used(d)} style={{ minWidth: 44, height: 42, borderRadius: rad.sm, borderWidth: 1.5, borderColor: c.line, alignItems: "center", justifyContent: "center" }}><Icon name="check" size={16} color={c.ink} /></Pressable>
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
          <Pressable accessibilityLabel="Your rally student card" onPress={() => setCard(true)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, paddingHorizontal: 14, borderRadius: rad.lg, backgroundColor: c.ink, opacity: pressed ? 0.92 : 1 })}>
            <Image source={require("../assets/goose.png")} style={{ width: 30, height: 36 }} resizeMode="contain" />
            <View style={{ flex: 1 }}><T size={15} weight="black" color={c.bg}>your rally student card</T><T size={12} color={c.bg} style={{ opacity: 0.75 }}>{me.data?.verified ? "verified student" : "student"} · show it at checkout</T></View>
            <T size={12} weight="black" color={c.bg}>open</T>
          </Pressable>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginHorizontal: -4 }}>
            {list.map((d) => (
              <Pressable key={d.id} onPress={() => setSel(d)} style={({ pressed }) => ({ width: (Math.min(width, 520) - 24 - 8) / 2, minHeight: 132, padding: 12, gap: 14, justifyContent: "space-between", borderRadius: rad.md, borderWidth: 1, borderColor: c.div, backgroundColor: pressed ? c.warm : c.card })}>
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
      <SuggestRow label="know a student discount we're missing? suggest it" start="deal" />
      <Sheet open={!!sel} onClose={() => setSel(null)} title={sel?.title} sub={sel ? `at ${sel.business}` : undefined}>
        {sel ? (
          <>
            {sel.detail ? <T size={14.5} asis style={{ lineHeight: 20 }}>{sel.detail}</T> : null}
            <View style={{ padding: 14, borderRadius: rad.md, borderWidth: 1.5, borderStyle: "dashed", borderColor: c.butterInk, gap: 2 }}>
              <T size={10.5} weight="black" color={c.butterInk} style={{ letterSpacing: 1 }}>to redeem</T>
              <T size={15} weight="black">{plainId(sel.redeem) ? "show your student id at the counter" : sel.redeem}</T>
              <T size={12.5} color={c.muted2} asis>{[sel.location_name, usedLine(sel), sel.ends_at ? "ends " + new Date(sel.ends_at).toLocaleDateString("en", { month: "short", day: "numeric" }) : null].filter(Boolean).join(" · ")}</T>
            </View>
            <Button label="show my student card" onPress={() => { api.dealTap(sel.id).catch(() => {}); setSel(null); setCard(true); }} />
            <Row gap={8}>
              <View style={{ flex: 1 }}><Button kind="soft" icon="check" label="i used it" onPress={() => used(sel)} /></View>
              <View style={{ flex: 1 }}><Button kind="soft" icon="share" label="share" onPress={() => share(sel)} /></View>
            </Row>
            {/* how sure we are it's still on, and a way to say it isn't */}
            <View style={{ gap: 2 }}>
              <T size={12.5} color={c.muted2} asis>{(sel as any).standing ? "the place's own student discount, not one arranged with rally. " : ""}last checked {new Date((sel as any).checked_at ?? sel.created_at).toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase()}{(sel as any).source_url ? " · " : ""}{(sel as any).source_url ? <T size={12.5} weight="bold" color={c.muted2} onPress={() => Linking.openURL((sel as any).source_url)} style={{ textDecorationLine: "underline" }}>where it's from</T> : null}</T>
              <T size={12.5} weight="bold" color={c.roseInk} onPress={async () => { const d = sel; setSel(null); try { await api.dealAnswer(d.id, false); toast("thanks · we'll check on it"); } catch (e) { toast(friendlyError(e)); } }} style={{ paddingVertical: 4 }}>not active any more? tell us</T>
            </View>
            {admin.data ? <Button kind="outline" icon="trash" label="remove this deal" onPress={() => remove(sel)} /> : null}
          </>
        ) : null}
      </Sheet>
      <Sheet open={card} onClose={() => setCard(false)} title="rally card">
        <View style={{ alignItems: "center", gap: 10, padding: 18, borderRadius: rad.xl, backgroundColor: c.pink }}>
          <Avatar name={me.data?.full_name ?? ""} path={me.data?.avatar_path} id={me.data?.id} size={84} />
          <T size={22} weight="display" asis>{me.data?.full_name}</T>
          <T size={13} weight="bold" color={c.pinkInk} asis>{me.data?.verified ? "verified student" : "student"}{me.data?.class_year ? ` · class of '${String(me.data.class_year).slice(2)}` : ""}</T>
          <QR value={`https://${process.env.EXPO_PUBLIC_DOMAIN}/u/${me.data?.id}`} size={150} />
          <T size={11.5} color={c.pinkInk}>{new Date().toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric" }).toLowerCase()}</T>
        </View>
      </Sheet>
      <Sheet open={open} onClose={() => setOpen(false)} title="add a deal" sub="everyone at your school sees it">
        <Field label="business" value={f.business} onChangeText={(v) => setF({ ...f, business: v })} placeholder="e.g. Collar City Bagels" autoCapitalize="words" maxLength={60} />
        <Field label="the deal" value={f.title} onChangeText={(v) => setF({ ...f, title: v })} placeholder="e.g. 15% off" maxLength={40} />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {api.DEAL_CATS.map((k) => <Pressable key={k} onPress={() => setF({ ...f, category: k })} style={{ height: 34, paddingHorizontal: 12, borderRadius: rad.sm, backgroundColor: f.category === k ? c.ink : c.soft, justifyContent: "center" }}><T size={13} weight="bold" color={f.category === k ? c.bg : c.ink}>{k}</T></Pressable>)}
        </View>
        <Field label="details" value={f.detail} onChangeText={(v) => setF({ ...f, detail: v })} placeholder="optional" maxLength={200} />
        <Field label="how to redeem · only if it's more than a student id" placeholder="like a code: RALLY10" value={f.redeem} onChangeText={(v) => setF({ ...f, redeem: v })} maxLength={80} />
        <Field label="where" value={f.where} onChangeText={(v) => setF({ ...f, where: v })} placeholder="optional" maxLength={60} />
        <Button label="add deal" loading={busy} disabled={f.business.trim().length < 2 || f.title.trim().length < 2} onPress={add} />
      </Sheet>
      <SuggestSheet open={suggest} onClose={() => setSuggest(false)} start="deal" />
    </Screen>
  );
}
