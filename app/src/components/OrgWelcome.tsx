// The officers' note to new members, shown once to each person who joins, and the field where officers write it.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { Button, Field, Sheet, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";

/** Put on the org page: when you've just joined and the officers left a welcome, it comes up once. */
export function OrgWelcome({ orgId, member }: { orgId: string; member: boolean }) {
  const c = useColors();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["orgWelcome", orgId], queryFn: () => api.orgWelcomeGet(orgId), enabled: member });
  const [off, setOff] = useState(false);
  const w = q.data;
  const done = () => { setOff(true); api.orgWelcomeSeen(orgId).catch(() => {}); qc.setQueryData(["orgWelcome", orgId], null); };
  return (
    <Sheet open={!!w && !off && member} onClose={done} title={w ? `welcome to ${w.org}` : undefined}>
      {w ? (
        <>
          <View style={{ padding: 14, borderRadius: rad.lg, backgroundColor: c.soft }}><T size={15} asis>{w.note}</T></View>
          <T size={12.5} color={c.muted2} asis>{w.by ? `from ${w.by}, for the officers` : "from the officers"}</T>
          <Button label="got it" onPress={done} />
        </>
      ) : <View />}
    </Sheet>
  );
}

/** For officers on the manage screen. */
export function WelcomeNoteField({ orgId }: { orgId: string }) {
  const c = useColors();
  const toast = useToast();
  const q = useQuery({ queryKey: ["orgWelcomeNote", orgId], queryFn: () => api.orgWelcomeNote(orgId) });
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (q.data !== undefined) setText(q.data ?? ""); }, [q.data]);
  const changed = text.trim() !== (q.data ?? "").trim();
  const save = async () => { setBusy(true); try { await api.orgWelcomeSet(orgId, text); toast(text.trim() ? "saved · new members see it once when they join" : "welcome note off"); q.refetch(); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); } };
  return (
    <View style={{ padding: 12, gap: 8, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
      <T size={15} weight="black">welcome note for new members</T>
      <T size={12.5} color={c.muted2}>shown once to each person who joins from now on. new members also get a quiet "joined" line in #general.</T>
      <Field value={text} onChangeText={setText} maxLength={500} multiline placeholder="first meeting is thursday at 7 in the union. bring a friend" />
      {changed ? <Button small label={text.trim() ? "save" : "turn it off"} loading={busy} onPress={save} /> : null}
    </View>
  );
}
