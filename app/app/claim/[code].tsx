import { BookingPage } from "@/components/BookingPage";
// A private claim link: rallyu.app/claim/<code>. The rally team built this club's page (or this creator's) and sent the
// link to them. They see the page, one button, and after signing in with their school email it's theirs. Works once.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ScrollView, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Avatar, Button, Loading, T, useToast } from "@/components/ui";
import * as claims from "@/lib/api/claims";
import { rememberNext } from "@/lib/nextPage";
import { friendlyError, publicUrl, supabase } from "@/lib/supabase";
import { useColors } from "@/lib/theme";
import { CoverPage, faceOf } from "@/components/Cover";
import { OrgPageBlocks } from "@/components/OrgBlocks";
import { MonthCal } from "@/components/MonthCal";
import { OrgBanner } from "@/components/OrgBanner";
import { PageTop } from "@/components/PageEditor";
import { VibePage } from "@/components/Vibe";
import { accentOf, liftLegacy, navTabs, ownClip } from "@/lib/orgBlocks";
import { vibeOf } from "@/lib/vibes";

export default function Claim() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const qc = useQueryClient();
  const { code } = useLocalSearchParams<{ code: string }>();
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  useEffect(() => { supabase.auth.getSession().then(({ data }) => setSignedIn(!!data.session)); }, []);
  const q = useQuery({ queryKey: ["claim", code, signedIn], queryFn: () => claims.claimPreview(String(code)), enabled: !!code && signedIn !== null, retry: false });
  const [busy, setBusy] = useState(false);
  const wrap = (kids: React.ReactNode) => (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ padding: 20, paddingTop: insets.top + 28, paddingBottom: insets.bottom + 40, gap: 16, width: "100%", maxWidth: 560, alignSelf: "center" }}>{kids}</ScrollView>
  );
  if (q.isLoading || signedIn === null) return <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 40 }}><Loading /></View>;
  const p = q.data;
  if (!p || p.state === "gone" || p.state === "expired") return wrap(
    <>
      <T size={26} weight="display">{p?.state === "expired" ? "this link has expired" : "this link doesn't work"}</T>
      <T size={15.5} color={c.muted2}>{p?.state === "expired" ? `ask whoever sent it for a new link to claim ${p.name}.` : "check that you copied all of it, or ask for a new one."}</T>
      <Button label="rally" kind="soft" onPress={() => router.replace("/" as never)} style={{ alignSelf: "flex-start" }} />
    </>
  );
  if (p.state === "used" && p.type !== "creator" && p.join) return wrap(
    <>
      <T size={26} weight="display" asis>{p.name} is on rally</T>
      <T size={15.5} color={c.muted2}>someone on your board runs the page already. come in as an officer.</T>
      <Button label={signedIn ? "join as an officer" : "sign in to join"} loading={busy} onPress={async () => { if (!signedIn) { rememberNext(`/claim/${code}`); router.push("/join" as never); return; } setBusy(true); try { const to = await claims.claimClub(String(code)); await qc.refetchQueries({ queryKey: ["access"] }).catch(() => {}); qc.invalidateQueries(); router.replace(`/org/${to}` as never); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); } }} style={{ alignSelf: "flex-start" }} />
    </>
  );
  if (p.state === "used") return wrap(
    <>
      <T size={26} weight="display">this page has already been claimed</T>
      <T size={15.5} color={c.muted2}>{p.mine ? `${p.name} is yours.` : `${p.name} ${p.type === "creator" ? "belongs to someone" : "has an owner"} now. if that should be you, ask the rally team.`}</T>
      <Button label={p.mine ? `open ${p.name}` : "rally"} kind={p.mine ? "ink" : "soft"} onPress={() => router.replace((!p.mine ? "/" : p.type === "creator" ? (p.handle ? `/c/${p.handle}` : "/") : `/org/${p.org_id}`) as never)} style={{ alignSelf: "flex-start" }} />
    </>
  );
  // the same button for both. what they may open is read again before moving on, so an early account isn't sent back
  const claim = async (name: string, take: () => Promise<string>) => {
    if (!signedIn) { rememberNext(`/claim/${code}`); router.push("/join" as never); return; }
    setBusy(true);
    try { const to = await take(); await qc.refetchQueries({ queryKey: ["access"] }).catch(() => {}); qc.invalidateQueries(); toast(`${name} is yours`); router.replace(to as never); }
    catch (e) { toast(friendlyError(e)); q.refetch(); } finally { setBusy(false); }
  };
  // one bar: whose it is and the button. under it, the page itself, exactly as people will see it
  const bar = (name: string, school: string, take: () => Promise<string>, done?: React.ReactNode) => (
    <View style={{ paddingTop: insets.top + 10, paddingBottom: 10, paddingHorizontal: 16, backgroundColor: c.bg, borderBottomWidth: 1, borderBottomColor: c.div }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, width: "100%", maxWidth: 860, alignSelf: "center" }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <T size={16} weight="black" asis lines={1}>made for {name}</T>
          <T size={12.5} color={c.muted2} asis lines={1}>{p.not_you ? "sign in with the email it was made for" : signedIn && p.same_school ? `works once, until ${new Date(p.expires_at).toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase()}` : `sign in with your ${school} email`}</T>
        </View>
        {p.not_you ? null : done ?? <Button label="claim it" loading={busy} onPress={() => claim(name, take)} />}
      </View>
    </View>);
  const whole = (top: React.ReactNode, page: React.ReactNode) => <View style={{ flex: 1, backgroundColor: c.bg }}>{top}<ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }}>{page}</ScrollView></View>;
  if (p.type === "creator") {
    const k = p.creator;
    return whole(bar(k.name, k.school, async () => { await claims.claimCreator(String(code)); return "/creator"; }, p.has_page ? <Button label="open your page" kind="soft" onPress={() => router.replace("/creator" as never)} /> : undefined),
      <BookingPage b={{ ...k, id: k.handle }} />);
  }
  const o = p.org;
  return whole(bar(o.name, o.school, async () => `/org/${await claims.claimClub(String(code))}`), <ClubLook o={o} events={p.events} />);
}

