// A threads channel: a list of conversations, each with a title and its own replies (rides, gear, housing
// questions). Opening one shows the first post, the latest replies with the earlier ones tucked away, and a reply box.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { FlatList, Pressable, TextInput, View } from "react-native";
import * as api from "@/lib/api";
import { ago } from "@/lib/format";
import { friendlyError } from "@/lib/supabase";
import { fonts, useColors, rad } from "@/lib/theme";
import { Icon } from "./Icon";
import { Avatar, Button, Field, Row, Sheet, T, useToast } from "./ui";

const shortName = (n?: string | null) => { const [a, b] = (n ?? "someone").split(" "); return b ? `${a} ${b[0]}` : a; };
const WEEK = 7 * 864e5;

export function ForumView({ threadId, openPost, startNew, myId, canModerate }: { threadId: string; openPost?: string; startNew?: boolean; myId: string; canModerate?: boolean }) {
  const c = useColors();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["forum", threadId], queryFn: () => api.forumPosts(threadId) });
  const [open, setOpen] = useState<string | null>(openPost ?? null);
  const [starting, setStarting] = useState(!!startNew);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  useEffect(() => { if (openPost) setOpen(openPost); }, [openPost]);
  const posts = q.data ?? [];
  const live = posts.filter((p) => Date.now() - new Date(p.last_reply_at).getTime() < WEEK);
  const archived = posts.filter((p) => Date.now() - new Date(p.last_reply_at).getTime() >= WEEK);
  const [showOld, setShowOld] = useState(false);
  const start = async () => {
    try { const id = await api.startForumPost(threadId, title.trim(), body.trim()); setStarting(false); setTitle(""); setBody(""); await q.refetch(); setOpen(id); qc.invalidateQueries({ queryKey: ["threads"] }); }
    catch (e) { toast(friendlyError(e)); }
  };
  const row = (p: api.ForumPost, dim?: boolean) => (
    <Pressable key={p.id} onPress={() => setOpen(p.id)} style={({ pressed }) => ({ flexDirection: "row", alignItems: "flex-start", gap: 12, paddingVertical: 12, paddingHorizontal: 12, borderRadius: rad.md, backgroundColor: pressed ? c.press : "transparent", opacity: dim ? 0.6 : 1 })}>
      <View style={{ marginTop: 2 }}><Icon name="chat" size={18} color={c.muted} /></View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <T size={16} weight="bold" asis lines={2}>{p.title}</T>
        <T size={12.5} color={c.muted2}>{p.replies} {p.replies === 1 ? "reply" : "replies"} · {ago(p.last_reply_at)}{dim ? " · archived" : ""}</T>
      </View>
    </Pressable>
  );
  return (
    <View style={{ flex: 1 }}>
      <FlatList
        data={live}
        keyExtractor={(p) => p.id}
        contentContainerStyle={{ padding: 8, paddingBottom: 120 }}
        ListHeaderComponent={
          <Row style={{ paddingHorizontal: 12, paddingTop: 8, paddingBottom: 4 }}>
            <T size={13.5} weight="bold" color={c.muted2} style={{ flex: 1 }}>threads</T>
            <Pressable accessibilityRole="button" onPress={() => setStarting(true)} hitSlop={8} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 4, opacity: pressed ? 0.8 : 1 })}><Icon name="plus" size={13} color={c.ink} stroke={2.6} /><T size={14} weight="bold">new</T></Pressable>
          </Row>
        }
        ListEmptyComponent={q.isLoading ? undefined : (
          <View style={{ alignItems: "center", gap: 6, paddingTop: 50, paddingHorizontal: 30 }}>
            <Icon name="chat" size={26} color={c.muted} />
            <T size={16} weight="black" center>start the first thread</T>
            <T size={13.5} color={c.muted2} center>a ride, something to sell, a question for everyone · each thread keeps its own replies</T>
            <Button small label="new thread" onPress={() => setStarting(true)} style={{ marginTop: 8 }} />
          </View>
        )}
        renderItem={({ item }) => row(item)}
        ListFooterComponent={archived.length ? (
          <View>
            <T size={13} weight="bold" color={c.muted2} style={{ paddingHorizontal: 12, paddingTop: 12 }} onPress={() => setShowOld(!showOld)}>{showOld ? "hide archived" : `${archived.length} archived · no replies for a week`}</T>
            {showOld ? archived.map((p) => row(p, true)) : null}
          </View>
        ) : undefined}
      />
      <Sheet open={starting} onClose={() => setStarting(false)} title="new thread" sub="it archives after a week with no replies">
        <Field value={title} onChangeText={setTitle} placeholder="what's it about? e.g. ride to the slopes saturday" maxLength={120} />
        <Field value={body} onChangeText={setBody} placeholder="details (optional)" maxLength={2000} multiline />
        <Button label="start thread" disabled={title.trim().length < 2} onPress={start} />
      </Sheet>
      <ForumThread post={posts.find((p) => p.id === open) ?? null} onClose={() => setOpen(null)} myId={myId} canModerate={canModerate} onChange={() => q.refetch()} />
    </View>
  );
}

