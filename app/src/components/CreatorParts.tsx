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
import { MyPlace, usePeopleAgain } from "@/components/PageFaces";
import { PopMenu } from "@/components/PopMenu";
import * as api from "@/lib/api";
import { shows } from "@/lib/bookKinds";
import { ago } from "@/lib/format";
import { friendlyError, publicUrl, uploadImage } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";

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
  const c = useColors(), { busy, run } = useAgain(), n = p.followers ?? 0, [show, setShow] = useState(true);
  return <>
    {p.asked ? (
      <View style={{ padding: 14, gap: 10, borderRadius: rad.md, backgroundColor: c.card }}>
        <T size={16} weight="bold" asis>are you part of {p.full_name}?</T>
        <T size={13.5} color={c.muted2}>say yes and you can change this page and post as it. you can leave whenever.</T>
        <Row gap={10} style={{ minHeight: 40 }}><T size={15} weight="bold" style={{ flex: 1 }}>show me on the page</T><Toggle value={show} onValueChange={setShow} accessibilityLabel="Show me on the page" /></Row>
        <Row gap={8}><Button small label="yes, that's me" disabled={busy} onPress={() => run(() => api.creatorPeopleAnswer(p.id, true, show), "you're on it")} /><Button small kind="soft" label="no" disabled={busy} onPress={() => run(() => api.creatorPeopleAnswer(p.id, false))} /></Row>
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

/** Who's on your page. You add people, say what they do and in what order, and can leave someone off it; whether they're shown is theirs to
 *  turn off. Someone who isn't on rally goes in a "meet the team" block as a card you type. */
export function PeopleOnIt({ page, name }: { page: api.CreatorPage; name: string }) {
  const c = useColors(), toast = useToast(), again = usePeopleAgain();
  const [adding, setAdding] = useState(false), [q, setQ] = useState(""), [role, setRole] = useState(""), [mine, setMine] = useState(false), [at, setAt] = useState<{ x: number; y: number; p: api.PagePerson } | null>(null), [does, setDoes] = useState<api.PagePerson | null>(null), [job, setJob] = useState("");
  const found = useQuery({ queryKey: ["findPeople", q.trim()], queryFn: () => api.findPeople(q.trim()), enabled: adding && q.trim().length > 1 });
  const people = page.people ?? [], run = async (f: () => Promise<void>, said?: string) => { try { await f(); again("creator", page.id); if (said) toast(said); } catch (e) { toast(friendlyError(e)); } };
  const up = (p: api.PagePerson) => { const ids = people.filter((x) => !x.waiting).map((x) => x.id), n = ids.indexOf(p.id); if (n > 0) { [ids[n - 1], ids[n]] = [ids[n], ids[n - 1]]; void run(() => api.pagePeopleOrder("creator", page.id, ids)); } };
  return (
    <View style={{ gap: 4 }}>
      <Row style={{ minHeight: 40 }}><T size={15.5} weight="bold" style={{ flex: 1 }}>{page.kind === "band" ? "members" : "team"}</T><T size={14} weight="bold" color={c.roseInk} onPress={() => setAdding(true)}>+ add someone</T></Row>
      {people.map((p, n) => (
        <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={p.full_name} onPress={(e) => (p.mine ? setMine(true) : setAt({ x: e.nativeEvent.pageX, y: e.nativeEvent.pageY, p }))} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48, opacity: pressed ? 0.7 : 1 })}>
          <Avatar name={p.full_name} path={p.avatar_path} id={p.id} size={32} />
          <View style={{ flex: 1, minWidth: 0 }}><T size={14.5} weight="bold" asis lines={1}>{p.mine ? "you" : p.full_name}</T>{p.waiting || p.role || p.hidden ? <T size={12.5} color={c.muted2} asis lines={1}>{p.waiting ? "hasn't said yes yet" : [p.role, p.off ? "left off the page" : p.hidden ? "chose not to be shown" : null].filter(Boolean).join(" · ")}</T> : null}</View>
          {n && !p.waiting && people.length > 1 ? <Pressable accessibilityRole="button" accessibilityLabel={`Move ${p.full_name} up`} hitSlop={8} onPress={() => up(p)} style={{ width: 32, height: 32, alignItems: "center", justifyContent: "center", transform: [{ rotate: "-90deg" }] }}><Icon name="chevron" size={13} color={c.muted2} /></Pressable> : null}
          <Icon name={p.mine ? "edit" : "more"} size={15} color={c.muted2} />
        </Pressable>
      ))}
      <PopMenu at={at} onClose={() => setAt(null)} items={at ? [
        { label: "what they do", icon: "edit", onPress: () => { setJob(at.p.role ?? ""); setDoes(at.p); } },
        ...(at.p.waiting ? [] : [{ label: at.p.off ? "put them on the page" : "leave them off the page", icon: "eye" as const, onPress: () => { void run(() => api.pagePersonSet("creator", page.id, at.p.id, { off: !at.p.off })); } }]),
        { label: "remove", icon: "trash", danger: true, onPress: () => { void run(() => api.creatorPeopleRemove(at.p.id)); } }] : []} />
      <Sheet open={!!does} onClose={() => setDoes(null)} title={does ? `what ${does.full_name.split(" ")[0]} does` : ""} footer={<Button label="save" onPress={() => { const p = does!; setDoes(null); void run(() => api.pagePersonSet("creator", page.id, p.id, { role: job })); }} />}><Field value={job} onChangeText={setJob} maxLength={40} placeholder="drums, lights, editing" /></Sheet>
      <MyPlace kind="creator" id={page.id} name={name} open={mine} onClose={() => setMine(false)} />
      <Sheet open={adding} onClose={() => setAdding(false)} title="add someone">
        <View style={{ gap: 12 }}>
          <T size={14} color={c.muted2}>they get asked first. once they say yes they can change the page and post as it.</T>
          <Field value={role} onChangeText={setRole} maxLength={40} placeholder="what they do (drums, lights), optional" />
          <Field value={q} onChangeText={setQ} placeholder="search by name" autoCapitalize="none" />
          {(found.data ?? []).filter((u) => !people.some((p) => p.id === u.id)).slice(0, 6).map((u) => (
            <Row key={u.id} gap={10} style={{ minHeight: 48 }}><Avatar name={u.full_name} path={u.avatar_path} id={u.id} size={36} /><T size={15} weight="bold" asis lines={1} style={{ flex: 1 }}>{u.full_name}</T><Button small kind="soft" label="ask" onPress={() => run(async () => { await api.creatorPeopleAdd(u.id, role.trim() || undefined); setQ(""); setRole(""); setAdding(false); }, `asked ${u.full_name.split(" ")[0]}`)} /></Row>
          ))}
          {found.isSuccess && q.trim().length > 1 && !found.data.length ? <T size={14} color={c.muted2}>nobody by that name on rally. a "meet the team" block takes a name and photo you type in</T> : null}
        </View>
      </Sheet>
    </View>
  );
}
