import { pol, polished, picked as pk } from "@/lib/frost";
import { schoolKey } from "@/lib/schoolKey";
import { PageHead } from "@/components/site/PageHead";
import { Rise } from "@/components/site/motion";
import { SiteShell } from "@/components/site/SiteChrome";
import { Image } from "expo-image";
import { useSiteScroll } from "@/lib/siteScroll";
import { router, useLocalSearchParams } from "expo-router";
import { useQueries, useQuery } from "@tanstack/react-query";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";
import { Linking, Platform, Pressable, ScrollView, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Avatar, Button, Loading, Logo, Row, T } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { useColors, rad, fx } from "@/lib/theme";

type Mix = { total: number; /** run by their own officers; the rest are only listed */ joined?: number; kinds: { name: string; n: number }[] };
/** how many clubs and what kinds; counted from the list itself if the count isn't there */
const mixOf = (m: unknown, list: unknown): Mix => {
  if (m) return m as Mix;
  const l = (list ?? []) as { category?: string | null }[], by: Record<string, number> = {};
  for (const o of l) if (o.category) by[o.category] = (by[o.category] ?? 0) + 1;
  return { total: l.length, kinds: Object.entries(by).map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n) };
};

/** What's on at a school, for people without an account: prospective students, families, visitors.
 *  Shows only campus events and listed orgs. No people, no chats. */
