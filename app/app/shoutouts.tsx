import { pol } from "@/lib/frost";
// Shoutouts: a public thank-you to someone on campus, a dining hall worker, a TA, whoever helped you move.
import { PhotoHero } from "@/components/PhotoHero";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { ReportSheet } from "@/components/ReportSheet";
import { Avatar, Button, Empty, Field, Loading, Row, Screen, Sheet, T, useToast, ModOnly } from "@/components/ui";
import * as api from "@/lib/api";
import { ago } from "@/lib/format";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";

export default function Shoutouts() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["shoutouts"], queryFn: api.shoutoutsList });
  const role = useQuery({ queryKey: ["myRole"], queryFn: api.myRole });
  const [open, setOpen] = useState(false);
  const [to, setTo] = useState(""); const [where, setWhere] = useState(""); const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [rep, setRep] = useState<{ id: string; name: string } | null>(null);
  const mod = role.data === "admin" || role.data === "mod";
  const post = async () => {
    if (to.trim().length < 2 || body.trim().length < 4) { toast("say who, and what for"); return; }
    setBusy(true);
    try { await api.shoutoutPost(to.trim(), where.trim() || null, body.trim()); setOpen(false); setTo(""); setWhere(""); setBody(""); q.refetch(); toast("posted"); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  const heart = async (s: api.Shoutout) => {
    qc.setQueryData<api.Shoutout[]>(["shoutouts"], (old) => (old ?? []).map((x) => (x.id === s.id ? { ...x, hearted: !x.hearted, hearts: x.hearts + (x.hearted ? -1 : 1) } : x)));
    try { await api.shoutoutHeart(s.id); } catch (e) { toast(friendlyError(e)); q.refetch(); }
  };
  return (
    <Screen hero={<PhotoHero photo="ev/mic2.jpg" title="shoutouts" sub="thank someone out loud" right={<Pressable accessibilityLabel="Give a shoutout" onPress={() => setOpen(true)} style={{ height: 34, paddingHorizontal: 14, borderRadius: 17, backgroundColor: c.ink, justifyContent: "center" }}><T size={13} weight="bold" color={c.bg}>give one</T></Pressable>} />}>
      {q.isLoading ? <Loading /> : !(q.data ?? []).length ? <Empty title="no shoutouts yet" sub="be the first to thank someone" action="give one" onAction={() => setOpen(true)} /> : (q.data ?? []).map((s) => (
        <View key={s.id} style={{ padding: 14, gap: 8, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.edge }}>
          <View>
            <T size={17} weight="display" asis>{s.to_name}</T>
            {s.to_where ? <T size={12.5} color={c.muted2} asis>{s.to_where}</T> : null}
          </View>
          <T size={15} asis style={{ lineHeight: 21 }}>{s.body}</T>
          <Row gap={8}>
            <Avatar name={s.from_name} path={s.from_path} id={s.from_id} size={22} />
            <T size={12.5} color={c.muted2} asis style={{ flex: 1 }}>from {s.mine ? "you" : s.from_name} · {ago(s.created_at)}</T>
            {!s.mine && mod ? <ModOnly label="mods" /> : null}
            {s.mine || mod ? <T size={12.5} weight="bold" color={c.muted2} onPress={() => Alert.alert("remove this shoutout?", undefined, [{ text: "keep it", style: "cancel" }, { text: "remove", style: "destructive", onPress: async () => { try { await api.shoutoutRemove(s.id); q.refetch(); toast("removed"); } catch (e) { toast(friendlyError(e)); } } }])}>remove</T> : <T size={12.5} weight="bold" color={c.muted2} onPress={() => setRep({ id: s.id, name: s.from_name })}>report</T>}
            <Pressable accessibilityLabel={s.hearted ? "Take back your heart" : "Heart this"} hitSlop={8} onPress={() => heart(s)} style={{ flexDirection: "row", alignItems: "center", gap: 4, height: 30, paddingHorizontal: 10, borderRadius: rad.sm, ...pol(c, s.hearted ? c.pinkTint : c.soft)}}>
              <Icon name="heart" size={13} color={s.hearted ? c.alert : c.ink} solid={s.hearted} /><T size={12.5} weight="bold">{s.hearts}</T>
            </Pressable>
          </Row>
        </View>
      ))}
      <Sheet open={open} onClose={() => setOpen(false)} title="give a shoutout" sub="everyone at your school can read it">
        <Field value={to} onChangeText={setTo} placeholder="who (a first name is plenty)" maxLength={60} />
        <Field value={where} onChangeText={setWhere} placeholder="where they work or how you know them (optional)" maxLength={60} />
        <Field value={body} onChangeText={setBody} placeholder="what they did" maxLength={280} multiline />
        <T size={12} color={c.muted2}>for staff, use a first name and where they work. keep it kind: this page is only for thank-yous.</T>
        <Button label="post it" loading={busy} onPress={post} />
      </Sheet>
      <ReportSheet target={rep ? { type: "shoutout", id: rep.id, name: rep.name } : null} onClose={() => setRep(null)} />
    </Screen>
  );
}
