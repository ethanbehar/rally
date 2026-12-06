// Bring a whole club in at once: an officer pastes the member email list. People already on rally get an invite;
// everyone else is remembered, and lands in the club the moment they sign up with that email.
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { View } from "react-native";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";
import { Button, Field, Row, Sheet, T, useToast } from "./ui";
import { Icon } from "./Icon";

const pick = (text: string) => [...new Set((text.match(/[^\s,;<>()"']+@[^\s,;<>()"']+\.[a-z]{2,}/gi) ?? []).map((e) => e.toLowerCase()))];

export function BulkInviteSheet({ org, open, onClose }: { org: { id: string; name: string } | null; open: boolean; onClose: () => void }) {
  const c = useColors();
  const toast = useToast();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Awaited<ReturnType<typeof api.orgInviteEmails>> | null>(null);
  const sent = useQuery({ queryKey: ["orgEmailInvites", org?.id], queryFn: () => api.orgEmailInvites(org!.id), enabled: open && !!org });
  const emails = pick(text);
  const go = async () => {
    if (!org) return;
    setBusy(true);
    try { const r = await api.orgInviteEmails(org.id, emails); setRes(r); setText(""); sent.refetch(); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  const waiting = (sent.data ?? []).filter((x) => !x.joined).length, joined = (sent.data ?? []).filter((x) => x.joined).length;
  return (
    <Sheet open={open} onClose={() => { setRes(null); onClose(); }} title="bring your members in" sub={org ? `paste ${org.name}'s email list` : undefined}>
      <View style={{ gap: 12 }}>
        {res ? (
          <View style={{ padding: 14, borderRadius: rad.md, backgroundColor: c.blueTint, gap: 4 }}>
            <Row gap={8}><Icon name="check" size={16} color={c.blueInk} stroke={2.6} /><T size={15} weight="black" color={c.blueInk}>{res.invited + res.waiting} invited</T></Row>
            <T size={13} color={c.muted2}>{[res.invited ? `${res.invited} already on rally got an invite` : null, res.waiting ? `${res.waiting} will be added the moment they sign up` : null, res.already ? `${res.already} were already members` : null, res.skipped ? `${res.skipped} skipped (not a school email)` : null].filter(Boolean).join(" · ")}</T>
          </View>
        ) : null}
        <Field value={text} onChangeText={setText} multiline placeholder={"paste emails from your roster, a spreadsheet column or a mailing list\n\nmaya@school.edu, jordan@school.edu…"} autoCapitalize="none" />
        <Button label={emails.length ? `invite ${emails.length} ${emails.length === 1 ? "person" : "people"}` : "invite"} loading={busy} disabled={!emails.length || emails.length > 300} onPress={go} />
        <T size={12.5} color={c.muted2}>school emails only. people who aren't on rally yet land in {org?.name ?? "the club"} automatically when they sign up with that email. you can paste the list as it is; we pick the emails out.</T>
        {(sent.data ?? []).length ? <T size={12.5} weight="bold" color={c.muted2}>so far: {joined} joined · {waiting} still to sign up</T> : null}
      </View>
    </Sheet>
  );
}

/** The card that makes it known: after creating a club, in setup, and on the people page. */
export function BulkInviteCard({ org, compact }: { org: { id: string; name: string }; compact?: boolean }) {
  const c = useColors();
  const [open, setOpen] = useState(false);
  return (
    <>
      <View style={{ padding: 14, borderRadius: rad.lg, backgroundColor: c.butter, gap: 8 }}>
        <Row gap={10} style={{ alignItems: "flex-start" }}>
          <View style={{ width: 34, height: 34, borderRadius: rad.sm, backgroundColor: c.card, alignItems: "center", justifyContent: "center" }}><Icon name="people" size={16} color={c.ink} /></View>
          <View style={{ flex: 1 }}>
            <T size={15} weight="black">bring everyone in one step</T>
            {compact ? null : <T size={13} color={c.muted2}>paste your member email list. each person gets an invite, and joins the club the moment they sign up.</T>}
          </View>
        </Row>
        <Button small label="paste your email list" icon="plus" onPress={() => setOpen(true)} />
      </View>
      <BulkInviteSheet org={org} open={open} onClose={() => setOpen(false)} />
    </>
  );
}
