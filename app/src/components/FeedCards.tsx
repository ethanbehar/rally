import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useRef } from "react";
import { Animated, Platform, Pressable, View } from "react-native";
import type { EventRow, FeedItem, Task } from "@/lib/api";
import { ago, firstName, proofLine, when } from "@/lib/format";
import { publicUrl } from "@/lib/supabase";
import { dollars } from "@/lib/taskFlow";
import { useColors } from "@/lib/theme";
import { Icon } from "./Icon";
import { Avatar, Button, Card, Faces, Name, Row, T, VerifiedBadge } from "./ui";

function Author({ name, path, square, verified, sub, onPress, right }: { name: string; path?: string | null; square?: boolean; verified?: boolean; sub?: string; onPress?: () => void; right?: React.ReactNode }) {
  const c = useColors();
  return (
    <Row>
      <Pressable onPress={onPress}><Avatar name={name} path={path} size={34} square={square} /></Pressable>
      <View style={{ flex: 1, gap: 1 }}>
        <Row gap={6}>
          <T size={14} weight="black" asis lines={1} onPress={onPress} style={{ flexShrink: 1 }}>{name}</T>
          {verified ? <VerifiedBadge /> : null}
          {right}
        </Row>
        {sub ? <T size={12} color={c.muted2}>{sub}</T> : null}
      </View>
    </Row>
  );
}

function Cover({ path, h = 180, children }: { path?: string | null; h?: number; children?: React.ReactNode }) {
  const c = useColors();
  const uri = publicUrl("media", path);
  return (
    <View style={{ height: h, marginHorizontal: -14, marginTop: -14, marginBottom: 2, borderTopLeftRadius: 17, borderTopRightRadius: 17, overflow: "hidden", backgroundColor: c.soft }}>
      {uri ? <Image source={{ uri }} style={{ flex: 1 }} contentFit="cover" /> : null}
      {children}
    </View>
  );
}

