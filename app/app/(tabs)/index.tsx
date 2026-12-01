import { router } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, Pressable, RefreshControl, View } from "react-native";
import { CheckInCard, EventCard, PostCard, TaskCard, UpdateCard } from "@/components/FeedCards";
import { Icon } from "@/components/Icon";
import { Appear, Avatar, Card, Empty, Hero, HeroSheet, HeroTitle, Loading, Row, SectionHead, T, useToast } from "@/components/ui";
import { useAction, useFeed, useFriendLocations, useMyWeek, useNotifications, usePins, useSchool } from "@/hooks/data";
import * as api from "@/lib/api";
import { ago, firstName, when } from "@/lib/format";
import { PIN_STOPS } from "@/lib/pins";
import { friendlyError } from "@/lib/supabase";
import { useColors } from "@/lib/theme";

export default function Home() {
  const c = useColors();
  const toast = useToast();
  const feed = useFeed();
  const pins = usePins();
  const locs = useFriendLocations();
  const notes = useNotifications();
  const school = useSchool();
  const week = useMyWeek();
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

  const hosting = (week.data ?? []).filter((w) => w.kind === "hosting").slice(0, 2);

  const header = (
    <View>
      <Hero height={132}>
        <HeroTitle title="rally" right={
          <Pressable accessibilityLabel="Notifications" onPress={() => router.push("/notifications")} hitSlop={10} style={{ padding: 6 }}>
            <Icon name="bell" size={25} color="#FFFBF2" />
            {unreadNotes ? <View style={{ position: "absolute", top: 0, right: 0, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: "#E11D48", alignItems: "center", justifyContent: "center", paddingHorizontal: 4 }}><T size={10.5} weight="black" color="#fff">{unreadNotes}</T></View> : null}
          </Pressable>
        } />
      </Hero>
      <HeroSheet style={{ paddingHorizontal: 10 }}>
        <Row style={{ paddingHorizontal: 6 }}>
          <Icon name="cap" size={22} color={c.ink} />
          <T size={26} weight="display" asis style={{ flex: 1 }}>{school.data?.short_name ?? "campus"}</T>
          <Pressable accessibilityLabel="Open tasks" onPress={() => router.push("/campus?seg=tasks")} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, alignItems: "center", justifyContent: "center" }}><Icon name="box" size={18} color={c.ink} /></Pressable>
          <Pressable accessibilityLabel="Post what's happening now" onPress={() => router.push("/compose?kind=pin")} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.card, borderWidth: 1, borderColor: c.div, alignItems: "center", justifyContent: "center" }}><Icon name="camera" size={18} color={c.ink} /></Pressable>
        </Row>
        {hosting.map((h) => (
          <Pressable key={h.key} onPress={() => router.push(`/event/${h.id}`)} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 10, borderRadius: 16, backgroundColor: c.card, borderWidth: 1, borderColor: c.div }}>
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
        {todo.length ? (
          <Card>
            <SectionHead title="something to do" action="see all" onAction={() => router.push("/map")} />
            {todo.map((t) => (
              <Pressable key={t.key} onPress={t.onPress} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 6 }}>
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
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <FlatList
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
    </View>
  );
}

export { when };
