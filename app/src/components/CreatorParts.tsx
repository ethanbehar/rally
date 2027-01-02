// The social side of a creator page: who's behind it (a band is five people), following it, what it posts, and for the
// people on it, adding each other and posting as it.
import { Act, ActRow } from "@/components/PageActs";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { pickPhotos } from "@/components/compose/shared";
import { Icon } from "@/components/Icon";
import { Avatar, Button, Field, Row, Sheet, T, Toggle, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { shows } from "@/lib/bookKinds";
import { ago } from "@/lib/format";
import { friendlyError, publicUrl, uploadImage } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";

/** The people behind it, each opening their own profile. */
export function BehindIt({ people }: { people: api.CreatorPerson[] }) {
  const c = useColors(), list = people.filter((p) => !p.waiting);
  if (!list.length) return null;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {list.map((p) => (
        <Pressable key={p.id} accessibilityRole="link" accessibilityLabel={p.full_name} onPress={() => router.push(`/u/${p.id}` as never)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44, paddingLeft: 6, paddingRight: 13, borderRadius: rad.md, backgroundColor: pressed ? c.press : c.card })}>
          <Avatar name={p.full_name} path={p.avatar_path} id={p.id} size={32} />
          <View><T size={14} weight="bold" asis>{p.full_name}</T>{p.role ? <T size={12} color={c.muted2} asis>{p.role}</T> : null}</View>
        </Pressable>
      ))}
    </View>
  );
}

/** What it's posted lately. */
export function PagePosts({ posts }: { posts: api.CreatorPost[] }) {
  const c = useColors();
  if (!posts.length) return null;
  return (
    <View style={{ gap: 8 }}>
      <T size={13} weight="black" color={c.muted2}>lately</T>
      {posts.slice(0, 4).map((p) => (
        <Pressable key={p.id} accessibilityRole="button" onPress={() => router.push(`/post/${p.id}` as never)} style={({ pressed }) => ({ flexDirection: "row", gap: 12, padding: 12, borderRadius: rad.md, backgroundColor: pressed ? c.press : c.card })}>
          {p.image_paths?.[0] ? <Image source={{ uri: publicUrl("media", p.image_paths[0])! }} style={{ width: 58, height: 58, borderRadius: rad.sm, backgroundColor: c.soft }} contentFit="cover" /> : null}
          <View style={{ flex: 1, minWidth: 0, gap: 3 }}><T size={15} asis lines={3} style={{ lineHeight: 21 }}>{p.body ?? "new photos"}</T><T size={12.5} color={c.muted2}>{ago(p.created_at)}</T></View>
        </Pressable>
      ))}
    </View>
  );
}

