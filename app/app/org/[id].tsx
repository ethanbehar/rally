import { router, useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, ScrollView, Share, View } from "react-native";
import { Icon } from "@/components/Icon";
import { ReportSheet } from "@/components/ReportSheet";
import { FollowButton } from "@/components/Engage";
import { Avatar, BANNERS, Button, Card, Faces, Field, Sheet, Hero, Loading, Row, Screen, T, VerifiedBadge, useToast, SheetScreen } from "@/components/ui";
import { useFriends, useMe, useOrg } from "@/hooks/data";
import * as api from "@/lib/api";
import { when } from "@/lib/format";
import { friendlyError } from "@/lib/supabase";
import { useColors } from "@/lib/theme";

export default function OrgScreen() {
  const c = useColors();
  const toast = useToast();
  const { id: orgId } = useLocalSearchParams<{ id: string }>();
  const board = useQuery({ queryKey: ["orgPosts", orgId], queryFn: () => api.orgPosts(orgId), enabled: !!orgId });
  const [boardOpen, setBoardOpen] = useState(false);
  const [bTitle, setBTitle] = useState("");
  const [bBody, setBBody] = useState("");
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useOrg(id);
  const me = useMe();
  const friends = useFriends();
  const [rep, setRep] = useState(false);
  const [busy, setBusy] = useState(false);
  const status = useQuery({ queryKey: ["org", id, "myStatus"], queryFn: () => api.myOrgStatus(id) });
  const rush = useQuery({ queryKey: ["org", id, "myRush"], queryFn: () => api.myRush(id) });
  if (!q.data) return <Screen title=""><Loading /></Screen>;
  const { org: o, members, events } = q.data;
  const mine = members.find((m) => m.user?.id === me.data?.id);
  const fids = new Set((friends.data ?? []).map((f) => f.id));
  const friendMembers = members.filter((m) => fids.has(m.user?.id));
  const officers = members.filter((m) => m.role !== "member");

  const join = async () => {
    setBusy(true);
    try {
      if (mine) { await api.leaveOrg(o.id); toast("you left " + o.name); }
      else { const st = await api.joinOrg(o.id); toast(st === "requested" ? "request sent" : "you're in · the chat is in social"); }
      q.refetch(); status.refetch();
    } catch (e) { toast(friendlyError(e)); } finally { setBusy(false); }
  };

  return (
    <SheetScreen pad={false}>
      <Hero height={124} photo={BANNERS.campus}>
        <Row style={{ justifyContent: "space-between" }}>
          <Pressable accessibilityLabel="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/campus"))} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(255,251,242,0.28)", alignItems: "center", justifyContent: "center" }}><Icon name="back" size={19} color="#FFFBF2" /></Pressable>
          <Pressable accessibilityLabel="Report" onPress={() => setRep(true)} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(255,251,242,0.28)", alignItems: "center", justifyContent: "center" }}><Icon name="flag" size={17} color="#FFFBF2" /></Pressable>
        </Row>
      </Hero>
      <View style={{ paddingHorizontal: 16, marginTop: -30, gap: 14 }}>
      <Row style={{ alignItems: "flex-end" }}>
        <View style={{ borderRadius: 22, borderWidth: 4, borderColor: c.bg }}><Avatar name={o.name} path={o.logo_path} size={76} square bg={o.color} /></View>
        <View style={{ flex: 1, height: 50, justifyContent: "flex-end" }}>
          <Row gap={6}><T size={20} weight="display" asis lines={1} style={{ flexShrink: 1 }}>{o.name}</T>{o.kind === "official" ? <VerifiedBadge size={17} /> : null}</Row>
          <T size={13} color={c.muted2}>{o.category}{o.status === "pending" ? " · in review" : ""}</T>
        </View>
      </Row>
      {o.tagline ? <T size={15} asis>{o.tagline}</T> : null}
      <Card>
        <Row>
          <Icon name="people" color={c.muted2} />
          <T size={15} weight="black" style={{ flex: 1 }}>{members.length} members</T>
          {friendMembers.length ? <Row gap={6}><Faces names={friendMembers.map((m) => m.user.full_name)} paths={friendMembers.map((m) => m.user.avatar_path)} size={24} /><T size={13} weight="bold" asis color={c.muted2}>{friendMembers[0].user.full_name.split(" ")[0]}{friendMembers.length > 1 ? ` +${friendMembers.length - 1}` : ""}</T></Row> : null}
        </Row>
      </Card>
      <Button label={mine ? "leave" : status.data === "invited" ? "accept invite" : status.data === "requested" ? "request sent" : o.join_policy === "request" ? "ask to join" : o.join_policy === "invite" ? "invite only" : "join"} kind={mine ? "outline" : "ink"} loading={busy} disabled={!mine && (status.data === "requested" || (o.join_policy === "invite" && status.data !== "invited"))} onPress={join} />
      <Row gap={8}>
        <FollowButton kind="org" id={o.id} />
        <Button small kind="soft" icon="chat" label="message" style={{ flex: 1 }} onPress={async () => {
          const officer = members.find((m: any) => m.role === "owner") ?? members.find((m: any) => m.role === "officer");
          if (!officer) { toast("no officers to message yet"); return; }
          try { router.push(`/chat/${await api.startDm(officer.user.id)}`); } catch (e) { toast(friendlyError(e)); }
        }} />
        <Button small kind="soft" icon="share" label="share" style={{ flex: 1 }} onPress={() => Share.share({ message: `${o.name} on rally · https://${process.env.EXPO_PUBLIC_DOMAIN}/org/${o.id}` }).catch(() => {})} />
      </Row>
      {o.kind === "greek" && !mine ? (
        <Card>
          <T size={13} weight="black" color={c.muted2}>rush</T>
          {rush.data === "bid" ? (
            <>
              <T size={18} weight="display" asis>you got a bid from {o.name}</T>
              <Row>
                <Button kind="outline" label="decline" style={{ flex: 1 }} onPress={async () => { try { await api.rushRespond(o.id, false); rush.refetch(); } catch (e) { toast(friendlyError(e)); } }} />
                <Button label="accept" style={{ flex: 1 }} onPress={async () => { try { await api.rushRespond(o.id, true); toast("welcome · the chapter chat is in social"); q.refetch(); rush.refetch(); } catch (e) { toast(friendlyError(e)); } }} />
              </Row>
            </>
          ) : rush.data === "invited" ? <T size={15} weight="bold" asis>you're invited to their rush events · watch for them in your feed</T>
            : rush.data === "interested" ? (
            <>
              <T size={15} weight="bold">you're on their list · only the chapter's officers can see that</T>
              <T size={13} weight="black" color={c.muted2} onPress={async () => { try { await api.rushWithdraw(o.id); rush.refetch(); } catch (e) { toast(friendlyError(e)); } }}>take me off</T>
            </>
          ) : rush.data === "declined" ? <T size={14} color={c.muted2}>rush with this chapter has closed for you</T>
            : (
            <>
              <T size={14} asis>interested in {o.name}? let them know. only the chapter's officers see who signed up.</T>
              <Button kind="soft" label="i'm interested" onPress={async () => { try { await api.rushSignUp(o.id); toast("you're on their list"); rush.refetch(); } catch (e) { toast(friendlyError(e)); } }} />
            </>
          )}
        </Card>
      ) : null}
      {mine ? <Button kind="outline" icon="poll" label="elections" onPress={() => router.push(`/org/elections/${o.id}`)} /> : null}
      {mine ? <Button kind="outline" icon="box" label={mine.role === "member" ? "meeting notes" : "notes & handoff binder"} onPress={() => router.push(`/org/notes/${o.id}`)} /> : null}
      {mine && mine.role !== "member" ? <Row><Button kind="soft" icon="tool" label="manage" style={{ flex: 1 }} onPress={() => router.push(`/org/manage/${o.id}`)} /><Button kind="soft" icon="poll" label="dashboard" style={{ flex: 1 }} onPress={() => router.push(`/organize/${o.id}`)} /></Row> : null}
      {o.about ? <View style={{ gap: 4 }}><T size={13} weight="black" color={c.muted2}>about</T><T size={15} asis>{o.about}</T></View> : null}
      <T size={13} weight="black" color={c.muted2}>coming up</T>
      {events.map((e) => (
        <Pressable key={e.id} onPress={() => router.push(`/event/${e.id}`)} style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: 14, backgroundColor: c.card }}>
          <View style={{ flex: 1 }}><T size={15} weight="black" asis>{e.title}</T><T size={12.5} color={c.muted2} asis>{when(e.starts_at)}{e.location_name ? " · " + e.location_name : ""}</T></View>
          <Icon name="chevron" size={14} color={c.muted} />
        </Pressable>
      ))}
      {!events.length ? <T size={14} color={c.muted2}>nothing scheduled yet</T> : null}
      <Row><T size={13} weight="black" color={c.muted2} style={{ flex: 1 }}>board</T>{mine && mine.role !== "member" ? <Pressable accessibilityLabel="New board post" hitSlop={8} onPress={() => setBoardOpen(true)}><T size={13} weight="bold" color={c.roseInk}>new post</T></Pressable> : null}</Row>
      {(board.data ?? []).map((bp: any) => (
        <Pressable key={bp.id} onPress={() => router.push(`/post/${bp.id}`)} style={({ pressed }) => ({ padding: 12, borderRadius: 16, backgroundColor: pressed ? c.warm : c.card, borderWidth: 1, borderColor: c.div, gap: 3 })}>
          {bp.title ? <T size={15} weight="black" asis>{bp.title}</T> : null}
          {bp.body ? <T size={14} asis lines={3}>{bp.body}</T> : null}
          <T size={11.5} color={c.faint} asis>{bp.author?.full_name?.split(" ")[0] ?? "officer"} · {when(bp.created_at)}</T>
        </Pressable>
      ))}
      {!(board.data ?? []).length ? <T size={14} color={c.muted2}>announcements from the officers show up here</T> : null}
      <Sheet open={boardOpen} onClose={() => setBoardOpen(false)} title="new board post" sub="everyone at your school can see it, and it lands in the feed">
        <Field value={bTitle} onChangeText={setBTitle} placeholder="title · optional" maxLength={120} />
        <Field value={bBody} onChangeText={setBBody} placeholder="what do you want people to know?" maxLength={2000} multiline />
        <Button label="post" disabled={!bBody.trim()} onPress={async () => { try { await api.postToOrg(o.id, bTitle, bBody); setBTitle(""); setBBody(""); setBoardOpen(false); board.refetch(); toast("posted to the board"); } catch (e) { toast(friendlyError(e)); } }} />
      </Sheet>
      <T size={13} weight="black" color={c.muted2}>officers</T>
      {officers.map((m) => (
        <Pressable key={m.user.id} onPress={() => router.push(`/u/${m.user.id}`)} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Avatar name={m.user.full_name} path={m.user.avatar_path} size={36} />
          <T size={15} weight="bold" asis style={{ flex: 1 }}>{m.user.full_name}</T>
          <T size={12.5} color={c.muted2}>{m.title ?? m.role}</T>
        </Pressable>
      ))}
      </View>
      <ReportSheet target={rep ? { type: "org", id: o.id, name: o.name } : null} onClose={() => setRep(false)} />
    </SheetScreen>
  );
}
