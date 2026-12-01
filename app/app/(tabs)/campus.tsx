import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, Pressable, ScrollView, TextInput, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { TaskCard } from "@/components/FeedCards";
import { Icon } from "@/components/Icon";
import { Appear, Avatar, BANNERS, Button, Empty, Hero, HeroTitle, Row, Bounce, Segmented, T, TabIn } from "@/components/ui";
import { useDeals, useFeed, useOrgs, usePhotoOfWeek, useSchool, useServices, useSuggestions } from "@/hooks/data";
import { when } from "@/lib/format";
import { publicUrl } from "@/lib/supabase";
import { dollars } from "@/lib/taskFlow";
import { fonts, shadow, useColors } from "@/lib/theme";

type Seg = "home" | "events" | "orgs" | "tasks" | "people";

export default function Campus() {
  const c = useColors();
  const params = useLocalSearchParams<{ seg?: Seg }>();
  const [segIn, setSeg] = useState<Seg>(params.seg ?? "home");
  const [q, setQ] = useState("");
  const feed = useFeed();
  const orgs = useOrgs();
  const people = useSuggestions();
  const school = useSchool();
  const services = useServices();
  const deals = useDeals();
  const potw = usePhotoOfWeek();
  const match = (s?: string | null) => !q.trim() || (s ?? "").toLowerCase().includes(q.trim().toLowerCase());

  const data = useMemo(() => {
    const seg = segIn === "home" ? "events" : segIn;
    const items = feed.data ?? [];
    if (seg === "events") return items.filter((i) => i.type === "event").map((i: any) => i.event).filter((e: any) => match(e.title) || match(e.location_name) || match(e.org?.name)).sort((a: any, b: any) => a.starts_at.localeCompare(b.starts_at));
    if (seg === "tasks") return items.filter((i) => i.type === "task").map((i: any) => i.task).filter((t: any) => match(t.title));
    if (seg === "orgs") return (orgs.data ?? []).filter((o) => match(o.name) || match(o.category) || match(o.tagline));
    return (people.data ?? []).filter((p: any) => match(p.full_name) || match(p.major));
  }, [segIn, q, feed.data, orgs.data, people.data]);
  const seg = segIn; // eslint-disable-line react-hooks/exhaustive-deps

  const items = feed.data ?? [];
  const events = items.filter((i) => i.type === "event").map((i: any) => i.event).sort((x: any, y: any) => x.starts_at.localeCompare(y.starts_at));
  const tasks = items.filter((i) => i.type === "task").map((i: any) => i.task);
  const weekAgo = Date.now() - 7 * 864e5;
  const fresh = [
    ...(orgs.data ?? []).filter((o) => new Date(o.created_at).getTime() > weekAgo).map((o) => ({ key: "o" + o.id, tag: "org", title: o.name, go: `/org/${o.id}` })),
    ...events.filter((e: any) => new Date(e.created_at).getTime() > weekAgo).map((e: any) => ({ key: "e" + e.id, tag: "new", title: e.title, go: `/event/${e.id}` })),
    ...(services.data ?? []).slice(0, 4).map((x) => ({ key: "s" + x.id, tag: x.category, title: x.title, go: `/service/${x.id}` })),
  ].slice(0, 10);
  const banner = school.data?.banner_path ?? null;
  const showHome = seg === "home" && !q.trim();
  const listSeg: Exclude<Seg, "home"> = seg === "home" ? "events" : seg;
  const WASH: [string, string, string][] = [["#8E9AB8", "#8FA89A", "#B9A083"], ["#9CB7A6", "#A9A58F", "#C79A8F"], ["#A7A0C0", "#93AFB5", "#B9B38A"], ["#B79A8E", "#A3A79B", "#8FB0B5"]];

  const FILL = { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 } as const;
  const tile = (key: Exclude<Seg, "home"> | "services", title: string, count: number, big: string | undefined, small: string | undefined, wash: number, tint?: string, photo?: string | null) => (
    <View key={key} style={{ flex: 1 }}><Bounce label={title} scale={0.97} onPress={() => (key === "services" ? router.push("/services") : setSeg(key))} style={{ flex: 1, minHeight: 176, borderRadius: 18, overflow: "hidden", backgroundColor: tint ?? c.card, ...shadow.card }}>
      {tint ? null : <LinearGradient colors={WASH[wash]} start={{ x: 0, y: 0 }} end={{ x: 0.7, y: 1 }} style={FILL} />}
      {photo ? <Image source={{ uri: photo }} style={FILL} contentFit="cover" transition={250} /> : null}
      {tint ? null : <LinearGradient colors={["rgba(30,20,15,0.1)", "rgba(30,20,15,0.55)"]} style={FILL} />}
      {/* the glossy corner highlight every tile carries in the prototype */}
      <LinearGradient pointerEvents="none" colors={["rgba(255,255,255,0.3)", "rgba(255,255,255,0)"]} locations={[0, 0.58]} start={{ x: 0.1, y: 0 }} end={{ x: 0.7, y: 1 }} style={FILL} />
      <View pointerEvents="none" style={[FILL, { borderRadius: 18, borderWidth: 1, borderColor: "rgba(78,68,64,0.06)" }]} />
      <View style={{ flex: 1, padding: 12, justifyContent: "space-between" }}>
        <Row gap={6}>
          <T size={15} weight="black" color={tint ? c.butterInk : "#FFFBF2"}>{title}</T>
          <T size={14} weight="bold" color={tint ? c.butterInk : "#FFFBF2"} style={{ opacity: 0.85, flex: 1 }}>{count || ""}</T>
          <Icon name="chevron" size={14} color={tint ? c.butterInk : "#FFFBF2"} />
        </Row>
        <View style={{ gap: 2 }}>
          {big ? <T size={19} weight="display" asis lines={2} color={tint ? c.ink : "#FFFBF2"}>{big}</T> : <T size={14} weight="bold" color={tint ? c.muted2 : "#FFFBF2"}>nothing yet</T>}
          {small ? <T size={12.5} asis lines={1} color={tint ? c.muted2 : "#FFFBF2"}>{small}</T> : null}
        </View>
      </View>
    </Bounce></View>
  );

  return (
    <TabIn style={{ backgroundColor: c.bg }}>
      <Hero height={150} photo={publicUrl("media", banner) ?? BANNERS.campus}>
        <HeroTitle title="campus" sub={`everything at ${school.data?.short_name ?? "your school"}`} />
        <Row gap={8} style={{ marginTop: 14 }}>
          <View style={{ flex: 1, height: 46, borderRadius: 13, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, backgroundColor: "#FFFBF2" }}>
            <Icon name="search" size={18} color="#8A6450" />
            <TextInput value={q} onChangeText={setQ} placeholder="search events, orgs, people" placeholderTextColor="#A08A7E" autoCapitalize="none" style={{ flex: 1, fontSize: 16, color: "#4E4440", fontFamily: fonts.body }} />
            <Pressable accessibilityLabel="Open the map" onPress={() => router.push("/map")} hitSlop={8}><Icon name="map" size={19} color="#4E4440" /></Pressable>
          </View>
        </Row>
      </Hero>
      {showHome ? (
        <ScrollView style={{ marginTop: -22, borderTopLeftRadius: 26, borderTopRightRadius: 26, backgroundColor: c.bg }} contentContainerStyle={{ padding: 12, gap: 12, paddingBottom: 200 }}>
          {fresh.length ? (
            <View style={{ gap: 8 }}>
              <Row gap={8} style={{ alignItems: "baseline" }}><T size={16} weight="black">new this week</T><T size={13} color={c.muted2}>{fresh.length} new</T></Row>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
                {fresh.map((f, i) => (
                  <Pressable key={f.key} onPress={() => router.push(f.go as never)} style={{ width: 104, height: 124, borderRadius: 16, overflow: "hidden" }}>
                    <LinearGradient colors={WASH[i % WASH.length]} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 1 }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
                    <LinearGradient colors={["rgba(30,20,15,0)", "rgba(30,20,15,0.55)"]} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
                    <View style={{ flex: 1, padding: 8, justifyContent: "space-between" }}>
                      <View style={{ alignSelf: "flex-start", paddingHorizontal: 7, paddingVertical: 2, borderRadius: 7, backgroundColor: "#FFFBF2" }}><T size={11} weight="black" color="#4E4440">{f.tag}</T></View>
                      <T size={13.5} weight="black" color="#FFFBF2" asis lines={2}>{f.title}</T>
                    </View>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          ) : null}
          {potw.data ? (
            <Pressable onPress={() => router.push(`/post/${potw.data!.post_id}`)} style={{ height: 210, borderRadius: 18, overflow: "hidden", backgroundColor: c.map }}>
              <Image source={{ uri: publicUrl("media", potw.data.image_path)! }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" />
              <LinearGradient colors={["rgba(30,20,15,0.35)", "rgba(30,20,15,0)", "rgba(30,20,15,0.7)"]} locations={[0, 0.4, 1]} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
              <View style={{ flex: 1, padding: 12, justifyContent: "space-between" }}>
                <View style={{ alignSelf: "flex-start", paddingHorizontal: 9, paddingVertical: 3, borderRadius: 8, backgroundColor: "#FFFBF2" }}><T size={12} weight="black" color="#4E4440">photo of the week</T></View>
                <View><T size={19} weight="display" color="#FFFBF2" asis lines={1}>{potw.data.title ?? "this week"}</T><T size={12.5} weight="bold" color="#FFFBF2" asis>{potw.data.org_name ?? potw.data.author_name}</T></View>
              </View>
            </Pressable>
          ) : null}
          <Appear><Row gap={12} style={{ alignItems: "stretch" }}>
            {tile("events", "events", events.length, events[0]?.title, events[0] ? when(events[0].starts_at) + (events[0].location_name ? " · " + events[0].location_name : "") : undefined, 0, undefined, publicUrl("media", (events[0] as any)?.cover_path))}
            <Pressable accessibilityRole="button" accessibilityLabel="Deals" onPress={() => router.push("/deals")} style={{ flex: 1, minHeight: 176, borderRadius: 18, backgroundColor: c.butter, padding: 12, justifyContent: "space-between" }}>
              <Row gap={6}><T size={15} weight="black" color={c.butterInk}>deals</T><T size={14} weight="bold" color={c.butterInk} style={{ flex: 1 }}>{(deals.data ?? []).length || ""}</T><Icon name="chevron" size={14} color={c.butterInk} /></Row>
              {(deals.data ?? [])[0] ? (
                <View style={{ borderWidth: 1.5, borderStyle: "dashed", borderColor: c.butterInk, borderRadius: 10, padding: 10, gap: 2 }}>
                  <T size={10.5} weight="black" color={c.butterInk} style={{ letterSpacing: 1 }}>student deal</T>
                  <T size={24} weight="display" asis>{deals.data![0].title}</T>
                  <T size={13} weight="bold" asis lines={1}>at {deals.data![0].business}</T>
                </View>
              ) : <T size={14} weight="bold" color={c.muted2}>student deals from local spots show up here</T>}
            </Pressable>
          </Row></Appear>
          <Appear delay={90}><Row gap={12} style={{ alignItems: "stretch" }}>
            {tile("orgs", "orgs", (orgs.data ?? []).length, (orgs.data ?? [])[0]?.name, (orgs.data ?? [])[0]?.tagline ?? (orgs.data ?? [])[0]?.category, 1)}
            {tile("services", "services", (services.data ?? []).length, (services.data ?? [])[0]?.title, (services.data ?? [])[0]?.provider?.full_name, 2)}
          </Row></Appear>
          <Pressable onPress={() => setSeg("tasks")} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 18, backgroundColor: pressed ? c.warm : c.card, borderWidth: 1, borderColor: c.div })}>
            <Icon name="box" size={20} color={c.ink} /><T size={15} weight="black" style={{ flex: 1 }}>tasks</T><T size={13} color={c.muted2}>{tasks.length ? `${tasks.length} open · ${dollars(tasks[0].pay_cents)} and up` : "none open"}</T><Icon name="chevron" size={14} color={c.muted} />
          </Pressable>
          <Row gap={12}>
            <Pressable onPress={() => router.push("/market?kind=item")} style={({ pressed }) => ({ flex: 1, padding: 14, borderRadius: 18, backgroundColor: pressed ? c.warm : c.card, borderWidth: 1, borderColor: c.div, gap: 2 })}>
              <Icon name="box" size={20} color={c.ink} /><T size={15} weight="black">move-out swap</T><T size={12.5} color={c.muted2}>buy and sell with students</T>
            </Pressable>
            <Pressable onPress={() => router.push("/market?kind=sublet")} style={({ pressed }) => ({ flex: 1, padding: 14, borderRadius: 18, backgroundColor: pressed ? c.warm : c.card, borderWidth: 1, borderColor: c.div, gap: 2 })}>
              <Icon name="home" size={20} color={c.ink} /><T size={15} weight="black">housing</T><T size={12.5} color={c.muted2}>sublets and rooms</T>
            </Pressable>
          </Row>
          <Pressable onPress={() => router.push("/opportunities")} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 18, backgroundColor: pressed ? c.warm : c.card, borderWidth: 1, borderColor: c.div })}>
            <Icon name="idcard" size={20} color={c.ink} /><T size={15} weight="black" style={{ flex: 1 }}>opportunities</T><T size={13} color={c.muted2}>jobs, research, volunteering</T><Icon name="chevron" size={14} color={c.muted} />
          </Pressable>
          <Pressable onPress={() => router.push("/study")} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 18, backgroundColor: pressed ? c.warm : c.card, borderWidth: 1, borderColor: c.div })}>
            <Icon name="cap" size={20} color={c.ink} /><T size={15} weight="black" style={{ flex: 1 }}>study spots</T><T size={13} color={c.muted2}>see where friends are working</T><Icon name="chevron" size={14} color={c.muted} />
          </Pressable>
          <Pressable onPress={() => setSeg("people")} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 18, backgroundColor: pressed ? c.warm : c.card, borderWidth: 1, borderColor: c.div })}>
            <Icon name="people" size={20} color={c.ink} /><T size={15} weight="black" style={{ flex: 1 }}>people</T><T size={13} color={c.muted2}>find classmates</T><Icon name="chevron" size={14} color={c.muted} />
          </Pressable>
          <Button kind="soft" icon="plus" label="start an org" onPress={() => router.push("/org/new")} />
        </ScrollView>
      ) : (
      <View style={{ flex: 1, marginTop: -22, borderTopLeftRadius: 26, borderTopRightRadius: 26, backgroundColor: c.bg, overflow: "hidden" }}>
      <View style={{ paddingHorizontal: 12, paddingTop: 12 }}>
        <Row gap={8}>
          <Pressable accessibilityLabel="Back to campus" onPress={() => { setSeg("home"); setQ(""); }} style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}><Icon name="back" size={16} color={c.ink} /></Pressable>
          <View style={{ flex: 1 }}><Segmented look="tabs" options={[["events", "events"], ["orgs", "orgs"], ["tasks", "tasks"], ["people", "people"]]} value={listSeg} onChange={setSeg} /></View>
        </Row>
      </View>
      <FlatList
        data={data as any[]}
        keyExtractor={(x) => x.id}
        contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 200 }}
        ListHeaderComponent={listSeg === "orgs" ? <Button kind="soft" icon="plus" label="start an org" onPress={() => router.push("/org/new")} /> : listSeg === "tasks" ? <Button kind="soft" icon="cal" label="services you can book" onPress={() => router.push("/services")} /> : null}
        ListEmptyComponent={<Empty title="nothing here yet" />}
        renderItem={({ item }) =>
          listSeg === "tasks" ? <TaskCard task={item} /> :
          listSeg === "events" ? (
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
          ) : listSeg === "orgs" ? (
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
      </View>
      )}
    </TabIn>
  );
}
