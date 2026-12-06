// An interest's page: who's into it here, the orgs and events where it happens, and a board anyone at school can
// post to ("anyone want to lift mornings?"). Nothing to join: picking the interest on your profile is what puts
// its board posts in your feed.
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, ScrollView, TextInput, View } from "react-native";
import { openComments } from "@/components/CommentsSheet";
import { Icon } from "@/components/Icon";
import { Avatar, Loading, Row, Screen, T, useToast } from "@/components/ui";
import { useMe, useOrgs, useSchool } from "@/hooks/data";
import { FlagSheet, type FlagTarget } from "@/components/FlagSheet";
import * as api from "@/lib/api";
import { matchInterests } from "@/lib/interests";
import { friendlyError, publicUrl, uploadImage } from "@/lib/supabase";
import { fonts, useColors, rad, fx } from "@/lib/theme";

const ago = (iso: string) => { const m = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000)); return m < 60 ? `${m}m` : m < 1440 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`; };
const when = (iso: string) => new Date(iso).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }).toLowerCase();

export default function InterestPage() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const name = decodeURIComponent(String(useLocalSearchParams<{ name: string }>().name ?? "")).toLowerCase();
  const school = useSchool();
  const page = useQuery({ queryKey: ["interest", name], queryFn: () => api.interestPage(name) });
  const posts = useQuery({ queryKey: ["interestPosts", name], queryFn: () => api.interestPosts(name) });
  const orgs = useOrgs();
  const events = useQuery({ queryKey: ["upcomingLite"], queryFn: api.upcomingLite, staleTime: 5 * 60_000 });
  const [draft, setDraft] = useState("");
  const me = useMe();
  const [photo, setPhoto] = useState<string | null>(null);
  const [flag, setFlag] = useState<FlagTarget>(null);
  const [busy, setBusy] = useState(false);
  const [mine, setMine] = useState<boolean | null>(null);
  const on = mine ?? page.data?.mine ?? false;

  const theOrgs = (orgs.data ?? []).filter((o: any) => matchInterests([name], `${o.name} ${o.tagline ?? ""}`, o.category).length).slice(0, 8);
  const theEvents = (events.data ?? []).filter((e) => matchInterests([name], `${e.title} ${e.description ?? ""} ${e.org?.name ?? ""}`, e.org?.category).length).slice(0, 8);
  const people = page.data ? [...page.data.friends, ...page.data.others] : [];

  const toggle = async () => {
    const next = !on; setMine(next);
    try { await api.toggleInterest(name, next); qc.invalidateQueries({ queryKey: ["me"] }); qc.invalidateQueries({ queryKey: ["interest", name] }); toast(next ? `added · posts here show in your feed` : "taken off your interests"); }
    catch (e) { setMine(!next); toast(friendlyError(e)); }
  };
  const post = async () => {
    const t = draft.trim(); if (!t && !photo) return;
    const bad = await api.textProblem(t.split("\n")[0], t).catch(() => null); if (bad) { toast(bad); return; }
    // the first line is the headline, the rest is the post
    const [first, ...rest] = t.split("\n");
    setBusy(true);
    try { const img = photo ? await uploadImage("media", photo, "posts") : null; await api.postToInterest(name, first.slice(0, 120), [first.length > 120 ? first.slice(120) : "", ...rest].join("\n").trim(), img); setDraft(""); setPhoto(null); await posts.refetch(); toast("posted"); }
    catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };

  const head = (t: string) => <T size={13} weight="bold" color={c.muted2}>{t}</T>;
  return (
    <Screen title={name} right={
      <Pressable accessibilityLabel={on ? "Take it off your interests" : "Add to your interests"} onPress={toggle} style={({ pressed }) => ({ height: 34, paddingHorizontal: 12, marginRight: 6, borderRadius: rad.md, flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: on ? c.soft : c.ink, opacity: pressed ? 0.85 : 1 })}>
        <Icon name={on ? "check" : "plus"} size={12} color={on ? c.ink : c.bg} stroke={2.6} />
        <T size={13.5} weight="bold" color={on ? c.ink : c.bg}>{on ? "into it" : "i'm into this"}</T>
      </Pressable>
    }>
      {/* who's into it here */}
      {page.isLoading ? <Loading /> : (
        <Row gap={10}>
          <View style={{ width: 40, height: 40, borderRadius: rad.md, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}><Icon name="star" size={17} color={c.muted} /></View>
          <View style={{ flex: 1 }}>
            <T size={14.5} weight="bold">{page.data?.people ? `${page.data.people} ${page.data.people === 1 ? "person" : "people"} into ${name}` : `nobody's added ${name} yet`}</T>
            <T size={12.5} color={c.muted2} asis>{page.data?.friends.length ? `${page.data.friends.length} of your friends · ` : ""}at {school.data?.short_name ?? "your school"}</T>
          </View>
        </Row>
      )}
      {people.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingRight: 8 }} style={{ marginHorizontal: -16, paddingLeft: 16 }}>
          {people.map((p) => (
            <Pressable key={p.id} onPress={() => router.push(`/u/${p.id}`)} style={{ width: 64, alignItems: "center", gap: 4 }}>
              <Avatar name={p.full_name} path={p.avatar_path} id={p.id} size={48} />
              <T size={11.5} weight="bold" asis lines={1}>{p.full_name.split(" ")[0]}</T>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}

      {/* where it happens: clubs and what's coming up */}
      {theOrgs.length || theEvents.length ? (
        <View style={{ gap: 8 }}>
          {head("at your school")}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 8 }} style={{ marginHorizontal: -16, paddingLeft: 16 }}>
            {theOrgs.map((o: any) => (
              <Pressable key={o.id} onPress={() => router.push(`/org/${o.id}` as never)} style={({ pressed }) => ({ width: 150, padding: 10, gap: 8, borderRadius: rad.md, borderWidth: 1, borderColor: c.div, backgroundColor: pressed ? c.press : c.card })}>
                <Avatar name={o.name} path={o.logo_path} size={34} square />
                <View><T size={13.5} weight="bold" asis lines={1}>{o.name}</T><T size={11.5} color={c.muted2}>{o.members?.[0]?.count ?? 0} members</T></View>
              </Pressable>
            ))}
            {theEvents.map((e) => (
              <Pressable key={e.id} onPress={() => router.push(`/event/${e.id}` as never)} style={({ pressed }) => ({ width: 150, padding: 10, gap: 8, borderRadius: rad.md, borderWidth: 1, borderColor: c.div, backgroundColor: pressed ? c.press : c.card })}>
                {e.cover_path ? <Image source={{ uri: publicUrl("media", e.cover_path)! }} style={{ width: 34, height: 34, borderRadius: rad.sm }} /> : <View style={{ width: 34, height: 34, borderRadius: rad.sm, backgroundColor: c.pink, alignItems: "center", justifyContent: "center" }}><Icon name="cal" size={15} color={c.ink} /></View>}
                <View><T size={13.5} weight="bold" asis lines={1}>{e.title}</T><T size={11.5} color={c.muted2}>{when(e.starts_at)}</T></View>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}

      {/* the board */}
      <View style={{ gap: 8 }}>
        {head("board")}
        <View style={{ padding: 12, gap: 10, borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card }}>
          <TextInput maxFontSizeMultiplier={1.3} value={draft} onChangeText={setDraft} multiline maxLength={1200} placeholder={`ask or post something about ${name}`} placeholderTextColor={c.muted2} style={{ minHeight: 44, fontSize: 15, color: c.ink, fontFamily: fonts.body, outlineStyle: "none" } as object} />
          {photo ? (
            <View style={{ alignSelf: "flex-start" }}>
              <Image source={{ uri: photo }} style={{ width: 96, height: 96, borderRadius: rad.md }} contentFit="cover" />
              <Pressable accessibilityLabel="Remove photo" onPress={() => setPhoto(null)} style={{ position: "absolute", top: 4, right: 4, width: 24, height: 24, borderRadius: 12, backgroundColor: "rgba(30,20,15,0.6)", alignItems: "center", justifyContent: "center" }}><Icon name="close" size={11} color={fx.cream} stroke={2.6} /></Pressable>
            </View>
          ) : null}
          <Row gap={8}>
            {/* a photo with it, like posting from home */}
            <Pressable accessibilityLabel="Add a photo" onPress={async () => { const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 }); if (!r.canceled) setPhoto(r.assets[0].uri); }} style={{ width: 34, height: 34, borderRadius: rad.sm, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}><Icon name="camera" size={16} color={c.ink} /></Pressable>
            <View style={{ flex: 1 }} />
            <Pressable disabled={(!draft.trim() && !photo) || busy} onPress={post} style={({ pressed }) => ({ height: 34, paddingHorizontal: 16, borderRadius: rad.md, justifyContent: "center", backgroundColor: draft.trim() || photo ? c.ink : c.soft, opacity: pressed ? 0.85 : 1 })}>
              <T size={13.5} weight="bold" color={draft.trim() || photo ? c.bg : c.muted2}>{busy ? "posting…" : "post"}</T>
            </Pressable>
          </Row>
        </View>
        {posts.isLoading ? <Loading kind="posts" /> : !(posts.data ?? []).length ? (
          <T size={13.5} color={c.muted2} style={{ paddingVertical: 8 }}>nothing yet. be the first to ask.</T>
        ) : (
          <View style={{ borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, overflow: "hidden" }}>
            {(posts.data ?? []).map((p, i, all) => (
              <Pressable key={p.id} delayLongPress={320} onLongPress={() => (p.author?.id && p.author.id !== me.data?.id ? setFlag({ type: "post", id: p.id, userId: p.author.id, name: p.author.full_name }) : null)} onPress={() => openComments({ type: "post", id: p.id, title: p.title ?? p.author?.full_name ?? "post", by: p.author?.full_name ?? "someone", byPath: p.author?.avatar_path, body: p.body })} style={({ pressed }) => ({ padding: 12, gap: 6, backgroundColor: pressed ? c.press : "transparent", borderBottomWidth: i < all.length - 1 ? 1 : 0, borderBottomColor: c.div })}>
                <Row gap={8}>
                  <Avatar name={p.author?.full_name ?? "?"} path={p.author?.avatar_path} id={p.author?.id} size={22} />
                  <T size={12.5} weight="bold" asis lines={1} style={{ flex: 1 }}>{p.author?.full_name ?? "someone"}</T>
                  <T size={11.5} color={c.muted2}>{ago(p.created_at)}</T>
                </Row>
                {p.title ? <T size={15.5} weight="bold" asis>{p.title}</T> : null}
                {p.body ? <T size={13.5} color={c.muted2} asis lines={2}>{p.body}</T> : null}
                {p.image_paths?.[0] ? <Image source={{ uri: publicUrl("media", p.image_paths[0])! }} style={{ height: 160, borderRadius: rad.md }} contentFit="cover" /> : null}
                <Row gap={5}><Icon name="chat" size={12} color={c.muted} /><T size={12} weight="bold" color={c.muted}>{p.replies ? `${p.replies} ${p.replies === 1 ? "reply" : "replies"}` : "reply"}</T></Row>
              </Pressable>
            ))}
          </View>
        )}
      </View>
      <FlagSheet target={flag} onClose={() => { setFlag(null); posts.refetch(); }} />
    </Screen>
  );
}
