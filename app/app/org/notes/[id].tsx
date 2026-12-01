import { useLocalSearchParams } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Alert, View } from "react-native";
import { Button, Card, Empty, Field, Loading, Row, Screen, Segmented, Sheet, T, useToast } from "@/components/ui";
import { useMe, useOrg } from "@/hooks/data";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors } from "@/lib/theme";

/** Meeting notes (every member reads them) and the handoff binder (officers only): how the org
 *  runs, written down for whoever takes over next year. */
export default function OrgNotes() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const { id } = useLocalSearchParams<{ id: string }>();
  const org = useOrg(id);
  const me = useMe();
  const notes = useQuery({ queryKey: ["org", id, "notes"], queryFn: () => api.orgNotes(id) });
  const [kind, setKind] = useState<api.OrgNote["kind"]>("meeting");
  const [edit, setEdit] = useState<Partial<api.OrgNote> | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  if (!org.data || !me.data) return <Screen title="notes"><Loading /></Screen>;
  const mine = (org.data.members as any[]).find((m) => m.user?.id === me.data!.id);
  const officer = !!mine && mine.role !== "member";
  const list = (notes.data ?? []).filter((n) => n.kind === kind);
  const save = async () => {
    if (!edit) return;
    try {
      await api.saveOrgNote({ id: edit.id, org_id: id, kind: (edit.kind ?? kind) as api.OrgNote["kind"], title: (edit.title ?? "").trim(), body: edit.body ?? "" });
      await qc.invalidateQueries({ queryKey: ["org", id, "notes"] }); setEdit(null); toast("saved");
    } catch (e) { toast(friendlyError(e)); }
  };
  return (
    <Screen title={org.data.org.name}>
      {officer ? <Segmented look="tabs" options={[["meeting", "meeting notes"], ["handoff", "handoff binder"]]} value={kind} onChange={setKind} /> : null}
      <T size={13} color={c.muted2}>{kind === "meeting" ? "every member can read these" : "officers only · how things get done, for whoever runs the org next. keep passwords out of here."}</T>
      {officer ? <Button kind="soft" icon="plus" label={kind === "meeting" ? "add meeting notes" : "add a page"} onPress={() => setEdit({ kind, title: kind === "meeting" ? `${new Date().toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase()} meeting` : "", body: "" })} /> : null}
      {notes.isLoading ? <Loading /> : !list.length ? <Empty title="nothing written down yet" /> : list.map((n) => (
        <Card key={n.id} onPress={() => setOpen(open === n.id ? null : n.id)}>
          <Row><T size={16} weight="black" asis style={{ flex: 1 }}>{n.title}</T><T size={12} color={c.muted2}>{new Date(n.created_at).toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase()}</T></Row>
          {open === n.id ? <T size={15} asis>{n.body || "(empty)"}</T> : <T size={13.5} color={c.muted2} asis lines={2}>{n.body}</T>}
          {open === n.id && officer ? (
            <Row>
              <Button small kind="outline" label="delete" style={{ flex: 1 }} onPress={() => Alert.alert("delete this?", n.title, [{ text: "cancel", style: "cancel" }, { text: "delete", style: "destructive", onPress: async () => { try { await api.deleteOrgNote(n.id); qc.invalidateQueries({ queryKey: ["org", id, "notes"] }); } catch (e) { toast(friendlyError(e)); } } }])} />
              <Button small kind="soft" label="edit" style={{ flex: 1 }} onPress={() => setEdit(n)} />
            </Row>
          ) : null}
        </Card>
      ))}
      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? "edit" : kind === "meeting" ? "meeting notes" : "handoff page"}>
        <Field value={edit?.title ?? ""} onChangeText={(v) => setEdit({ ...edit, title: v })} placeholder={kind === "meeting" ? "title" : "e.g. how to book the room"} maxLength={80} />
        <Field value={edit?.body ?? ""} onChangeText={(v) => setEdit({ ...edit, body: v })} placeholder={kind === "meeting" ? "what was decided, who's doing what" : "the steps, who to email, when to start"} multiline maxLength={8000} style={{ minHeight: 200, paddingTop: 14 }} />
        <View><Button label="save" disabled={(edit?.title ?? "").trim().length < 2} onPress={save} /></View>
      </Sheet>
    </Screen>
  );
}
