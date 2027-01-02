// A club's whole page, full screen and all blocks (PageEditor): for its officers, and for the rally team while nobody
// has claimed it. Once it's claimed the page is its officers' alone.
import { setShorts, shortOf } from "@/lib/format";
import { ClubLink } from "@/components/PageSettings";
import { PagePeople } from "@/components/PagePeople";
import { shareUrl } from "@/lib/shareUrl";
import { router, useLocalSearchParams } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { PickBox } from "@/components/PickBox";
import { ClubEventSheet } from "@/components/ClubEventSheet";
import { OrgBanner } from "@/components/OrgBanner";
import { PageEditor, PageTop } from "@/components/PageEditor";
import { Avatar, Empty, Loading, Screen, T, useToast } from "@/components/ui";
import { useIsAdmin, useMe, useOrg } from "@/hooks/data";
import * as api from "@/lib/api";
import { CLUB_CATS } from "@/lib/clubCats";
import { liftLegacy } from "@/lib/orgBlocks";
import { friendlyError } from "@/lib/supabase";
import { useColors } from "@/lib/theme";

export default function ClubEdit() {
  const c = useColors();
  const qc = useQueryClient();
  const toast = useToast();
  const { id } = useLocalSearchParams<{ id: string }>();
  const admin = useIsAdmin();
  const me = useMe();
  const q = useOrg(id);
  const o = q.data?.org as (api.Org & { unclaimed?: boolean }) | undefined;
  const [cat, setCat] = useState("");
  const [addEvent, setAddEvent] = useState(false);
  useEffect(() => { if (o) setCat(o.category); }, [o?.id, o?.category]);   // eslint-disable-line react-hooks/exhaustive-deps
  const page = useMemo(() => liftLegacy(o?.page), [o?.page]);
  // the page, its line and its about save together, so each save sends the newest of all three
  const now = useRef<{ page: api.OrgPage; tagline: string; about: string } | null>(null), busy = useRef(0);
  useEffect(() => { if (o && !busy.current) now.current = { page, tagline: o.tagline ?? "", about: o.about ?? "" }; }, [o, page]);
  if (admin.isLoading || !me.data || (q.isLoading && !q.data)) return <Screen title="edit page"><Loading /></Screen>;
  if (!o) return <Screen title="edit page"><Empty title="this page didn't open" sub={friendlyError(q.error)} action="try again" onAction={() => q.refetch()} /></Screen>;
  const officer = (q.data?.members ?? []).some((m) => m.user?.id === me.data!.id && m.role !== "member");
  const team = !!admin.data && !!o.unclaimed, renames = team || (q.data?.members ?? []).some((m) => m.user?.id === me.data!.id && m.role === "owner");   // officers can't change the name, its owner can
  if (!officer && !team) return <Screen title={o.name}><Empty title={admin.data ? `${o.name} has an owner now` : "officers only"} sub="the page is theirs to edit" action="open page" onAction={() => router.replace(`/org/${id}` as never)} /></Screen>;
  const again = async () => { await qc.invalidateQueries({ queryKey: ["org", o.id] }); qc.invalidateQueries({ queryKey: ["adminClubs"] }); };
  const save = async (patch: Partial<{ page: api.OrgPage; tagline: string; about: string }>) => {
    const v = now.current = { ...(now.current ?? { page, tagline: o.tagline ?? "", about: o.about ?? "" }), ...patch }; busy.current++;
    try { await api.updateOrgPage(o.id, v.tagline, v.about, v.page); await again(); } finally { busy.current--; }
  };
  const kind = CLUB_CATS.find(([k]) => k === o.category)?.[1] ?? o.category;
  const face = <Avatar name={o.name} path={o.logo_path} id={o.id} size={60} square bg={o.color} />;
  return (
    <>
      <PageEditor acts={{ events: ["event", () => (team ? setAddEvent(true) : router.push(`/compose?kind=event&org=${o.id}` as never))] }} face={o.logo_path} kind="org" title={o.name} org={o} page={page} events={q.data?.events ?? []} onSave={(p) => save({ page: p })} name={o.name} avatar={face}
        onSee={() => router.push(`/org/${o.id}` as never)} onShare={async () => { const r = await shareUrl(await api.clubShareUrl(o, me.data?.ref_code), o.name); if (r === "copied") toast("link copied"); }}
        top={(x) => <PageTop banner={<OrgBanner org={o} banner={x.page.banner_path} />} avatar={face} name={x.values.name ?? o.name} sub={kind} line={x.values.tagline} />} banner={(x) => <OrgBanner org={o} banner={x.page.banner_path} />} sub={kind}
        fields={[...(renames ? [{ key: "name", label: "name", ph: "chess club", max: 60, on: "name" as const }] : []), { key: "tagline", label: "one line", ph: "casual and tournament chess", max: 40, on: "line" }, { key: "short_name", label: "short name, if people use one", ph: "UPAC", max: 8, plain: true }]}
        values={{ ...(renames ? { name: o.name } : {}), tagline: o.tagline ?? "", short_name: shortOf(o.name) ?? "" }}
        extra={<View style={{ gap: 14 }}><ClubLink id={o.id} /><View style={{ gap: 6 }}><T size={13} weight="black" color={c.muted2}>kind of club</T><PickBox options={CLUB_CATS} value={cat} onChange={(k) => { setCat(k); api.orgTopSave(o.id, { category: k }).then(again).catch((e) => { setCat(o.category); toast(friendlyError(e)); }); }} /></View></View>}
        onTop={async (v) => { const { tagline, ...rest } = v; if (tagline !== undefined) await save({ tagline }); if (Object.keys(rest).length) { await api.orgTopSave(o.id, rest); if ("short_name" in rest) { setShorts(await api.orgShorts()); void qc.invalidateQueries({ queryKey: ["orgShorts"] }); } await again(); } }}
        onLogo={async (path) => { await api.orgTopSave(o.id, { logo_path: path }); await again(); }}
        about={o.about ?? ""} aboutPh="what you do, when you meet, who should join" aboutMax={2000} onAbout={(t) => save({ about: t })}
        above={team ? <View style={{ gap: 14 }}>{officer ? null : <PagePeople kind="club" id={o.id} />}</View> : null} />
      <ClubEventSheet club={addEvent ? o : null} open={addEvent} onClose={() => setAddEvent(false)} onAdded={() => { void again(); }} />
    </>
  );
}
