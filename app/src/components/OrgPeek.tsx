import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { useMe } from "@/hooks/data";
import * as api from "@/lib/api";
import { friendlyError, publicUrl } from "@/lib/supabase";
import { useColors } from "@/lib/theme";
import { Icon } from "./Icon";
import { Avatar, BANNERS, Button, Field, Row, Sheet, T, useToast } from "./ui";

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
      toast(st === "requested" ? "request sent" : "you're in · the chat is in social");
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  return (
    <Sheet open={!!org} onClose={close}>
      {o ? (
        <>
          <View pointerEvents="none" style={{ height: 104, borderRadius: 16, backgroundColor: c.blue, overflow: "hidden" }}>
            <Image source={banner ? { uri: banner } : BANNERS.campus} style={{ flex: 1 }} contentFit="cover" />
          </View>
          <View style={{ marginTop: -56, marginLeft: 12, alignSelf: "flex-start", borderRadius: 24, borderWidth: 4, borderColor: c.bg }}><Avatar name={o.name} path={o.logo_path} size={84} square bg={o.color} /></View>
          <T size={26} weight="display" asis>{o.name}</T>
          <Row gap={8}>
            <View style={{ height: 22, paddingHorizontal: 9, borderRadius: 11, justifyContent: "center", backgroundColor: c.pink }}><T size={12} weight="bold" color={c.pinkInk}>{kind}</T></View>
            <T size={13.5} color={c.muted2}>{o.kind === "official" ? "official campus account" : "verified campus account"}</T>
          </Row>
          {ask ? (
            <View style={{ gap: 8 }}>
              <Field value={body} onChangeText={setBody} maxLength={600} multiline placeholder="ask about joining, events, anything" />
              <Button label="send to the officers" disabled={body.trim().length < 2} onPress={async () => { try { await api.writeToOrg(o.id, body); setBody(""); toast("sent to the officers"); close(); } catch (e) { toast(friendlyError(e)); } }} />
            </View>
          ) : (
            <Row gap={8}>
              <Button label="message" style={{ flex: 1 }} onPress={() => setAsk(true)} />
              <Button kind="outline" label={mine ? "member" : o.join_policy === "request" ? "ask to join" : "join"} loading={busy} style={{ flex: 1 }} onPress={join} />
            </Row>
          )}
          <Pressable onPress={() => { close(); router.push(`/org/${o.id}`); }} style={({ pressed }) => ({ height: 48, borderRadius: 14, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: pressed ? c.warm : c.soft })}>
            <T size={14} weight="bold">see {kind === "club" ? "club" : "org"} page</T><Icon name="chevron" size={14} color={c.ink} />
          </Pressable>
        </>
      ) : null}
    </Sheet>
  );
}
