// Every kind of block drawn tiny, as it looks on a page, so you can pick one by looking at it.
import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { Icon, type IconName } from "./Icon";
import type { BlockKind } from "@/lib/api";
import { fonts, useColors } from "@/lib/theme";

export function BlockArt({ k }: { k: BlockKind }) {
  const c = useColors(), ink = c.ink, soft = c.grey1, hot = c.roseInk;
  // drawings, not words to read out: the tile itself says what it is
  const w = (t: string, size = 9, o: { bold?: boolean; color?: string; font?: string } = {}) => <Text aria-hidden numberOfLines={1} style={{ fontSize: size, lineHeight: Math.round(size * 1.25), fontFamily: o.font ?? (o.bold ? fonts.bodyBold : fonts.body), color: o.color ?? ink }}>{t}</Text>;
  const bar = (width: number | `${number}%`, h = 3, color = soft) => <View style={{ width, height: h, borderRadius: 2, backgroundColor: color }} />;
  const row = (kids: ReactNode, gap = 5, more?: object) => <View style={{ flexDirection: "row", alignItems: "center", gap, ...more }}>{kids}</View>;
  const col = (kids: ReactNode, gap = 5, more?: object) => <View style={{ width: "100%", gap, ...more }}>{kids}</View>;
  const face = (n = 0, d = 18) => <View key={n} style={{ width: d, height: d, borderRadius: d / 2, backgroundColor: ["#C9A58B", "#8FA3B5", "#B98B97", "#A8B08C"][n % 4] }} />;
  const photo = (width: number | `${number}%`, h: number, n = 0) => <View key={n} style={{ width, height: h, borderRadius: 3, overflow: "hidden", backgroundColor: ["#A9BED1", "#D9B79A", "#B4C2A1"][n % 3] }}><View style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: "42%", backgroundColor: ["#7D8F6F", "#A9714F", "#6E8B72"][n % 3] }} /></View>;
  const pill = (t: string, full?: boolean) => <View key={t} style={{ height: 15, paddingHorizontal: 7, borderRadius: 8, justifyContent: "center", backgroundColor: full ? ink : "transparent", borderWidth: 1, borderColor: ink }}>{w(t, 8, { bold: true, color: full ? c.bg : ink })}</View>;
  const line = (left: string, right: string) => <View key={left} style={{ flexDirection: "row", justifyContent: "space-between", width: "100%", paddingBottom: 3, borderBottomWidth: 1, borderBottomColor: c.div }}>{w(left, 8.5, { bold: true })}{w(right, 8.5, { color: c.muted2 })}</View>;
  const date = (d: string, m: string) => <View style={{ width: 20, height: 22, borderRadius: 4, alignItems: "center", justifyContent: "center", backgroundColor: hot }}>{w(d, 9, { bold: true, color: "#FFF8EC" })}{w(m, 6, { color: "#FFF8EC" })}</View>;
  const link = (t: string, icon: IconName) => <View key={t} style={{ flexDirection: "row", alignItems: "center", gap: 5, height: 19, paddingHorizontal: 6, borderRadius: 4, backgroundColor: c.soft }}><Icon name={icon} size={9} color={hot} /><View style={{ flex: 1 }}>{w(t, 8.5, { bold: true })}</View><Icon name="chevron" size={6} color={c.muted2} /></View>;
  switch (k) {
    case "text": case "note": return col(<>{w("who we are", 10, { bold: true })}{bar("100%")}{bar("92%")}{bar("60%")}</>, 4);
    case "faq": return col(<>{line("do i need gear?", "+")}{line("is it free?", "+")}{line("can i just show up?", "+")}</>, 4);
    case "quotes": return col(<>{w("\u201cbest night", 11, { font: fonts.display })}{w("of my year\u201d", 11, { font: fonts.display })}{row(<>{face(2, 10)}{bar(26)}</>)}</>, 2);
    case "stats": return row(["120", "4.9", "36"].map((n, i) => <View key={n} style={{ alignItems: "center", gap: 3 }}>{w(n, 14, { font: fonts.display, color: i ? ink : hot })}{bar(18)}</View>), 11, { justifyContent: "center" });
    case "now": return col(<>{row(<><View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: hot }} />{w("right now", 8, { bold: true, color: hot })}</>, 4)}{w("planning the trip", 10, { bold: true })}</>, 4);
    case "ticker": return <View style={{ marginHorizontal: -12, height: 20, backgroundColor: ink, justifyContent: "center", overflow: "hidden" }}><View style={{ width: 260, marginLeft: -14 }}>{w("FRIDAY \u2726 TRYOUTS \u2726 FRIDAY \u2726 TRYOUTS", 10, { bold: true, color: c.bg })}</View></View>;
    case "stickers": return row([["new!", hot, -12, 30], ["est. 98", ink, 8, 34], ["free", "#C98A1B", -6, 28]].map(([t, bg, r, d]) => <View key={t as string} style={{ width: d as number, height: d as number, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: bg as string, transform: [{ rotate: `${r}deg` }] }}>{w(t as string, 7, { bold: true, color: "#FFF8EC" })}</View>), 3, { justifyContent: "center" });
    case "video": return <View style={{ width: "100%", height: 50, borderRadius: 4, alignItems: "center", justifyContent: "center", backgroundColor: "#2A211C" }}><View style={{ width: 0, height: 0, borderTopWidth: 7, borderBottomWidth: 7, borderLeftWidth: 11, borderTopColor: "transparent", borderBottomColor: "transparent", borderLeftColor: "#FFF8EC" }} /></View>;
    case "past": return col(<>{row([0, 1, 2].map((n) => photo("31%", 30, n)), 4)}{w("last semester", 8, { bold: true })}</>, 5);
    case "buttons": case "contact": return col([link("sign up here", "link"), link("our calendar", "cal")], 4);
    case "socials": return row((["camera", "music", "chat", "mail"] as IconName[]).map((n) => <View key={n} style={{ width: 21, height: 21, borderRadius: 11, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: ink }}><Icon name={n} size={10} color={ink} /></View>), 6, { justifyContent: "center" });
    case "listen": return row(<>{photo(32, 32, 1)}<View style={{ flex: 1, gap: 4 }}>{w("new single", 9, { bold: true })}<View style={{ height: 3, borderRadius: 2, backgroundColor: soft }}><View style={{ width: "40%", height: 3, borderRadius: 2, backgroundColor: hot }} /></View></View></>, 7);
    case "events": return col(<>{row(<>{date("12", "JAN")}<View style={{ gap: 3 }}>{w("movie night", 9, { bold: true })}{bar(34)}</View></>, 6)}{row(<>{date("19", "JAN")}<View style={{ gap: 3 }}>{w("open gym", 9, { bold: true })}{bar(28)}</View></>, 6)}</>, 5);
    case "shows": return col([line("jan 12", "the armory"), line("jan 20", "moe's"), line("feb 3", "west hall")], 4);
    case "hours": return col([line("mon", "6\u20138"), line("wed", "6\u20138"), line("sat", "12\u20133")], 4);
    case "meetings": case "spaces": return row(<><View style={{ width: 24, height: 24, borderRadius: 6, alignItems: "center", justifyContent: "center", backgroundColor: c.soft }}><Icon name="pin" size={12} color={hot} /></View><View style={{ gap: 2 }}>{w("tuesdays 7pm", 9.5, { bold: true })}{w("union 3202", 8.5, { color: c.muted2 })}</View></>, 7);
    case "dates": return <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 3, width: 81, alignSelf: "center" }}>{Array.from({ length: 21 }, (_, n) => <View key={n} style={{ width: 9, height: 9, borderRadius: 2, backgroundColor: [5, 6, 12, 19, 20].includes(n) ? "#7FA06A" : n === 13 ? hot : soft }} />)}</View>;
    case "prices": return col([line("one hour", "$25"), line("half day", "$90")], 5);
    case "trips": return <View style={{ width: "100%" }}>{photo("100%", 36, 0)}<View style={{ flexDirection: "row", justifyContent: "space-between", paddingTop: 4 }}>{w("vermont", 9, { bold: true })}{w("4 left", 8, { color: hot, bold: true })}</View></View>;
    case "countdown": return row([["12", "days"], ["04", "hrs"], ["30", "min"]].map(([n, l]) => <View key={l} style={{ width: 25, height: 32, borderRadius: 4, alignItems: "center", justifyContent: "center", backgroundColor: ink }}>{w(n, 11, { bold: true, color: c.bg })}{w(l, 6.5, { color: c.bg })}</View>), 4, { justifyContent: "center" });
    case "apply": return col(<>{w("applications open", 9.5, { bold: true })}{w("due feb 1", 8, { color: c.muted2 })}{row(pill("apply", true))}</>, 3);
    case "team": return row([0, 1, 2].map((n) => <View key={n} style={{ alignItems: "center", gap: 4 }}>{face(n, 23)}{bar(20)}{bar(13)}</View>), 9, { justifyContent: "center" });
    case "subteams": case "list": return <View style={{ width: "100%", flexDirection: "row", flexWrap: "wrap", gap: 4 }}>{["design", "build", "outreach", "code"].map((t) => <View key={t} style={{ width: "47%", height: 22, borderRadius: 4, paddingHorizontal: 5, justifyContent: "center", backgroundColor: c.soft }}>{w(t, 8, { bold: true })}</View>)}</View>;
    case "join": return col(<>{w("come to one thing", 8.5)}<View style={{ width: "100%", height: 20, borderRadius: 5, alignItems: "center", justifyContent: "center", backgroundColor: ink }}>{w("join us", 9, { bold: true, color: c.bg })}</View></>, 6);
    case "reviews": return col(<>{w("\u2605\u2605\u2605\u2605\u2605", 12, { color: "#C98A1B" })}{w("so easy to work with", 8)}{row(<>{face(1, 10)}{bar(24)}</>)}</>, 3);
    case "sponsors": return <View style={{ width: "100%", flexDirection: "row", flexWrap: "wrap", gap: 5, justifyContent: "center" }}>{["ACME", "nova", "Brew", "HAUS"].map((t, n) => <View key={t} style={{ width: "44%", height: 20, borderRadius: 4, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: c.div }}>{w(t, 8.5, { bold: true, color: n % 2 ? c.muted2 : ink })}</View>)}</View>;
    case "pages": return row([["hikes", 2], ["climbs", 0]].map(([t, n]) => <View key={t as string} style={{ width: "46%" }}>{photo("100%", 32, n as number)}<View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: 4 }}>{w(t as string, 8.5, { bold: true })}<Icon name="chevron" size={6} color={ink} /></View></View>), 7);
    case "timeline": return col(["sign up", "first practice", "race day"].map((t, n) => <View key={t} style={{ flexDirection: "row", alignItems: "center", gap: 7 }}><View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: n ? soft : hot }} />{w(t, 8.5, { bold: !n })}{n < 2 ? <View style={{ position: "absolute", left: 4, top: 9, width: 1, height: 9, backgroundColor: soft }} /> : null}</View>), 6);
    case "plans": return row([["semester", "$20"], ["year", "$35"]].map(([t, p], n) => <View key={t} style={{ width: "46%", height: 42, borderRadius: 5, alignItems: "center", justifyContent: "center", gap: 2, borderWidth: 1, borderColor: n ? ink : c.div }}>{w(p, 13, { font: fonts.display })}{w(t, 7.5, { color: c.muted2 })}</View>), 6);
    case "goal": return col(<>{row(<>{w("$640", 12, { font: fonts.display })}{w("of $1,000", 8, { color: c.muted2 })}</>, 4)}<View style={{ height: 8, borderRadius: 4, backgroundColor: soft }}><View style={{ width: "64%", height: 8, borderRadius: 4, backgroundColor: hot }} /></View></>, 6);
    case "official": return row(<><Icon name="shield" size={18} color={hot} /><View style={{ gap: 3 }}>{w("recognized since", 8)}{w("1998", 11, { bold: true })}</View></>, 7);
    case "played": return <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4 }}>{["the armory", "moe's", "gm week"].map((t) => pill(t))}</View>;
    case "goodfor": return <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4 }}>{["formals", "parties", "festivals"].map((t, n) => pill(t, !n))}</View>;
    default: return col(<>{bar("70%", 5)}{bar("100%")}{bar("85%")}</>);
  }
}
