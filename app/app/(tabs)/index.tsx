import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Animated, FlatList, Pressable, RefreshControl, Share, TextInput, View } from "react-native";
import { usePull, useSwipe } from "@/components/gestures";
import { Image } from "expo-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CheckInCard, EventCard, PostCard, TaskCard, UpdateCard } from "@/components/FeedCards";
import { Icon } from "@/components/Icon";
import { ActionList, Sheet, Appear, Avatar, Badge, BANNERS, Card, Empty, Hero, HeroSheet, HeroTitle, Loading, Nudge, Row, SectionHead, T, TabIn, useToast } from "@/components/ui";
import { useAction, useDailyDrop, useFeed, useFriendLocations, useMyWeek, useNotifications, usePins, useSchool } from "@/hooks/data";
import * as api from "@/lib/api";
import { ago, firstName, when } from "@/lib/format";
import { PIN_STOPS } from "@/lib/pins";
import { friendlyError, publicUrl } from "@/lib/supabase";
import { onNavScroll } from "@/lib/nav";
import { fonts, useColors } from "@/lib/theme";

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
  const [answered, setAnswered] = useState<Record<string, boolean>>({});
  const save = useAction(async (id: string, next: "saved" | null) => (next ? api.rsvp(id, next) : api.unsave(id)), [["feed"], ["myWeek"]]);

  const pull = usePull(() => Promise.all([feed.refetch(), pins.refetch(), week.refetch()]));
  const [menu, setMenu] = useState<{ kind: "event" | "task" | "post"; id: string; title: string; link: string } | null>(null);
  const [hidden, setHidden] = useState<Record<string, boolean>>({});
  const items = (feed.data ?? []).filter((i) => !hidden[i.type + ("event" in i ? i.event.id : "task" in i ? i.task.id : "post" in i ? i.post.id : "")]);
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
  const hosting = (week.data ?? []).filter((w) => w.kind === "hosting").slice(0, 2).map((h) => {
    const it = items.find((i) => i.type === "event" && i.event.id === h.id) as Extract<api.FeedItem, { type: "event" }> | undefined;
    return { ...h, going: it?.total ?? 0 };
  });
  const openTasks = items.some((i) => i.type === "task");

  const dropCard = drop.data ? (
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
) : null;
  const todoCard = todo.length ? (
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
) : null;
  // the prototype threads these two between posts instead of stacking them above the feed
  type RowItem = api.FeedItem | { type: "todo" } | { type: "drop" };
  const rows: RowItem[] = [...items];
  if (todoCard) rows.splice(Math.min(1, rows.length), 0, { type: "todo" });
  if (dropCard) rows.splice(Math.min(4, rows.length), 0, { type: "drop" });
  const dot = <View style={{ position: "absolute", top: 0, right: 0, width: 13, height: 13, borderRadius: 7, backgroundColor: c.rose, borderWidth: 2, borderColor: c.bg }} />;
  const roundBtn = { width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(255,253,246,0.82)", borderWidth: 1, borderColor: c.div, alignItems: "center", justifyContent: "center" } as const;
  const heroSwipe = useSwipe({ left: () => covers.length > 1 && setSlide((n) => (n + 1) % covers.length), right: () => covers.length > 1 && setSlide((n) => (n - 1 + covers.length) % covers.length) });
  const header = (
    <View>
      <View {...heroSwipe}>
      <Hero height={200} photo={publicUrl("media", heroCover) ?? BANNERS.campus}>
        <HeroTitle title="rally" right={
          <Pressable accessibilityLabel="Notifications" onPress={() => router.push("/notifications")} hitSlop={10} style={{ padding: 6, marginRight: -6 }}>
            <Nudge on={!!unreadNotes}><Icon name="bell" size={25} color="#fffdf6" /></Nudge>
            <Badge n={unreadNotes} style={{ position: "absolute", top: 0, right: 0 }} />
          </Pressable>
        } />
        {/* which photo is showing: one pill, the lit part slides along it */}
        {covers.length > 1 ? (
          <View style={{ position: "absolute", left: 0, right: 0, bottom: 42, alignItems: "center" }}>
            <View style={{ width: 64, height: 6, borderRadius: 3, flexDirection: "row", overflow: "hidden", backgroundColor: "#8fdcec", shadowColor: "#140e0a", shadowOpacity: 0.18, shadowRadius: 4, shadowOffset: { width: 0, height: 1 } }}>
              {covers.map((_, n) => <View key={n} style={{ flex: 1, backgroundColor: n === slide % covers.length ? "#f6b3bc" : "#8fdcec" }} />)}
            </View>
          </View>
        ) : null}
      </Hero>
      </View>
      <HeroSheet style={{ paddingHorizontal: 8 }}>
        <Row gap={7} style={{ paddingHorizontal: 6, height: 40 }}>
          <Icon name="cap" size={24} color={c.ink} />
          <Pressable accessibilityLabel="Open campus" onPress={() => router.push("/campus")} style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
            <T size={26} weight="display" asis>{school.data?.short_name ?? "campus"}</T>
            <View style={{ transform: [{ rotate: "90deg" }], marginTop: 4 }}><Icon name="chevron" size={15} color={c.ink} stroke={2.4} /></View>
          </Pressable>
          <View style={{ flex: 1 }} />
          <Pressable accessibilityLabel="Open tasks" onPress={() => router.push("/campus?seg=tasks")} style={({ pressed }) => ({ ...roundBtn, marginRight: 3, transform: [{ scale: pressed ? 0.92 : 1 }] })}><Icon name="box" size={18} color={c.ink} />{openTasks ? dot : null}</Pressable>
          <Pressable accessibilityLabel="Post what's happening now" onPress={() => router.push("/compose?kind=pin")} style={({ pressed }) => ({ ...roundBtn, transform: [{ scale: pressed ? 0.92 : 1 }] })}><Icon name="camera" size={19} color={c.ink} />{(pins.data ?? []).length ? dot : null}</Pressable>
        </Row>
        <View />
        {hosting.map((h) => (
          <Pressable key={h.key} onPress={() => router.push(`/event/${h.id}`)} style={({ pressed }) => ({ marginHorizontal: 4, flexDirection: "row", alignItems: "center", gap: 11, height: 58, paddingHorizontal: 8, borderRadius: 18, backgroundColor: pressed ? c.warm : "rgba(255,253,246,0.7)", borderWidth: 1, borderColor: c.div })}>
            <View style={{ borderRadius: 15, borderWidth: 2, borderColor: c.card }}>
              {h.cover ? <Image source={{ uri: publicUrl("media", h.cover)! }} style={{ width: 42, height: 42, borderRadius: 13 }} contentFit="cover" /> : <View style={{ width: 42, height: 42, borderRadius: 13, backgroundColor: c.blue }} />}
            </View>
            <View style={{ flex: 1 }}>
              <Row gap={4}><Icon name="pin" size={10} color={c.roseInk} stroke={2.6} /><T size={11} weight="black" color={c.roseInk} style={{ lineHeight: 13 }}>hosting</T></Row>
              <T size={15} weight="black" asis lines={1} style={{ lineHeight: 18 }}>{h.title}</T>
            </View>
            {h.going ? <T size={13} weight="black" color={c.muted2} style={{ paddingHorizontal: 8 }}>+{h.going}</T> : <Icon name="chevron" size={14} color={c.muted} />}
          </Pressable>
        ))}
        {checkins.map((i) => (
          <CheckInCard key={i.event.id} e={i.event} onAnswer={async (going) => {
            setAnswered({ ...answered, [i.event.id]: true });
            try { await api.rsvp(i.event.id, going ? "going" : "not_going"); toast(going ? "you're going" : "got it · we'll let them know"); feed.refetch(); } catch (e) { toast(friendlyError(e)); }
          }} />
        ))}
        <View style={{ height: 2 }} />
      </HeroSheet>
    </View>
  );

  return (
    <TabIn style={{ backgroundColor: c.bg }}>
      <View style={{ flex: 1 }} {...pull.touch}>
      {pull.note}
      <Animated.View style={{ flex: 1, transform: [{ translateY: pull.y }] }}>
      <FlatList
        onScroll={(e) => { pull.onScroll(e); onNavScroll(e); }}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        data={rows}
        keyExtractor={(i) => i.type + ":" + ("event" in i ? i.event.id : "task" in i ? i.task.id : "post" in i ? i.post.id : "update" in i ? i.update.id : "")}
        contentContainerStyle={{ gap: 10, paddingBottom: 200 }}
        ListHeaderComponent={header}
        ListEmptyComponent={feed.isLoading ? <Loading /> : <Empty title="it's quiet so far" sub="post an event or a task to get things going" />}
        refreshControl={<RefreshControl refreshing={feed.isRefetching} onRefresh={() => { feed.refetch(); pins.refetch(); week.refetch(); }} tintColor={c.rose} />}
        renderItem={({ item, index }) => (
          <Appear delay={Math.min(index, 5) * 70} style={{ paddingHorizontal: 14 }}>
            {item.type === "todo" ? todoCard : item.type === "drop" ? dropCard :
             item.type === "event" ? <EventCard item={item} onMenu={() => setMenu({ kind: "event", id: item.event.id, title: item.event.title, link: `/event/${item.event.id}` })} onSave={(e, next) => save.mutate([e.id, next], { onError: (er) => toast(friendlyError(er)) })} /> :
             item.type === "task" ? <TaskCard task={item.task} onMenu={() => setMenu({ kind: "task", id: item.task.id, title: item.task.title, link: `/task/${item.task.id}` })} /> :
             item.type === "post" ? <PostCard post={item.post} onMenu={() => setMenu({ kind: "post", id: item.post.id, title: item.post.title ?? "this post", link: `/post/${item.post.id}` })} /> :
             <UpdateCard update={item.update} />}
          </Appear>
        )}
      />
      </Animated.View>
      </View>
      {/* hold a card for the same menu the prototype opens */}
      <Sheet open={!!menu} onClose={() => setMenu(null)} title={menu?.title}>
        {menu ? <ActionList items={[
          { label: "open", icon: "chevron", onPress: () => { const m = menu; setMenu(null); router.push(m.link as never); } },
          { label: "send to a friend", icon: "send", onPress: () => { const m = menu; setMenu(null); Share.share({ message: `${m.title} · https://${process.env.EXPO_PUBLIC_DOMAIN}${m.link}` }).catch(() => {}); } },
          { label: "hide this", icon: "eye", onPress: () => { setHidden({ ...hidden, [menu.kind + menu.id]: true }); setMenu(null); toast("hidden for now"); } },
          { label: "report", icon: "flag", danger: true, onPress: async () => { const m = menu; setMenu(null); try { await api.report(m.kind, m.id, "other"); toast("reported · thanks, we'll take a look"); } catch (e) { toast(friendlyError(e)); } } },
        ]} /> : null}
      </Sheet>
    </TabIn>
  );
}

export { when };
