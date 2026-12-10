// The student wishlist: what students want fixed or added on campus, upvoted. Officials and candidates (campus mods
// list them, with a label) can adopt a wish and post updates; mods move its status along. Rally takes no side:
// any listed official or candidate can adopt anything, the same way.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Avatar, Button, Empty, Field, Loading, Row, Screen, Sheet, T, useCanModerate, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { ago } from "@/lib/format";
import { friendlyError } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";

export const WISH_CATS: api.WishCat[] = ["academics", "housing", "food", "safety", "clubs", "getting around", "money", "other"];
export const statusTone = (s: api.WishStatus, c: ReturnType<typeof useColors>): [string, string] =>
  s === "done" ? [c.sage, c.sageInk] : s === "in progress" ? [c.blue, c.blueInk] : s === "adopted" ? [c.butter, c.butterInk] : s === "not happening" ? [c.soft, c.muted2] : [c.soft, c.ink];

export default function Wishlist() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const canMod = useCanModerate();
  const [sort, setSort] = useState<"top" | "new" | "adopted" | "done">("top");
  const [cat, setCat] = useState<api.WishCat | null>(null);
  const [posting, setPosting] = useState(false);
  const [officials, setOfficials] = useState(false);
  const q = useQuery({ queryKey: ["wishes", sort], queryFn: () => api.wishes(sort) });
  const list = (q.data?.wishes ?? []).filter((w) => !cat || w.category === cat);
  const vote = async (w: api.Wish) => { try { await api.wishVote(w.id, !w.voted); qc.invalidateQueries({ queryKey: ["wishes"] }); } catch (e) { toast(friendlyError(e)); } };
  return (
    <Screen title="student wishlist" right={canMod ? <Pressable hitSlop={8} onPress={() => setOfficials(true)}><T size={13.5} weight="bold" color={c.roseInk}>who can adopt</T></Pressable> : undefined}>
      <T size={13.5} color={c.muted2}>what students want fixed or added here. upvote what you agree with. officials and candidates can take a wish on, and you'll see what happens with it.</T>
      <Button icon="plus" label="add a wish" onPress={() => setPosting(true)} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 6 }}>
        {([["top", "most wanted"], ["new", "new"], ["adopted", "taken on"], ["done", "done"]] as const).map(([k, l]) => <Pressable key={k} onPress={() => setSort(k)} style={{ height: 32, paddingHorizontal: 12, borderRadius: 16, justifyContent: "center", backgroundColor: sort === k ? c.ink : c.soft }}><T size={13} weight="bold" color={sort === k ? c.bg : c.ink}>{l}</T></Pressable>)}
        <View style={{ width: 1, backgroundColor: c.div, marginHorizontal: 4 }} />
        {WISH_CATS.map((k) => <Pressable key={k} onPress={() => setCat(cat === k ? null : k)} style={{ height: 32, paddingHorizontal: 12, borderRadius: 16, justifyContent: "center", borderWidth: 1, borderColor: cat === k ? c.ink : c.div }}><T size={13} weight="bold">{k}</T></Pressable>)}
      </ScrollView>
      {q.isLoading ? <Loading /> : !list.length ? <Empty title="nothing here yet" sub="what would make this campus better? start the list" /> : list.map((w, i) => {
        const [bg, ink] = statusTone(w.status, c);
        return (
          <Pressable key={w.id} onPress={() => router.push(`/wish/${w.id}` as never)} style={({ pressed }) => ({ flexDirection: "row", gap: 12, padding: 12, borderRadius: rad.lg, backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: c.div })}>
            <Pressable accessibilityLabel={w.voted ? "Remove your upvote" : "Upvote"} onPress={() => vote(w)} hitSlop={6} style={{ width: 46, paddingVertical: 6, borderRadius: rad.md, alignItems: "center", gap: 1, backgroundColor: w.voted ? c.ink : c.soft }}>
              <View style={{ transform: [{ rotate: "-90deg" }] }}><Icon name="chevron" size={13} color={w.voted ? c.bg : c.ink} stroke={2.8} /></View>
              <T size={15} weight="black" color={w.voted ? c.bg : c.ink}>{w.votes}</T>
            </Pressable>
            <View style={{ flex: 1, gap: 4 }}>
              <T size={15.5} weight="black" asis>{sort === "top" && !cat ? `${i + 1}. ` : ""}{w.title}</T>
              <Row gap={6} style={{ flexWrap: "wrap" }}>
                <View style={{ height: 22, paddingHorizontal: 8, borderRadius: 11, justifyContent: "center", backgroundColor: bg }}><T size={11.5} weight="black" color={ink}>{w.status}</T></View>
                <T size={12} color={c.muted2}>{w.category} · {ago(w.at)}{w.updates ? ` · ${w.updates} ${w.updates === 1 ? "update" : "updates"}` : ""}</T>
              </Row>
              {w.adopted_by.length ? <T size={12.5} weight="bold" asis lines={2}>taken on by {w.adopted_by.map((a) => `${a.full_name.split(" ")[0]} (${a.label})`).join(", ")}</T> : null}
            </View>
          </Pressable>
        );
      })}
      {posting ? <WishForm onClose={() => setPosting(false)} /> : null}
      {officials ? <Officials onClose={() => setOfficials(false)} /> : null}
    </Screen>
  );
}