export default function Visit() {
  const c = useColors();
  const { school } = useLocalSearchParams<{ school: string }>();
  const q = useQuery({
    queryKey: ["visitPage", school]   /* renamed when the shape changed: phones keep a saved copy under the old name */,
    queryFn: async () => {
      const [s, ev, og, mx] = await Promise.all([
        supabase.rpc("public_school", { short: school }),
        supabase.rpc("public_event_count", { short: school }),
        supabase.rpc("public_orgs", { short: school }),
        supabase.rpc("public_club_mix", { short: school }),
      ]);
      const [qa, inc] = await Promise.all([supabase.rpc("public_answers", { short: school }), supabase.rpc("incoming_public", { short: school })]);
      return { school: ((s.data ?? []) as any[])[0] ?? null, week: (ev.data ?? 0) as number, orgs: (og.data ?? []) as any[], mix: mixOf(mx.data, og.data), answers: (qa.data ?? []) as any[], inc: (inc.data ?? null) };
    },
  });
  // schools you've looked at, kept on this device, so you can flip between them and see them side by side
  const [seen, setSeen] = useState<string[]>([]);
  useEffect(() => {
    AsyncStorage.getItem("rally.visit.schools").then((v) => {
      const list = [schoolKey(String(school)), ...((v ? JSON.parse(v) : []) as string[]).filter((x) => x !== schoolKey(String(school)))].slice(0, 4);
      setSeen(list); AsyncStorage.setItem("rally.visit.schools", JSON.stringify(list)).catch(() => {});
    }).catch(() => setSeen([schoolKey(String(school))]));
  }, [school]);
  const others = seen.slice(1, 3);
  const cmp = useQueries({ queries: [schoolKey(String(school)), ...others].map((k) => ({ queryKey: ["visitSide", k], queryFn: async () => {
    const [sc, ev, og, qa, inc] = await Promise.all([supabase.rpc("public_school", { short: k }), supabase.rpc("public_event_count", { short: k }), supabase.rpc("public_club_mix", { short: k }), supabase.rpc("public_answers", { short: k }), supabase.rpc("incoming_public", { short: k })]);
    const mix = mixOf(og.data, null), kinds = mix.kinds.slice(0, 3).map((x) => x.name);
    const week = (ev.data ?? 0) as number;
    return { key: k, name: (((sc.data ?? []) as any[])[0]?.short_name ?? k.toUpperCase()) as string, city: (((sc.data ?? []) as any[])[0]?.city ?? null) as string | null, week, clubs: mix.total, joined: mix.joined ?? 0, kinds, answers: ((qa.data ?? []) as any[]).length, guides: (inc.data)?.guides ?? 0 };
  }, staleTime: 300_000 })) });
  useSiteScroll();
  if (q.isLoading) return <View style={{ flex: 1, backgroundColor: c.bg }}><Loading /></View>;
  const d = q.data;
  if (!d?.school) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, alignItems: "center", justifyContent: "center", gap: 12, padding: 24 }}>
        <T size={24} weight="display" center>rally isn't at that school yet</T>
        <Button label="back to rally" onPress={() => router.replace("/welcome")} />
      </View>
    );
  }
  const me = schoolKey(String(school));
  // listed isn't the same as on rally: every club is listed, and the ones whose officers joined are counted apart, once
  // there are enough for the number to say something
  const clubs = d.mix.total, joined = d.mix.joined ?? 0, tell = joined >= 5;
  // one colour per kind of club, the same on its chip and on the tiles below; kinds without a chip stay plain
  const kinds = d.mix.kinds.slice(0, 5).map((x, i) => ({ ...x, tint: [c.pink, c.blue, c.butter, c.tan, c.sage][i] }));
  const tintOf = (k?: string | null) => kinds.find((x) => x.name === k)?.tint ?? c.soft;
  const KRAFT = "#E6D2BB", INK = fx.ink;
  const wide = { width: "100%", maxWidth: 760, alignSelf: "center" } as const;
  const stat = (n: string, label: string) => (
    <View key={label} style={{ flex: 1, minWidth: 0, paddingVertical: 14, paddingHorizontal: 12, borderRadius: rad.lg, backgroundColor: fx.cream, borderWidth: 1, borderColor: "rgba(78,68,64,0.12)" }}>
      <T size={30} weight="display" style={{ lineHeight: 32 }}>{n}</T>
      <T size={12.5} weight="bold" color={c.muted2}>{label}</T>
    </View>
  );
  // a live look-around page: its content loads in the browser, so it stays out of search (the clubs pages are the indexed ones)
  const meta = <PageHead title={`What's happening at ${String(school ?? "").toUpperCase()}`} desc="A look at events and clubs on campus." path={`/visit/${school}`} noindex />;
  const web = Platform.OS === "web";
  const body = (
    <>
      <View style={[wide, { marginTop: web ? 0 : -22, borderTopLeftRadius: web ? 0 : 26, borderTopRightRadius: web ? 0 : 26, backgroundColor: c.bg, paddingHorizontal: web ? 20 : 16, paddingTop: web ? 56 : 22, paddingBottom: 150, gap: 28 }]}>
        {/* what a week looks like: flyers pinned up, the way the app shows them */}
        <View style={{ gap: 14 }}>
          <View style={{ gap: 4 }}>
            <T size={web ? 36 : 26} weight="display">what's on</T>
            <T size={15} color={c.muted2} asis>trips, free food, shows and game nights. the real list is in the app, for students at {d.school.short_name}. it looks like this:</T>
          </View>
          <View style={{ flexDirection: "row", justifyContent: "center", paddingVertical: 10, paddingHorizontal: 8 }}>
            {/* the first three name places at RPI, so other schools get ones that could be anywhere */}
            {(me === "rpi" ? ["ski", "trivia", "bagels"] : ["photo", "jam", "pottery"]).map((f, i) => (
              <View key={f} style={{ width: "36%", maxWidth: 230, aspectRatio: 0.78, marginLeft: i ? -18 : 0, marginTop: [10, 0, 16][i], borderRadius: rad.sm, overflow: "hidden", backgroundColor: fx.cream, transform: [{ rotate: `${[-5, 2, 6][i]}deg` }], zIndex: i === 1 ? 2 : 1, shadowColor: fx.shadow, shadowOpacity: 0.22, shadowRadius: 14, shadowOffset: { width: 0, height: 8 } }}>
                <Image source={{ uri: `/site/flyer-${f}.jpg` }} style={{ flex: 1 }} contentFit="cover" />
              </View>
            ))}
          </View>
          <T size={12} color={c.muted2} center>sample flyers</T>
        </View>

        {/* clubs: what there is to join */}
        <View style={{ gap: 12 }}>
          <View style={{ gap: 4 }}>
            <T size={web ? 36 : 26} weight="display">{clubs ? `${clubs} clubs to join` : "clubs"}</T>
            {kinds.length ? <T size={15} color={c.muted2}>students here are big on:</T> : null}
          </View>
          {kinds.length ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {kinds.map(({ name: k, n, tint }) => <View key={k} style={{ height: 32, paddingHorizontal: 12, borderRadius: rad.sm, flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: tint }}><T size={13.5} weight="bold" asis>{k}</T><T size={12.5} weight="bold" color={c.muted2}>{n}</T></View>)}
            </View>
          ) : null}
          {!d.orgs.length ? <T size={15} color={c.muted2}>clubs show up here as they join</T> : (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
              {[...d.orgs].sort((x: any, y: any) => Number(!!y.joined) - Number(!!x.joined) || (y.members ?? 0) - (x.members ?? 0)).slice(0, 12).map((o: any) => (
                <View key={o.id} style={{ width: "47%", flexGrow: 1, gap: 8, padding: 12, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
                  <Avatar name={o.name} path={o.logo_path} id={o.id} size={44} square tile={tintOf(o.category)} />
                  <View><T size={15} weight="black" asis lines={1}>{o.name}</T><T size={12.5} color={c.muted2} asis lines={2}>{o.tagline ?? o.category}</T></View>
                  {o.joined || o.members ? <T size={12} weight="bold" color={c.roseInk}>{[o.joined ? "on rally" : null, o.members > 1 ? `${o.members} members` : null].filter(Boolean).join(" · ")}</T> : null}
                </View>
              ))}
            </View>
          )}
          {clubs > 12 ? <T size={14} weight="bold" color={c.muted2} center>and {clubs - 12} more in the app</T> : null}
        </View>

        {/* got in: the class chat, with current students in it */}
        {d.inc ? (
          <View style={{ padding: 18, borderRadius: rad.xl, backgroundColor: c.pink, gap: 12 }}>
            <View style={{ gap: 4 }}>
              <T size={24} weight="display" color={c.pinkInk}>got in? meet the class of '{String(d.inc.year).slice(2)}</T>
              <T size={15} color={c.pinkInk}>other admitted students, plus current students who hang around to answer questions. ask once, hear from a few people.</T>
            </View>
            <Row gap={10}>
              <View style={{ flexDirection: "row" }}>{(d.inc.faces ?? []).slice(0, 4).map((f: any, i: number) => <View key={i} style={{ marginLeft: i ? -10 : 0, borderRadius: rad.xl, borderWidth: 2, borderColor: c.pink }}><Avatar name={f.name} path={f.avatar_path} size={34} /></View>)}</View>
              <T size={13.5} weight="bold" color={c.pinkInk} style={{ flex: 1 }}>{d.inc.guides} current students · {d.inc.admitted} admitted</T>
            </Row>
            <Pressable accessibilityRole="button" onPress={() => router.push(`/incoming/${school}` as never)} style={({ pressed }) => ({ height: 44, borderRadius: rad.md, backgroundColor: pressed ? fx.inkDeep : INK, alignItems: "center", justifyContent: "center" })}><T size={15} weight="bold" color={fx.cream}>i got in · join my class</T></Pressable>
            <T size={12.5} color={c.pinkInk}>questions happen inside rally, with an account. current students are verified by their school email.</T>
          </View>
        ) : (
          <View style={{ padding: 18, borderRadius: rad.xl, backgroundColor: c.pink, gap: 6 }}>
            <T size={22} weight="display" color={c.pinkInk}>just got in?</T>
            <T size={15} color={c.pinkInk}>your account opens the day your school email does. sign in with it then and your class is already there.</T>
          </View>
        )}

        {/* looking at a few schools */}
        <View style={{ gap: 12 }}>
          <View style={{ gap: 4 }}><T size={web ? 36 : 26} weight="display">comparing schools?</T><T size={15} color={c.muted2}>add another and see them side by side. no rankings, just what students show.</T></View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {seen.map((k) => { const on = k === me; return (
              <Pressable key={k} onPress={() => !on && router.replace(`/visit/${k}`)} style={{ flexDirection: "row", alignItems: "center", gap: 7, height: 38, paddingHorizontal: 14, borderRadius: rad.md, ...pk(c, !!(on))}}>
                <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: on ? fx.sky : c.muted }} /><T size={14} weight="bold" asis color={on ? c.bg : c.ink}>{k.toUpperCase()}</T>
              </Pressable>
            ); })}
            <Pressable onPress={() => router.push("/visit?add=1" as never)} style={{ height: 38, paddingHorizontal: 14, borderRadius: rad.md, ...polished(c), flexDirection: "row", alignItems: "center", gap: 6 }}><Icon name="plus" size={12} color={c.muted2} stroke={2.8} /><T size={14} weight="bold" color={c.muted2}>add a school</T></Pressable>
          </ScrollView>
          {others.length && cmp.every((x) => x.data) ? (
            <View style={{ flexDirection: "row", gap: 8 }}>
              {cmp.map((x) => x.data!).map((d2) => (
                <Pressable key={d2.key} onPress={() => d2.key !== me && router.replace(`/visit/${d2.key}`)} style={{ flex: 1, minWidth: 0, gap: 9, padding: 12, borderRadius: rad.lg, ...pol(c, d2.key === me ? c.soft : c.card), borderWidth: 1, borderColor: c.div }}>
                  <View><T size={16} weight="black" asis lines={1}>{d2.name}</T>{d2.city ? <T size={11.5} color={c.muted2} asis lines={1}>{d2.city}</T> : null}</View>
                  {([["this week", `${d2.week} event${d2.week === 1 ? "" : "s"}`], ["clubs", d2.joined >= 5 ? `${d2.clubs} · ${d2.joined} on rally` : String(d2.clubs)], ["big on", d2.kinds.join(", ") || "–"]] as [string, string][]).map(([l, v]) => (
                    <View key={l}><T size={11} weight="bold" color={c.muted2}>{l}</T><T size={13.5} weight="bold" asis lines={2}>{v}</T></View>
                  ))}
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>

        <Row gap={14} style={{ flexWrap: "wrap", justifyContent: "center" }}>
          <T size={14} weight="bold" color={c.muted2} onPress={() => Linking.openURL(`https://www.google.com/search?q=${encodeURIComponent(d.school.name + " campus tour")}`).catch(() => {})} style={{ textDecorationLine: "underline" }}>find a campus tour</T>
          <T size={14} weight="bold" color={c.muted2} onPress={() => router.push("/visit")} style={{ textDecorationLine: "underline" }}>look at another school</T>
        </Row>
      </View>

      {/* the one thing to do, pinned to the bottom of the screen */}
      <View pointerEvents="box-none" style={[{ left: 0, right: 0, bottom: 0, alignItems: "center", zIndex: 20 }, { position: (Platform.OS === "web" ? "fixed" : "absolute") as "absolute" }]}>
        <View style={{ width: "100%", maxWidth: 560, padding: 10 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 10, paddingLeft: 16, borderRadius: 24, backgroundColor: "rgba(255,251,242,0.94)", borderWidth: 1, borderColor: c.div, shadowColor: fx.shadow, shadowOpacity: 0.2, shadowRadius: 22, shadowOffset: { width: 0, height: 8 }, ...(Platform.OS === "web" ? ({ backdropFilter: "blur(16px)", WebkitBackdropFilter: "blur(16px)" } as object) : {}) }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <T size={15} weight="black" asis lines={1}>a student at {d.school.short_name}?</T>
              <T size={12.5} color={c.muted2} lines={1}>see who's going and join your clubs</T>
            </View>
            <Pressable accessibilityRole="button" onPress={() => router.push("/sign-in")} style={({ pressed }) => ({ height: 46, paddingHorizontal: 20, borderRadius: rad.lg, ...pol(c, pressed ? fx.inkDeep : c.ink), justifyContent: "center" })}><T size={15} weight="bold" color={c.bg}>get rally</T></Pressable>
          </View>
        </View>
      </View>
    </>
  );
  if (web) return (
    <>
      {meta}
      <SiteShell tone="ox" head={<header className="pagehead small"><h1><Rise>{`a week at ${d.school.short_name}.`}</Rise></h1>
        <p>{d.school.name}{d.school.city ? `, ${d.school.city}` : ""}. {d.week ? `${d.week} ${d.week === 1 ? "thing" : "things"} on this week, ` : ""}{clubs} {clubs === 1 ? "club" : "clubs"}{tell ? `, ${joined} of them on rally` : ""}{d.inc?.guides ? `, and ${d.inc.guides} ${d.inc.guides === 1 ? "student" : "students"} answering questions` : ""}.</p></header>}>
        <View style={{ backgroundColor: c.bg }}>{body}</View>
      </SiteShell>
    </>
  );
  return (
    <View style={{ backgroundColor: c.bg }}>
      {meta}
      {/* the top: kraft paper, like the rest of the website */}
      <View style={{ backgroundColor: KRAFT, paddingHorizontal: 20, paddingTop: 18, paddingBottom: 46 }}>
        <View style={[wide, { gap: 26 }]}>
          <Row>
            <Pressable accessibilityLabel="rally" onPress={() => router.push("/welcome")} style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1 }}><Logo height={36} /><T size={26} weight="display" color={INK}>rally</T></Pressable>
            <Pressable accessibilityRole="button" onPress={() => router.push("/sign-in")} style={({ pressed }) => ({ height: 40, paddingHorizontal: 16, borderRadius: rad.md, backgroundColor: pressed ? fx.inkDeep : INK, justifyContent: "center" })}><T size={14.5} weight="bold" color={fx.cream}>sign in</T></Pressable>
          </Row>
          <View style={{ gap: 8 }}>
            <T size={22} weight="display" color={fx.pinkInk}>visiting, or thinking about coming?</T>
            <T size={46} weight="display" color={INK} asis style={{ lineHeight: 46, letterSpacing: -0.6 }}>a week at {d.school.short_name}</T>
            <T size={16} color={fx.inkSoft} asis>{d.school.name}{d.school.city ? " · " + d.school.city : ""}. this is what students here are up to, straight from the app they use.</T>
          </View>
          <View style={{ flexDirection: "row", gap: 8 }}>
            {stat(String(d.week || 0), d.week === 1 ? "thing on this week" : "things on this week")}
            {stat(String(clubs), clubs === 1 ? "club" : "clubs")}
            {tell ? stat(String(joined), "on rally") : null}
            {d.inc?.guides ? stat(String(d.inc.guides), "students answering questions") : null}
          </View>
        </View>
      </View>

      {body}
    </View>
  );
}
