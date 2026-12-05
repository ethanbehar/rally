import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { useFriends, useMe } from "@/hooks/data";
import { when } from "@/lib/format";
import * as api from "@/lib/api";
import { friendlyError, publicUrl } from "@/lib/supabase";
import { useColors } from "@/lib/theme";
import { Icon } from "./Icon";
import { OrgBanner } from "./OrgBanner";
import { Avatar, BANNERS, Button, Field, Row, Sheet, T, VerifiedBadge, OfficialTag, useToast } from "./ui";

type Peek = { id: string; name: string; logo_path?: string | null; color?: string; kind?: string } | null;
let current: Peek = null;
// hosts stack up (the feed has one; a profile sheet opened over it has another). only the newest one shows the card,
// otherwise the same org opens twice, one on top of the other.
const subs: ((p: Peek) => void)[] = [];
/** Tap an org on a post: a small card comes up over the feed (the full page is one more tap away). */
export function peekOrg(org: NonNullable<Peek>) { current = org; subs[subs.length - 1]?.(current); }

/** Mounted once on a page with posts; shows whichever org was last peeked at. */
export function OrgPeekHost() {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const me = useMe();
  const friends = useFriends();
  const friendIds = new Set((friends.data ?? []).map((f) => f.id));
  const [org, setOrg] = useState<Peek>(null);
  const [ask, setAsk] = useState(false);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { subs.push(setOrg); return () => { const i = subs.indexOf(setOrg); if (i >= 0) subs.splice(i, 1); }; }, []);
  const full = useQuery({ queryKey: ["org", org?.id], queryFn: () => api.org(org!.id), enabled: !!org?.id });
  const close = () => { current = null; setOrg(null); setAsk(false); };
  const o = (full.data?.org ?? org) as any;
  const mine = ((full.data?.members ?? []) as any[]).some((m) => m.user?.id === me.data?.id);
  const banner = publicUrl("media", (o?.page as api.OrgPage | undefined)?.banner_path);
  const kind = o?.kind === "greek" ? "greek" : o?.kind === "official" ? "official" : "club";
  const join = async () => {
    if (!o) return;
    setBusy(true);
    try {
      if (mine) { toast("you're already a member"); return; }
      const st = await api.joinOrg(o.id);
      await qc.invalidateQueries({ queryKey: ["org", o.id] }); qc.invalidateQueries({ queryKey: ["myOrgs"] });
      toast(st === "requested" ? "request sent" : "you're in · the chat is in people");
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  const members = ((full.data?.members ?? []) as any[]);
  const friendsIn = members.filter((m) => friendIds.has(m.user?.id)).map((m) => String(m.user.full_name).split(" ")[0]);
  const next = (full.data?.events ?? [])[0] as api.EventRow | undefined;
  const slim = { height: 40, borderRadius: 10, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7 } as const;   // the same size as save / i'm going on an event
  const logoR = Math.round(72 * 0.28);
  return (
    <Sheet open={!!org} onClose={close} max="78%" under={o ? (
      // the banner runs edge to edge across the top of the card
      <View style={{ height: 112, backgroundColor: c.blue }}>
        <OrgBanner org={o} banner={(o?.page as api.OrgPage | undefined)?.banner_path} />
      </View>
    ) : undefined}>
      {o ? (
        <>
          {/* the logo overlaps the banner; its cream edge follows the logo's own corner */}
          <View style={{ marginTop: 44, alignSelf: "flex-start", borderRadius: logoR + 3, borderWidth: 3, borderColor: c.bg, backgroundColor: c.bg }}><Avatar name={o.name} path={o.logo_path} id={o.id} size={72} square bg={o.color} /></View>
          <Pressable onPress={() => { close(); router.push(`/org/${o.id}`); }} style={{ gap: 3, marginTop: -4 }}>
            <Row gap={6}><T size={24} weight="display" asis style={{ flexShrink: 1 }}>{o.name}</T>{o.kind === "official" ? <OfficialTag /> : null}<Icon name="chevron" size={13} color={c.muted2} stroke={2.6} /></Row>
            <T size={13} weight="bold" color={c.muted2} asis>{[kind, members.length ? `${members.length} member${members.length === 1 ? "" : "s"}` : null, o.category].filter(Boolean).join(" · ")}</T>
          </Pressable>
          {o.tagline || o.about ? <T size={14.5} asis lines={2} color={c.ink}>{o.tagline || o.about}</T> : null}
          {friendsIn.length || next ? (
            <View style={{ borderRadius: 14, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, overflow: "hidden" }}>
              {friendsIn.length ? (
                <Row gap={9} style={{ minHeight: 42, paddingHorizontal: 12 }}>
                  <Icon name="social" size={15} color={c.muted2} />
                  <T size={13.5} asis style={{ flex: 1 }} lines={1}><T size={13.5} weight="bold" asis>{friendsIn.slice(0, 2).join(", ")}</T>{friendsIn.length > 2 ? ` and ${friendsIn.length - 2} more friend${friendsIn.length > 3 ? "s" : ""}` : ""} {friendsIn.length === 1 ? "is" : "are"} in it</T>
                </Row>
              ) : null}
              {next ? (
                <Pressable onPress={() => { close(); router.push(`/event/${next.id}`); }} style={({ pressed }) => ({ minHeight: 42, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", gap: 9, borderTopWidth: friendsIn.length ? 1 : 0, borderTopColor: c.div, backgroundColor: pressed ? c.press : "transparent" })}>
                  <Icon name="cal" size={15} color={c.muted2} />
                  <T size={13.5} asis style={{ flex: 1 }} lines={1}>next: <T size={13.5} weight="bold" asis>{next.title}</T> · {when(next.starts_at)}</T>
                  <Icon name="chevron" size={11} color={c.muted} />
                </Pressable>
              ) : null}
            </View>
          ) : null}
          {ask ? (
            <View style={{ gap: 8 }}>
              <Field value={body} onChangeText={setBody} maxLength={600} multiline placeholder="ask about joining, events, anything" />
              <Button label="send to the officers" disabled={body.trim().length < 2} onPress={async () => { try { await api.writeToOrg(o.id, body); setBody(""); toast("sent to the officers"); close(); } catch (e) { toast(friendlyError(e)); } }} />
            </View>
          ) : (
            <Row gap={8}>
              <Pressable accessibilityRole="button" onPress={() => setAsk(true)} style={({ pressed }) => ({ ...slim, flex: 1, backgroundColor: pressed ? "#3a302c" : c.ink })}><Icon name="chat" size={15} color={c.bg} /><T size={14} weight="bold" color={c.bg}>message</T></Pressable>
              <Pressable accessibilityRole="button" disabled={busy} onPress={join} style={({ pressed }) => ({ ...slim, flex: 1, borderWidth: 1, borderColor: c.line, backgroundColor: pressed ? c.press : "transparent", opacity: busy ? 0.6 : 1 })}><Icon name={mine ? "check" : "plus"} size={14} color={c.ink} stroke={2.6} /><T size={14} weight="bold">{mine ? "member" : o.join_policy === "request" ? "ask to join" : "join"}</T></Pressable>
              <Pressable accessibilityLabel="Open the page" onPress={() => { close(); router.push(`/org/${o.id}`); }} style={({ pressed }) => ({ ...slim, width: 44, borderWidth: 1, borderColor: c.line, backgroundColor: pressed ? c.press : "transparent" })}><Icon name="chevron" size={14} color={c.ink} /></Pressable>
            </Row>
          )}
        </>
      ) : null}
    </Sheet>
  );
}
