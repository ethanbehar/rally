// Your creator page (a dj, a band, an artist, a tutor…), edited the way a club edits its page. Above it, the few things
// that aren't on the page: whether it shows, who's behind it, its link and your gigs. `?as=` edits one you're part of.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { BookingEditor } from "@/components/BookingEditor";
import { useBookingSlots } from "@/components/BookingSlots";
import { PeopleOnIt } from "@/components/CreatorParts";
import { isHelp, MAKER_KINDS, shows } from "@/lib/bookKinds";
import { PickBox } from "@/components/PickBox";
import { useMe } from "@/hooks/data";
import { Avatar, Button, Loading, Row, Screen, T, Toggle, useToast } from "@/components/ui";
import { MyPlace } from "@/components/PageFaces";
import { PageShare } from "@/components/PageShare";
import * as api from "@/lib/api";
import { shareUrl } from "@/lib/shareUrl";
import { friendlyError } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";


export default function CreatorSettings() {
  const { as } = useLocalSearchParams<{ /** a page you're part of, rather than your own */ as?: string }>();
  // each page has its own editor: switching starts it over, so nothing typed on one lands on another
  return <PageSettings key={as ?? "mine"} as={as} />;
}
function PageSettings({ as }: { as?: string }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["creatorPagesMine"], queryFn: api.creatorPagesMine });
  const me = useMe();
  const row = (q.data ?? []).find((x) => (as ? x.user_id === as : x.owner)) ?? null, mine = !as || row?.owner === true, other = (q.data ?? []).filter((x) => x.user_id !== row?.user_id);
  const owner = mine ? undefined : as;
  const page = useQuery({ queryKey: ["creator", "u", row?.user_id], queryFn: () => api.creatorPage({ u: row!.user_id }), enabled: !!row });
  const [v, setV] = useState<api.CreatorRow | null>(null), [place, setPlace] = useState(false), [sharing, setSharing] = useState(false);
  const [days, setDays] = useState<Record<string, api.DayState>>({});
  const [busy, setBusy] = useState(false);
  const [tapping, setTapping] = useState<string | null>(null);
  useEffect(() => { if (row && !v) { setV(row); api.creatorPage({ u: row.user_id }).then((p) => p && setDays(p.days)).catch(() => {}); } }, [row, v]);
  const save = async (patch: Record<string, unknown>) => {
    const r = await api.creatorSave(patch, owner);
    setV(r); if (mine) qc.setQueryData(["creatorMine"], r);
    if ("handle" in patch || "name" in patch) await qc.refetchQueries({ queryKey: ["access"] });
    for (const k of ["creators", "creator", "creatorPagesMine", "creatorPagesOf"]) qc.invalidateQueries({ queryKey: [k] });
  };
  const start = async (k: api.CreatorKind) => { setBusy(true); try { await save({ kind: k, active: true }); } catch (e) { toast(friendlyError(e)); } setBusy(false); };
  const onDay = async (day: string) => {
    setTapping(day);
    try { const next = await api.creatorSetDate(day, owner); setDays((d) => ({ ...d, [day]: next })); qc.invalidateQueries({ queryKey: ["creator"] }); } catch (e) { toast(friendlyError(e)); }
    setTapping(null);
  };
  const slots = useBookingSlots({ shows: page.data?.shows ?? [], services: page.data?.services ?? [], reviews: page.data?.reviews ?? [], days, weekdays_open: !!v?.weekdays_open }, { mine: true, edit: true, owner: row?.user_id, busy: tapping, onDay, onService: (id) => router.push(`/service/${id}` as never) });

  const pageRow = (x: api.MyCreatorPage) => (
    <Pressable key={x.user_id} accessibilityRole="button" onPress={() => router.replace((x.owner ? "/creator" : `/creator?as=${x.user_id}`) as never)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 50, paddingHorizontal: 10, borderRadius: rad.md, backgroundColor: pressed ? c.press : c.soft })}>
      <Avatar name={x.shown_name} path={x.shown_photo} size={32} /><T size={15} weight="bold" asis lines={1} style={{ flex: 1 }}>{x.shown_name}</T><T size={13} color={c.muted2}>edit this one</T>
    </Pressable>);

  if (q.isLoading) return <Screen title="my creator page"><Loading /></Screen>;
  if (!v) return (
    <Screen title="my creator page">
      <T size={15} color={c.muted2} style={{ lineHeight: 22 }}>a page for what you make. people can follow it and message you, and you can post your shows and new work as it.</T>
      <View style={{ gap: 8, maxWidth: 420 }}>
        <T size={18} weight="display">what do you do?</T>
        <PickBox options={MAKER_KINDS} value="" placeholder="dj, band, photographer…" onChange={start} />
        {busy ? <T size={14} color={c.muted2}>making your page…</T> : null}
      </View>
      <View style={{ gap: 8, maxWidth: 420, marginTop: 12, paddingTop: 18, borderTopWidth: 1, borderTopColor: c.div }}>
        <T size={18} weight="display">cut hair, tutor, or fix things?</T>
        <T size={15} color={c.muted2} style={{ lineHeight: 22 }}>that's a service: a price and the times you're free. no page needed.</T>
        <Button small kind="soft" icon="tool" label="offer a service" style={{ alignSelf: "flex-start" }} onPress={() => router.push("/compose?kind=list&what=service" as never)} />
      </View>
      {/* pages you're part of, even with none of your own */}
      {other.length ? <View style={{ gap: 8, maxWidth: 420, marginTop: 12 }}><T size={18} weight="display">pages you're on</T>{other.map(pageRow)}</View> : null}
    </Screen>
  );
  const url = `https://rallyu.app/@${v.handle}`;
  return (<>
    <PageShare open={sharing} onClose={() => setSharing(false)} kind="creator" id={v.user_id} name={v.name || row?.shown_name || "my page"} handle={v.handle} as={mine ? "run" : "part"} />
    <BookingEditor title={mine ? (isHelp(v.kind) ? "my services page" : "my creator page") : row?.shown_name ?? "creator page"} handle={v.handle} namePh={mine ? me.data?.full_name : row?.shown_name} slots={slots} adds={{ shows: ["post a show", `/compose?kind=event&creator=${row?.user_id ?? 1}`], prices: ["add something to book", "/compose?kind=list&what=service"] }} save={save}
      b={{ id: v.user_id, name: v.name || row?.shown_name || "", kind: v.kind, photo_path: v.photo_path ?? row?.shown_photo ?? null, bio: v.bio, price: v.price, proof: v.proof, media: v.media, page: v.page, stars: page.data?.stars }}
      draft="creator" onSee={() => router.push(`/c/${v.handle}` as never)} onShare={() => setSharing(true)}
      above={
        <View style={{ borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, paddingHorizontal: 14 }}>
          {other.length ? <View style={{ paddingVertical: 10, gap: 6, borderBottomWidth: 1, borderBottomColor: c.div }}>{other.map(pageRow)}</View> : null}
          <Row gap={10} style={{ minHeight: 52 }}><T size={15.5} weight="bold" style={{ flex: 1 }}>show this page</T><Toggle value={v.active} onValueChange={(on) => save({ active: on }).catch((e) => toast(friendlyError(e)))} accessibilityLabel="Show this page" /></Row>
          {/* only for a page with a calendar on it */}
          {(v.page?.sections ?? []).some((x) => x.kind === "dates") || !shows(v.kind) ? <Row gap={10} style={{ minHeight: 52, borderTopWidth: 1, borderTopColor: c.div }}><T size={15.5} weight="bold" style={{ flex: 1 }}>weekdays are open too</T><Toggle value={v.weekdays_open} onValueChange={(on) => save({ weekdays_open: on })} accessibilityLabel="Show weekdays as open" /></Row> : null}
          {mine && page.data ? <View style={{ paddingVertical: 8, borderTopWidth: 1, borderTopColor: c.div }}><PeopleOnIt page={page.data} name={v.name || row?.shown_name || "the page"} /></View> : null}
          {!mine ? <Row gap={10} style={{ minHeight: 52, borderTopWidth: 1, borderTopColor: c.div }}><T size={14.5} weight="bold" onPress={() => setPlace(true)} style={{ flex: 1 }}>you on this page</T><T size={14} weight="bold" color={c.roseInk} onPress={async () => { try { await api.creatorPeopleAnswer(as!, false); for (const k of ["creator", "creatorPagesMine", "creatorPagesOf"]) qc.invalidateQueries({ queryKey: [k] }); router.replace("/creator" as never); } catch (e) { toast(friendlyError(e)); } }}>leave it</T><MyPlace kind="creator" id={as!} name={row?.shown_name ?? "the page"} open={place} onClose={() => setPlace(false)} /></Row> : null}
          <Row gap={8} style={{ paddingVertical: 12, borderTopWidth: 1, borderTopColor: c.div }}>
            <Button small kind="soft" icon="link" asis label={`rallyu.app/@${v.handle}`} style={{ flex: 1.6 }} onPress={async () => { const r = await shareUrl(url); if (r === "copied") toast("link copied · put it in your bio"); }} />
            {mine ? <Button small kind="soft" icon="list" label="my gigs" style={{ flex: 1 }} onPress={() => router.push("/gigs" as never)} /> : null}
          </Row>
        </View>
      } />
  </>);
}
