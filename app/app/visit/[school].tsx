import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Pressable, ScrollView, View } from "react-native";
import { Avatar, Button, Loading, Row, T } from "@/components/ui";
import { when } from "@/lib/format";
import { publicUrl, supabase } from "@/lib/supabase";
import { heroGradient, useColors } from "@/lib/theme";

/** What's on at a school, for people without an account: prospective students, families, visitors.
 *  Shows only campus events and listed orgs. No people, no chats. */
export default function Visit() {
  const c = useColors();
  const { school } = useLocalSearchParams<{ school: string }>();
  const q = useQuery({
    queryKey: ["visit", school],
    queryFn: async () => {
      const [s, ev, og] = await Promise.all([
        supabase.rpc("public_school", { short: school }),
        supabase.rpc("public_events", { short: school }),
        supabase.rpc("public_orgs", { short: school }),
      ]);
      return { school: ((s.data ?? []) as any[])[0] ?? null, events: (ev.data ?? []) as any[], orgs: (og.data ?? []) as any[] };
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
        <View style={{ marginTop: 10, padding: 16, borderRadius: 18, backgroundColor: c.soft, gap: 8 }}>
          <T size={16} weight="black">a student here?</T>
          <T size={14} color={c.muted2}>sign in with your school email to see who's going, join org chats and find your friends.</T>
          <Row><Button label="sign in" onPress={() => router.push("/sign-in")} /></Row>
        </View>
      </View>
    </ScrollView>
  );
}
