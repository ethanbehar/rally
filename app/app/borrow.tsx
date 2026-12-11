import { pol } from "@/lib/frost";
// Borrow and lend: "anyone have a ladder?" Free, between students. Answering opens a chat with them.
import { PhotoHero } from "@/components/PhotoHero";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Avatar, Button, Empty, Field, Loading, Row, Screen, Sheet, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { ago } from "@/lib/format";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";

export default function BorrowPage() {
  const c = useColors();
  const [open, setOpen] = useState(false);
  return (
    <Screen hero={<PhotoHero photo="ev/gear.jpg" title="borrow & lend" right={<Pressable accessibilityLabel="Post" onPress={() => setOpen(true)} style={{ height: 34, paddingHorizontal: 14, borderRadius: 17, backgroundColor: c.ink, justifyContent: "center" }}><T size={13} weight="bold" color={c.bg}>post</T></Pressable>} />}>
      <BorrowList open={open} setOpen={setOpen} />
    </Screen>
  );
}

/** The borrow & lend list and its post sheet, on its own page and as the marketplace's third tab. */
export function BorrowList({ open, setOpen }: { open: boolean; setOpen: (v: boolean) => void }) {
  const c = useColors();
  const toast = useToast();
  const q = useQuery({ queryKey: ["borrows"], queryFn: api.borrowsList });
  const [kind, setKind] = useState<"need" | "have">("need");
  const [what, setWhat] = useState(""); const [note, setNote] = useState("");
  const [show, setShow] = useState<"all" | "need" | "have">("all");
  const [busy, setBusy] = useState(false);
  const post = async () => { if (busy) return; if (what.trim().length < 2) { toast("say what it is"); return; } setBusy(true); try { await api.borrowPost(kind, what.trim(), note.trim() || null); setOpen(false); setWhat(""); setNote(""); q.refetch(); toast("posted · it stays up two weeks"); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); } };
  const chat = async (b: api.Borrow) => { try { const t = await api.startDm(b.user_id); router.push(`/chat/${t}`); } catch (e) { toast(friendlyError(e)); } };
  const rows = (q.data ?? []).filter((b) => show === "all" || b.kind === show);
  return (
    <>
      <T size={14} color={c.muted2}>borrow or lend. free. meet somewhere public.</T>
      <Row gap={6}>{(["all", "need", "have"] as const).map((k) => <Pressable key={k} accessibilityState={{ selected: show === k }} onPress={() => setShow(k)} style={{ height: 34, paddingHorizontal: 12, borderRadius: rad.sm, justifyContent: "center", ...pol(c, show === k ? c.ink : c.soft)}}><T size={13} weight="bold" color={show === k ? c.bg : c.ink}>{k === "all" ? "all" : k === "need" ? "looking for" : "can lend"}</T></Pressable>)}</Row>
      {q.isLoading ? <Loading /> : !rows.length ? <Empty title="nothing here yet" sub="ask for what you need, or offer what's sitting in your closet" action="post" onAction={() => setOpen(true)} /> : rows.map((b) => (
        <Row key={b.id} gap={10} style={{ padding: 12, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.edge }}>
          <Avatar name={b.full_name} path={b.avatar_path} id={b.user_id} size={38} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <T size={12} weight="black" color={b.kind === "need" ? c.roseInk : c.blueInk}>{b.kind === "need" ? "looking for" : "can lend"}</T>
            <T size={15.5} weight="bold" asis>{b.what}</T>
            {b.note ? <T size={13} color={c.muted2} asis>{b.note}</T> : null}
            <T size={12} color={c.muted2} asis>{b.mine ? "you" : b.full_name.split(" ")[0]}{b.friend ? " · your friend" : ""} · {ago(b.created_at)}</T>
          </View>
          {b.mine ? <Button small kind="soft" label="sorted" onPress={async () => { try { await api.borrowClose(b.id); q.refetch(); toast("taken down"); } catch (e) { toast(friendlyError(e)); } }} /> : <Button small label={b.kind === "need" ? "i have one" : "ask"} onPress={() => chat(b)} />}
        </Row>
      ))}
      <Sheet open={open} onClose={() => setOpen(false)} title="borrow & lend">
        <Row gap={6}>{(["need", "have"] as const).map((k) => <Pressable key={k} accessibilityState={{ selected: kind === k }} onPress={() => setKind(k)} style={{ flex: 1, height: 40, borderRadius: rad.md, alignItems: "center", justifyContent: "center", ...pol(c, kind === k ? c.ink : c.soft)}}><T size={13.5} weight="bold" color={kind === k ? c.bg : c.ink}>{k === "need" ? "i'm looking for" : "i can lend"}</T></Pressable>)}</Row>
        <Field value={what} onChangeText={setWhat} placeholder={kind === "need" ? "a ladder, a calculator, a drill" : "what you can lend"} maxLength={80} />
        <Field value={note} onChangeText={setNote} placeholder="when, and for how long (optional)" maxLength={200} />
        <Button label="post it" loading={busy} disabled={busy} onPress={post} />
      </Sheet>
    </>
  );
}
