import { schoolKey } from "@/lib/schoolKey";
import { PageHead } from "@/components/site/PageHead";
import { Flyer, Rise } from "@/components/site/motion";
import { Go, SiteShell } from "@/components/site/SiteChrome";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Platform, Pressable, ScrollView, TextInput, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Loading, T } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { fonts, useColors, rad } from "@/lib/theme";

/** Not a student yet: pick a school and look around without an account. */
export default function PickSchool() {
  const c = useColors();
  const [q, setQ] = useState("");
  const { add } = useLocalSearchParams<{ add?: string }>();
  const schools = useQuery({ queryKey: ["publicSchools"], queryFn: async () => ((await supabase.rpc("public_schools")).data ?? []) as { short_name: string; name: string; city: string | null }[] });
  const list = (schools.data ?? []).filter((s) => !q.trim() || (s.name + " " + s.short_name).toLowerCase().includes(q.trim().toLowerCase()));
  if (Platform.OS === "web") return (
    <>
      <PageHead title="Look around rally" desc="See what's happening at a school on rally before you sign in." path="/visit" />
      <SiteShell tone="kraft" head={<header className="pagehead tall"><h1><Rise>{add ? "add another." : "have a look around."}</Rise></h1><p>pick a school. no account needed.</p></header>}
        pins={[{ at: { left: "5%", bottom: "7%", width: "min(40%, 230px)" }, r: -5, dx: -60, dy: 30, dr: -15, body: <Flyer name="glow" /> }, { at: { right: "3%", bottom: "9%", width: "min(42%, 240px)" }, r: 6, dx: 60, dy: -40, dr: 15, body: <Flyer name="pitch" tape="b" /> }]}>
        <div className="wrap page">
          {(schools.data ?? []).length > 6 ? <p style={{ marginBottom: 26, maxWidth: 460 }}><input className="field" type="search" aria-label="Search schools" placeholder="search schools" value={q} onChange={(e) => setQ(e.target.value)} /></p> : null}
          <ul className="rows0">
            {list.map((s) => { const to = `/visit/${schoolKey(s.short_name)}`; return (
              <li key={s.short_name}><Go to={to}><b>{s.short_name}</b><span>{s.name}{s.city ? ` · ${s.city}` : ""}</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9 5l7 7-7 7" /></svg></Go></li>
            ); })}
          </ul>
          {schools.isLoading ? <p style={{ fontSize: 18, marginTop: 20 }}>one second.</p> : !list.length ? <p style={{ fontSize: 18, marginTop: 20 }}>rally isn't at that school yet. it opens one campus at a time.</p> : null}
          <div className="go2"><Go to="/join" className="btn">let me in</Go></div>
        </div>
      </SiteShell>
    </>
  );
  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={{ alignItems: "center", padding: 20, paddingTop: 60, paddingBottom: 80 }} keyboardShouldPersistTaps="handled">
      <PageHead title="Look around rally" desc="See what's happening at a school on rally before you sign in." path="/visit" />
      <View style={{ width: "100%", maxWidth: 520, gap: 14 }}>
        <T size={16} weight="black" onPress={() => router.push("/welcome")}>rally</T>
        <T size={34} weight="display">{add ? "add a school" : "pick a school"}</T>
        <T size={15} color={c.muted2}>see what students do here. ask anything.</T>
        <View style={{ height: 48, borderRadius: rad.md, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, backgroundColor: c.soft }}>
          <Icon name="search" size={17} color={c.muted2} />
          <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="Search schools" value={q} onChangeText={setQ} placeholder="search schools" placeholderTextColor={c.ph} autoCapitalize="none" style={{ flex: 1, fontSize: 16, color: c.ink, fontFamily: fonts.body }} />
        </View>
        {schools.isLoading ? <Loading /> : list.map((s) => (
          <Pressable key={s.short_name} onPress={() => (add ? router.replace(`/visit/${schoolKey(s.short_name)}`) : router.push(`/visit/${schoolKey(s.short_name)}`))} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: rad.lg, backgroundColor: pressed ? c.press : c.card, borderWidth: 1, borderColor: c.div })}>
            <View style={{ width: 44, height: 44, borderRadius: rad.md, backgroundColor: c.pink, alignItems: "center", justifyContent: "center" }}><Icon name="cap" size={21} color={c.ink} /></View>
            <View style={{ flex: 1 }}><T size={16} weight="black" asis>{s.short_name}</T><T size={13} color={c.muted2} asis lines={1}>{s.name}{s.city ? " · " + s.city : ""}</T></View>
            <Icon name="chevron" size={15} color={c.muted} />
          </Pressable>
        ))}
        {!schools.isLoading && !list.length ? <T size={14.5} color={c.muted2}>rally isn't at that school yet. it opens one campus at a time.</T> : null}
        <T size={14} weight="bold" color={c.muted2} onPress={() => router.push("/sign-in")}>already a student? sign in</T>
      </View>
    </ScrollView>
  );
}
