import { pol } from "@/lib/frost";
// What students said is missing at this school: places, deals (and deals that stopped working), ideas.
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { quotes as builtIn, setQuotes } from "@/lib/quotes";
import { Image } from "expo-image";
import { Linking, Pressable, View } from "react-native";
import { signedUrl } from "@/lib/supabase";
import * as api from "@/lib/api";
import { Icon } from "@/components/Icon";
import { ago } from "@/lib/format";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";
import { Button, Card, Empty, Field, Loading, Row, T, useToast } from "./ui";

const LABEL: Record<string, string> = { place: "a place", deal: "a deal", deal_ended: "deal didn't work", idea: "for campus", app: "feature idea", bug: "bug", other: "other" };

export function SuggestionsPanel() {
  const c = useColors();
  const toast = useToast();
  const q = useQuery({ queryKey: ["campusSuggestions"], queryFn: api.campusSuggestions });
  const close = async (id: string, done: boolean) => { try { await api.closeCampusSuggestion(id, done); q.refetch(); } catch (e) { toast(friendlyError(e)); } };
  if (q.isLoading) return <Loading />;
  if (!(q.data ?? []).length) return <Empty quiet title="nothing waiting" sub="what students suggest for this school shows up here" />;
  return (
    <View style={{ gap: 10 }}>
      {(q.data ?? []).map((s) => (
        <Card key={s.id} style={{ gap: 8 }}>
          <T size={11.5} weight="black" color={s.kind === "deal_ended" ? c.roseInk : c.muted2}>{LABEL[s.kind] ?? s.kind} · {s.by ?? "someone"} · {ago(s.created_at)}</T>
          <T size={14.5} asis>{s.body}</T>
          {s.photo_path ? <Shot path={s.photo_path} /> : null}
          {s.context ? (
            // filled in by the app, not typed: where they were and what led there, and errors it hit just before
            <View style={{ gap: 2, padding: 8, borderRadius: rad.sm, backgroundColor: c.soft }}>
              <T size={12} color={c.muted2} asis>on {s.context.screen || "?"}{s.context.trail?.length ? ` · before: ${s.context.trail.filter(Boolean).join(" → ")}` : ""}</T>
              <T size={12} color={c.muted2} asis lines={2}>v{s.context.version} · {s.context.device}</T>
              {(s.context.errors ?? []).map((e, i) => <T key={i} size={12} color={c.roseInk} asis lines={2}>error: {e}</T>)}
            </View>
          ) : null}
          <Row gap={8}>
            <Button small kind="outline" label="dismiss" style={{ flex: 1 }} onPress={() => close(s.id, false)} />
            <Button small kind="soft" icon="check" label="done" style={{ flex: 1 }} onPress={() => close(s.id, true)} />
          </Row>
        </Card>
      ))}
    </View>
  );
}

/** A bug report's screenshot, from the private bucket (admins can read it; moderators see that there is one). */
function Shot({ path }: { path: string }) {
  const c = useColors();
  const u = useQuery({ queryKey: ["bugShot", path], queryFn: () => signedUrl(path, "verify"), staleTime: 50 * 60e3 });
  if (!u.data) return <T size={12} color={c.muted2}>screenshot attached{u.isLoading ? "" : " · admins can open it"}</T>;
  return (
    <Pressable accessibilityRole="link" accessibilityLabel="Open the screenshot" onPress={() => Linking.openURL(u.data!)}>
      <Image source={{ uri: u.data }} style={{ width: 120, height: 200, borderRadius: rad.sm, ...pol(c, c.soft)}} contentFit="cover" />
    </Pressable>
  );
}

/** What the duck says: yours first, then the ones rally came with. */
export function QuotesPanel() {
  const c = useColors(), toast = useToast(), q = useQuery({ queryKey: ["gooseQuotes"], queryFn: api.gooseQuotes }), [text, setText] = useState(""), [busy, setBusy] = useState(false);
  if (q.isLoading) return <Loading />;
  const mine = (q.data ?? []) as string[], rest = builtIn.filter((x) => !mine.some((m) => m.toLowerCase() === x.toLowerCase()));
  const save = async (l: string[], said: string) => { setBusy(true); try { await api.setGooseQuotes(l); setQuotes(l); await q.refetch(); toast(said); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); } };
  const line = (x: string, i: number, go?: () => void) => <View key={x} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 40, paddingHorizontal: 14, borderTopWidth: i ? 1 : 0, borderTopColor: c.div }}><T size={14.5} asis style={{ flex: 1 }}>{x}</T>{go ? <Pressable accessibilityLabel={`Remove: ${x}`} hitSlop={8} disabled={busy} onPress={go}><Icon name="close" size={12} color={c.muted2} /></Pressable> : null}</View>;
  const box = { borderRadius: rad.lg, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, overflow: "hidden" } as const, t = text.trim().toLowerCase();
  return (
    <View style={{ gap: 10 }}>
      <Row gap={8}><View style={{ flex: 1 }}><Field value={text} onChangeText={setText} placeholder="nothing here yet. same." maxLength={90} autoCapitalize="none" /></View><Button label="add" loading={busy} disabled={t.length < 3} onPress={() => { void save([t, ...mine.filter((m) => m.toLowerCase() !== t)], "added"); setText(""); }} /></Row>
      {mine.length ? <><T size={13} weight="bold" color={c.muted2}>yours · {mine.length}</T><View style={box}>{mine.map((x, i) => line(x, i, () => { void save(mine.filter((m) => m !== x), "removed"); }))}</View></> : null}
      <T size={13} weight="bold" color={c.muted2}>built in · {rest.length}</T><View style={box}>{rest.map((x, i) => line(x, i))}</View>
    </View>
  );
}
