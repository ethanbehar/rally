import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Linking, Pressable, Switch, TextInput, View } from "react-native";
import { Icon } from "@/components/Icon";
import { ReportSheet } from "@/components/ReportSheet";
import { Avatar, Button, Empty, Field, Loading, Row, Screen, Sheet, T, useToast } from "@/components/ui";
import { useMe } from "@/hooks/data";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { fonts, useColors } from "@/lib/theme";

const avg = (l: api.Landlord) => (l.reviews.length ? l.reviews.reduce((a, r) => a + r.stars, 0) / l.reviews.length : 0);

/** Landlords and buildings near campus, reviewed by students who rented from them. */
export default function Landlords() {
  const c = useColors();
  const toast = useToast();
  const me = useMe();
  const list = useQuery({ queryKey: ["landlords"], queryFn: api.landlords });
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<api.Landlord | null>(null);
  const reviews = useQuery({ queryKey: ["landlordReviews", open?.id], queryFn: () => api.landlordReviews(open!.id), enabled: !!open });
  const [add, setAdd] = useState(false);
  const [f, setF] = useState({ name: "", area: "", phone: "", site: "" });
  const [stars, setStars] = useState(0);
  const [body, setBody] = useState("");
  const [lived, setLived] = useState(true);
  const [rep, setRep] = useState<string | null>(null);
  const [liked, setLiked] = useState<Record<string, boolean>>({});
  const rows = (list.data ?? []).filter((l) => !q.trim() || `${l.name} ${l.area ?? ""}`.toLowerCase().includes(q.trim().toLowerCase())).sort((a, b) => b.reviews.length - a.reviews.length);
  const Stars = ({ n, size = 13, onPick }: { n: number; size?: number; onPick?: (n: number) => void }) => (
    <View style={{ flexDirection: "row", gap: onPick ? 8 : 2 }}>{[1, 2, 3, 4, 5].map((i) => <Pressable key={i} accessibilityLabel={`${i} star${i > 1 ? "s" : ""}`} disabled={!onPick} hitSlop={6} onPress={() => onPick?.(i)}><Icon name="star" size={size} color={i <= n ? c.rose : c.line} fill={i <= n ? c.rose : "none"} /></Pressable>)}</View>
  );
  return (
    <Screen title="landlords">
      <T size={14} color={c.muted2}>who you rent from matters as much as the place. these are reviews from students at your school.</T>
      <View style={{ height: 44, borderRadius: 12, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, backgroundColor: c.soft }}>
        <Icon name="search" size={17} color={c.muted2} />
        <TextInput accessibilityLabel="Search landlords or addresses" value={q} onChangeText={setQ} placeholder="search landlords or buildings" placeholderTextColor={c.ph} style={{ flex: 1, fontSize: 16, color: c.ink, fontFamily: fonts.body }} />
        {q ? <Pressable accessibilityLabel="Clear search" hitSlop={8} onPress={() => setQ("")}><Icon name="close" size={15} color={c.muted2} /></Pressable> : null}
      </View>
      {list.isLoading ? <Loading /> : !rows.length ? <Empty title={q ? "nobody by that name yet" : "no landlords yet"} sub="add the one you rent from and leave the first review" /> : rows.map((l) => (
        <Pressable key={l.id} onPress={() => { setStars(0); setBody(""); setOpen(l); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 18, backgroundColor: pressed ? c.warm : c.card, borderWidth: 1, borderColor: c.div })}>
          <View style={{ width: 44, height: 44, borderRadius: 13, backgroundColor: c.tan, alignItems: "center", justifyContent: "center" }}><Icon name="home" size={20} color={c.ink} /></View>
          <View style={{ flex: 1 }}>
            <T size={15.5} weight="black" asis lines={1}>{l.name}</T>
            <T size={12.5} color={c.muted2} asis lines={1}>{l.area ?? "near campus"}</T>
          </View>
          <View style={{ alignItems: "flex-end", gap: 2 }}>{l.reviews.length ? <><Stars n={Math.round(avg(l))} /><T size={11.5} color={c.muted2}>{avg(l).toFixed(1)} · {l.reviews.length}</T></> : <T size={12} color={c.muted2}>no reviews</T>}</View>
        </Pressable>
      ))}
      <Button kind="soft" icon="plus" label="add a landlord or building" onPress={() => setAdd(true)} />
      <Sheet open={add} onClose={() => setAdd(false)} title="add a landlord or building">
        <Field value={f.name} onChangeText={(v) => setF({ ...f, name: v })} placeholder="name · e.g. Pine Hills Properties" maxLength={60} autoCapitalize="words" />
        <Field value={f.area} onChangeText={(v) => setF({ ...f, area: v })} placeholder="street or neighborhood · optional" maxLength={60} />
        <Field value={f.phone} onChangeText={(v) => setF({ ...f, phone: v })} placeholder="phone · optional" maxLength={24} keyboardType="phone-pad" />
        <Field value={f.site} onChangeText={(v) => setF({ ...f, site: v })} placeholder="website · optional" maxLength={200} autoCapitalize="none" />
        <Button label="add" disabled={f.name.trim().length < 2} onPress={async () => { try { await api.addLandlord(f.name, f.area, f.phone, f.site); setF({ name: "", area: "", phone: "", site: "" }); setAdd(false); list.refetch(); toast("added · leave the first review"); } catch (e) { toast(friendlyError(e)); } }} />
      </Sheet>
      <Sheet open={!!open} onClose={() => setOpen(null)} title={open?.name} sub={open?.area ?? undefined}>
        {open ? (
          <>
            <Row gap={8}>
              {open.phone ? <Button small kind="soft" label="call" style={{ flex: 1 }} onPress={() => Linking.openURL(`tel:${open.phone}`).catch(() => {})} /> : null}
              {open.site ? <Button small kind="soft" label="website" style={{ flex: 1 }} onPress={() => Linking.openURL(/^https?:/i.test(open.site!) ? open.site! : "https://" + open.site).catch(() => {})} /> : null}
            </Row>
            {reviews.isLoading ? <Loading /> : (reviews.data ?? []).map((r) => (
              <View key={r.author_id} style={{ gap: 4 }}>
                <Row gap={8}><Avatar name={r.author?.full_name ?? "?"} path={r.author?.avatar_path} size={26} /><T size={13.5} weight="bold" asis style={{ flex: 1 }}>{r.author?.full_name}</T><Stars n={r.stars} size={12} /></Row>
                {r.body ? <T size={14.5} asis>{r.body}</T> : null}
                <Row gap={14}>
                  <T size={11.5} color={c.faint}>{r.lived_there ? "rented from them" : "toured or applied"}</T>
                  {r.author_id !== me.data?.id ? <Pressable hitSlop={8} disabled={liked[r.author_id]} onPress={async () => { setLiked({ ...liked, [r.author_id]: true }); try { await api.markHelpful(open.id, r.author_id); } catch { /* not worth a toast */ } }}><T size={11.5} weight="bold" color={liked[r.author_id] ? c.roseInk : c.muted2}>helpful{r.helpful + (liked[r.author_id] ? 1 : 0) ? ` · ${r.helpful + (liked[r.author_id] ? 1 : 0)}` : ""}</T></Pressable> : null}
                  {r.author_id !== me.data?.id ? <Pressable hitSlop={8} onPress={() => { setRep(r.author_id); setOpen(null); }}><T size={11.5} weight="bold" color={c.muted2}>report</T></Pressable> : null}
                </Row>
              </View>
            ))}
            {!reviews.isLoading && !(reviews.data ?? []).length ? <T size={14} color={c.muted2}>no reviews yet · be the first</T> : null}
            <View style={{ gap: 10, padding: 12, borderRadius: 16, backgroundColor: c.soft }}>
              <T size={13} weight="bold">your review</T>
              <Stars n={stars} size={26} onPick={setStars} />
              {stars ? (
                <>
                  <Field value={body} onChangeText={setBody} multiline maxLength={800} placeholder="repairs, deposits, heat, how they treat students" />
                  <Row><T size={14} weight="bold" style={{ flex: 1 }}>i rented from them</T><Switch accessibilityLabel="I rented from them" value={lived} onValueChange={setLived} trackColor={{ true: c.money, false: c.grey1 }} /></Row>
                  <T size={12} color={c.muted2}>stick to what happened to you. reviews that attack a person or share private details get removed.</T>
                  <Button label="post review" onPress={async () => { try { await api.reviewLandlord(open.id, stars, body, lived); setStars(0); setBody(""); reviews.refetch(); list.refetch(); toast("review posted"); } catch (e) { toast(friendlyError(e)); } }} />
                </>
              ) : null}
            </View>
          </>
        ) : null}
      </Sheet>
      <ReportSheet target={rep ? { type: "profile", id: rep } : null} onClose={() => setRep(null)} />
    </Screen>
  );
}
