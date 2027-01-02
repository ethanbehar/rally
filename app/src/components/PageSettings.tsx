// A page's own settings, behind the gear beside publish: its link, how that link looks when somebody shares it, and who
// hears when people book or ask to join. Nothing here is drawn on the page.
import { Image } from "expo-image";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Button, Field, Row, T, Toggle, useToast } from "@/components/ui";
import * as api from "@/lib/api";
import type { OrgPage } from "@/lib/api";
import { pickPhoto } from "@/lib/pickPhoto";
import { friendlyError, publicUrl, uploadImage } from "@/lib/supabase";
import { rad, useColors } from "@/lib/theme";

const Head = ({ children }: { children: string }) => <T size={16} weight="display">{children}</T>;
export function PageSettings({ page, name, line, photo, book, onSave, children }: { page: OrgPage; name: string; line?: string | null; /** what the link shows until they pick something else */ photo?: string | null; /** a booking page */ book: boolean; onSave: (p: OrgPage) => void; /** whose it is: its link, what kind, its small picture */ children?: ReactNode }) {
  const c = useColors(), toast = useToast(), s = page.share ?? {}, [busy, setBusy] = useState(false), pic = s.image ?? photo;
  const put = (x: Partial<NonNullable<OrgPage["share"]>>) => { const n = { ...s, ...x }; onSave({ ...page, share: n.title || n.desc || n.image ? n : undefined }); };
  const upload = async () => { const uri = await pickPhoto([16, 9]); if (!uri) return; setBusy(true); try { put({ image: await uploadImage("media", uri, "org-banner") }); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); } };
  const on = book ? page.tell?.bookings !== false : !!page.tell?.joins;
  return (
    <View style={{ gap: 26 }}>
      {children}
      <View style={{ gap: 12 }}>
        <Head>when someone shares it</Head>
        <View style={{ borderRadius: rad.md, borderWidth: 1, borderColor: c.div, backgroundColor: c.card, overflow: "hidden" }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Change the picture" onPress={() => { void upload(); }} style={{ aspectRatio: 1.91, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}>
            {pic ? <Image source={{ uri: publicUrl("media", pic)! }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" /> : null}
            <View style={{ position: "absolute", right: 10, bottom: 10, height: 32, paddingHorizontal: 11, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 7, backgroundColor: "rgba(30,20,15,0.6)" }}><Icon name="image" size={14} color="#FFFDF6" /><T size={13} weight="bold" color="#FFFDF6">{busy ? "saving…" : "change"}</T></View>
          </Pressable>
          <View style={{ padding: 12, gap: 1 }}><T size={12.5} color={c.muted2}>rallyu.app</T><T size={15} weight="bold" asis lines={1}>{s.title || name}</T><T size={13.5} color={c.muted2} asis lines={1}>{s.desc || line || ""}</T></View>
        </View>
        <Field label="title" value={s.title ?? ""} onChangeText={(t) => put({ title: t.slice(0, 70) })} placeholder={name} maxLength={70} />
        <Field label="line under it" value={s.desc ?? ""} onChangeText={(t) => put({ desc: t.slice(0, 160) })} placeholder={line || "what people should know"} maxLength={160} />
        {s.image ? <T size={14} weight="bold" color={c.muted2} onPress={() => put({ image: undefined })}>use the header's photo</T> : null}
      </View>
      <View style={{ gap: 6 }}>
        <Head>notifications</Head>
        <Row gap={12} style={{ minHeight: 44 }}><T size={15} weight="bold" style={{ flex: 1 }}>{book ? "someone asks to book" : "someone asks to join"}</T><Toggle accessibilityLabel={book ? "Tell me when someone asks to book" : "Tell officers when someone asks to join"} value={on} onValueChange={(v) => onSave({ ...page, tell: { ...page.tell, ...(book ? { bookings: v } : { joins: v }) } })} /></Row>
      </View>
    </View>);
}
/** a club's short link: rallyu.app/<school>/<this> */
export function ClubLink({ id }: { id: string }) {
  const c = useColors(), toast = useToast(), qc = useQueryClient(), q = useQuery({ queryKey: ["orgLink", id], queryFn: () => api.orgLink(id) }), [v, setV] = useState<string | null>(null), [busy, setBusy] = useState(false);
  if (!q.data) return null;
  const now = v ?? q.data.handle ?? "";
  return (
    <View style={{ gap: 6 }}>
      <T size={13} weight="black" color={c.muted2}>its link</T>
      <Row gap={8}><T size={15} color={c.muted2} asis>rallyu.app/{q.data.school}/</T><View style={{ flex: 1 }}><Field value={now} onChangeText={(t) => setV(t.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 30))} autoCapitalize="none" autoCorrect={false} accessibilityLabel="The last part of its link" /></View>
        {v !== null && v !== q.data.handle ? <Button small label="save" loading={busy} disabled={v.length < 2} onPress={async () => { setBusy(true); try { await api.setOrgHandle(id, v); setV(null); await qc.invalidateQueries({ queryKey: ["orgLink", id] }); toast("link changed"); } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); } }} /> : null}</Row>
    </View>);
}
