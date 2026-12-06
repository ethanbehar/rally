import { PageHead } from "@/components/site/PageHead";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, ScrollView, TextInput, View } from "react-native";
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
  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={{ alignItems: "center", padding: 20, paddingTop: 60, paddingBottom: 80 }} keyboardShouldPersistTaps="handled">
      <PageHead title="Look around Rally" desc="See what's happening at a school on Rally before you sign in." path="/visit" />
      <View style={{ width: "100%", maxWidth: 520, gap: 14 }}>
        <T size={16} weight="black" onPress={() => router.push("/welcome")}>rally</T>
        <T size={34} weight="display">{add ? "add a school" : "pick a school"}</T>
        <T size={15} color={c.muted2}>visiting, admitted, or still deciding? see what students are doing this week and ask them anything. no account needed.</T>
        <View style={{ height: 48, borderRadius: rad.md, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, backgroundColor: c.soft }}>
          <Icon name="search" size={17} color={c.muted2} />
          <TextInput maxFontSizeMultiplier={1.3} accessibilityLabel="Search schools" value={q} onChangeText={setQ} placeholder="search schools" placeholderTextColor={c.ph} autoCapitalize="none" style={{ flex: 1, fontSize: 16, color: c.ink, fontFamily: fonts.body }} />
        </View>
        {schools.isLoading ? <Loading /> : list.map((s) => (
          <Pressable key={s.short_name} onPress={() => (add ? router.replace(`/visit/${s.short_name.toLowerCase()}`) : router.push(`/visit/${s.short_name.toLowerCase()}`))} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: rad.lg, backgroundColor: pressed ? c.warm : c.card, borderWidth: 1, borderColor: c.div })}>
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
