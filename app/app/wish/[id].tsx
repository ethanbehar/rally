import { pol } from "@/lib/frost";
// One wish: the upvotes, who took it on (officials and candidates, labelled), and every update since.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Avatar, Button, Empty, Field, Loading, Row, Screen, Sheet, T, useCanModerate, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { ago } from "@/lib/format";
import { friendlyError } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";
import { statusTone } from "../wishlist";
import { ReportSheet } from "@/components/ReportSheet";

const STATUSES: api.WishStatus[] = ["open", "adopted", "in progress", "done", "not happening"];

export default function WishScreen() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const canMod = useCanModerate();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery({ queryKey: ["wish", id], queryFn: () => api.wishPage(id) });
  const [adopting, setAdopting] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [reporting, setReporting] = useState(false);
  const w = q.data;
  if (q.isLoading) return <Screen title=""><Loading /></Screen>;
  if (!w) return <Screen title="wishlist"><Empty title="that wish isn't here" /></Screen>;
  const refresh = () => { qc.invalidateQueries({ queryKey: ["wish", id] }); qc.invalidateQueries({ queryKey: ["wishes"] }); };
  const run = async (f: () => Promise<unknown>, ok?: string) => { try { await f(); refresh(); if (ok) toast(ok); } catch (e) { toast(friendlyError(e)); } };
  const [bg, ink] = statusTone(w.status, c);
  return (
    <Screen title="wishlist">
      <View style={{ gap: 8 }}>
        <Row gap={6}><View style={{ height: 24, paddingHorizontal: 9, borderRadius: 12, justifyContent: "center", backgroundColor: bg }}><T size={12} weight="black" color={ink}>{w.status}</T></View><T size={12.5} color={c.muted2}>{w.category} · {ago(w.at)}{w.by ? ` · from ${w.by.full_name.split(" ")[0]}` : ""}</T></Row>
        <T size={24} weight="display" asis>{w.title}</T>
        {w.body ? <T size={15} asis style={{ lineHeight: 21 }}>{w.body}</T> : null}
      </View>
      <Row gap={8}>
        <View style={{ flex: 1 }}><Button kind={w.voted ? "soft" : "ink"} label={w.voted ? `you want this · ${w.votes}` : `i want this too · ${w.votes}`} onPress={() => run(() => api.wishVote(w.id, !w.voted))} /></View>
      </Row>

      {/* who took it on */}
      {w.adopted_by.length ? (
        <View style={{ gap: 8 }}>
          <T size={17} weight="display">taken on by</T>
          {w.adopted_by.map((a) => (
            <Pressable key={a.id} onPress={() => router.push(`/u/${a.id}` as never)} style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
              <Avatar name={a.full_name} path={a.avatar_path} id={a.id} size={36} />
              <View style={{ flex: 1 }}><T size={14.5} weight="black" asis>{a.full_name}</T><T size={12.5} color={c.muted2} asis>{a.label}</T></View>
            </Pressable>
          ))}
        </View>
      ) : null}
      {w.me_label ? (w.adopted
        ? <Row gap={8}><View style={{ flex: 1 }}><Button kind="soft" icon="edit" label="post an update" onPress={() => setUpdating(true)} /></View><Button kind="outline" label="let it go" onPress={() => run(() => api.wishAdopt(w.id, false))} /></Row>
        : <Button kind="outline" label={`take this on (as ${w.me_label})`} onPress={() => setAdopting(true)} />) : canMod ? <Button kind="soft" icon="edit" label="post an update · mods" onPress={() => setUpdating(true)} /> : null}

      {/* everything since */}
      <T size={17} weight="display">updates</T>
      {w.updates.length ? w.updates.map((u) => (
        <View key={u.id} style={{ padding: 12, gap: 6, borderRadius: rad.md, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
          <Row gap={8}><Avatar name={u.by.full_name} path={u.by.avatar_path} id={u.by.id} size={26} /><T size={13.5} weight="black" asis>{u.by.full_name.split(" ")[0]}</T><T size={12} color={c.muted2} asis style={{ flex: 1 }}>{u.by.label} · {ago(u.at)}</T>{u.status ? <T size={12} weight="black" color={statusTone(u.status, c)[1]}>→ {u.status}</T> : null}</Row>
          <T size={14.5} asis style={{ lineHeight: 20 }}>{u.body}</T>
        </View>
      )) : <T size={14} color={c.muted2}>nothing yet. everyone who wants this hears when there's news.</T>}
      {!w.mine ? <Pressable hitSlop={6} onPress={() => setReporting(true)}><T size={12.5} weight="bold" color={c.muted2}>report this wish</T></Pressable> : null}
      {canMod || w.mine ? <Pressable hitSlop={6} onPress={() => run(async () => { await api.wishHide(w.id); router.back(); }, "taken down")}><T size={12.5} weight="bold" color={c.roseInk}>{w.mine ? "take it down" : "take it down · mods only"}</T></Pressable> : null}

      <ReportSheet target={reporting ? { type: "wish", id: w.id, name: w.title } : null} onClose={() => setReporting(false)} />
      {adopting ? <AdoptSheet w={w} onClose={() => setAdopting(false)} onDone={refresh} /> : null}
      {updating ? <UpdateSheet w={w} mod={canMod} onClose={() => setUpdating(false)} onDone={refresh} /> : null}
    </Screen>
  );
}

function AdoptSheet({ w, onClose, onDone }: { w: api.WishPage; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [note, setNote] = useState("");
  return (
    <Sheet open onClose={onClose} title="take this on" sub={`${w.votes} people want this. they'll each hear that you took it on, and see your updates.`}>
      <View style={{ gap: 10 }}>
        <Field value={note} onChangeText={setNote} multiline maxLength={300} placeholder="what you'll do about it (optional)" />
        <Button label={`take it on as ${w.me_label}`} onPress={async () => { try { await api.wishAdopt(w.id, true, note); toast("it's yours. post updates as it moves"); onDone(); onClose(); } catch (e) { toast(friendlyError(e)); } }} />
      </View>
    </Sheet>
  );
}

function UpdateSheet({ w, mod, onClose, onDone }: { w: api.WishPage; mod: boolean; onClose: () => void; onDone: () => void }) {
  const c = useColors();
  const toast = useToast();
  const [body, setBody] = useState("");
  const [status, setStatus] = useState<api.WishStatus | null>(null);
  return (
    <Sheet open onClose={onClose} title="post an update" sub="everyone who wants this gets it">
      <View style={{ gap: 10 }}>
        <Field value={body} onChangeText={setBody} multiline maxLength={600} placeholder="what happened" />
        <T size={13} weight="bold" color={c.muted2}>change the status (optional)</T>
        <Row gap={6} style={{ flexWrap: "wrap" }}>{STATUSES.filter((s) => mod || s === "in progress" || s === "done").map((s) => <Pressable key={s} onPress={() => setStatus(status === s ? null : s)} style={{ height: 32, paddingHorizontal: 12, borderRadius: 16, justifyContent: "center", ...pol(c, status === s ? c.ink : c.soft)}}><T size={13} weight="bold" color={status === s ? c.bg : c.ink}>{s}</T></Pressable>)}</Row>
        <Button label="post it" disabled={!body.trim()} onPress={async () => { try { await api.wishUpdate(w.id, body, status); onDone(); onClose(); } catch (e) { toast(friendlyError(e)); } }} />
        <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}><Icon name="bell" size={12} color={c.muted2} /><T size={12} color={c.muted2}>{w.votes} people get this</T></View>
      </View>
    </Sheet>
  );
}
