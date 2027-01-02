// Everything about getting a page to other people, in one popup, wherever its share button is (Jan 2). Two different things that used to sit in
// different places: sending people to look at it, and letting someone change it. While the rally team still has a page, the second one is
// handing it over: who it's for, and the one-time link.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import { router } from "expo-router";
import { useState, type ReactNode } from "react";
import { Alert, Linking, Pressable, View } from "react-native";
import { Icon, type IconName } from "@/components/Icon";
import { PagePeople } from "@/components/PagePeople";
import { usePeopleAgain } from "@/components/PageFaces";
import { Avatar, Button, Field, Loading, Row, Sheet, T, useToast } from "@/components/ui";
import { useMe } from "@/hooks/data";
import * as api from "@/lib/api";
import * as claims from "@/lib/api/claims";
import { shareUrl } from "@/lib/shareUrl";
import { friendlyError } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";

const day = (d: string) => new Date(d).toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase();
/** team: rally's, until it's claimed. run: you say who's on it. part: you can change it, somebody else says who's on it */
export type ShareAs = "team" | "run" | "part";
export function PageShare({ open, onClose, kind, id, name, handle, as, more }: { open: boolean; onClose: () => void; kind: "club" | "creator"; id: string; name: string; /** a creator's @ */ handle?: string | null; as: ShareAs; /** anything else for this page */ more?: ReactNode }) {
  // made the first time it's opened, not before: on a phone the editor is a layer of its own, and a popup made ahead of it opens underneath
  const [made, setMade] = useState(open); if (open && !made) setMade(true);
  if (!open && !made) return null;
  return <Sheet open={open} onClose={onClose} title={name}>{open ? <Inside {...{ kind, id, name, handle, as, more, onClose }} /> : null}</Sheet>;
}
function Part({ icon, title, sub, children }: { icon: IconName; title: string; sub: string; children: ReactNode }) {
  const c = useColors();
  return (
    <View style={{ borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, padding: 14, gap: 12 }}>
      <Row gap={12}><View style={{ width: 38, height: 38, borderRadius: rad.md, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}><Icon name={icon} size={18} color={c.ink} /></View>
        <View style={{ flex: 1, minWidth: 0 }}><T size={17} weight="display">{title}</T><T size={13.5} color={c.muted2}>{sub}</T></View></Row>
      {children}
    </View>);
}
function Link({ url, children }: { url: string; children: ReactNode }) {
  const c = useColors();
  return <View style={{ gap: 10 }}><View style={{ minHeight: 42, borderRadius: rad.sm, backgroundColor: c.soft, justifyContent: "center", paddingHorizontal: 12 }}><T size={14.5} weight="bold" asis lines={1}>{url.replace(/^https?:\/\//, "").replace(/\?.*$/, "")}</T></View><Row gap={8} style={{ flexWrap: "wrap" }}>{children}</Row></View>;
}

function Inside({ kind, id, name, handle, as, more, onClose }: { kind: "club" | "creator"; id: string; name: string; handle?: string | null; as: ShareAs; more?: ReactNode; onClose: () => void }) {
  const c = useColors(), me = useMe(), toast = useToast(), ref = me.data?.ref_code;
  const club = useQuery({ queryKey: ["clubShareUrl", id, ref], queryFn: () => api.clubShareUrl({ id }, ref), enabled: kind === "club" });
  const url = kind === "club" ? club.data : handle ? `https://rallyu.app/@${handle}` : null, hidden = kind === "creator" && as === "team";
  const copy = async (u: string) => { try { await Clipboard.setStringAsync(u); toast("link copied"); } catch { toast("press and hold the link to copy it"); } };
  const look = (
    <Part icon="globe" title="share the page" sub={hidden ? "nobody can see it until it's claimed" : "anyone can look, nobody can change it"}>
      {hidden ? null : url ? <Link url={url}><Button small icon="link" label="copy link" onPress={() => void copy(url)} /><Button small kind="soft" icon="share" label="send it" onPress={() => { onClose(); void shareUrl(url, name); }} /></Link> : <Loading />}
    </Part>);
  return (
    <View style={{ gap: 12 }}>
      {as === "team" ? <><HandOver kind={kind} id={id} name={name} copy={copy} />{look}</> : <>{look}{kind === "club" ? <Officers id={id} /> : <Team id={id} can={as === "run"} />}</>}
      {kind === "club" && as === "run" ? <Pressable accessibilityRole="button" onPress={() => { onClose(); router.push(`/org/workspace/${id}?tab=members&sub=roles` as never); }} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 46, paddingHorizontal: 14, borderRadius: rad.lg, backgroundColor: pressed ? c.press : "transparent" })}><Icon name="people" size={16} color={c.ink} /><T size={15} weight="bold" style={{ flex: 1 }}>invite members to the club</T><Icon name="chevron" size={12} color={c.muted} /></Pressable> : null}
      {more}
    </View>);
}

