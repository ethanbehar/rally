// For campus reps: the people bringing rally to their school. Their link and how many it has brought in, what a
// school needs before it can open, and a place to send what they found out.
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Platform, Share, View } from "react-native";
import { Icon, type IconName } from "@/components/Icon";
import { Button, Card, Field, Row, Screen, T, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import { friendlyError } from "@/lib/supabase";
import { useColors, rad } from "@/lib/theme";

const NEEDS: { icon: IconName; title: string; ask: string }[] = [
  { icon: "people", title: "the club list", ask: "where does your school list its clubs? paste the link to the directory." },
  { icon: "dollar", title: "how clubs get paid", ask: "how do clubs collect dues and ticket money there? a student account charge, the school's own store, venmo, cash? is anything not allowed?" },
  { icon: "home", title: "where people live", ask: "the names of the residence halls, and which are first-year." },
  { icon: "clock", title: "hours", ask: "links to the dining hall and library hours pages." },
  { icon: "star", title: "five clubs to start with", ask: "which five clubs would use this first, and do you know an officer in any of them?" },
];

export default function Rep() {
  const c = useColors();
  const toast = useToast();
  const refs = useQuery({ queryKey: ["myReferrals"], queryFn: api.myReferrals });
  const [open, setOpen] = useState<number | null>(null);
  const [text, setText] = useState("");
  const [sent, setSent] = useState<Record<number, boolean>>({});
  const link = refs.data ? api.inviteLink(refs.data.code) : null;
  const share = async () => {
    if (!link) return;
    const msg = `get rally, the campus app for events, clubs and friends. this puts you on our school's list: ${link}`;
    try { if (Platform.OS === "web" && (navigator as any).share) await (navigator as any).share({ text: msg }); else if (Platform.OS === "web") { await navigator.clipboard.writeText(msg); toast("copied"); } else await Share.share({ message: msg }); } catch { /* closed */ }
  };
  const send = async (i: number) => {
    try { await api.suggestCampus("other", `rep · ${NEEDS[i].title}: ${text.trim()}`.slice(0, 300)); setSent({ ...sent, [i]: true }); setOpen(null); setText(""); toast("got it · thank you"); } catch (e) { toast(friendlyError(e)); }
  };
  return (
    <Screen title="campus rep">
      <T size={14} color={c.muted2}>you're how rally gets to your school. schools open in order of how many people are waiting, and they open faster when we know the five things below.</T>
      <Card style={{ gap: 10 }}>
        <Row gap={10}>
          {([["joined", refs.data?.joined ?? 0], ["waiting", refs.data?.waiting ?? 0]] as const).map(([l, n]) => (
            <View key={l} style={{ flex: 1, padding: 12, borderRadius: rad.md, backgroundColor: c.soft }}>
              <T size={28} weight="display">{n}</T>
              <T size={12.5} color={c.muted2}>{l === "joined" ? "joined through your link" : "waiting at their school"}</T>
            </View>
          ))}
        </Row>
        <T size={13} weight="bold" color={c.muted2} asis>{link ? link.replace("https://", "") : "…"}</T>
        <Button label="share your link" icon="share" disabled={!link} onPress={share} />
      </Card>
      <T size={13} weight="black" color={c.muted2}>what a school needs to open</T>
      {NEEDS.map((n, i) => (
        <Card key={n.title} style={{ gap: 8 }} onPress={open === i ? undefined : () => { setOpen(i); setText(""); }}>
          <Row gap={12}>
            <View style={{ width: 36, height: 36, borderRadius: rad.sm, backgroundColor: sent[i] ? c.ink : c.soft, alignItems: "center", justifyContent: "center" }}><Icon name={sent[i] ? "check" : n.icon} size={16} color={sent[i] ? c.bg : c.ink} /></View>
            <View style={{ flex: 1 }}><T size={15} weight="black">{n.title}</T><T size={13} color={c.muted2}>{n.ask}</T></View>
          </Row>
          {open === i ? (
            <>
              <Field value={text} onChangeText={setText} multiline maxLength={260} placeholder="what you found" />
              <Button small label="send" disabled={text.trim().length < 4} onPress={() => send(i)} />
            </>
          ) : null}
        </Card>
      ))}
      <T size={12.5} color={c.muted2} center>questions? hello@rallyu.app</T>
    </Screen>
  );
}