function WishForm({ onClose }: { onClose: () => void }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [cat, setCat] = useState<api.WishCat>("other");
  const [anon, setAnon] = useState(true);
  const [busy, setBusy] = useState(false);
  return (
    <Sheet open onClose={onClose} title="add a wish" sub="one thing you'd change or add on campus">
      <View style={{ gap: 12 }}>
        <Field label="the wish" value={title} onChangeText={setTitle} maxLength={100} placeholder="keep the library open 24 hours during finals" />
        <Field label="why (optional)" value={body} onChangeText={setBody} multiline maxLength={600} placeholder="what happens now, and what would be better" />
        <Row gap={6} style={{ flexWrap: "wrap" }}>{WISH_CATS.map((k) => <Pressable key={k} onPress={() => setCat(k)} style={{ height: 32, paddingHorizontal: 12, borderRadius: 16, justifyContent: "center", backgroundColor: cat === k ? c.ink : c.soft }}><T size={13} weight="bold" color={cat === k ? c.bg : c.ink}>{k}</T></Pressable>)}</Row>
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: anon }} onPress={() => setAnon(!anon)} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 40 }}>
          <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: anon ? c.ink : c.line, backgroundColor: anon ? c.ink : "transparent", alignItems: "center", justifyContent: "center" }}>{anon ? <Icon name="check" size={13} color={c.bg} stroke={3} /> : null}</View>
          <T size={14.5} weight="semi" style={{ flex: 1 }}>post without my name (mods can still see who posted)</T>
        </Pressable>
        <Button label="post it" loading={busy} onPress={async () => { if (title.trim().length < 4) return toast("say a bit more"); setBusy(true); try { const id = await api.wishPost(title, body, cat, anon); qc.invalidateQueries({ queryKey: ["wishes"] }); onClose(); router.push(`/wish/${id}` as never); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); } }} />
      </View>
    </Sheet>
  );
}

/** Mods: who can adopt wishes, each with the label everyone sees ("running for Grand Marshal"). */
function Officials({ onClose }: { onClose: () => void }) {
  const c = useColors();
  const toast = useToast();
  const list = useQuery({ queryKey: ["wishOfficials"], queryFn: api.wishOfficials });
  const [q, setQ] = useState("");
  const [label, setLabel] = useState("");
  const found = useQuery({ queryKey: ["findPeople", q], queryFn: () => api.findPeople(q), enabled: q.trim().length > 1 });
  const add = async (id: string) => { if (!label.trim()) return toast("add their label first"); try { await api.wishOfficialSet(id, label, null); setQ(""); list.refetch(); toast("they can adopt wishes now"); } catch (e) { toast(friendlyError(e)); } };
  return (
    <Sheet open onClose={onClose} title="who can adopt wishes" sub="officials and candidates · treat every candidate the same: list all of them, or none">
      <View style={{ gap: 10 }}>
        {(list.data ?? []).map((o) => (
          <Row key={o.id} gap={10}>
            <Avatar name={o.full_name} path={o.avatar_path} id={o.id} size={32} />
            <View style={{ flex: 1 }}><T size={14.5} weight="bold" asis>{o.full_name}</T><T size={12.5} color={c.muted2} asis>{o.label}</T></View>
            <Pressable hitSlop={8} onPress={async () => { try { await api.wishOfficialSet(o.id, "", null); list.refetch(); } catch (e) { toast(friendlyError(e)); } }}><T size={13} weight="bold" color={c.roseInk}>remove</T></Pressable>
          </Row>
        ))}
        <Field label="label" value={label} onChangeText={setLabel} maxLength={40} placeholder="running for Grand Marshal" />
        <Field value={q} onChangeText={setQ} placeholder="find someone" />
        {(found.data ?? []).slice(0, 6).map((p) => (
          <Pressable key={p.id} onPress={() => add(p.id)} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 6 }}>
            <Avatar name={p.full_name} path={p.avatar_path} id={p.id} size={30} /><T size={14.5} weight="bold" style={{ flex: 1 }} asis>{p.full_name}</T><T size={13} weight="bold" color={c.roseInk}>add</T>
          </Pressable>
        ))}
      </View>
    </Sheet>
  );
}