export function EventCard({ item, onSave }: { item: Extract<FeedItem, { type: "event" }>; onSave: (e: EventRow, next: "saved" | null) => void }) {
  const c = useColors();
  const e = item.event;
  const hostName = e.org?.name ?? e.host?.full_name ?? "rally";
  const proof = proofLine(item.saved, item.total, "saved");
  const uri = publicUrl("media", e.cover_path);
  const cream = "#FFFBF2";
  const goHost = () => (e.org ? router.push(`/org/${e.org.id}`) : e.host && router.push(`/u/${e.host.id}`));
  const pop = useRef(new Animated.Value(1)).current;
  const save = () => {
    if (!item.mine) Animated.sequence([
      Animated.timing(pop, { toValue: 1.08, duration: 110, useNativeDriver: Platform.OS !== "web" }),
      Animated.spring(pop, { toValue: 1, useNativeDriver: Platform.OS !== "web", speed: 22, bounciness: 14 }),
    ]).start();
    onSave(e, item.mine ? null : "saved");
  };
  // a full-bleed poster: photo (or a soft wash) with the details laid over it, like the prototype
  return (
    <Pressable onPress={() => router.push(`/event/${e.id}`)} style={{ borderRadius: 22, overflow: "hidden", backgroundColor: c.map, minHeight: uri ? 420 : 300 }}>
      {uri ? <Image source={{ uri }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" />
        : <LinearGradient colors={["#8E9AB8", "#8FA89A", "#B9A083"]} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 1 }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />}
      <LinearGradient colors={["rgba(30,20,15,0.42)", "rgba(30,20,15,0)", "rgba(30,20,15,0.72)"]} locations={[0, 0.35, 1]} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
      <View style={{ flex: 1, padding: 16, justifyContent: "space-between", gap: 16 }}>
        <Row>
          <Pressable onPress={goHost}><Avatar name={hostName} path={e.org?.logo_path ?? e.host?.avatar_path} size={30} square={!!e.org} /></Pressable>
          <T size={15} weight="black" color={cream} asis lines={1} onPress={goHost} style={{ flexShrink: 1 }}>{hostName}</T>
          {e.org?.kind === "official" ? <VerifiedBadge /> : null}
          <View style={{ flex: 1 }} />
          <T size={12} weight="bold" color={cream} style={{ opacity: 0.85 }}>{ago(e.created_at)}</T>
        </Row>
        <View style={{ gap: 8 }}>
          {e.free_note ? <View style={{ alignSelf: "flex-start", paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8, backgroundColor: c.butter }}><T size={12} weight="black" color={c.butterInk}>{e.free_note}</T></View> : null}
          <T size={27} weight="display" color={cream} asis lines={3}>{e.title}</T>
          <Row gap={14} style={{ flexWrap: "wrap" }}>
            <Row gap={5}><Icon name="cal" size={15} color={cream} /><T size={14} weight="bold" color={cream}>{when(e.starts_at)}</T></Row>
            {e.location_name ? <Row gap={5} style={{ flexShrink: 1 }}><Icon name="pin" size={15} color={cream} /><T size={14} weight="bold" color={cream} asis lines={1}>{e.location_name}</T></Row> : null}
          </Row>
          {proof ? <Row gap={6}>{item.saved.length ? <Faces names={item.saved} size={20} /> : null}<T size={13} weight="bold" color={cream} asis>{proof}</T></Row> : null}
          <Row>
            <Animated.View style={{ flex: 1, transform: [{ scale: pop }] }}><Pressable accessibilityRole="button" onPress={save} style={{ height: 40, borderRadius: 10, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, backgroundColor: item.mine ? cream : "rgba(255,251,242,0.2)", borderWidth: 1, borderColor: "rgba(255,251,242,0.55)" }}>
              <Icon name={item.mine === "going" ? "check" : "save"} size={16} color={item.mine ? "#4E4440" : cream} />
              <T size={14} weight="black" color={item.mine ? "#4E4440" : cream}>{item.mine === "going" ? "going" : item.mine ? "saved" : "save"}</T>
            </Pressable></Animated.View>
            <Pressable accessibilityLabel="Comments" onPress={() => router.push(`/event/${e.id}?comments=1`)} style={{ width: 44, height: 40, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,251,242,0.2)", borderWidth: 1, borderColor: "rgba(255,251,242,0.55)" }}>
              <Icon name="chat" size={17} color={cream} />
            </Pressable>
          </Row>
        </View>
      </View>
    </Pressable>
  );
}

export function TaskCard({ task }: { task: Task }) {
  const c = useColors();
  const name = task.poster?.full_name ?? "someone";
  const meta = [task.due_at ? when(task.due_at) : "today", task.kind === "pickup" && task.from_name ? `${task.from_name} → ${task.to_name ?? ""}` : task.location_name, task.est_minutes ? `~${task.est_minutes} min` : null].filter(Boolean).join(" · ");
  return (
    <Card onPress={() => router.push(`/task/${task.id}`)}>
      <Author name={name} path={task.poster?.avatar_path} sub={ago(task.created_at)} onPress={() => router.push(`/u/${task.poster_id}`)} />
      <Row style={{ alignItems: "flex-start" }}>
        <T size={19} weight="display" asis style={{ flex: 1 }}>{task.title}</T>
        <View style={{ alignItems: "flex-end" }}>
          <T size={24} weight="display" color={c.money}>{dollars(task.pay_cents)}</T>
          <T size={11} weight="bold" color={c.muted2}>total</T>
        </View>
      </Row>
      <T size={13} color={c.muted2} asis>{meta}</T>
      {task.details ? <T size={14} lines={2} asis><Name>{name}</Name> {task.details}</T> : null}
      {/* the prototype's action row: slim buttons, the main one filled, the rest outlined and pushed right */}
      <Row gap={6}>
        <Pressable accessibilityRole="button" onPress={() => router.push(`/task/${task.id}?claim=1`)} style={({ pressed }) => ({ height: 36, paddingHorizontal: 14, borderRadius: 10, backgroundColor: c.ink, alignItems: "center", justifyContent: "center", transform: [{ scale: pressed ? 0.95 : 1 }] })}>
          <T size={13} weight="black" color={c.bg}>claim · {dollars(task.pay_cents)}</T>
        </Pressable>
        <View style={{ flex: 1 }} />
        <Pressable accessibilityLabel="Details" onPress={() => router.push(`/task/${task.id}`)} style={({ pressed }) => ({ height: 36, paddingHorizontal: 11, borderRadius: 10, borderWidth: 1, borderColor: c.line, flexDirection: "row", alignItems: "center", gap: 6, transform: [{ scale: pressed ? 0.95 : 1 }] })}>
          <Icon name="chat" size={16} color={c.ink} /><T size={13} weight="bold">ask</T>
        </Pressable>
      </Row>
    </Card>
  );
}

export function PostCard({ post }: { post: any }) {
  const c = useColors();
  const isOrg = !!post.org;
  const name = post.org?.name ?? post.author?.full_name ?? "rally";
  const img = post.image_paths?.[0];
  const isNews = post.kind === "news";
  const isNewOrg = post.kind === "new_org";
  const photos: string[] = post.kind === "recap" ? (post.image_paths ?? []) : [];
  return (
    <Card onPress={() => (isNewOrg && post.org ? router.push(`/org/${post.org.id}`) : router.push(`/post/${post.id}`))}>
      {photos.length > 1 ? (
        <View style={{ marginHorizontal: -14, marginTop: -14, height: 220, flexDirection: "row", gap: 2, borderTopLeftRadius: 17, borderTopRightRadius: 17, overflow: "hidden", backgroundColor: c.soft }}>
          <Image source={{ uri: publicUrl("media", photos[0])! }} style={{ flex: 2 }} contentFit="cover" />
          <View style={{ flex: 1, gap: 2 }}>
            {photos.slice(1, 3).map((ph, i) => (
              <View key={ph} style={{ flex: 1 }}>
                <Image source={{ uri: publicUrl("media", ph)! }} style={{ flex: 1 }} contentFit="cover" />
                {i === 1 && photos.length > 3 ? <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(30,20,15,0.5)", alignItems: "center", justifyContent: "center" }}><T size={20} weight="display" color="#FFFBF2">+{photos.length - 3}</T></View> : null}
              </View>
            ))}
          </View>
        </View>
      ) : img || isNews ? (
        <Cover path={img} h={img ? 180 : 70}>
          {isNews ? (
            <Row gap={6} style={{ position: "absolute", left: 12, top: 12 }}>
              <View style={{ width: 4, height: 18, borderRadius: 2, backgroundColor: "#f4a9b6" }} />
              <T size={16} weight="black" color={img ? "#fffdf6" : c.pinkInk} style={{ textShadowColor: img ? "rgba(30,22,18,0.55)" : "transparent", textShadowRadius: 8 }}>news</T>
            </Row>
          ) : null}
        </Cover>
      ) : null}
      <Author name={name} path={post.org?.logo_path ?? post.author?.avatar_path} square={isOrg} verified={post.org?.kind === "official"}
        onPress={() => (post.org ? router.push(`/org/${post.org.id}`) : post.author && router.push(`/u/${post.author.id}`))} />
      {post.title ? <T size={21} weight="display" asis>{post.title}</T> : null}
      {isNewOrg ? <T size={13} color={c.muted2}>new org</T> : null}
      {post.kind === "recap" ? <T size={12.5} weight="black" color={c.roseInk}>recap{photos.length ? ` · ${photos.length} ${photos.length === 1 ? "photo" : "photos"}` : ""}</T> : null}
      {post.body ? <T size={14.5} lines={4} asis><Name>{name}</Name> {post.body}</T> : null}
      <T size={12} color={c.muted}>{ago(post.created_at)}</T>
    </Card>
  );
}

export function UpdateCard({ update }: { update: any }) {
  const c = useColors();
  const ev = update.event;
  const host = ev?.org?.name ?? "event update";
  return (
    <Card onPress={() => router.push(`/event/${update.event_id}`)}>
      <Row>
        <Avatar name={host} path={ev?.org?.logo_path} size={34} square />
        <View style={{ flex: 1 }}>
          <T size={14} weight="black" asis lines={1}>{host}</T>
          <T size={12} weight="bold" color={c.muted2}>event update</T>
        </View>
      </Row>
      <T size={15} asis><Name>{host}</Name> {update.body}</T>
      <Pressable onPress={() => router.push(`/event/${update.event_id}`)} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 8, borderRadius: 14, backgroundColor: c.grey3 }}>
        {ev?.cover_path ? <Image source={{ uri: publicUrl("media", ev.cover_path)! }} style={{ width: 54, height: 54, borderRadius: 11 }} /> : <View style={{ width: 54, height: 54, borderRadius: 11, backgroundColor: c.pink }} />}
        <View style={{ flex: 1 }}>
          <T size={14} weight="black" asis lines={1}>{ev?.title}</T>
          <T size={12} color={c.muted2} asis lines={1}>{ev ? when(ev.starts_at) : ""}{ev?.location_name ? " · " + ev.location_name : ""}</T>
        </View>
        <View style={{ paddingHorizontal: 12, height: 32, borderRadius: 9, backgroundColor: c.ink, justifyContent: "center" }}><T size={12.5} weight="black" color={c.bg}>view</T></View>
      </Pressable>
      <T size={12} color={c.muted}>{ago(update.created_at)}</T>
    </Card>
  );
}

/** "still going?" check-in for something you saved that starts soon. */
export function CheckInCard({ e, onAnswer }: { e: EventRow; onAnswer: (going: boolean) => void }) {
  const c = useColors();
  return (
    <Card>
      <Row>
        {e.cover_path ? <Image source={{ uri: publicUrl("media", e.cover_path)! }} style={{ width: 50, height: 50, borderRadius: 12 }} /> : <View style={{ width: 50, height: 50, borderRadius: 12, backgroundColor: c.blue }} />}
        <View style={{ flex: 1 }}>
          <T size={15} weight="bold" lines={1}>still going to <Name>{e.title}</Name>?</T>
          <T size={12.5} color={c.muted2} asis lines={1}>{when(e.starts_at)}{e.location_name ? " · " + e.location_name : ""}</T>
        </View>
      </Row>
      <Row>
        <Button small icon="check" label="yes" onPress={() => onAnswer(true)} style={{ flex: 1 }} />
        <Button small kind="outline" label="no" onPress={() => onAnswer(false)} style={{ flex: 1 }} />
      </Row>
    </Card>
  );
}

export const firstOf = firstName;
