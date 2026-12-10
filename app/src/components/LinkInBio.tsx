// For officers, what link-in-bio tools give a club: the page's own address on the web (for the Instagram bio, a
// flyer, a GroupMe), copy and share, a QR code to print, and how the page is doing: views in the app and on the web,
// and which of its links people tap.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable } from "react-native";
import * as Clipboard from "expo-clipboard";
import qrcode from "qrcode-generator";
import { Share, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { Button, Field, Row, Sheet, T, useToast } from "./ui";
import { Icon } from "./Icon";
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

export function LinkInBio({ orgId, name }: { orgId: string; name: string }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const me = useMe();
  // every copy carries who shared it (?s=), so joins and sign-ups from it count toward them, and where it went (from=)
  const ref = (me.data as any)?.ref_code as string | undefined;
  const withRef = (u: string, from: string) => `${u}?${ref ? `s=${ref}&` : ""}from=${from}`;
  const link = useQuery({ queryKey: ["orgLink", orgId], queryFn: () => api.orgLink(orgId) });
  const [edit, setEdit] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const stats = useQuery({ queryKey: ["orgPageStats", orgId], queryFn: () => api.orgPageStats(orgId) });
  // the short link (rallyu.app/rpi/ski): officers pick the last part, once a semester
  const url = link.data?.handle ? api.shortClubLink(link.data) : null;
  const next = link.data?.status === "active" && link.data.changed_at ? new Date(new Date(link.data.changed_at).getTime() + 120 * 864e5) : null;
  const locked = !!next && next.getTime() > Date.now();
  const saveHandle = async () => {
    setBusy(true);
    try { const h = await api.setOrgHandle(orgId, edit ?? ""); setEdit(null); qc.invalidateQueries({ queryKey: ["orgLink", orgId] }); toast(`your link is now ${link.data?.school}/${h}`); }
    catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };
  const s = stats.data;
  const views = s ? s.app_views + s.web_views : 0;
  const diff = s && s.prev_views ? Math.round(((views - s.prev_views) / s.prev_views) * 100) : null;
  return (
    <View style={{ gap: 12, padding: 14, borderRadius: rad.lg, backgroundColor: c.card }}>
      <View style={{ gap: 2 }}>
        <T size={16} weight="black">your link</T>
        <T size={12.5} color={c.muted2}>put it in your instagram bio, on flyers, in the group chat. it opens your page for anyone, app or not.</T>
      </View>
      {url ? (
        <>
          <Row gap={12} style={{ alignItems: "center" }}>
            <View style={{ borderRadius: rad.sm, overflow: "hidden" }}><QR text={withRef(url, "qr")} size={92} /></View>
            <View style={{ flex: 1, gap: 8 }}>
              <Pressable accessibilityRole="button" accessibilityLabel="Change your link" disabled={locked} onPress={() => setEdit(link.data?.handle ?? "")} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <T size={14.5} weight="bold" asis lines={2} style={{ flexShrink: 1 }}>{url.replace("https://", "")}</T>
                {!locked ? <Icon name="edit" size={13} color={c.muted2} /> : null}
              </Pressable>
              <Row gap={6}>
                <Button small kind="soft" icon="copy" label="copy" style={{ flex: 1 }} onPress={async () => { await Clipboard.setStringAsync(withRef(url, "ig")); toast("copied · paste it in your bio"); }} />
                <Button small kind="soft" icon="share" label="share" style={{ flex: 1 }} onPress={() => Share.share({ message: `${name} · ${withRef(url, "share")}` }).catch(() => {})} />
              </Row>
              <Button small kind="soft" icon="download" label="download the QR code" onPress={() => saveQR(withRef(url, "qr"), name, url.replace("https://", "")).catch(() => {})} />
            </View>
          </Row>
          <T size={11.5} color={c.muted2}>{locked ? `you can change the last part again on ${next!.toLocaleDateString("en", { month: "short", day: "numeric" }).toLowerCase()} · ` : "tap the link to change its last part · "}copying adds your code to the end, so people who join from it count as yours · the QR file prints sharp at any size</T>
        </>
      ) : <T size={13} color={c.muted2}>your page goes on the web once your club is approved</T>}
      <Sheet open={edit !== null} onClose={() => setEdit(null)} title="your link" sub={`rallyu.app/${link.data?.school ?? ""}/… · letters, numbers and dashes. you can change it once a semester, and the old one keeps working for 60 days.`}>
        <Field value={edit ?? ""} onChangeText={(v) => setEdit(v.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 30))} placeholder="ski" autoCapitalize="none" autoCorrect={false} />
        <Button label="save" loading={busy} disabled={(edit ?? "").length < 2} onPress={saveHandle} />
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
          ) : <T size={12.5} color={c.muted2}>taps on your page's buttons and links will show here</T>}
        </View>
      ) : null}
    </View>
  );
}
