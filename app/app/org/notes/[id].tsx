import { useLocalSearchParams } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Alert, View } from "react-native";
import { DashBox, DashRow } from "@/components/DashRow";
import { Icon } from "@/components/Icon";
import { Button, Empty, Field, Loading, Row, Screen, Segmented, Sheet, T, useToast } from "@/components/ui";
import { useMe, useOrg } from "@/hooks/data";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors } from "@/lib/theme";

/** Meeting notes (every member reads them) and the handoff binder (officers only): how the org
 *  runs, written down for whoever takes over next year. */
export default function OrgNotes({ only }: { /** the handing-over page of the dashboard shows just the binder */ only?: "handoff" }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const { id } = useLocalSearchParams<{ id: string }>();
  const org = useOrg(id);
  const me = useMe();
  const notes = useQuery({ queryKey: ["org", id, "notes"], queryFn: () => api.orgNotes(id) });
  const [kind, setKind] = useState<api.OrgNote["kind"]>(only ?? "meeting");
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
      {officer && !only ? <Segmented look="tabs" options={[["meeting", "meeting notes"], ["handoff", "handoff binder"]]} value={kind} onChange={setKind} /> : null}
      <Row style={{ minHeight: 36 }}>{only ? <T size={18} weight="display" style={{ flex: 1 }}>for the next board</T> : <View style={{ flex: 1 }} />}{officer ? <Button small kind="soft" icon="plus" label={kind === "meeting" ? "add notes" : "add a page"} onPress={() => setEdit({ kind, title: kind === "meeting" ? `${new Date().toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase()} meeting` : "", body: "" })} /> : null}</Row>
      {notes.isLoading ? <Loading /> : !list.length ? <Empty quiet title={kind === "handoff" ? "how to book the room, who to email, when to start. write it down here" : "nothing written down yet"} /> : <DashBox>{list.map((n, i) => (
        <View key={n.id} style={{ borderTopWidth: i ? 1 : 0, borderTopColor: c.div }}>
          <DashRow first title={n.title} at={new Date(n.created_at).toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase()} right={<View style={{ transform: [{ rotate: open === n.id ? "-90deg" : "90deg" }] }}><Icon name="chevron" size={11} color={c.muted} /></View>} onPress={() => setOpen(open === n.id ? null : n.id)} />
          {open === n.id ? <View style={{ paddingHorizontal: 14, paddingBottom: 14, gap: 12 }}>
            <T size={15} asis style={{ lineHeight: 22 }}>{n.body || "nothing in it yet"}</T>
            {officer ? <Row gap={8}><Button small kind="soft" icon="edit" label="edit" onPress={() => setEdit(n)} /><Button small kind="soft" icon="trash" label="delete" onPress={() => Alert.alert("delete this?", n.title, [{ text: "cancel", style: "cancel" }, { text: "delete", style: "destructive", onPress: async () => { try { await api.deleteOrgNote(n.id); qc.invalidateQueries({ queryKey: ["org", id, "notes"] }); } catch (e) { toast(friendlyError(e)); } } }])} /></Row> : null}
          </View> : null}
        </View>))}</DashBox>}
      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? "edit" : kind === "meeting" ? "meeting notes" : "handoff page"}>
        <Field value={edit?.title ?? ""} onChangeText={(v) => setEdit({ ...edit, title: v })} placeholder={kind === "meeting" ? "title" : "e.g. how to book the room"} maxLength={80} />
        <Field value={edit?.body ?? ""} onChangeText={(v) => setEdit({ ...edit, body: v })} placeholder={kind === "meeting" ? "what was decided, who's doing what" : "the steps, who to email, when to start"} multiline maxLength={8000} style={{ minHeight: 200, paddingTop: 14 }} />
        <View><Button label="save" disabled={(edit?.title ?? "").trim().length < 2} onPress={save} /></View>
      </Sheet>
    </Screen>
  );
}
