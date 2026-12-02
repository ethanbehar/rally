import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Linking, Pressable, ScrollView, TextInput, View } from "react-native";
import { Avatar, Button, Loading, Row, T } from "@/components/ui";
import { when } from "@/lib/format";
import { publicUrl, supabase } from "@/lib/supabase";
import { fonts, heroGradient, useColors } from "@/lib/theme";

/** What's on at a school, for people without an account: prospective students, families, visitors.
 *  Shows only campus events and listed orgs. No people, no chats. */
export default function Visit() {
  const c = useColors();
  const { school } = useLocalSearchParams<{ school: string }>();
  const [ask, setAsk] = useState("");
  const [askName, setAskName] = useState("");
  const [asked, setAsked] = useState(false);
  const [askErr, setAskErr] = useState("");
  const q = useQuery({
    queryKey: ["visit", school],
    queryFn: async () => {
      const [s, ev, og] = await Promise.all([
        supabase.rpc("public_school", { short: school }),
        supabase.rpc("public_events", { short: school }),
        supabase.rpc("public_orgs", { short: school }),
      ]);
      const [qa, inc] = await Promise.all([supabase.rpc("public_answers", { short: school }), supabase.rpc("incoming_public", { short: school })]);
      return { school: ((s.data ?? []) as any[])[0] ?? null, events: (ev.data ?? []) as any[], orgs: (og.data ?? []) as any[], answers: (qa.data ?? []) as any[], inc: (inc.data ?? null) as any };
    },
  });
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
  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={{ alignItems: "center", paddingBottom: 80 }}>
      <LinearGradient colors={heroGradient as unknown as [string, string, string]} start={{ x: 0, y: 0.2 }} end={{ x: 1, y: 0.8 }} style={{ width: "100%", alignItems: "center", paddingHorizontal: 20, paddingTop: 44, paddingBottom: 56 }}>
        <View style={{ width: "100%", maxWidth: 760, gap: 6 }}>
          <T size={16} weight="black" color="#FFFBF2" onPress={() => router.push("/welcome")}>rally</T>
          <T size={40} weight="display" color="#FFFBF2" asis>what's on at {d.school.short_name}</T>
          <T size={16} weight="bold" color="#FFFBF2" asis>{d.school.name}{d.school.city ? " · " + d.school.city : ""}</T>
          <T size={14} color="#FFFBF2" style={{ opacity: 0.92 }}>visiting or thinking about coming here? this is what students are up to this week.</T>
        </View>
      </LinearGradient>
      <View style={{ width: "100%", maxWidth: 760, marginTop: -26, borderTopLeftRadius: 26, borderTopRightRadius: 26, backgroundColor: c.bg, padding: 16, gap: 14 }}>
        {d.inc ? (
          <View style={{ padding: 16, borderRadius: 20, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, gap: 10 }}>
            <T size={18} weight="black">talk to students</T>
            <T size={14} color={c.muted2}>the class of '{String(d.inc.year).slice(2)} chat: other incoming students, plus current students who hang out to answer questions. ask once, hear from a few people.</T>
            <Row gap={10}>
              <View style={{ flexDirection: "row" }}>{(d.inc.faces ?? []).slice(0, 4).map((f: any, i: number) => <View key={i} style={{ marginLeft: i ? -10 : 0, borderRadius: 18, borderWidth: 2, borderColor: c.card }}><Avatar name={f.name} path={f.avatar_path} size={32} /></View>)}</View>
              <T size={13.5} weight="bold" color={c.blueInk} style={{ flex: 1 }}>{d.inc.guides} current students here · {d.inc.admitted} admitted</T>
            </Row>
            <Button kind="blue" label={`i got in · join the class of '${String(d.inc.year).slice(2)}`} onPress={() => router.push(`/incoming/${school}` as never)} />
            <T size={12} color={c.muted2}>current students are verified with their school email. no dms with strangers, chats stay in rally.</T>
          </View>
        ) : null}
        <T size={20} weight="display">coming up</T>
        {!d.events.length ? <T size={15} color={c.muted2}>nothing public on the calendar right now · check back soon</T> : d.events.map((e) => (
          <Pressable key={e.id} onPress={() => router.push(`/e/${e.id}`)} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 10, borderRadius: 16, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
            {e.cover_path ? <Image source={{ uri: publicUrl("media", e.cover_path)! }} style={{ width: 64, height: 64, borderRadius: 12 }} contentFit="cover" /> : (
              <View style={{ width: 64, height: 64, borderRadius: 12, borderWidth: 1, borderColor: c.line, alignItems: "center", justifyContent: "center" }}>
                <T size={12} weight="black" color={c.roseInk}>{new Date(e.starts_at).toLocaleString("en", { month: "short" })}</T>
                <T size={22} weight="display">{new Date(e.starts_at).getDate()}</T>
              </View>
            )}
            <View style={{ flex: 1, gap: 1 }}>
              <T size={16} weight="black" asis lines={2}>{e.title}</T>
              <T size={13} color={c.muted2} asis lines={1}>{when(e.starts_at)}{e.location_name ? " · " + e.location_name : ""}</T>
              <T size={12.5} weight="bold" color={c.muted2} asis lines={1}>{e.host_name}{e.free_note ? " · " + e.free_note : ""}</T>
            </View>
          </Pressable>
        ))}
        <T size={20} weight="display" style={{ marginTop: 8 }}>{d.orgs.length ? `${d.orgs.length} orgs` : "orgs"}</T>
        {!d.orgs.length ? <T size={15} color={c.muted2}>orgs will show up here as they join</T> : (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            {d.orgs.map((o) => (
              <View key={o.id} style={{ width: "48%", flexGrow: 1, flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderRadius: 14, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
                <Avatar name={o.name} path={o.logo_path} size={40} square bg={o.color} />
                <View style={{ flex: 1 }}><T size={14.5} weight="black" asis lines={1}>{o.name}</T><T size={12} color={c.muted2} asis lines={1}>{o.tagline ?? o.category} · {o.members} {o.members === 1 ? "member" : "members"}</T></View>
              </View>
            ))}
          </View>
        )}
        <T size={20} weight="display" style={{ marginTop: 8 }}>ask a student</T>
        <View style={{ padding: 14, borderRadius: 18, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, gap: 10 }}>
          {asked ? <T size={15} weight="bold">sent · a student will answer here, usually within a day. check back on this page.</T> : (
            <>
              <TextInput accessibilityLabel="Your first name" value={askName} onChangeText={setAskName} placeholder="your first name · optional" placeholderTextColor={c.ph} maxLength={40} style={{ height: 46, borderRadius: 12, paddingHorizontal: 12, backgroundColor: c.soft, fontSize: 16, color: c.ink, fontFamily: fonts.body }} />
              <TextInput accessibilityLabel="Your question" value={ask} onChangeText={setAsk} placeholder="what's the food like? is it easy to join clubs?" placeholderTextColor={c.ph} maxLength={300} multiline style={{ minHeight: 76, borderRadius: 12, padding: 12, backgroundColor: c.soft, fontSize: 16, color: c.ink, fontFamily: fonts.body }} />
              <Row><Button label="ask" disabled={ask.trim().length < 5} onPress={async () => { const r = await supabase.rpc("ask_school", { short: school, asker: askName, question: ask }); if (r.error) setAskErr(r.error.message.toLowerCase()); else { setAsked(true); setAsk(""); } }} /></Row>
              {askErr ? <T size={13} color={c.roseInk}>{askErr}</T> : null}
            </>
          )}
        </View>
        {d.answers.map((a: any) => (
          <View key={a.id} style={{ gap: 6 }}>
            <T size={15.5} weight="black" asis>{a.body}</T>
            <View style={{ padding: 12, borderRadius: 16, borderTopLeftRadius: 5, backgroundColor: c.soft }}><T size={11.5} weight="black" color={c.muted2} asis>{a.answered_by_name ?? "a student"} · student</T><T size={14.5} asis>{a.answer}</T></View>
          </View>
        ))}
        <View style={{ marginTop: 10, padding: 16, borderRadius: 18, backgroundColor: c.pink, gap: 8 }}>
          <T size={16} weight="black">just got in?</T>
          <T size={14} color={c.pinkInk}>your account opens the day your school email does. sign in with it then and your class is already there.</T>
        </View>
        <Row><Button kind="outline" label="find a campus tour" onPress={() => Linking.openURL(`https://www.google.com/search?q=${encodeURIComponent(d.school.name + " campus tour")}`).catch(() => {})} /></Row>
        <T size={14} weight="bold" color={c.muted2} onPress={() => router.push("/visit")}>looking at another school?</T>
        <View style={{ marginTop: 10, padding: 16, borderRadius: 18, backgroundColor: c.soft, gap: 8 }}>
          <T size={16} weight="black">a student here?</T>
          <T size={14} color={c.muted2}>sign in with your school email to see who's going, join org chats and find your friends.</T>
          <Row><Button label="sign in" onPress={() => router.push("/sign-in")} /></Row>
        </View>
      </View>
    </ScrollView>
  );
}
