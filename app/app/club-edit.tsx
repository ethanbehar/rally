// The rally team builds a whole club page that nobody has claimed yet: pictures, words, links and every block, full
// screen. On a computer the words are on the left and the page itself is on the right, changing as you type. On a
// phone it's one page, top to bottom. Claimed pages belong to their officers and can't be edited here.
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Chips } from "@/components/Chips";
import { ClubEventSheet } from "@/components/ClubEventSheet";
import { Icon } from "@/components/Icon";
import { OrgPageBlocks } from "@/components/OrgBlocks";
import { OrgBanner } from "@/components/OrgBanner";
import { Avatar, Button, Empty, Field, Loading, Row, Screen, T, useToast, useUnsaved } from "@/components/ui";
import { useIsAdmin, useOrg } from "@/hooks/data";
import * as api from "@/lib/api";
import * as claims from "@/lib/api/claims";
import { CLUB_CATS } from "@/lib/clubCats";
import { pickPhoto } from "@/lib/pickPhoto";
import { friendlyError, uploadImage } from "@/lib/supabase";
import { fx, rad, useColors } from "@/lib/theme";
import { COL_WIDE, useWide } from "@/lib/wide";

type Words = { name: string; tagline: string; about: string; category: string };

export default function ClubEdit() {
  const c = useColors();
  const toast = useToast();
  const wide = useWide();
  const qc = useQueryClient();
  const { id } = useLocalSearchParams<{ id: string }>();
  const admin = useIsAdmin();
  const q = useOrg(id);
  const o = q.data?.org as (api.Org & { unclaimed?: boolean; school_short?: string }) | undefined;
  const [w, setW] = useState<Words | null>(null);
  const [logo, setLogo] = useState<string | null>(null);
  const [page, setPage] = useState<api.OrgPage>({});
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState("");
  const [addEvent, setAddEvent] = useState(false);
  useUnsaved(dirty);
  useEffect(() => {
    if (!o) return;
    setW({ name: o.name, tagline: o.tagline ?? "", about: o.about ?? "", category: o.category }); setLogo(o.logo_path); setPage((o.page ?? {}) as api.OrgPage);
  }, [o?.id]);   // eslint-disable-line react-hooks/exhaustive-deps

  if (admin.isLoading || (q.isLoading && !q.data)) return <Screen title="edit page"><Loading /></Screen>;
  if (!admin.data) return <Screen title="edit page"><Empty title="the rally team only" /></Screen>;
  if (!o) return <Screen title="edit page"><Empty title="this page didn't open" sub={friendlyError(q.error)} action="try again" onAction={() => q.refetch()} /></Screen>;
  if (!o.unclaimed) return <Screen title={o.name}><Empty title={`${o.name} has an owner now`} sub="the page is theirs to edit" action="open page" onAction={() => router.replace(`/org/${id}` as never)} /></Screen>;
  if (!w) return <Screen title="edit page"><Loading /></Screen>;

  const word = (patch: Partial<Words>) => { setW({ ...w, ...patch }); setDirty(true); };
  const link = (patch: Partial<api.OrgPage>) => { setPage({ ...page, ...patch }); setDirty(true); };
  // everything on the page is saved together, so a block and the words around it are never out of step
  const save = async (next: api.OrgPage = page, pic: string | null = logo) => {
    await claims.adminClubSave(o.id, { name: w.name, category: w.category, logo_path: pic ?? "" });
    await api.updateOrgPage(o.id, w.tagline, w.about, next);
    setPage(next); setLogo(pic); setDirty(false);
    qc.invalidateQueries({ queryKey: ["org", o.id] }); qc.invalidateQueries({ queryKey: ["adminClubs"] });
  };
  const run = async (key: string, fn: () => Promise<unknown>) => { setBusy(key); try { await fn(); } catch (e) { toast(friendlyError(e)); } finally { setBusy(""); } };
  const newLogo = () => run("logo", async () => { const uri = await pickPhoto([1, 1]); if (uri) { await save(page, await uploadImage("avatars", uri, "orgs")); toast("logo saved"); } });
  const newBanner = () => run("banner", async () => { const uri = await pickPhoto([16, 9]); if (uri) { await save({ ...page, banner_path: await uploadImage("media", uri, "org-banner") }); toast("banner saved"); } });

  const head = (
    <View style={{ height: wide ? 250 : 210, borderRadius: rad.lg, overflow: "hidden", justifyContent: "flex-end" }}>
      <OrgBanner org={{ ...o, name: w.name, logo_path: logo }} banner={page.banner_path} />
      <LinearGradient pointerEvents="none" colors={["rgba(30,20,15,0.2)", "rgba(30,20,15,0.05)", "rgba(30,20,15,0.72)"]} locations={[0, 0.4, 0.9]} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
      <Row gap={8} style={{ position: "absolute", top: 12, right: 12 }}>
        {page.banner_path ? <Pill label="remove" onPress={() => run("banner", () => save({ ...page, banner_path: undefined }))} /> : null}
        <Pill icon="camera" label={busy === "banner" ? "saving…" : page.banner_path ? "change banner" : "add a banner"} onPress={newBanner} />
      </Row>
      <Row gap={12} style={{ padding: 16 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Change logo" onPress={newLogo}>
          <View style={{ borderRadius: 20, borderWidth: 2, borderColor: fx.creamWarm }}><Avatar name={w.name || "?"} path={logo} id={o.id} size={60} square bg={o.color} /></View>
          <View style={{ position: "absolute", right: -6, bottom: -6, width: 26, height: 26, borderRadius: 13, backgroundColor: fx.creamWarm, alignItems: "center", justifyContent: "center" }}><Icon name="camera" size={13} color={fx.ink} /></View>
        </Pressable>
        <View style={{ flex: 1, minWidth: 0 }}>
          <T size={25} weight="display" asis lines={2} color={fx.creamWarm} style={{ lineHeight: 29 }}>{w.name || "club name"}</T>
          {w.tagline ? <T size={14.5} weight="semi" asis lines={2} color={fx.creamWarm}>{w.tagline}</T> : null}
        </View>
      </Row>
    </View>
  );
  const words = (
    <View style={{ gap: 14 }}>
      <Field label="name" value={w.name} onChangeText={(v) => word({ name: v })} maxLength={60} />
      <Field label="one line" value={w.tagline} onChangeText={(v) => word({ tagline: v })} placeholder="casual and tournament chess" maxLength={40} />
      <Field label="about" value={w.about} onChangeText={(v) => word({ about: v })} placeholder="what they do, when they meet, who should join" multiline maxLength={2000} style={{ minHeight: wide ? 150 : 110 }} />
      <View style={{ gap: 6 }}><T size={13} weight="black" color={c.muted2}>kind of club</T><Chips options={CLUB_CATS} value={w.category} onChange={(k) => word({ category: k })} /></View>
      <Field label="instagram" value={page.instagram ?? ""} onChangeText={(v) => link({ instagram: v })} autoCapitalize="none" autoCorrect={false} placeholder="@theclub" />
      <Field label="main button" value={page.cta_label ?? ""} onChangeText={(v) => link({ cta_label: v })} maxLength={24} placeholder="sign up for tryouts" />
      <Field label="where it goes" value={page.cta_url ?? ""} onChangeText={(v) => link({ cta_url: v })} autoCapitalize="none" autoCorrect={false} placeholder="a link" />
      <Field label="video" value={page.video_url ?? ""} onChangeText={(v) => link({ video_url: v })} autoCapitalize="none" autoCorrect={false} placeholder="a youtube link" />
    </View>
  );
  const events = (q.data?.events ?? []).filter((e) => new Date(e.starts_at) > new Date());
  const rest = (
    <>
      {wide && w.about ? <View style={{ gap: 4 }}><T size={13} weight="black" color={c.muted2}>about</T><T size={15} asis>{w.about}</T></View> : null}
      {/* the club's blocks and sub-pages, with the same builder its officers will have */}
      <OrgPageBlocks org={{ id: o.id, name: w.name }} page={page} events={q.data?.events ?? []} editable startEditing onSave={(next) => save(next)} />
      <View style={{ gap: 8 }}>
        <Row gap={8}><T size={17} weight="display" style={{ flex: 1 }}>events</T><Button small kind="soft" icon="plus" label="add an event" onPress={() => setAddEvent(true)} /></Row>
        {events.length ? events.map((e) => (
          <Pressable key={e.id} accessibilityRole="button" onPress={() => router.push(`/event/${e.id}` as never)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: pressed ? c.press : c.card })}>
            <View style={{ flex: 1, minWidth: 0 }}><T size={15} weight="bold" asis lines={1}>{e.title}</T><T size={12.5} color={c.muted2} asis lines={1}>{new Date(e.starts_at).toLocaleString("en", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).toLowerCase()}</T></View>
            <Icon name="chevron" size={13} color={c.muted} />
          </Pressable>
        )) : <T size={13.5} color={c.muted2}>none coming up</T>}
      </View>
    </>
  );
  const bar = (
    <Row gap={8} style={{ paddingRight: 8 }}>
      {wide ? <Button small kind="outline" label="see the page" onPress={() => router.push(`/org/${o.id}` as never)} /> : null}
      <Button small label={dirty ? "save" : "saved"} disabled={!dirty || w.name.trim().length < 2} loading={busy === "save"} onPress={() => run("save", async () => { await save(); toast("saved"); })} />
    </Row>
  );
  const sheet = <ClubEventSheet club={addEvent ? { id: o.id, name: w.name } : null} open={addEvent} onClose={() => setAddEvent(false)} onAdded={() => { q.refetch(); qc.invalidateQueries({ queryKey: ["adminClubs"] }); }} />;
  const title = wide ? `edit ${o.name}` : "edit page";
  if (!wide) return <Screen title={title} right={bar}>{head}{words}{rest}{sheet}</Screen>;
  return (
    <Screen title={title} right={bar} width={COL_WIDE} scroll={false}>
      <View style={{ flex: 1, flexDirection: "row", gap: 28, paddingHorizontal: 16 }}>
        <Side width={380}>{words}</Side>
        <Side>{head}{rest}</Side>
      </View>
      {sheet}
    </Screen>
  );
}

/** One half of the screen on a computer, scrolling by itself. */
function Side({ children, width }: { children: ReactNode; width?: number }) {
  return (
    <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={width ? { width, flexGrow: 0, flexShrink: 0 } : { flex: 1 }} contentContainerStyle={{ gap: 16, paddingTop: 10, paddingBottom: 60, paddingHorizontal: width ? 2 : 16 }}>
      {children}
    </ScrollView>
  );
}
function Pill({ icon, label, onPress }: { icon?: "camera"; label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ height: 34, paddingHorizontal: 12, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 7, backgroundColor: fx.creamWarm, opacity: pressed ? 0.8 : 1 })}>
      {icon ? <Icon name={icon} size={14} color={fx.ink} /> : null}<T size={13} weight="bold" color={fx.ink}>{label}</T>
    </Pressable>
  );
}
