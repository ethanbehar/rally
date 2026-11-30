import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, Pressable, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { TaskCard } from "@/components/FeedCards";
import { Icon } from "@/components/Icon";
import { Avatar, Button, Empty, Field, Row, Segmented, T } from "@/components/ui";
import { useFeed, useOrgs, useSuggestions } from "@/hooks/data";
import { when } from "@/lib/format";
import { useColors } from "@/lib/theme";

type Seg = "events" | "orgs" | "tasks" | "people";

export default function Campus() {
  const c = useColors();
  const params = useLocalSearchParams<{ seg?: Seg }>();
  const [seg, setSeg] = useState<Seg>(params.seg ?? "events");
  const [q, setQ] = useState("");
  const feed = useFeed();
  const orgs = useOrgs();
  const people = useSuggestions();
  const match = (s?: string | null) => !q.trim() || (s ?? "").toLowerCase().includes(q.trim().toLowerCase());

  const data = useMemo(() => {
    const items = feed.data ?? [];
    if (seg === "events") return items.filter((i) => i.type === "event").map((i: any) => i.event).filter((e: any) => match(e.title) || match(e.location_name) || match(e.org?.name)).sort((a: any, b: any) => a.starts_at.localeCompare(b.starts_at));
    if (seg === "tasks") return items.filter((i) => i.type === "task").map((i: any) => i.task).filter((t: any) => match(t.title));
    if (seg === "orgs") return (orgs.data ?? []).filter((o) => match(o.name) || match(o.category) || match(o.tagline));
    return (people.data ?? []).filter((p: any) => match(p.full_name) || match(p.major));
  }, [seg, q, feed.data, orgs.data, people.data]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={["top"]}>
      <View style={{ paddingHorizontal: 16, paddingTop: 4, gap: 10 }}>
        <T size={30} weight="display">campus</T>
        <Field value={q} onChangeText={setQ} placeholder="search events, orgs, people" autoCapitalize="none" />
        <Segmented options={[["events", "events"], ["orgs", "orgs"], ["tasks", "tasks"], ["people", "people"]]} value={seg} onChange={setSeg} />
      </View>
      <FlatList
        data={data as any[]}
        keyExtractor={(x) => x.id}
        contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 200 }}
        ListHeaderComponent={seg === "orgs" ? <Button kind="soft" icon="plus" label="start an org" onPress={() => router.push("/org/new")} /> : seg === "tasks" ? <Button kind="soft" icon="cal" label="services you can book" onPress={() => router.push("/services")} /> : null}
        ListEmptyComponent={<Empty title="nothing here yet" />}
        renderItem={({ item }) =>
          seg === "tasks" ? <TaskCard task={item} /> :
          seg === "events" ? (
            <Pressable onPress={() => router.push(`/event/${item.id}`)} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 10, borderRadius: 14, backgroundColor: c.card }}>
              <View style={{ width: 46, height: 50, borderRadius: 10, borderWidth: 1, borderColor: c.line, alignItems: "center", justifyContent: "center" }}>
                <T size={11} weight="black" color={c.roseInk}>{new Date(item.starts_at).toLocaleString("en", { month: "short" })}</T>
                <T size={18} weight="display">{new Date(item.starts_at).getDate()}</T>
              </View>
              <View style={{ flex: 1 }}>
                <T size={15} weight="black" asis lines={1}>{item.title}</T>
                <T size={12.5} color={c.muted2} asis lines={1}>{when(item.starts_at)}{item.location_name ? " · " + item.location_name : ""}</T>
              </View>
              <Icon name="chevron" size={14} color={c.muted} />
            </Pressable>
          ) : seg === "orgs" ? (
            <Pressable onPress={() => router.push(`/org/${item.id}`)} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 10, borderRadius: 14, backgroundColor: c.card }}>
              <Avatar name={item.name} path={item.logo_path} size={46} square bg={item.color} />
              <View style={{ flex: 1 }}>
                <T size={15} weight="black" asis lines={1}>{item.name}</T>
                <T size={12.5} color={c.muted2} lines={1}>{item.tagline ?? item.category}</T>
              </View>
              <Icon name="chevron" size={14} color={c.muted} />
            </Pressable>
          ) : (
            <Pressable onPress={() => router.push(`/u/${item.id}`)} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 10, borderRadius: 14, backgroundColor: c.card }}>
              <Avatar name={item.full_name} path={item.avatar_path} size={44} />
              <View style={{ flex: 1 }}>
                <T size={15} weight="black" asis>{item.full_name}</T>
                <T size={12.5} color={c.muted2}>{[item.class_year ? `class of '${String(item.class_year).slice(2)}` : null, item.major].filter(Boolean).join(" · ")}</T>
              </View>
            </Pressable>
          )
        }
      />
    </SafeAreaView>
  );
}
