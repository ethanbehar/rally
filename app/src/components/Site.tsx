import { pol } from "@/lib/frost";
import { usePathname } from "expo-router";
import { PageHead } from "./site/PageHead";
// The public website's frame: top navigation and footer shared by every signed-out page.
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import type { ReactNode } from "react";
import { Linking, Platform, Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { SiteShell, type Pin, type Tone } from "./site/SiteChrome";
import { Rise } from "./site/motion";
import { heroGradient, useColors, rad, fx } from "@/lib/theme";
import { Logo, T } from "./ui";

export const CONTACT = "hello@rallyu.app";
/** The registered company that owns and operates Rally. Shown on every public page. */
export const COMPANY = "Sidetask LLC";
/** Mailing address as registered. Written "Box", never "PO Box". */
export const ADDRESS = ["595 New Loudon Rd", "Box 114", "Latham, NY 12110"];
const NAV: [string, string][] = [["features", "/features"], ["for orgs", "/for-orgs"], ["safety", "/safety"], ["about", "/about"]];

export function SiteNav({ onDark }: { onDark?: boolean }) {
  const c = useColors();
  const { width } = useWindowDimensions();
  const ink = onDark ? fx.creamWarm : c.ink;
  const small = width < 720;
  return (
    <View style={{ width: "100%", maxWidth: 1080, alignSelf: "center", flexDirection: "row", alignItems: "center", gap: small ? 12 : 22, paddingVertical: 18, flexWrap: "wrap" }}>
      <Pressable accessibilityRole="link" onPress={() => router.push("/welcome")} style={{ flexDirection: "row", alignItems: "center", gap: 10, marginRight: "auto" }}>
        <Logo height={34} />
        <T size={26} weight="display" color={ink}>rally</T>
      </Pressable>
      {NAV.map(([label, href]) => <T key={href} size={15} weight="bold" color={ink} onPress={() => router.push(href as never)}>{label}</T>)}
      <Pressable accessibilityRole="link" onPress={() => router.push("/sign-in")} style={{ height: 38, paddingHorizontal: 16, borderRadius: rad.md, justifyContent: "center", ...pol(c, onDark ? fx.creamWarm : c.ink)}}>
        <T size={14} weight="black" color={onDark ? fx.ink : c.bg}>sign in</T>
      </Pressable>
    </View>
  );
}

export function SiteFooter() {
  const c = useColors();
  const col = (title: string, links: [string, string][]) => (
    <View style={{ gap: 8, minWidth: 150 }}>
      <T size={13} weight="black" color={c.muted2}>{title}</T>
      {links.map(([label, href]) => <T key={label} size={14.5} weight="bold" onPress={() => (href.startsWith("mailto:") ? Linking.openURL(href) : router.push(href as never))}>{label}</T>)}
    </View>
  );
  return (
    <View style={{ width: "100%", backgroundColor: c.soft, paddingHorizontal: 24, paddingVertical: 40, alignItems: "center" }}>
      <View style={{ width: "100%", maxWidth: 1080, flexDirection: "row", flexWrap: "wrap", gap: 36 }}>
        <View style={{ flex: 1, minWidth: 240, gap: 8 }}>
          <T size={24} weight="display">rally</T>
          <T size={14} color={c.muted2}>the campus app for events, orgs, friends and getting things done. built by students in Troy, New York.</T>
          <T size={14} weight="bold" asis>rally is a product of {COMPANY}.</T>
          <T size={13.5} color={c.muted2} asis>{COMPANY}{"\n"}{ADDRESS.join("\n")}</T>
          <T size={14} weight="bold" onPress={() => Linking.openURL(`mailto:${CONTACT}`)}>{CONTACT}</T>
        </View>
        {col("product", [["features", "/features"], ["for orgs", "/for-orgs"], ["make a page", "/your-page"], ["look around", "/visit"], ["sign in", "/sign-in"]])}
        {col("company", [["about", "/about"], ["safety", "/safety"], ["contact", "/contact"], ["help & support", "/support"]])}
        {col("legal", [["privacy policy", "/privacy"], ["terms of use", "/terms"]])}
      </View>
      <View style={{ width: "100%", maxWidth: 1080, marginTop: 30, paddingTop: 18, borderTopWidth: 1, borderTopColor: c.line }}>
        <T size={12.5} color={c.muted2} asis>© {new Date().getFullYear()} {COMPANY}. All rights reserved. rally and rallyu.app are owned and operated by {COMPANY}.</T>
      </View>
    </View>
  );
}

/** A full public page: gradient header with the nav and a title, content, footer. */
export function SitePage({ title, lead, children, says, tone, pins, desc, small }: { title: string; lead?: string; children: ReactNode; wide?: boolean;
  /** the headline, when it isn't the plain title search engines get */ says?: string; tone?: Tone; pins?: Pin[]; desc?: string; small?: boolean }) {
  const c = useColors();
  const path = usePathname();
  // on the website: a wall of coloured paper with the headline on it, then the page (see components/site)
  if (Platform.OS === "web") return (
    <>
    <PageHead title={/^rally\b/.test(title) ? title : title.charAt(0).toUpperCase() + title.slice(1)} desc={desc ?? lead ?? undefined} path={path} />
    <SiteShell tone={tone} pins={pins} head={<header className={`pagehead${pins ? " tall" : ""}${small ? " small" : ""}`}><h1><Rise>{says ?? title}</Rise></h1>{lead ? <p>{lead}</p> : null}</header>}>
      <div className="wrap page" data-selectable="1">{children}</div>
    </SiteShell>
    </>
  );
  return (
    <ScrollView {...({ dataSet: { selectable: "1" } } as object)} style={{ backgroundColor: c.bg }} contentContainerStyle={{ flexGrow: 1 }}>
      <LinearGradient {...({ dataSet: { strip: heroGradient[1] } } as object)} colors={heroGradient as unknown as [string, string, string]} start={{ x: 0, y: 0.2 }} end={{ x: 1, y: 0.8 }} style={{ paddingHorizontal: 24, paddingBottom: 54 }}>
        <SiteNav onDark />
        <View style={{ width: "100%", maxWidth: 820, alignSelf: "center", gap: 10, paddingTop: 34 }}>
          <T size={46} weight="display" color={fx.creamWarm} style={{ lineHeight: 52 }}>{title}</T>
          {lead ? <T size={18} weight="bold" color={fx.creamWarm} style={{ opacity: 0.95 }}>{lead}</T> : null}
        </View>
      </LinearGradient>
      <View style={{ flex: 1, marginTop: -26, borderTopLeftRadius: 26, borderTopRightRadius: 26, backgroundColor: c.bg, paddingHorizontal: 24, paddingTop: 34, paddingBottom: 60 }}>
        <View style={{ width: "100%", maxWidth: 820, alignSelf: "center", gap: 26 }}>{children}</View>
      </View>
      <SiteFooter />
    </ScrollView>
  );
}

export function Block({ title, children }: { title: string; children: ReactNode }) {
  const c = useColors();
  if (Platform.OS === "web") return <section className="bl"><h2>{title}</h2><div>{typeof children === "string" ? <p>{children}</p> : children}</div></section>;
  return (
    <View style={{ gap: 8 }}>
      <T size={24} weight="display">{title}</T>
      {typeof children === "string" ? <T size={16.5} color={c.muted2} style={{ lineHeight: 25 }}>{children}</T> : children}
    </View>
  );
}
export function P({ children }: { children: ReactNode }) {
  const c = useColors();
  if (Platform.OS === "web") return <p>{children}</p>;
  return <T size={16.5} color={c.muted2} style={{ lineHeight: 25 }}>{children}</T>;
}

/** A plain list inside a Block. */
export function List({ items }: { items: string[] }) {
  if (Platform.OS === "web") return <ul>{items.map((x) => <li key={x}>{x}</li>)}</ul>;
  return <View style={{ gap: 6 }}>{items.map((x) => <P key={x}>{`•  ${x}`}</P>)}</View>;
}
/** The company and its address, on its own lines. */
export function Address() {
  if (Platform.OS === "web") return <p>{[COMPANY, ...ADDRESS].map((x) => <span key={x} style={{ display: "block" }}>{x}</span>)}</p>;
  return <T size={15} asis style={{ lineHeight: 23 }}>{COMPANY}{"\n"}{ADDRESS.join("\n")}</T>;
}
