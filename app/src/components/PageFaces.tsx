// The people named on a page. One person is a quiet "by" line; two or more are photos with a name and what they do; a club always has its
// officers. Pressing one opens what they wrote for this page, in from the side on a computer and up from the bottom on a phone.
// Whoever runs the page picks who's on it, their titles and the order. Each person picks whether they're shown (Jan 2).
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router } from "expo-router";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Linking, Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { SideDrawer } from "@/components/SideDrawer";
import { Avatar, Button, Field, Row, Sheet, T, Toggle, useToast } from "@/components/ui";
import { Plain } from "@/components/Vibe";
import * as api from "@/lib/api";
import { linkFor } from "@/lib/orgBlocks";
import { friendlyError, publicUrl } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";
import { useWide } from "@/lib/wide";

/** someone on a page, or a card an officer typed for somebody who isn't on rally */
export type Shown = { id?: string; full_name: string; avatar_path?: string | null; /** a picture that isn't their profile's */ img?: string | null; role?: string | null; blurb?: string | null; contact?: string | null; year?: number | string; major?: string; mine?: boolean };
/** opens somebody's card, from anywhere on the page (a team block too) */
export const PersonCtx = createContext<((p: Shown) => void) | null>(null);
export const MOST = 6;
export const usePagePeople = (k: api.PageKind, id: string | undefined) => useQuery({ queryKey: ["pageFaces", k, id], queryFn: () => api.pagePeople(k, id!), enabled: !!id });
/** the ones the page shows */
export const onPage = (l: api.PagePerson[] | undefined) => (l ?? []).filter((p) => !p.waiting && !p.hidden);
const faceUrl = (p: Shown) => p.img ?? (p.avatar_path ? publicUrl("avatars", p.avatar_path) : null);

/** One person: a small line that goes to their own profile. */
export function ByLine({ p }: { p: Shown }) {
  const c = useColors();
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={`By ${p.full_name}`} hitSlop={8} onPress={() => router.push(`/u/${p.id}` as never)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: 7, minHeight: 30, opacity: pressed ? 0.6 : 1 })}>
      <T size={14} color={c.muted2}>by</T><View {...({ dataSet: { disc: "1" } } as object)}><Avatar name={p.full_name} path={p.avatar_path} id={p.id} size={22} /></View><T size={14} weight="bold" asis>{p.full_name}</T>
    </Pressable>);
}

function Face({ p, onPress, width }: { p: Shown; onPress: () => void; width: `${number}%` }) {
  const c = useColors(), src = faceUrl(p);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={[p.full_name, p.role].filter(Boolean).join(", ")} onPress={onPress} style={({ pressed }) => ({ width, gap: 7, opacity: pressed ? 0.75 : 1 })}>
      <View style={{ width: "100%", aspectRatio: 1, borderRadius: rad.md, overflow: "hidden", backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}>{src ? <Image source={{ uri: src }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" /> : <T size={26} weight="display" color={c.muted2} asis>{p.full_name.split(/\s+/).map((x) => x[0]).slice(0, 2).join("")}</T>}</View>
      <View style={{ gap: 1 }}><T size={14.5} weight="bold" asis lines={1}>{p.full_name}</T>{p.role ? <T size={13} color={c.muted2} lines={1}>{p.role}</T> : null}</View>
    </Pressable>);
}
/** Photos in a row, a name and what they do under each. The first six, and the rest behind "see all". */
export function FaceRow({ people, word }: { people: Shown[]; word: string }) {
  const c = useColors(), wide = useWide(), open = useContext(PersonCtx), [all, setAll] = useState(false), [w, setW] = useState(0), cols = (w || (wide ? 700 : 350)) > 620 ? 6 : 3, each = `${(100 - (cols - 1) * 3) / cols}%` as const;
  if (!people.length) return null;
  const grid = (l: Shown[], width: `${number}%`) => <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: "3%", rowGap: 16 } as object}>{l.map((p, n) => <Face key={p.id ?? n} p={p} width={width} onPress={() => open?.(p)} />)}</View>;
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ gap: 12 }}>
      <Row><T size={19} weight="display" style={{ flex: 1 }}>{word}</T>{people.length > MOST ? <T size={14} weight="bold" color={c.muted2} onPress={() => setAll(true)}>see all {people.length}</T> : null}</Row>
      {grid(people.slice(0, MOST), each)}
      {all ? <Plain><SideDrawer title={word} onClose={() => setAll(false)}>{grid(people, "31.3%")}</SideDrawer></Plain> : null}
    </View>);
}

