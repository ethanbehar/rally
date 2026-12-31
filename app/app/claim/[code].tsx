// A private claim link: rallyu.app/claim/<code>. The rally team built this club's page (or this creator's) and sent the
// link to them. They see the page, one button, and after signing in with their school email it's theirs. Works once.
import { ClubsHere } from "@/components/ClubsHere";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon } from "@/components/Icon";
import { Avatar, Button, Loading, T, useToast } from "@/components/ui";
import * as claims from "@/lib/api/claims";
import { creatorKindLabel } from "@/lib/api/creators";
import { when } from "@/lib/format";
import { rememberNext } from "@/lib/nextPage";
import { friendlyError, publicUrl, supabase } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";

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
  if (p.type === "creator") {
    const k = p.creator, photos = k.media.filter((m) => m.kind === "photo"), links = k.media.filter((m) => m.kind !== "photo");
    return wrap(
      <>
        <View style={{ gap: 12, padding: 16, borderRadius: rad.lg, backgroundColor: c.soft }}>
          <T size={17} weight="black" asis style={{ lineHeight: 23 }}>this page was made for {k.name}. only you can see it until you claim it.</T>
          {p.has_page ? <Button label="open your page" kind="soft" onPress={() => router.replace("/creator" as never)} />
            : <Button label={`claim ${k.name}`} loading={busy} onPress={() => claim(k.name, async () => { await claims.claimCreator(String(code)); return "/creator"; })} />}
          <T size={12.5} color={c.muted2} asis>{p.has_page ? "you already have a creator page." : signedIn ? (p.same_school ? "everything on it is yours to change." : `you'll need to be signed in with your ${k.school} email.`) : `sign up or log in with your ${k.school} email first. you'll land back here.`}</T>
        </View>
        {/* their page as it stands */}
        <View style={{ borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, padding: 16, gap: 12 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Avatar name={k.name} path={k.photo_path} size={64} />
            <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
              <T size={20} weight="display" asis lines={2}>{k.name}</T>
              <T size={14} weight="bold" color={c.roseInk} asis>{creatorKindLabel(k.kind)}</T>
              {k.price || k.area ? <T size={13} color={c.muted2} asis lines={2}>{[k.price, k.area].filter(Boolean).join(" · ")}</T> : null}
            </View>
          </View>
          {k.bio ? <T size={15} asis style={{ lineHeight: 22 }}>{k.bio}</T> : null}
          {photos.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
              {photos.map((m) => <Image key={m.path} source={{ uri: /^https?:/.test(m.path) ? m.path : publicUrl("media", m.path)! }} style={{ width: 150, height: 180, borderRadius: rad.md, backgroundColor: c.soft }} contentFit="cover" />)}
            </ScrollView>
          ) : null}
          {links.map((m) => (
            <View key={m.path} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><Icon name={m.kind === "audio" ? "music" : "film"} size={15} color={c.ink} /><T size={14} weight="bold" asis lines={1} style={{ flex: 1 }}>{m.label || (m.kind === "audio" ? "listen" : "watch")}</T></View>
          ))}
          <T size={13} color={c.muted2} asis>rallyu.app/@{k.handle}</T>
        </View>
        <T size={12.5} color={c.muted2} asis>this link works once and stops working on {new Date(p.expires_at).toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase()}. not you, or don't want a page? tell whoever sent it and it's deleted.</T>
      </>
    );
  }
  const o = p.org;
  const go = () => claim(o.name, async () => `/org/${await claims.claimClub(String(code))}`);
  return wrap(
    <>
      {/* the banner: gone the moment it's claimed */}
      <View style={{ gap: 12, padding: 16, borderRadius: rad.lg, backgroundColor: c.soft }}>
        <T size={17} weight="black" asis style={{ lineHeight: 23 }}>this page was made for {o.name}. claim it to make it yours.</T>
        <Button label={`claim ${o.name}`} loading={busy} onPress={go} />
        <T size={12.5} color={c.muted2} asis>{signedIn ? (p.same_school ? "you'll be its owner, with full edit access." : `you'll need to be signed in with your ${o.school} email.`) : `sign up or log in with your ${o.school} email first. you'll land back here.`}</T>
      </View>
      {/* they aren't the first: the clubs at this school that already have an owner */}
      <ClubsHere schoolId={o.school_id} school={o.school} skip={o.id} />
      {/* the page as it stands */}
      <View style={{ borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, padding: 16, gap: 12 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Avatar name={o.name} path={o.logo_path} size={56} square bg={o.color ?? undefined} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <T size={20} weight="display" asis lines={2}>{o.name}</T>
            <T size={13} color={c.muted2} asis lines={1}>{o.tagline ? `${o.tagline} · ${o.school}` : o.school}</T>
          </View>
        </View>
        {o.about ? <T size={15} asis style={{ lineHeight: 22 }}>{o.about}</T> : null}
        {p.events.length ? (
          <View style={{ gap: 2 }}>
            <T size={12.5} weight="black" color={c.muted2}>coming up</T>
            {p.events.map((e, i) => (
              <View key={e.id} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 9, borderTopWidth: i ? 1 : 0, borderTopColor: c.div }}>
                {e.cover_path ? <Image source={{ uri: publicUrl("media", e.cover_path)! }} style={{ width: 44, height: 44, borderRadius: rad.sm }} contentFit="cover" /> : <View style={{ width: 44, height: 44, borderRadius: rad.sm, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}><Icon name="cal" size={17} color={c.ink} /></View>}
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T size={15} weight="bold" asis lines={1}>{e.title}</T>
                  <T size={12.5} color={c.muted2} asis lines={1}>{when(e.starts_at)}{e.location_name ? ` · ${e.location_name}` : ""}</T>
                </View>
              </View>
            ))}
          </View>
        ) : null}
        <T size={12} color={c.muted2}>managed by rally</T>
      </View>
      <T size={12.5} color={c.muted2} asis>this link works once and stops working on {new Date(p.expires_at).toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase()}. not your club? just close this page.</T>
    </>
  );
}
