import { openOverlay, today } from "@/components/ShareOverlay";
import { Locked } from "@/components/Unlocks";
import { useUnlocks } from "@/hooks/unlocks";
import { pol } from "@/lib/frost";
// Traditions: what this school does every year, explained, with a tick for the ones you've done.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Button, Empty, Field, Loading, Row, Screen, Sheet, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";
import { PhotoHero } from "@/components/PhotoHero";

/** A page of its own gets the usual screen; inside "around town" it's just the scrolling list. (Out here, not inside
 *  the list, so typing in the add sheet doesn't remount it.) */
function TradScreen({ page, right, children }: { page?: boolean; right?: ReactNode; children: ReactNode }) {
  return page
    ? <Screen hero={<PhotoHero photo="pumpkin.jpg" title="traditions" sub="what people here do every year" right={right} />}>{children}</Screen>
    : <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 130 }}>{right ? <View style={{ alignSelf: "flex-end" }}>{right}</View> : null}{children}</ScrollView>;
}

function TraditionsPageInner() {
  return <TraditionsList page />;
}

/** The traditions: a page of their own, and the third tab of "around town" next to places and things to do. */
export function TraditionsList({ page }: { page?: boolean }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["traditions"], queryFn: api.traditionsList });
  const role = useQuery({ queryKey: ["myRole"], queryFn: api.myRole });
  const mod = role.data === "admin" || role.data === "mod";
  const [f, setF] = useState<{ id?: string; title: string; body: string; when_text: string } | null>(null);
  const rows = q.data ?? [];
  const done = rows.filter((t) => t.done).length;
  const mark = async (t: api.Tradition) => {
    qc.setQueryData<api.Tradition[]>(["traditions"], (old) => (old ?? []).map((x) => (x.id === t.id ? { ...x, done: !x.done, people: x.people + (x.done ? -1 : 1) } : x)));
    try {
      await api.traditionMark(t.id, !t.done);
      // just did one: offer the story overlay (not when un-marking)
      if (!t.done) openOverlay({ kicker: "i did", title: t.title, context: `tradition ${done + 1} of ${rows.length}`, stats: [[`${done + 1} of ${rows.length}`, "traditions"], [today(), "today"]] });
    } catch (e) { toast(friendlyError(e)); q.refetch(); }
  };
  const save = async () => { if (!f || f.title.trim().length < 2) { toast("give it a name"); return; } try { await api.traditionSave({ id: f.id, title: f.title.trim(), body: f.body.trim() || null, when_text: f.when_text.trim() || null }); setF(null); q.refetch(); toast("saved"); } catch (e) { toast(friendlyError(e)); } };
  return (
    <TradScreen page={page} right={mod ? <Pressable accessibilityLabel="Add a tradition" onPress={() => setF({ title: "", body: "", when_text: "" })} style={{ height: 36, paddingHorizontal: 12, borderRadius: rad.sm, ...pol(c, c.ink), justifyContent: "center" }}><T size={13} weight="bold" color={c.bg}>add</T></Pressable> : undefined}>
      <T size={14} color={c.muted2}>the things people here do every year. tick the ones you've done.</T>
      {rows.length ? <T size={13} weight="black" color={c.muted2}>{done} of {rows.length} done</T> : null}
      {q.isLoading ? <Loading /> : !rows.length ? <Empty title="nothing written down yet" sub={mod ? "add the first one: what it is, when it happens, how to take part" : "the team here is still writing these up"} /> : rows.map((t) => (
        <View key={t.id} style={{ padding: 14, gap: 6, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: t.done ? c.ink : c.edge }}>
          <Row gap={10}>
            <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: t.done }} accessibilityLabel={`Done ${t.title}`} hitSlop={8} onPress={() => mark(t)} style={{ width: 28, height: 28, borderRadius: rad.sm, borderWidth: 2, borderColor: c.ink, ...pol(c, t.done ? c.ink : "transparent"), alignItems: "center", justifyContent: "center" }}>{t.done ? <Icon name="check" size={14} color={c.bg} stroke={3} /> : null}</Pressable>
            <View style={{ flex: 1 }}>
              <T size={17} weight="display" asis>{t.title}</T>
              {t.when_text ? <T size={12.5} weight="bold" color={c.roseInk} asis>{t.when_text}</T> : null}
            </View>
            {mod ? <T size={12.5} weight="bold" color={c.muted2} onPress={() => setF({ id: t.id, title: t.title, body: t.body ?? "", when_text: t.when_text ?? "" })}>edit</T> : null}
          </Row>
          {t.body ? <T size={14.5} color={c.muted2} asis style={{ lineHeight: 21 }}>{t.body}</T> : null}
          {t.people ? <T size={12} color={c.muted2}>{t.people} {t.people === 1 ? "person here has" : "people here have"} done it</T> : null}
        </View>
      ))}
      <Sheet open={!!f} onClose={() => setF(null)} title={f?.id ? "edit this tradition" : "add a tradition"}>
        {f ? (
          <>
            <Field value={f.title} onChangeText={(v) => setF({ ...f, title: v })} placeholder="what it's called" maxLength={80} />
            <Field value={f.when_text} onChangeText={(v) => setF({ ...f, when_text: v })} placeholder="when (every february, the first snow…)" maxLength={60} />
            <Field value={f.body} onChangeText={(v) => setF({ ...f, body: v })} placeholder="what it is and how to take part" maxLength={1200} multiline />
            <Button label="save" onPress={save} />
            {f.id ? <Button kind="outline" label="delete" onPress={async () => { const id = f.id!; setF(null); try { await api.traditionDelete(id); q.refetch(); toast("deleted"); } catch (e) { toast(friendlyError(e)); } }} /> : null}
          </>
        ) : null}
      </Sheet>
    </TradScreen>
  );
}

/** Not on at this school yet? Say so, instead of the page. */
export default function TraditionsPage() {
  const u = useUnlocks();
  if (true && u.ready && !u.on("campus")) return <Locked k="campus" />;
  return <TraditionsPageInner />;
}