/** Giving a page to the person it was made for. */
function HandOver({ kind, id, name, copy }: { kind: "club" | "creator"; id: string; name: string; copy: (u: string) => Promise<void> }) {
  const c = useColors(), qc = useQueryClient(), toast = useToast(), [busy, setBusy] = useState("");
  const key = ["pageClaim", kind, id], q = useQuery({ queryKey: key, queryFn: () => claims.adminPageClaim(kind, id) }), who = useQuery({ queryKey: ["pagePeople", kind, id], queryFn: () => claims.pagePeople(kind, id) });
  const again = () => { void qc.invalidateQueries({ queryKey: ["adminClubs"] }); void qc.invalidateQueries({ queryKey: ["adminCreators"] }); return q.refetch(); };
  const run = async (k: string, f: () => Promise<unknown>) => { setBusy(k); try { await f(); await again(); } catch (e) { toast(friendlyError(e)); } setBusy(""); };
  const on = who.data ?? [], code = q.data?.code, names = on.map((p) => p.name?.split(" ")[0] ?? p.email), only = names.length ? `only ${names.length > 2 ? `those ${names.length}` : names.join(" and ")} can use it` : "whoever has it can use it, once";
  const mail = () => { const to = on.map((p) => p.email).join(","), first = on.length === 1 && on[0].name ? ` ${on[0].name.split(" ")[0].toLowerCase()}` : ""; void Linking.openURL(`mailto:${to}?subject=${encodeURIComponent(`${name} on rally`)}&body=${encodeURIComponent(`hi${first}, here's your link to take over ${name}'s page on rally: ${claims.claimUrl(code!)}\n\nsign in with your school email. it works once and lasts 14 days.`)}`); };
  return (
    <Part icon="send" title="hand it over" sub="whoever claims it owns the page">
      <PagePeople kind={kind} id={id} label="who's it for?" />
      {q.isLoading ? <Loading /> : code ? <>
        <Link url={claims.claimUrl(code)}>
          <Button small icon="link" label="copy claim link" onPress={() => void copy(claims.claimUrl(code))} />
          <Button small kind="soft" icon="mail" label="email it" onPress={mail} />
          <Button small kind="soft" label="turn it off" loading={busy === "off"} onPress={() => void run("off", () => (kind === "club" ? claims.adminClaimRevoke(id) : claims.adminCreatorRevoke(id)))} />
        </Link>
        <T size={13.5} color={c.muted2} asis>{only} · until {day(q.data!.expires_at!)}</T>
      </> : <>
        <Button icon="link" label="make the claim link" loading={busy === "make"} onPress={() => void run("make", async () => { const l = await (kind === "club" ? claims.adminClaimLink(id) : claims.adminCreatorLink(id)); await copy(claims.claimUrl(l.code)); })} />
        <T size={13.5} color={c.muted2} asis>{only}</T>
      </>}
    </Part>);
}