const useAgain = () => { const qc = useQueryClient(), toast = useToast(), [busy, setBusy] = useState(false); const again = () => { for (const k of ["creator", "creatorPagesMine", "creatorPagesOf"]) qc.invalidateQueries({ queryKey: [k] }); }; return { busy, again, run: async (f: () => Promise<void>, said?: string) => { setBusy(true); try { await f(); again(); if (said) toast(said); } catch (e) { toast(friendlyError(e)); } setBusy(false); } }; };
/** The line of buttons on their page: ask them, follow, share. Theirs: post an update, add a show. */
export function CreatorActs({ p, ask, align, signedIn, onShare, onJoin }: { p: api.CreatorPage; /** the thing to press */ ask: { label: string; onPress: () => void }; align?: "left" | "center" | "right"; signedIn: boolean | null; onShare: () => void; /** signed out and wants to follow */ onJoin: () => void }) {
  const { busy, again, run } = useAgain(), [posting, setPosting] = useState(false);
  return (
    <ActRow align={align}>
      {p.can_edit ? <>
        <Act main icon="edit" text="post an update" onPress={() => setPosting(true)} />
        <Act icon="cal" text={shows(p.kind) ? "add a show" : "add an event"} onPress={() => router.push(`/compose?kind=event&creator=${p.id}` as never)} />
      </> : <>
        <Act main text={ask.label} onPress={ask.onPress} />
        <Act on={p.following} icon={p.following ? "check" : "plus"} text={p.following ? "following" : "follow"} off={busy} onPress={() => (signedIn === false ? onJoin() : run(() => api.creatorFollow(p.id, !p.following), p.following ? undefined : "you'll hear when they post or have a show"))} />
      </>}
      <Act icon="share" label="Share" onPress={onShare} />
      <PostSheet open={posting} name={p.full_name} photo={p.avatar_path} owner={p.id} followers={p.followers ?? 0} onClose={() => setPosting(false)} onSent={again} />
    </ActRow>
  );
}
/** You've been put on it: say yes or no. And how many follow it. */
export function PageAsked({ p }: { p: api.CreatorPage }) {
  const c = useColors(), { busy, run } = useAgain(), n = p.followers ?? 0;
  return <>
    {p.asked ? (
      <View style={{ padding: 14, gap: 10, borderRadius: rad.md, backgroundColor: c.card }}>
        <T size={16} weight="bold" asis>are you part of {p.full_name}?</T>
        <T size={13.5} color={c.muted2}>say yes and your name goes on this page. you can change it and post as it, and you can leave whenever.</T>
        <Row gap={8}><Button small label="yes, that's me" disabled={busy} onPress={() => run(() => api.creatorPeopleAnswer(p.id, true), "you're on it")} /><Button small kind="soft" label="no" disabled={busy} onPress={() => run(() => api.creatorPeopleAnswer(p.id, false))} /></Row>
      </View>
    ) : null}
    {n ? <T size={13} color={c.muted2}>{n} {n === 1 ? "person follows" : "people follow"} this</T> : null}
  </>;
}

/** A few words and photos, posted to campus as the page; the people who follow it are told. */
export function PostSheet({ open, name, photo, owner, followers, onClose, onSent }: { open: boolean; name: string; photo: string | null; owner: string; followers: number; onClose: () => void; onSent: () => void }) {
  const c = useColors(), toast = useToast(), qc = useQueryClient();
  const [body, setBody] = useState(""), [pics, setPics] = useState<string[]>([]), [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    try {
      const paths: string[] = []; for (const u of pics) paths.push(await uploadImage("media", u));
      await api.creatorPost(owner, body, paths);
      setBody(""); setPics([]); onSent(); qc.invalidateQueries({ queryKey: ["feed"] }); onClose(); toast("posted");
    } catch (e) { toast(friendlyError(e)); }
    setBusy(false);
  };
  return (
    <Sheet open={open} onClose={onClose} title="post an update" footer={<Button label="post" loading={busy} disabled={!body.trim() && !pics.length} onPress={send} />}>
      <View style={{ gap: 12 }}>
        <Row gap={10}><Avatar name={name} path={photo} size={34} /><View><T size={15} weight="bold" asis>{name}</T><T size={12.5} color={c.muted2}>{followers ? `campus sees it · ${followers} ${followers === 1 ? "follower gets" : "followers get"} told` : "everyone on campus sees it"}</T></View></Row>
        <Field value={body} onChangeText={setBody} multiline maxLength={1000} placeholder="new single friday, a set this weekend, two spots left" />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {pics.map((u) => <Pressable key={u} accessibilityLabel="Take this photo off" onPress={() => setPics(pics.filter((x) => x !== u))}><Image source={{ uri: u }} style={{ width: 72, height: 72, borderRadius: rad.sm }} contentFit="cover" /><View style={{ position: "absolute", top: 4, right: 4, width: 20, height: 20, borderRadius: 10, backgroundColor: "rgba(30,20,15,0.6)", alignItems: "center", justifyContent: "center" }}><Icon name="close" size={10} color="#FFF8EC" stroke={3} /></View></Pressable>)}
          {pics.length < 6 ? <Pressable accessibilityRole="button" accessibilityLabel="Add photos" onPress={async () => { const a = await pickPhotos(6 - pics.length); setPics((x) => [...x, ...a].slice(0, 6)); }} style={({ pressed }) => ({ width: 72, height: 72, borderRadius: rad.sm, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? c.press : c.soft })}><Icon name="camera" size={20} color={c.ink} /></Pressable> : null}
        </View>
      </View>
    </Sheet>
  );
}

