// For officers: links that drop someone straight into the club, like a Discord invite. Pick how long it lasts and
// how many people can use it; copy it into a group chat; turn it off any time. Up to 10 live at once.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Icon } from "./Icon";
import { Button, Row, Segmented, Sheet, T, useToast } from "./ui";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";

const LONG: [string, string][] = [["1", "a day"], ["7", "a week"], ["30", "a month"], ["0", "no end"]];
const USES: [string, string][] = [["10", "10 people"], ["50", "50"], ["0", "anyone"]];

export function OrgInviteLinks({ orgId }: { orgId: string }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["orgInvites", orgId], queryFn: () => api.orgInvites(orgId) });
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState("7");
  const [uses, setUses] = useState("0");
  const [busy, setBusy] = useState(false);
  const make = async () => {
    setBusy(true);
    try {
      const code = await api.createOrgInvite(orgId, long === "0" ? null : +long, uses === "0" ? null : +uses);
      await Clipboard.setStringAsync(api.orgInviteLink(code)).catch(() => {});
      setOpen(false); qc.invalidateQueries({ queryKey: ["orgInvites", orgId] }); toast("link copied · paste it in your group chat");
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  const list = q.data ?? [];
  return (
    <View style={{ gap: 10, padding: 14, borderRadius: rad.lg, backgroundColor: c.card }}>
      <Row>
        <View style={{ flex: 1, gap: 2 }}>
          <T size={16} weight="black">invite links</T>
          <T size={12.5} color={c.muted2}>a link that puts someone straight into the club. good for private clubs, teams and new members.</T>
        </View>
      </Row>
      {list.map((i) => (
        <Row key={i.code} gap={10} style={{ padding: 10, borderRadius: rad.md, backgroundColor: c.soft }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <T size={13.5} weight="bold" asis lines={1}>{api.orgInviteLink(i.code).replace("https://", "")}</T>
            <T size={12} color={c.muted2}>{i.uses} joined{i.max_uses ? ` of ${i.max_uses}` : ""} · {i.expires_at ? `ends ${new Date(i.expires_at).toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase()}` : "no end"}</T>
          </View>
          <Pressable accessibilityLabel="Copy this link" hitSlop={6} onPress={async () => { await Clipboard.setStringAsync(api.orgInviteLink(i.code)).catch(() => {}); toast("link copied"); }} style={{ width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: c.card }}><Icon name="copy" size={14} color={c.ink} /></Pressable>
          <Pressable accessibilityLabel="Turn this link off" hitSlop={6} onPress={async () => { try { await api.revokeOrgInvite(i.code); qc.invalidateQueries({ queryKey: ["orgInvites", orgId] }); toast("turned off · that link doesn't work any more"); } catch (e) { toast(friendlyError(e)); } }} style={{ width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: c.card }}><Icon name="close" size={13} color={c.ink} /></Pressable>
        </Row>
      ))}
      <Button small kind="soft" icon="plus" label="make an invite link" onPress={() => setOpen(true)} />
      <Sheet open={open} onClose={() => setOpen(false)} title="new invite link" sub="anyone at your school with the link joins as a member">
        <T size={12.5} weight="black" color={c.muted2}>works for</T>
        <Segmented options={LONG} value={long} onChange={setLong} />
        <T size={12.5} weight="black" color={c.muted2}>how many can use it</T>
        <Segmented options={USES} value={uses} onChange={setUses} />
        <Button label="make it and copy" loading={busy} onPress={make} />
      </Sheet>
    </View>
  );
}