/** What someone wrote for this page, and the way to them. */
function PersonCard({ p, onClose, onEdit }: { p: Shown | null; onClose: () => void; onEdit: () => void }) {
  const c = useColors(), wide = useWide(), src = p ? faceUrl(p) : null, to = p?.contact ? linkFor(p.contact) : null;
  const inside = p ? (
    <View style={{ gap: 16 }}>
      <Row gap={14}>
        {src ? <Image source={{ uri: src }} style={{ width: 116, height: 116, borderRadius: rad.lg, backgroundColor: c.soft }} contentFit="cover" /> : <Avatar name={p.full_name} id={p.id} size={96} />}
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}><T size={24} weight="display" asis>{p.full_name}</T>{p.role ? <T size={16} color={c.muted2}>{p.role}</T> : null}{p.major || p.year ? <T size={14} color={c.muted2} asis style={{ paddingTop: 4 }}>{[p.major, p.year ? `class of ${p.year}` : null].filter(Boolean).join(" · ")}</T> : null}</View>
      </Row>
      {p.blurb ? <T size={16} asis style={{ lineHeight: 24 }}>{p.blurb}</T> : null}
      {p.contact ? <Row gap={8}><Icon name={/^@/.test(p.contact) ? "link" : "mail"} size={16} color={c.ink} /><T size={15.5} weight="bold" asis onPress={to ? () => { void Linking.openURL(to); } : undefined} style={{ flexShrink: 1 }}>{p.contact}</T></Row> : null}
      {p.id ? <Row gap={8}><Button small kind="soft" label="their profile" onPress={() => { onClose(); router.push(`/u/${p.id}` as never); }} />{p.mine ? <Button small kind="soft" icon="edit" label="change yours" onPress={onEdit} /> : null}</Row> : null}
    </View>) : null;
  if (!wide) return <Sheet open={!!p} onClose={onClose}>{inside}</Sheet>;
  return p ? <SideDrawer title="" onClose={onClose}>{inside}</SideDrawer> : null;
}

/** Mine: whether I'm on the page, and what it says about me there. */
export function MyPlace({ kind, id, name, open, onClose }: { kind: api.PageKind; id: string; name: string; open: boolean; onClose: () => void }) {
  const q = usePagePeople(kind, open ? id : undefined), me = (q.data ?? []).find((p) => p.mine), toast = useToast(), again = usePeopleAgain(), c = useColors(), [blurb, setBlurb] = useState(""), [contact, setContact] = useState(""), [on, setOn] = useState(true), [busy, setBusy] = useState(false);
  useEffect(() => { if (open && me) { setBlurb(me.blurb ?? ""); setContact(me.contact ?? ""); setOn(!me.hidden || !!me.off); } }, [open, me?.id, me?.blurb, me?.contact, me?.hidden, me?.off]);   // eslint-disable-line react-hooks/exhaustive-deps
  const save = async () => { setBusy(true); try { await api.pagePersonMine(kind, id, { listed: on, blurb, contact }); again(kind, id); toast("saved"); onClose(); } catch (e) { toast(friendlyError(e)); } setBusy(false); };
  return (
    <Sheet open={open} onClose={onClose} title={`you on ${name}'s page`} footer={<Button label="save" loading={busy} disabled={!me} onPress={save} />}>
      {q.data && !me ? <T size={15} color={c.muted2}>you need a title here first</T> : <View style={{ gap: 14 }}>
        <Row gap={10} style={{ minHeight: 44 }}><T size={15.5} weight="bold" style={{ flex: 1 }}>show me on the page</T><Toggle value={on} onValueChange={setOn} accessibilityLabel="Show me on the page" /></Row>
        {me?.off ? <T size={14} color={c.muted2}>whoever runs the page has left you off for now</T> : null}
        {on ? <><Field label="a few words, just for this page" value={blurb} onChangeText={setBlurb} multiline maxLength={240} placeholder="favorite trail: killington" />
          <Field label="how to reach you" value={contact} onChangeText={setContact} maxLength={80} autoCapitalize="none" placeholder="an email or @instagram" /></> : null}
      </View>}
    </Sheet>);
}
export const usePeopleAgain = () => { const qc = useQueryClient(); return (k: api.PageKind, id: string) => { for (const key of [["pageFaces", k, id], [k === "org" ? "org" : "creator"], ["creatorPagesMine"], ["creatorPagesOf"]]) void qc.invalidateQueries({ queryKey: key }); }; };

/** Puts the cards within reach of everything on a page. */
export function PeopleHost({ kind, id, name, people, start, children }: { kind: api.PageKind; id: string; name: string; people?: api.PagePerson[]; /** open mine straight away (from a notification) */ start?: boolean; children: ReactNode }) {
  const [one, setOne] = useState<Shown | null>(null), [mine, setMine] = useState(!!start);
  return (
    <PersonCtx.Provider value={(p) => setOne({ ...p, ...(p.id ? people?.find((x) => x.id === p.id) : null), ...(p.img ? { img: p.img } : null), role: p.role ?? people?.find((x) => x.id === p.id)?.role })}>
      {children}
      <Plain><PersonCard p={one} onClose={() => setOne(null)} onEdit={() => { setOne(null); setMine(true); }} /><MyPlace kind={kind} id={id} name={name} open={mine} onClose={() => setMine(false)} /></Plain>
    </PersonCtx.Provider>);
}