/** The club's page, drawn by the same code as the real one. */
function ClubLook({ o, events }: { o: Extract<claims.ClaimPreview, { state: "ok"; type?: "club" }>["org"]; events: { id: string; title: string; starts_at: string }[] }) {
  const c = useColors(), { height } = useWindowDimensions(), [tab, setTab] = useState<string | undefined>(undefined);
  const page = liftLegacy(o.page), navs = navTabs(page), look = vibeOf(page), now = tab ?? navs[0].id;
  const photo = page.sections?.find((s) => s.kind === "photos")?.items?.find((i) => i.img && !ownClip(i.img))?.img ?? faceOf(o.logo_path);
  const rest = <>
    {o.about ? <T size={look ? 18 : 15.5} asis style={{ lineHeight: look ? 27 : 23 }}>{o.about}</T> : null}
    <View {...({ dataSet: { pageblocks: "1" } } as object)}><OrgPageBlocks org={{ id: o.id, name: o.name }} page={page} tab={now} onTab={setTab} events={events as never} editable={false} onSave={async () => {}} /></View>
    {/* a page without its own "coming up" still shows what's next */}
    {events.length && !page.sections?.some((s) => s.kind === "events") ? <MonthCal events={events as never} accent={accentOf(page.accent)} /> : null}
  </>;
  if (look) return <VibePage page={page} id={o.id} style={{ flexGrow: 1 }}><CoverPage page={page} name={o.name} line={o.tagline} photo={photo} logo={o.logo_path} tall={height - 70} nav={navs.map((n) => ({ id: n.id, title: n.title, on: n.id === now, go: () => setTab(n.id) }))}>{rest}</CoverPage></VibePage>;
  return (
    <View style={{ width: "100%", maxWidth: 860, alignSelf: "center" }}>
      <PageTop height={240} name={o.name} line={o.tagline} sub={`${o.category} · ${o.school}`} avatar={<Avatar name={o.name} path={o.logo_path} size={60} square bg={o.color ?? undefined} />}
        banner={page.banner_path ? <Image source={{ uri: publicUrl("media", page.banner_path)! }} style={{ flex: 1 }} contentFit="cover" /> : <OrgBanner org={o} banner={null} />} />
      <View style={{ gap: 18, padding: 16, paddingBottom: 56, backgroundColor: c.bg }}>{rest}</View>
    </View>);
}
