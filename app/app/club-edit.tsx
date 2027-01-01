// A club's whole page, full screen and all blocks (PageEditor): for its officers, and for the rally team while nobody
// has claimed it. Once it's claimed the page is its officers' alone.
import { router, useLocalSearchParams } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { Chips } from "@/components/Chips";
import { ClubEventSheet } from "@/components/ClubEventSheet";
import { OrgBanner } from "@/components/OrgBanner";
import { PageEditor, PageTop } from "@/components/PageEditor";
import { Avatar, Empty, Loading, Screen, T } from "@/components/ui";
import { useIsAdmin, useMe, useOrg } from "@/hooks/data";
import * as api from "@/lib/api";
import { CLUB_CATS } from "@/lib/clubCats";
import { liftLegacy } from "@/lib/orgBlocks";
import { friendlyError } from "@/lib/supabase";
import { useColors } from "@/lib/theme";

export default function ClubEdit() {
  const c = useColors();
  const qc = useQueryClient();
  const { id } = useLocalSearchParams<{ id: string }>();
  const admin = useIsAdmin();
  const me = useMe();
  const q = useOrg(id);
  const o = q.data?.org as (api.Org & { unclaimed?: boolean }) | undefined;
  const [cat, setCat] = useState("");
  const [addEvent, setAddEvent] = useState(false);
  useEffect(() => { if (o) setCat(o.category); }, [o?.id, o?.category]);   // eslint-disable-line react-hooks/exhaustive-deps
  const page = useMemo(() => liftLegacy(o?.page), [o?.page]);
  if (admin.isLoading || !me.data || (q.isLoading && !q.data)) return <Screen title="edit page"><Loading /></Screen>;
  if (!o) return <Screen title="edit page"><Empty title="this page didn't open" sub={friendlyError(q.error)} action="try again" onAction={() => q.refetch()} /></Screen>;
  const officer = (q.data?.members ?? []).some((m) => m.user?.id === me.data!.id && m.role !== "member");
  const team = !!admin.data && !!o.unclaimed;
  if (!officer && !team) return <Screen title={o.name}><Empty title={admin.data ? `${o.name} has an owner now` : "officers only"} sub="the page is theirs to edit" action="open page" onAction={() => router.replace(`/org/${id}` as never)} /></Screen>;
  const again = async () => { await qc.invalidateQueries({ queryKey: ["org", o.id] }); qc.invalidateQueries({ queryKey: ["adminClubs"] }); };
  const save = async (p: api.OrgPage, tagline = o.tagline ?? "", about = o.about ?? "") => { await api.updateOrgPage(o.id, tagline, about, p); await again(); };
  const face = <Avatar name={o.name} path={o.logo_path} id={o.id} size={60} square bg={o.color} />;
  return (
    <>
      <PageEditor title="edit page" org={o} page={page} events={q.data?.events ?? []} onSave={(p) => save(p)} name={o.name} avatar={face}
        right={<Pressable accessibilityRole="button" onPress={() => router.push(`/org/${o.id}` as never)} hitSlop={8} style={{ paddingHorizontal: 10 }}><T size={14} weight="bold" color={c.roseInk}>see the page</T></Pressable>}
        top={<PageTop banner={<OrgBanner org={o} banner={page.banner_path} />} avatar={face} name={o.name} sub={CLUB_CATS.find(([k]) => k === o.category)?.[1] ?? o.category} line={o.tagline} />}
        fields={[...(team ? [{ key: "name", label: "name", ph: "chess club", max: 60 }] : []), { key: "tagline", label: "one line", ph: "casual and tournament chess", max: 40 }]}
        values={{ ...(team ? { name: o.name } : {}), tagline: o.tagline ?? "" }}
        extra={<View style={{ gap: 6 }}><T size={13} weight="black" color={c.muted2}>kind of club</T><Chips options={CLUB_CATS} value={cat} onChange={setCat} /></View>}
        onTop={async (v) => { await api.orgTopSave(o.id, { ...(team ? { name: v.name } : {}), category: cat }); await save(page, v.tagline); }}
        onLogo={async (path) => { await api.orgTopSave(o.id, { logo_path: path }); await again(); }}
        about={o.about ?? ""} aboutPh="what you do, when you meet, who should join" aboutMax={2000} onAbout={(t) => save(page, undefined, t)}
        above={team ? <Pressable accessibilityRole="button" onPress={() => setAddEvent(true)} style={{ alignSelf: "flex-end", minHeight: 28, justifyContent: "center" }}><T size={14} weight="bold" color={c.roseInk}>+ add an event</T></Pressable> : null} />
      <ClubEventSheet club={addEvent ? o : null} open={addEvent} onClose={() => setAddEvent(false)} onAdded={() => { void again(); }} />
    </>
  );
}
