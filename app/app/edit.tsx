import { polished } from "@/lib/frost";
// Fix something after it's up: a post's words, an event's details, or a task nobody has taken yet.
// Posts and events can be changed any time and then say "edited". Moving an event's time or place tells
// everyone going or saved. A task can change until someone claims it, and its pay never changes.
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Icon } from "@/components/Icon";
import { WhenField, type When } from "@/components/compose/When";
import { Button, Field, Loading, Row, Screen, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { friendlyError, supabase } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";

type Kind = "post" | "event" | "task";

export default function EditScreen() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const { kind, id } = useLocalSearchParams<{ kind: Kind; id: string }>();
  const q = useQuery({
    queryKey: ["edit", kind, id],
    queryFn: async () => kind === "post" ? (await supabase.from("posts").select("id, title, body").eq("id", id).single()).data
      : kind === "event" ? (await supabase.from("events").select("id, title, description, starts_at, ends_at, location_name, directions").eq("id", id).single()).data
      : (await supabase.from("tasks").select("id, title, details, due_at, when_hint, location_name, directions, anywhere, status, from_name").eq("id", id).single()).data,
    gcTime: 0,
  });
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [place, setPlace] = useState("");
  const [dir, setDir] = useState("");
  const [anywhere, setAnywhere] = useState(false);
  const [when, setWhen] = useState<When>({ at: null });
  const [busy, setBusy] = useState(false);
  const d = q.data as any;
  useEffect(() => {
    if (!d) return;
    setTitle(d.title ?? "");
    setBody((kind === "post" ? d.body : kind === "event" ? d.description : d.details) ?? "");
    setPlace(d.location_name ?? "");   // a pickup's from and to stay as they are; this is only its meeting spot
    setDir(d.directions ?? "");
    setAnywhere(!!d.anywhere);
    setWhen(kind === "event" ? { at: new Date(d.starts_at), end: d.ends_at ? new Date(d.ends_at) : null } : kind === "task" ? { at: d.due_at ? new Date(d.due_at) : null, hint: d.when_hint ?? null } : { at: null });
  }, [d, kind]);

  if (!d) return <Screen title="edit">{q.isLoading ? <Loading /> : <T size={15}>that's gone</T>}</Screen>;
  if (kind === "task" && d.status !== "open") return <Screen title="edit"><T size={15}>someone has it now, so it can't change. message them instead.</T></Screen>;

  const ready = kind === "post" ? title.trim().length + body.trim().length >= 2
    : kind === "event" ? title.trim().length >= 2 && !!when.at
    : title.trim().length >= 3 && (anywhere || place.trim().length >= 2 || !!d.from_name);
  const movedNote = kind === "event" && d && when.at && (new Date(d.starts_at).getTime() !== when.at.getTime() || (d.location_name ?? "") !== place.trim())
    ? "everyone going or saved gets told about the new time or place" : null;

  const save = async () => {
    if (busy) return;
    setBusy(true);
    const bad = await api.textProblem(title, body).catch(() => null);
    if (bad) { toast(bad); setBusy(false); return; }
    try {
      if (kind === "post") await api.editPost(id, title.trim() || null, body.trim() || null);
      else if (kind === "event") await api.editEvent(id, { title: title.trim(), description: body.trim() || null, starts_at: when.at!.toISOString(), ends_at: when.end ? when.end.toISOString() : null, location_name: place.trim() || null, directions: dir.trim() || null });
      else await api.editTask(id, { title: title.trim(), details: body.trim() || null, due_at: when.at ? when.at.toISOString() : null, when_hint: when.at ? null : when.hint ?? null, location_name: anywhere ? null : place.trim() || null, directions: anywhere ? null : dir.trim() || null, anywhere });
      for (const k of ["feed", "post", "event", "task", "myWeek", "activeTasks"]) qc.invalidateQueries({ queryKey: [k] });
      toast("saved");
      router.back();
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };

  return (
    <Screen title={kind === "post" ? "edit post" : kind === "event" ? "edit event" : "edit task"}>
      <Field label={kind === "post" ? "title (optional)" : "name"} value={title} onChangeText={setTitle} maxLength={120} />
      <Field label={kind === "post" ? "what it says" : kind === "event" ? "about it" : "details"} value={body} onChangeText={setBody} multiline maxLength={kind === "post" ? 4000 : 2000} />
      {kind === "post" ? null : (
        <View style={{ borderRadius: rad.md, borderWidth: 1, borderColor: c.div, backgroundColor: c.card }}>
          <WhenField value={when} onChange={setWhen} event={kind === "event"} rough={kind === "task"} />
        </View>
      )}
      {kind === "post" ? null : kind === "task" && anywhere ? (
        <Row gap={10} style={{ minHeight: 48, paddingHorizontal: 14, borderRadius: rad.md, borderWidth: 1, borderColor: c.div, backgroundColor: c.card }}>
          <Icon name="globe" size={16} color={c.muted2} /><T size={15} weight="semi" style={{ flex: 1 }}>from anywhere · no place needed</T>
          <Pressable accessibilityRole="button" hitSlop={10} onPress={() => setAnywhere(false)}><T size={13} weight="bold" color={c.muted2}>add a place</T></Pressable>
        </Row>
      ) : (
        <>
          <Field label="where" value={place} onChangeText={setPlace} placeholder="the building or area" maxLength={80} />
          <Field label={kind === "task" ? "room or exact spot (only whoever takes it sees this)" : "directions"} value={dir} onChangeText={setDir} maxLength={200} />
          {kind === "task" && !d.from_name ? (
            <Pressable accessibilityRole="button" onPress={() => setAnywhere(true)} style={({ pressed }) => ({ alignSelf: "flex-start", height: 34, paddingHorizontal: 12, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 6, ...polished(c), ...(pressed ? { backgroundColor: c.press } : null) })}>
              <Icon name="globe" size={13} color={c.ink} /><T size={13} weight="bold">it's from anywhere</T>
            </Pressable>
          ) : null}
        </>
      )}
      {kind === "task" ? <T size={12.5} color={c.muted2}>the pay stays as it is. you can change the rest until someone takes it.</T> : null}
      {movedNote ? <T size={12.5} weight="bold" color={c.muted2}>{movedNote}</T> : null}
      <Button label="save" onPress={save} loading={busy} disabled={!ready} />
    </Screen>
  );
}