function ForumThread({ post, onClose, myId, canModerate, onChange }: { post: api.ForumPost | null; onClose: () => void; myId: string; canModerate?: boolean; onChange: () => void }) {
  const c = useColors();
  const toast = useToast();
  const r = useQuery({ queryKey: ["forumReplies", post?.id], queryFn: () => api.forumReplies(post!.id), enabled: !!post });
  const [all, setAll] = useState(false);
  const [draft, setDraft] = useState("");
  useEffect(() => { setAll(false); setDraft(""); }, [post?.id]);
  const replies = r.data ?? [];
  const shown = all ? replies : replies.slice(-3);
  const send = async () => {
    const b = draft.trim(); if (!b || !post) return;
    setDraft("");
    try { await api.replyForumPost(post.id, b); r.refetch(); onChange(); } catch (e) { toast(friendlyError(e)); setDraft(b); }
  };
  const mine = post?.author?.id === myId;
  return (
    <Sheet open={!!post} onClose={onClose} max="92%" footer={
      <Row gap={8} style={{ marginHorizontal: 14, minHeight: 52, paddingLeft: 16, paddingRight: 6, borderRadius: rad.lg, backgroundColor: c.soft }}>
        <TextInput maxFontSizeMultiplier={1.3} value={draft} onChangeText={setDraft} placeholder="reply to the thread" placeholderTextColor={c.ph} maxLength={2000} multiline style={{ flex: 1, fontSize: 16, color: c.ink, fontFamily: fonts.body, paddingVertical: 12 }} />
        <Pressable accessibilityLabel="Send reply" disabled={!draft.trim()} onPress={send} style={{ width: 34, height: 34, borderRadius: rad.md, alignItems: "center", justifyContent: "center", backgroundColor: draft.trim() ? c.tanInk : "transparent", transform: [{ rotate: "-90deg" }] }}><Icon name="arrow" size={17} color={draft.trim() ? c.bg : c.faint} stroke={2.3} /></Pressable>
      </Row>
    }>
      {post ? (
        <>
          <View style={{ gap: 3 }}>
            <T size={22} weight="display" asis>{post.title}</T>
            <T size={12.5} color={c.muted2} asis>started by {(post.author?.full_name ?? "someone").split(" ")[0].toLowerCase()} · {ago(post.created_at)} · archives after a week with no replies</T>
          </View>
          <Row gap={12} style={{ alignItems: "flex-start", paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: c.div }}>
            <Avatar name={post.author?.full_name ?? "?"} path={post.author?.avatar_path} id={post.author?.id} size={40} />
            <View style={{ flex: 1, gap: 2 }}>
              <T size={15} weight="bold" asis>{shortName(post.author?.full_name)}</T>
              <T size={15.5} asis>{post.body || post.title}</T>
            </View>
          </Row>
          {replies.length > 3 && !all ? <T size={13.5} weight="bold" color={c.muted2} center onPress={() => setAll(true)}>{replies.length - 3} earlier {replies.length - 3 === 1 ? "reply" : "replies"}</T> : null}
          {!replies.length && r.isSuccess ? <T size={13.5} color={c.muted2} center>no replies yet · be the first</T> : null}
          {shown.map((x) => (
            <Row key={x.id} gap={12} style={{ alignItems: "flex-start" }}>
              <Avatar name={x.author?.full_name ?? "?"} path={x.author?.avatar_path} id={x.author?.id} size={34} />
              <View style={{ flex: 1, gap: 1 }}>
                <Row gap={8} style={{ alignItems: "baseline" }}><T size={14.5} weight="bold" asis>{shortName(x.author?.full_name)}</T><T size={11.5} color={c.faint}>{ago(x.created_at)}</T></Row>
                <T size={15} asis>{x.body}</T>
              </View>
            </Row>
          ))}
          {mine || canModerate ? <T size={12.5} weight="bold" color={c.danger} center style={{ marginTop: 8 }} onPress={async () => { try { await api.removeForumPost(post.id); onClose(); onChange(); toast("thread removed"); } catch (e) { toast(friendlyError(e)); } }}>remove this thread</T> : null}
        </>
      ) : null}
    </Sheet>
  );
}
