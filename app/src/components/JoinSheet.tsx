// Joining an org, said plainly before you commit. Joining makes you a member: you're on the list, in the chat,
// and dues apply. "follow" is the light option: their events and news in your feed, nothing else.
import { lineFor } from "@/lib/duck";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { View } from "react-native";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";
import { orgWord } from "@/lib/format";
import { Button, Field, Row, Sheet, T, useToast, useFirstDuck } from "./ui";
import { Icon } from "./Icon";

type O = { id: string; name: string; join_policy: "open" | "request" | "invite" };

const money = (cents: number) => `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`;
const day = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" }).toLowerCase();

export function JoinSheet({ org, open, onClose, onDone, invited }: { org: O | null; open: boolean; onClose: () => void; onDone?: (st: "active" | "requested") => void; invited?: boolean }) {
  const c = useColors();
  const toast = useToast();
  const firstDuck = useFirstDuck();
  const qc = useQueryClient();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const info = useQuery({ queryKey: ["orgJoinInfo", org?.id], queryFn: () => api.orgJoinInfo(org!.id), enabled: open && !!org?.id });
  const upd = useQuery({ queryKey: ["orgFollow", org?.id], queryFn: () => api.orgFollow(org!.id), enabled: open && !!org?.id });
  if (!org) return null;
  const asks = org.join_policy === "request" && !invited;
  const i = info.data;
  const updating = !!upd.data?.mine;

  const join = async () => {
    setBusy(true);
    try {
      const st = await api.joinOrg(org.id, asks ? note : null);
      qc.invalidateQueries({ queryKey: ["org", org.id] }); qc.invalidateQueries({ queryKey: ["myOrgs"] }); qc.invalidateQueries({ queryKey: ["threads"] }); qc.invalidateQueries({ queryKey: ["orgFollow", org.id] });
      if (st === "requested") toast("request sent · the officers will get back to you"); else firstDuck("joinedClub");
      setNote(""); onDone?.(st); onClose();
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  const updates = async () => {
    const was = upd.data; qc.setQueryData(["orgFollow", org.id], { count: (was?.count ?? 0) + (updating ? -1 : 1), mine: !updating });
    try { await api.followOrg(org.id, !updating); qc.invalidateQueries({ queryKey: ["orgFollow", org.id] }); toast(updating ? "unfollowed · their posts leave your feed" : `following · ${org.name}'s events and news show in your feed`); if (!updating) onClose(); }
    catch (e) { qc.setQueryData(["orgFollow", org.id], was); toast(friendlyError(e)); }
  };

  const Line = ({ icon, title, sub }: { icon: string; title: string; sub?: string }) => (
    <Row gap={12} style={{ alignItems: "flex-start" }}>
      <View style={{ width: 34, height: 34, borderRadius: rad.sm, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}><Icon name={icon as any} size={16} color={c.ink} /></View>
      <View style={{ flex: 1, gap: 2, paddingTop: sub ? 0 : 7 }}>
        <T size={14.5} weight="bold" asis>{title}</T>
        {sub ? <T size={13} color={c.muted2} asis>{sub}</T> : null}
      </View>
    </Row>
  );

  return (
    <Sheet open={open} onClose={onClose} title={asks ? `ask to join ${org.name}` : `join ${org.name}`} sub={`joining makes you a member of this ${orgWord(org as any)}`}>
      <View style={{ gap: 14, paddingTop: 4 }}>
        <Line icon="people" title="you're on the member list" sub="members and officers can see you're in" />
        {i?.chat ? <Line icon="chat" title="you're added to the group chat" sub="you can mute it any time" /> : null}
        <Line icon="bell" title="you get everything they post" sub="events, news and sign-ups, including members-only ones" />
        {(i?.dues ?? []).map((d) => (
          <Line key={d.title} icon="dollar" title={`${money(d.amount_cents)} dues · ${d.title}`} sub={`${d.due_at ? `due ${day(d.due_at)}. ` : ""}${(i?.pay_methods ?? []).length ? `pay by ${(i!.pay_methods!).map((m) => (m === "account" ? (i!.acct_label ?? "student account") : m === "link" ? "the school's site" : m)).join(", ").replace(/, ([^,]*)$/, " or $1")} once you're in` : "you pay the treasurer once you're in"}`} />
        ))}
        {asks ? (
          <View style={{ gap: 8, marginTop: 2 }}>
            <T size={13} weight="black" color={c.muted2}>the officers approve new members</T>
            <Field label={i?.question ?? "anything they should know? (optional)"} value={note} onChangeText={setNote} maxLength={300} multiline placeholder={i?.question ? "your answer" : "say hi, or why you want in"} />
          </View>
        ) : null}
        <Button label={asks ? "send request" : invited ? "accept invite" : "join"} loading={busy} disabled={asks && !!i?.question && note.trim().length < 2} onPress={join} />
        <View style={{ height: 1, backgroundColor: c.div, marginVertical: 2 }} />
        <Row gap={10}>
          <View style={{ flex: 1, gap: 2 }}>
            <T size={14} weight="bold">{updating ? "you're getting updates" : "not ready to join?"}</T>
            <T size={12.5} color={c.muted2}>follow puts their public events and news in your feed. you're not a member.</T>
          </View>
          <Button small kind={updating ? "outline" : "soft"} icon={updating ? "check" : "plus"} label={updating ? "following" : "follow"} onPress={updates} />
        </Row>
      </View>
    </Sheet>
  );
}
