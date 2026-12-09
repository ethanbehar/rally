import { schoolKey } from "@/lib/schoolKey";
import { useQuery } from "@tanstack/react-query";
import Head from "expo-router/head";
import { router } from "expo-router";
import { Pressable, ScrollView, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Button, Loading, Logo, Row, T } from "@/components/ui";
import * as api from "@/lib/api";
import { useColors, rad } from "@/lib/theme";

/** Where Rally is: every campus that's open and how many students, and the schools whose lists are filling up. */
export default function Schools() {
  const c = useColors();
  const q = useQuery({ queryKey: ["communities"], queryFn: api.publicCommunities });
  const d = q.data;
  const row = { flexDirection: "row" as const, alignItems: "center" as const, gap: 12, padding: 14, borderRadius: rad.lg, backgroundColor: c.card, borderWidth: 1, borderColor: c.div };
  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={{ alignItems: "center", padding: 20, paddingTop: 54, paddingBottom: 80 }}>
      <Head><title>where rally is · rally</title><meta property="og:title" content="where rally is" /><meta property="og:description" content="every campus on rally, and the schools that are next" /></Head>
      <View style={{ width: "100%", maxWidth: 560, gap: 16 }}>
        <Row gap={8}><Logo height={34} /><T size={22} weight="display" onPress={() => router.push("/welcome")}>rally</T></Row>
        <T size={34} weight="display">where rally is</T>
        {q.isLoading || !d ? <Loading /> : (
          <>
            <T size={15.5} color={c.muted2} asis>
              {d.open.length} {d.open.length === 1 ? "campus" : "campuses"} open{d.students >= 100 ? ` · ${d.students.toLocaleString()} students` : ""}{d.waiting_total >= 25 ? ` · ${d.waiting_total.toLocaleString()} more waiting at ${d.waiting.length} schools` : ""}
            </T>
            <T size={13} weight="black" color={c.muted2}>open now</T>
            {d.open.map((s) => (
              <Pressable key={s.short} onPress={() => router.push(`/visit/${schoolKey(s.short)}`)} style={({ pressed }) => [row, { opacity: pressed ? 0.75 : 1 }]}>
                <View style={{ width: 46, height: 46, borderRadius: rad.md, backgroundColor: c.pink, alignItems: "center", justifyContent: "center" }}><T size={12} weight="black" asis>{s.short.slice(0, 4)}</T></View>
                <View style={{ flex: 1 }}><T size={16} weight="bold" asis>{s.name}</T><T size={13} color={c.muted2} asis>{s.city ?? ""}{s.city ? " · " : ""}{s.people >= 25 ? `${s.people.toLocaleString()} students` : "just opened"}{s.orgs >= 5 ? ` · ${s.orgs} clubs` : ""}</T></View>
                <Icon name="chevron" size={15} color={c.muted} />
              </Pressable>
            ))}
            {d.waiting.length ? (
              <>
                <T size={13} weight="black" color={c.muted2} style={{ marginTop: 6 }}>coming next</T>
                {d.waiting.map((w) => (
                  <Pressable key={w.key} onPress={() => router.push(`/join?school=${encodeURIComponent(w.key)}`)} style={({ pressed }) => [row, { opacity: pressed ? 0.75 : 1 }]}>
                    <View style={{ flex: 1 }}><T size={15.5} weight="bold" asis>{w.name}</T><T size={13} color={c.muted2}>{w.count} waiting</T></View>
                    <T size={13} weight="bold" color={c.roseInk}>join</T>
                  </Pressable>
                ))}
              </>
            ) : null}
            <Button label="bring rally to your school" onPress={() => router.push("/join")} />
          </>
        )}
      </View>
    </ScrollView>
  );
}