type One = { key: string; id: string | null; name: string; path: string | null; said: string; off?: () => void };
/** The people on it, and a box to add another. */
function People({ list, loading, ph, onAdd, mailToo }: { list: One[]; loading?: boolean; ph: string; onAdd?: (u: string | null, mail: string | null) => Promise<void>; mailToo?: boolean }) {
  const c = useColors(), toast = useToast(), [q, setQ] = useState(""), t = q.trim(), mail = !!mailToo && /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(t);
  const found = useQuery({ queryKey: ["findPeople", t], queryFn: () => api.findPeople(t), enabled: !!onAdd && t.length > 1 && !t.includes("@") });
  const add = async (u: string | null, m: string | null) => { try { await onAdd!(u, m); setQ(""); } catch (e) { toast(friendlyError(e)); } };
  const hits = (found.data ?? []).filter((u) => !list.some((p) => p.id === u.id)).slice(0, 5);
  const press = (k: string, label: string, path: string | null, go: () => void, asId?: string) => <Pressable key={k} accessibilityRole="button" accessibilityLabel={`Add ${label}`} onPress={go} style={(s) => ({ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 46, borderRadius: rad.sm, backgroundColor: s.pressed ? c.press : "transparent" })}><Avatar name={label} path={path} id={asId} size={32} /><T size={15} weight="bold" asis lines={1} style={{ flex: 1 }}>{label}</T><View style={{ height: 32, paddingHorizontal: 12, borderRadius: rad.sm, backgroundColor: c.soft, justifyContent: "center" }}><T size={13.5} weight="bold">add</T></View></Pressable>;
  return (
    <View style={{ gap: 6 }}>
      {loading ? <Loading /> : list.map((p) => (
        <Row key={p.key} gap={10} style={{ minHeight: 46 }}><Avatar name={p.name} path={p.path} id={p.id ?? undefined} size={32} /><View style={{ flex: 1, minWidth: 0 }}><T size={15} weight="bold" asis lines={1}>{p.name}</T>{p.said ? <T size={13} color={c.muted2} lines={1}>{p.said}</T> : null}</View>
          {p.off ? <Pressable accessibilityRole="button" accessibilityLabel={`Take ${p.name} off`} hitSlop={8} onPress={p.off} style={{ width: 32, height: 32, alignItems: "center", justifyContent: "center" }}><Icon name="close" size={12} color={c.muted2} /></Pressable> : null}</Row>))}
      {onAdd ? <><Field value={q} onChangeText={setQ} placeholder={ph} autoCapitalize="none" autoCorrect={false} onSubmitEditing={() => { if (mail) void add(null, t); }} />
        {mail ? press("mail", t, null, () => void add(null, t)) : hits.map((u) => press(u.id, u.full_name, u.avatar_path, () => void add(u.id, null), u.id))}
        {!mail && t.length > 1 && found.isSuccess && !hits.length ? <T size={13.5} color={c.muted2}>{mailToo ? "nobody by that name. try their school email" : "nobody by that name on rally"}</T> : null}</> : null}
    </View>);
}
const sure = (name: string, go: () => void) => Alert.alert(`take ${name} off?`, "they won't be able to change the page", [{ text: "keep them", style: "cancel" }, { text: "take them off", style: "destructive", onPress: go }]);

/** A club's: its officers. */
function Officers({ id }: { id: string }) {
  const toast = useToast(), qc = useQueryClient(), key = ["orgEditors", id], q = useQuery({ queryKey: key, queryFn: () => claims.orgEditors(id) });
  const again = () => { void qc.invalidateQueries({ queryKey: key }); for (const k of [["org", id], ["wsMembers", id], ["pageFaces", "org", id]]) void qc.invalidateQueries({ queryKey: k }); };
  const off = async (p: claims.Editor) => { try { await claims.orgEditorRemove(id, p.id, p.email); again(); } catch (e) { toast(friendlyError(e)); } };
  const SAID = { added: "they're an officer now", asked: "asked them", check: "they need the verified check first, and we told them", emailed: "emailed them" };
  return (
    <Part icon="edit" title="add people to run it" sub="they can change the page and post as the club">
      <People loading={q.isLoading} mailToo ph="name or school email" onAdd={async (u, m) => { const r = await claims.orgEditorAdd(id, u, m); toast(SAID[r]); again(); }}
        list={(q.data ?? []).map((p) => ({ key: p.id ?? p.email!, id: p.id, name: p.me ? "you" : p.name, path: p.avatar_path, said: p.needs_check ? "needs the verified check" : p.waiting ? "hasn't said yes yet" : p.role ?? "", off: p.owner || p.me ? undefined : () => (p.waiting ? void off(p) : sure(p.name.split(" ")[0], () => void off(p))) }))} />
    </Part>);
}
/** A creator's page or a service's: whoever's on it with you. */
function Team({ id, can }: { id: string; can: boolean }) {
  const toast = useToast(), people = usePeopleAgain(), q = useQuery({ queryKey: ["pageFaces", "creator", id], queryFn: () => api.pagePeople("creator", id) });
  const off = async (u: string) => { try { await api.creatorPeopleRemove(u); people("creator", id); } catch (e) { toast(friendlyError(e)); } };
  return (
    <Part icon="edit" title={can ? "add people to run it" : "who runs it"} sub="they can change the page and post as it">
      <People loading={q.isLoading} ph="search by name" onAdd={can ? async (u) => { await api.creatorPeopleAdd(u!); toast("asked them"); people("creator", id); } : undefined}
        list={(q.data ?? []).map((p) => ({ key: p.id, id: p.id, name: p.mine ? "you" : p.full_name, path: p.avatar_path, said: p.waiting ? "hasn't said yes yet" : p.role ?? (p.owner ? "owner" : ""), off: !can || p.owner ? undefined : () => (p.waiting ? void off(p.id) : sure(p.full_name.split(" ")[0], () => void off(p.id))) }))} />
    </Part>);
}
