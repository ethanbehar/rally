// For officers, what link-in-bio tools give a club: the page's own address on the web (for the Instagram bio, a
// flyer, a GroupMe), copy and share, a QR code to print, and how the page is doing: views in the app and on the web,
// and which of its links people tap.
import { useQuery } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import qrcode from "qrcode-generator";
import { Share, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { Button, Row, T, useToast } from "./ui";
import * as api from "@/lib/api";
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
  const home = useQuery({ queryKey: ["orgHome", orgId], queryFn: () => api.orgHome(orgId) });
  const stats = useQuery({ queryKey: ["orgPageStats", orgId], queryFn: () => api.orgPageStats(orgId) });
  const url = home.data ? `https://${process.env.EXPO_PUBLIC_DOMAIN ?? "rallyu.app"}/clubs/${home.data.school}/${home.data.slug}` : null;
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
            <View style={{ borderRadius: rad.sm, overflow: "hidden" }}><QR text={`${url}?from=qr`} size={92} /></View>
            <View style={{ flex: 1, gap: 8 }}>
              <T size={13.5} weight="bold" asis lines={2}>{url.replace("https://", "")}</T>
              <Row gap={6}>
                <Button small kind="soft" icon="copy" label="copy" style={{ flex: 1 }} onPress={async () => { await Clipboard.setStringAsync(`${url}?from=ig`); toast("copied · paste it in your bio"); }} />
                <Button small kind="soft" icon="share" label="share" style={{ flex: 1 }} onPress={() => Share.share({ message: `${name} · ${url}` }).catch(() => {})} />
              </Row>
            </View>
          </Row>
          <T size={11.5} color={c.muted2}>the copied link ends in ?from=ig, so taps from your bio are counted separately · screenshot the code to print it</T>
        </>
      ) : <T size={13} color={c.muted2}>your page goes on the web once your club is approved</T>}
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
