// For officers, what link-in-bio tools give a club: the page's own address on the web (for the Instagram bio, a
// flyer, a GroupMe), copy and share, a QR code to print, and how the page is doing: views in the app and on the web,
// and which of its links people tap.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable } from "react-native";
import * as Clipboard from "expo-clipboard";
import qrcode from "qrcode-generator";
import { Alert, Share, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { Button, Field, Row, Sheet, T, useToast } from "./ui";
import { Icon, type IconName } from "./Icon";
import { friendlyError } from "@/lib/supabase";
import * as api from "@/lib/api";
import { useMe } from "@/hooks/data";
import { saveQR } from "@/lib/qrFile";
import { rad, useColors } from "@/lib/theme";

function QR({ text, size }: { text: string; size: number }) {
  const q = qrcode(0, "M"); q.addData(text); q.make();
  const n = q.getModuleCount();
  let d = "";
  for (let r = 0; r < n; r++) for (let col = 0; col < n; col++) if (q.isDark(r, col)) d += `M${col} ${r}h1v1h-1z`;
  return <Svg width={size} height={size} viewBox={`-2 -2 ${n + 4} ${n + 4}`}><Path d={`M-2 -2h${n + 4}v${n + 4}h-${n + 4}z`} fill="#FFFFFF" /><Path d={d} fill="#2A211C" /></Svg>;
}

/** Changing a club's link, asked about first wherever it's done: it's printed on things, and it can't be changed again for a semester. */
export function useLinkChange(id: string) {
  const toast = useToast(), qc = useQueryClient();
  return (to: string, now: api.OrgLink, done: () => void) => {
    if (to === now.handle) { done(); return; }
    Alert.alert(`change it to ${now.school}/${to}?`, `${now.status === "active" ? "you can't change it again for a semester. " : ""}the old link keeps working for 60 days.`, [{ text: "cancel", style: "cancel" }, { text: "change it", onPress: async () => {
      try { const h = await api.setOrgHandle(id, to); await qc.invalidateQueries({ queryKey: ["orgLink", id] }); toast(`your link is now ${now.school}/${h}`); done(); } catch (e) { toast(friendlyError(e)); } } }]);
  };
}
export function LinkInBio({ orgId, name }: { orgId: string; name: string }) {
  const c = useColors();
  const toast = useToast();
  const me = useMe();
  // every copy carries who shared it (?s=), so joins and sign-ups from it count toward them, and where it went (from=)
  const ref = (me.data)?.ref_code as string | undefined;
  const withRef = (u: string, from: string) => `${u}?${ref ? `s=${ref}&` : ""}from=${from}`;
  const link = useQuery({ queryKey: ["orgLink", orgId], queryFn: () => api.orgLink(orgId) });
  const [edit, setEdit] = useState<string | null>(null);
  const stats = useQuery({ queryKey: ["orgPageStats", orgId], queryFn: () => api.orgPageStats(orgId) });
  // the short link (rallyu.app/rpi/ski): officers pick the last part, once a semester
  const url = link.data?.handle ? api.shortClubLink(link.data) : null;
  const next = link.data?.until ? new Date(link.data.until) : null, locked = !!next, askLink = useLinkChange(orgId);
  const saveHandle = () => askLink(edit ?? "", link.data!, () => setEdit(null));
  const s = stats.data;
  const views = s ? s.app_views + s.web_views : 0;
  const diff = s && s.prev_views ? Math.round(((views - s.prev_views) / s.prev_views) * 100) : null;
  return (
    <View style={{ gap: 14, padding: 16, borderRadius: rad.lg, backgroundColor: c.card }}>
      {url ? (
        <Row gap={16} style={{ alignItems: "center" }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Download the QR code" onPress={() => saveQR(withRef(url, "qr"), name, url.replace("https://", "")).catch(() => {})} style={({ pressed }) => ({ borderRadius: rad.sm, overflow: "hidden", opacity: pressed ? 0.7 : 1 })}><QR text={withRef(url, "qr")} size={104} /></Pressable>
          <View style={{ flex: 1, minWidth: 0, gap: 10 }}>
            <Pressable accessibilityRole="button" accessibilityLabel="Change your link" onPress={() => (locked ? toast(`you can change it again on ${next!.toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase()}`) : setEdit(link.data?.handle ?? ""))} style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
              <T size={16} weight="bold" asis lines={2} style={{ flexShrink: 1 }}>{url.replace("https://", "")}</T>{!locked ? <Icon name="edit" size={13} color={c.muted2} /> : null}
            </Pressable>
            <Row gap={4} style={{ flexWrap: "wrap", marginLeft: -8 }}>
              {([["copy", "copy", async () => { await Clipboard.setStringAsync(withRef(url, "ig")); toast("copied · paste it in your bio"); }], ["share", "share", () => { Share.share({ message: `${name} · ${withRef(url, "share")}` }).catch(() => {}); }], ["QR code", "download", () => { saveQR(withRef(url, "qr"), name, url.replace("https://", "")).catch(() => {}); }]] as [string, IconName, () => void][]).map(([l, icon, go]) => (
                <Pressable key={l} accessibilityRole="button" onPress={go} style={(st) => ({ flexDirection: "row", alignItems: "center", gap: 7, height: 34, paddingHorizontal: 8, borderRadius: rad.sm, backgroundColor: st.pressed || (st as { hovered?: boolean }).hovered ? c.soft : "transparent" })}><Icon name={icon} size={15} color={c.ink} /><T size={14.5} weight="bold">{l}</T></Pressable>))}
            </Row>
          </View>
        </Row>
      ) : <T size={13} color={c.muted2}>your page goes on the web once your club is approved</T>}
      <Sheet open={edit !== null} onClose={() => setEdit(null)} title="your link" sub={`rallyu.app/${link.data?.school ?? ""}/…`}>
        <Field value={edit ?? ""} onChangeText={(v) => setEdit(v.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 30))} placeholder="ski" autoCapitalize="none" autoCorrect={false} />
        <Button label="save" disabled={(edit ?? "").length < 2} onPress={saveHandle} />
      </Sheet>
      {s ? (
        <View style={{ gap: 8, paddingTop: 10, borderTopWidth: 1, borderTopColor: c.div }}>
          <Row gap={16}>
            <View><T size={20} weight="bold">{views}</T><T size={12} color={c.muted2}>views · 30 days{diff != null ? ` · ${diff >= 0 ? "+" : ""}${diff}%` : ""}</T></View>
            <View><T size={20} weight="bold">{s.web_views}</T><T size={12} color={c.muted2}>on the web</T></View>
            <View><T size={20} weight="bold">{s.people}</T><T size={12} color={c.muted2}>students</T></View>
          </Row>
          {s.clicks.length ? (
            <View style={{ gap: 4 }}>
              <T size={12.5} weight="black" color={c.muted2}>most tapped</T>
              {s.clicks.map((k) => <Row key={k.label} gap={8}><T size={13.5} asis lines={1} style={{ flex: 1 }}>{k.label}</T><T size={13} weight="bold">{k.n}</T></Row>)}
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
