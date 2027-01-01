// "i take bookings": your own booking page, edited the way a club edits its page. Above it, the few things that
// aren't on the page: whether you're taking bookings, your link and your gigs.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { BookingEditor } from "@/components/BookingEditor";
import { useBookingSlots } from "@/components/BookingSlots";
import { HELP_KINDS, MAKER_KINDS } from "@/lib/bookKinds";
import { useMe } from "@/hooks/data";
import { Button, Loading, Row, Screen, T, Toggle, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { shareUrl } from "@/lib/shareUrl";
import { friendlyError } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";


export default function CreatorSettings() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["creatorMine"], queryFn: api.creatorMine });
  const me = useMe();
  const page = useQuery({ queryKey: ["creator", "u", q.data?.user_id], queryFn: () => api.creatorPage({ u: q.data!.user_id }), enabled: !!q.data });
  const [v, setV] = useState<api.CreatorRow | null>(null);
  const [days, setDays] = useState<Record<string, api.DayState>>({});
  const [busy, setBusy] = useState(false);
  const [tapping, setTapping] = useState<string | null>(null);
  useEffect(() => { if (q.data && !v) { setV(q.data); api.creatorPage({ u: q.data.user_id }).then((p) => p && setDays(p.days)).catch(() => {}); } }, [q.data, v]);
  const save = async (patch: Record<string, unknown>) => {
    const r = await api.creatorSave(patch);
    setV(r); qc.setQueryData(["creatorMine"], r);
    if ("handle" in patch || "name" in patch) await qc.refetchQueries({ queryKey: ["access"] });
    qc.invalidateQueries({ queryKey: ["creators"] }); qc.invalidateQueries({ queryKey: ["creator"] });
  };
  const start = async (k: api.CreatorKind) => { setBusy(true); try { await save({ kind: k, active: true }); } catch (e) { toast(friendlyError(e)); } setBusy(false); };
  const onDay = async (day: string) => {
    setTapping(day);
    try { const next = await api.creatorSetDate(day); setDays((d) => ({ ...d, [day]: next })); qc.invalidateQueries({ queryKey: ["creator"] }); } catch (e) { toast(friendlyError(e)); }
    setTapping(null);
  };
  const slots = useBookingSlots({ shows: page.data?.shows ?? [], services: page.data?.services ?? [], reviews: page.data?.reviews ?? [], days, weekdays_open: !!v?.weekdays_open }, { mine: true, busy: tapping, onDay, onService: (id) => router.push(`/service/${id}` as never) });

  if (q.isLoading) return <Screen title="i take bookings"><Loading /></Screen>;
  if (!v) return (
    <Screen title="i take bookings">
      <T size={15} color={c.muted2} style={{ lineHeight: 22 }}>a page with your dates, your work and a request button. people message you like a DM. no payments.</T>
      <View style={{ gap: 6 }}>
        {([["you make things", MAKER_KINDS], ["you help people", HELP_KINDS]] as const).map(([t, ks]) => (
          <View key={t} style={{ gap: 6, marginTop: 6 }}>
            <T size={13} weight="black" color={c.muted2}>{t}</T>
            <Row gap={6} style={{ flexWrap: "wrap" }}>{ks.map(([k, label]) => <Button key={k} small kind="soft" asis label={label} loading={busy} onPress={() => start(k)} />)}</Row>
          </View>
        ))}
      </View>
    </Screen>
  );
  const url = `https://rallyu.app/@${v.handle}`;
  return (
    <BookingEditor title="my booking page" handle={v.handle} namePh={me.data?.full_name} slots={slots} save={save}
      b={{ id: v.user_id, name: v.name || me.data?.full_name || "", kind: v.kind, photo_path: v.photo_path ?? me.data?.avatar_path ?? null, bio: v.bio, price: v.price, proof: v.proof, media: v.media, page: v.page, stars: page.data?.stars }}
      right={<Pressable accessibilityRole="button" hitSlop={8} onPress={() => router.push(`/c/${v.handle}` as never)} style={{ paddingHorizontal: 10 }}><T size={14} weight="bold" color={c.roseInk}>see it</T></Pressable>}
      above={
        <View style={{ borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, paddingHorizontal: 14 }}>
          <Row gap={10} style={{ minHeight: 52 }}><T size={15.5} weight="bold" style={{ flex: 1 }}>taking bookings</T><Toggle value={v.active} onValueChange={(on) => save({ active: on })} accessibilityLabel="Taking bookings" /></Row>
          <Row gap={10} style={{ minHeight: 52, borderTopWidth: 1, borderTopColor: c.div }}><T size={15.5} weight="bold" style={{ flex: 1 }}>weekdays are open too</T><Toggle value={v.weekdays_open} onValueChange={(on) => save({ weekdays_open: on })} accessibilityLabel="Show weekdays as open" /></Row>
          <Row gap={8} style={{ paddingVertical: 12, borderTopWidth: 1, borderTopColor: c.div }}>
            <Button small kind="soft" icon="link" asis label={`rallyu.app/@${v.handle}`} style={{ flex: 1.6 }} onPress={async () => { const r = await shareUrl(url); if (r === "copied") toast("link copied · put it in your bio"); }} />
            <Button small kind="soft" icon="list" label="my gigs" style={{ flex: 1 }} onPress={() => router.push("/gigs" as never)} />
          </Row>
        </View>
      } />
  );
}
