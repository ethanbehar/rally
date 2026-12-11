import { polished } from "@/lib/frost";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { Icon } from "@/components/Icon";
import { Avatar, Button, Empty, Loading, Screen, T, useToast, SEARCH_BOX } from "@/components/ui";
import { useMe, useSchool } from "@/hooks/data";
import * as api from "@/lib/api";
import { friendlyError, supabase } from "@/lib/supabase";
import { fonts, useColors, rad } from "@/lib/theme";
import { PhotoHero } from "@/components/PhotoHero";

/** Alumni: opens once you graduate. Find people from your school by class year and stay in touch. */
export default function Alumni() {
  const c = useColors();
  const toast = useToast();
  const me = useMe();
  const school = useSchool();
  const isAlum = me.data?.role === "alum";
  const q = useQuery({ queryKey: ["alumni"], enabled: isAlum, queryFn: async () => ((await supabase.from("profile_cards").select("id, full_name, avatar_path, class_year, major").eq("role", "alum").order("class_year", { ascending: false }).limit(200)).data ?? []) as any[] });
  const [find, setFind] = useState("");
  if (!me.data) return <Screen title="alumni"><Loading /></Screen>;
  if (!isAlum) {
    return (
      <Screen hero={<PhotoHero photo="sunset.jpg" title={`${(school.data?.short_name ?? "").toLowerCase()} alumni`} sub="people from here who graduated" />}>
        <View style={{ padding: 18, borderRadius: rad.xl, backgroundColor: c.blue, gap: 8 }}>
          <Icon name="star" size={22} color={c.ink} />
          <T size={22} weight="display">opens when you graduate</T>
          <T size={14.5} color={c.blueInk}>alumni keep their friends, chats and orgs, and get a space to find each other by class year. your school email usually shuts off after graduation, so add a personal email before then to keep your account.</T>
        </View>
        <Button label="add a personal email" onPress={() => router.push("/settings")} />
      </Screen>
    );
  }
  const rows = (q.data ?? []).filter((u) => u.id !== me.data!.id && (!find.trim() || `${u.full_name} ${u.major ?? ""} ${u.class_year ?? ""}`.toLowerCase().includes(find.trim().toLowerCase())));
  const years = [...new Set(rows.map((u) => u.class_year))];
  return (
    <Screen hero={<PhotoHero photo="sunset.jpg" title={`${(school.data?.short_name ?? "").toLowerCase()} alumni`} sub="people from here who graduated" />}>
      <View style={[SEARCH_BOX, { backgroundColor: c.glassBar }]}>
        <Icon name="search" size={18} color={c.muted2} />
        <TextInput maxFontSizeMultiplier={1.3} value={find} onChangeText={setFind} placeholder="search by name, major or year" placeholderTextColor={c.ph} style={{ flex: 1, fontSize: 16, color: c.ink, fontFamily: fonts.body }} />
      </View>
      {q.isLoading ? <Loading /> : !rows.length ? <Empty title="no alumni here yet" sub="they show up as people graduate and keep their accounts" /> : years.map((y) => (
        <View key={String(y)} style={{ gap: 2 }}>
          <T size={13} weight="black" color={c.muted2}>{y ? `class of '${String(y).slice(2)}` : "other years"}</T>
          {rows.filter((u) => u.class_year === y).map((u) => (
            <Pressable key={u.id} onPress={() => router.push(`/u/${u.id}`)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 7, paddingHorizontal: 6, marginHorizontal: -6, borderRadius: rad.md, backgroundColor: pressed ? c.press : "transparent" })}>
              <Avatar name={u.full_name} path={u.avatar_path} id={u.id} size={42} />
              <View style={{ flex: 1 }}><T size={15} weight="bold" asis lines={1}>{u.full_name}</T>{u.major ? <T size={12.5} color={c.muted2} asis lines={1}>{u.major}</T> : null}</View>
              <Pressable accessibilityLabel={`Message ${u.full_name}`} onPress={async () => { try { router.push(`/chat/${await api.startDm(u.id)}`); } catch (e) { toast(friendlyError(e)); } }} style={{ height: 34, paddingHorizontal: 13, borderRadius: rad.sm, justifyContent: "center", ...polished(c) }}><T size={13} weight="bold">message</T></Pressable>
            </Pressable>
          ))}
        </View>
      ))}
    </Screen>
  );
}
