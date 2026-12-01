import { router } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Platform, Pressable, RefreshControl, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CheckInCard, EventCard, PostCard, TaskCard, UpdateCard } from "@/components/FeedCards";
import { Icon } from "@/components/Icon";
import { Appear, Avatar, Badge, BANNERS, Card, Empty, Hero, HeroSheet, HeroTitle, Loading, Nudge, Row, SectionHead, T, TabIn, useToast } from "@/components/ui";
import { useAction, useDailyDrop, useFeed, useFriendLocations, useMyWeek, useNotifications, usePins, useSchool } from "@/hooks/data";
import * as api from "@/lib/api";
import { ago, firstName, when } from "@/lib/format";
import { PIN_STOPS } from "@/lib/pins";
import { friendlyError, publicUrl } from "@/lib/supabase";
import { fonts, heroGradient, useColors } from "@/lib/theme";
import { LinearGradient } from "expo-linear-gradient";

export default function Home() {
  const c = useColors();
  const toast = useToast();
  const feed = useFeed();
  const pins = usePins();
  const locs = useFriendLocations();
  const notes = useNotifications();
  const school = useSchool();
  const week = useMyWeek();
  const drop = useDailyDrop();
  const [dropText, setDropText] = useState("");
  const insets = useSafeAreaInsets();
  const y = useRef(new Animated.Value(0)).current;
  const [answered, setAnswered] = useState<Record<string, boolean>>({});
  const save = useAction(async (id: string, next: "saved" | null) => (next ? api.rsvp(id, next) : api.unsave(id)), [["feed"], ["myWeek"]]);

  const items = feed.data ?? [];
  // "still going?" for saved events starting within 12 hours
  const checkins = useMemo(() => items.filter((i): i is Extract<api.FeedItem, { type: "event" }> =>
    i.type === "event" && i.mine === "saved" && !answered[i.event.id] &&
    new Date(i.event.starts_at).getTime() - Date.now() < 12 * 3600e3 && new Date(i.event.starts_at).getTime() > Date.now()), [items, answered]);
  const unreadNotes = (notes.data ?? []).filter((n: any) => !n.read_at).length;

  // "something to do": friends out + live pins nearby
  const todo = [
    ...(locs.data ?? []).slice(0, 2).map((l: any) => ({ key: "f" + l.user_id, title: `${firstName(l.user?.full_name)} is at ${l.place_name ?? "campus"}`, sub: `${ago(l.updated_at)} ago`, avatar: l.user, onPress: () => router.push("/map") })),
    ...(pins.data ?? []).slice(0, 3).map((p) => {
      const stop = PIN_STOPS.find((s) => s.key === (p.kind === "lost" || p.kind === "found" ? "lf" : p.kind))!;
      return { key: "p" + p.id, title: p.body, sub: `${stop.label}${p.location_name ? " · " + p.location_name : ""}${p.expires_at ? " · gone in ~" + Math.max(1, Math.round((new Date(p.expires_at).getTime() - Date.now()) / 60000)) + " min" : ""}`, icon: stop, onPress: () => router.push(`/map?pin=${p.id}`) };
    }),
  ].slice(0, 4);

  const covers = useMemo(() => {
    const fromEvents = items.filter((i): i is Extract<api.FeedItem, { type: "event" }> => i.type === "event" && !!i.event.cover_path).slice(0, 5).map((i) => i.event.cover_path as string);
    return fromEvents.length ? fromEvents : school.data?.banner_path ? [school.data.banner_path] : [];
  }, [items, school.data?.banner_path]);
  const [slide, setSlide] = useState(0);
  useEffect(() => {
    if (covers.length < 2) return;
    const t = setInterval(() => setSlide((n) => (n + 1) % covers.length), 5000);
    return () => clearInterval(t);
  }, [covers.length]);
  const heroCover = covers[slide % Math.max(1, covers.length)];
  const hosting = (week.data ?? []).filter((w) => w.kind === "hosting").slice(0, 2);

  const header = (
    <View>
      <Hero height={230} photo={publicUrl("media", heroCover) ?? BANNERS.campus}>
        <HeroTitle title="rally" right={
          <Pressable accessibilityLabel="Notifications" onPress={() => router.push("/notifications")} hitSlop={10} style={{ padding: 6 }}>
            <Nudge on={!!unreadNotes}><Icon name="bell" size={25} color="#FFFBF2" /></Nudge>
            <Badge n={unreadNotes} style={{ position: "absolute", top: 0, right: 0 }} />
          </Pressable>
        } />
        {covers.length > 1 ? (
          <View style={{ position: "absolute", left: 0, right: 0, bottom: 38, flexDirection: "row", justifyContent: "center", gap: 5 }}>
            {covers.map((_, n) => <View key={n} style={{ width: n === slide % covers.length ? 22 : 8, height: 5, borderRadius: 3, backgroundColor: n === slide % covers.length ? "#FFFBF2" : "rgba(255,251,242,0.55)" }} />)}
          </View>
        ) : null}
      </Hero>
      <HeroSheet style={{ paddingHorizontal: 10 }}>
        <Row style={{ paddingHorizontal: 6 }}>
          <Icon name="cap" size={22} color={c.ink} />
          <Pressable accessibilityLabel="Open campus" onPress={() => router.push("/campus")} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <T size={26} weight="display" asis>{school.data?.short_name ?? "campus"}</T>
            <View style={{ transform: [{ rotate: "90deg" }], marginTop: 3 }}><Icon name="chevron" size={16} color={c.muted} stroke={2.6} /></View>
          </Pressable>
          <View style={{ flex: 1 }} />
          <Pressable accessibilityLabel="Open tasks" onPress={() => router.push("/campus?seg=tasks")} style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 20, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, alignItems: "center", justifyContent: "center", transform: [{ scale: pressed ? 0.92 : 1 }], shadowColor: "#4E4440", shadowOpacity: 0.08, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } })}><Icon name="box" size={18} color={c.ink} /></Pressable>
          <Pressable accessibilityLabel="Post what's happening now" onPress={() => router.push("/compose?kind=pin")} style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 20, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, alignItems: "center", justifyContent: "center", transform: [{ scale: pressed ? 0.92 : 1 }], shadowColor: "#4E4440", shadowOpacity: 0.08, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } })}><Icon name="camera" size={18} color={c.ink} /></Pressable>
        </Row>
        {hosting.map((h) => (
          <Pressable key={h.key} onPress={() => router.push(`/event/${h.id}`)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, padding: 10, borderRadius: 16, backgroundColor: pressed ? c.warm : c.card, borderWidth: 1, borderColor: c.div })}>
            <View style={{ width: 42, height: 42, borderRadius: 11, backgroundColor: c.blue }} />
            <View style={{ flex: 1 }}>
              <T size={11.5} weight="black" color={c.roseInk}>hosting · {when(h.at)}</T>
              <T size={16} weight="black" asis lines={1}>{h.title}</T>
            </View>
            <Icon name="chevron" size={14} color={c.muted} />
          </Pressable>
        ))}
        {checkins.map((i) => (
          <CheckInCard key={i.event.id} e={i.event} onAnswer={async (going) => {
            setAnswered({ ...answered, [i.event.id]: true });
            try { await api.rsvp(i.event.id, going ? "going" : "not_going"); toast(going ? "you're going" : "got it · we'll let them know"); feed.refetch(); } catch (e) { toast(friendlyError(e)); }
          }} />
        ))}
        {drop.data ? (
          <View style={{ padding: 14, borderRadius: 16, backgroundColor: c.lav, gap: 8 }}>
            <T size={11.5} weight="black" color={c.muted2} style={{ letterSpacing: 1 }}>daily drop</T>
            <T size={18} weight="display" asis>{drop.data.prompt}</T>
            {drop.data.mine ? (
              <>
                <T size={14.5} asis><T size={14.5} weight="black">you</T>  {drop.data.mine}</T>
                {drop.data.friends.slice(0, 4).map((f) => (
                  <Pressable key={f.user_id} onPress={() => router.push(`/u/${f.user_id}`)}><Row gap={8} style={{ alignItems: "flex-start" }}><Avatar name={f.user.full_name} path={f.user.avatar_path} size={24} /><T size={14.5} asis style={{ flex: 1 }}><T size={14.5} weight="black" asis>{firstName(f.user.full_name)}</T>  {f.body}</T></Row></Pressable>
                ))}
                {!drop.data.friends.length ? <T size={12.5} color={c.muted2}>friends' answers show up here as they come in</T> : drop.data.friends.length > 4 ? <T size={12.5} color={c.muted2}>+{drop.data.friends.length - 4} more</T> : null}
              </>
            ) : (
              <Row gap={8}>
                <View style={{ flex: 1, height: 44, borderRadius: 12, backgroundColor: c.card, justifyContent: "center", paddingHorizontal: 12 }}>
                  <TextInput value={dropText} onChangeText={setDropText} placeholder="answer to see your friends'" placeholderTextColor={c.ph} maxLength={200} style={{ fontSize: 16, color: c.ink, fontFamily: fonts.body }} />
                </View>
                <Pressable accessibilityLabel="Post your answer" disabled={!dropText.trim()} onPress={async () => { try { await api.answerDrop(dropText.trim()); setDropText(""); drop.refetch(); } catch (e) { toast(friendlyError(e)); } }} style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: dropText.trim() ? c.ink : c.card, alignItems: "center", justifyContent: "center" }}><Icon name="send" size={17} color={dropText.trim() ? c.bg : c.muted} /></Pressable>
              </Row>
            )}
          </View>
        ) : null}
        {todo.length ? (
          <Card>
            <SectionHead title="something to do" action="see all" onAction={() => router.push("/map")} />
            {todo.map((t) => (
              <Pressable key={t.key} onPress={t.onPress} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 6, marginHorizontal: -8, paddingHorizontal: 8, borderRadius: 12, backgroundColor: pressed ? c.press : "transparent" })}>
                {"avatar" in t && t.avatar ? <Avatar name={t.avatar.full_name} path={t.avatar.avatar_path} size={40} /> : (
                  <View style={{ width: 40, height: 40, borderRadius: 11, backgroundColor: c[(t as any).icon.color] as string, alignItems: "center", justifyContent: "center" }}><Icon d={(t as any).icon.icon} size={18} /></View>
                )}
                <View style={{ flex: 1 }}>
                  <T size={14.5} weight="black" asis lines={1}>{t.title}</T>
                  <T size={12.5} color={c.muted2} asis lines={1}>{t.sub}</T>
                </View>
                <Icon name="chevron" size={14} color={c.muted} />
              </Pressable>
            ))}
          </Card>
        ) : null}
        <View style={{ height: 2 }} />
      </HeroSheet>
    </View>
  );

  return (
    <TabIn style={{ backgroundColor: c.bg }}>
      <Animated.FlatList
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y } } }], { useNativeDriver: Platform.OS !== "web" })}
        scrollEventThrottle={16}
        data={items}
        keyExtractor={(i) => i.type + ":" + ("event" in i ? i.event.id : "task" in i ? i.task.id : "post" in i ? i.post.id : i.update.id)}
        contentContainerStyle={{ gap: 12, paddingBottom: 200 }}
        ListHeaderComponent={header}
        ListEmptyComponent={feed.isLoading ? <Loading /> : <Empty title="it's quiet so far" sub="post an event or a task to get things going" />}
        refreshControl={<RefreshControl refreshing={feed.isRefetching} onRefresh={() => { feed.refetch(); pins.refetch(); week.refetch(); }} tintColor={c.rose} />}
        renderItem={({ item, index }) => (
          <Appear delay={Math.min(index, 5) * 70} style={{ paddingHorizontal: 10 }}>
            {item.type === "event" ? <EventCard item={item} onSave={(e, next) => save.mutate([e.id, next], { onError: (er) => toast(friendlyError(er)) })} /> :
             item.type === "task" ? <TaskCard task={item.task} /> :
             item.type === "post" ? <PostCard post={item.post} /> :
             <UpdateCard update={item.update} />}
          </Appear>
        )}
      />
      {/* the header tucks into a slim bar once you scroll past it */}
      <Animated.View pointerEvents="box-none" style={{ position: "absolute", top: 0, left: 0, right: 0, opacity: y.interpolate({ inputRange: [90, 150], outputRange: [0, 1], extrapolate: "clamp" }), transform: [{ translateY: y.interpolate({ inputRange: [90, 150], outputRange: [-14, 0], extrapolate: "clamp" }) }] }}>
        <LinearGradient colors={heroGradient as unknown as [string, string, string]} start={{ x: 0, y: 0.2 }} end={{ x: 1, y: 0.8 }} style={{ paddingTop: insets.top + 6, paddingBottom: 10, paddingHorizontal: 16, flexDirection: "row", alignItems: "center" }}>
          <T size={22} weight="display" color="#FFFBF2" style={{ flex: 1 }}>rally</T>
          <Pressable accessibilityLabel="Notifications" onPress={() => router.push("/notifications")} hitSlop={10}><Icon name="bell" size={22} color="#FFFBF2" /></Pressable>
        </LinearGradient>
      </Animated.View>
    </TabIn>
  );
}

export { when };