/** Who's on your page: everyone here is shown on it and can change it, once they've said yes. Only whoever made the page
 *  adds and removes people. */
export function PeopleOnIt({ page, showOwner, onShowOwner }: { page: api.CreatorPage; showOwner: boolean; onShowOwner: (on: boolean) => void }) {
  const c = useColors(), toast = useToast(), qc = useQueryClient();
  const [adding, setAdding] = useState(false), [q, setQ] = useState(""), [role, setRole] = useState("");
  const found = useQuery({ queryKey: ["findPeople", q.trim()], queryFn: () => api.findPeople(q.trim()), enabled: adding && q.trim().length > 1 });
  const people = page.people ?? [], run = async (f: () => Promise<void>, said?: string) => { try { await f(); await qc.invalidateQueries({ queryKey: ["creator"] }); if (said) toast(said); } catch (e) { toast(friendlyError(e)); } };
  return (
    <View style={{ gap: 4 }}>
      <Row style={{ minHeight: 40 }}><T size={15.5} weight="bold" style={{ flex: 1 }}>who's behind it</T><T size={14} weight="bold" color={c.roseInk} onPress={() => setAdding(true)}>+ add someone</T></Row>
      {people.map((p) => (
        <Row key={p.id} gap={10} style={{ minHeight: 46 }}>
          <Avatar name={p.full_name} path={p.avatar_path} id={p.id} size={32} />
          <View style={{ flex: 1, minWidth: 0 }}><T size={14.5} weight="bold" asis lines={1}>{p.owner ? "you" : p.full_name}</T><T size={12.5} color={c.muted2} asis lines={1}>{p.owner ? (showOwner ? "named on the page" : "not named on the page") : p.waiting ? "hasn't said yes yet" : [p.role, "can edit and post"].filter(Boolean).join(" · ")}</T></View>
          {p.owner ? <Toggle value={showOwner} onValueChange={onShowOwner} accessibilityLabel="Show my name on the page" /> : <Pressable accessibilityLabel={`Remove ${p.full_name}`} hitSlop={8} onPress={() => run(() => api.creatorPeopleRemove(p.id))} style={{ width: 32, height: 32, alignItems: "center", justifyContent: "center" }}><Icon name="close" size={14} color={c.muted2} /></Pressable>}
        </Row>
      ))}
      <Sheet open={adding} onClose={() => setAdding(false)} title="add someone">
        <View style={{ gap: 12 }}>
          <T size={14} color={c.muted2}>they get asked first. once they say yes they're named on the page and can change it and post as it.</T>
          <Field value={role} onChangeText={setRole} maxLength={40} placeholder="what they do (drums, lights), optional" />
          <Field value={q} onChangeText={setQ} placeholder="search by name" autoCapitalize="none" />
          {(found.data ?? []).filter((u) => !people.some((p) => p.id === u.id)).slice(0, 6).map((u) => (
            <Row key={u.id} gap={10} style={{ minHeight: 48 }}><Avatar name={u.full_name} path={u.avatar_path} id={u.id} size={36} /><T size={15} weight="bold" asis lines={1} style={{ flex: 1 }}>{u.full_name}</T><Button small kind="soft" label="ask" onPress={() => run(async () => { await api.creatorPeopleAdd(u.id, role.trim() || undefined); setQ(""); setRole(""); setAdding(false); }, `asked ${u.full_name.split(" ")[0]}`)} /></Row>
          ))}
          {found.isSuccess && q.trim().length > 1 && !found.data.length ? <T size={14} color={c.muted2}>nobody by that name on rally</T> : null}
        </View>
      </Sheet>
    </View>
  );
}
