// Part of the data layer (see ../api.ts, which re-exports everything here). Split out of one 2,600-line file on Dec 20.
import { track } from "../track";
import { supabase } from "../supabase";
import { keepTo } from "./admin";
import { card, check, uid } from "./core";
import type { Message, Profile } from "./core";
import { DROP_PROMPTS, rj } from "./feed";


// ---------- chat ----------
export type ThreadRow = { id: string; kind: string; /** an org's photos channel: opened from its "photos" row, not listed with the chats */ photos?: boolean; class_year?: number | null; icon?: string | null; created_by?: string | null; /** a plan's own chat: leaves your messages after this, unless kept */ fades_at?: string | null; forum?: boolean; category?: string | null; position?: number; officers_only?: boolean; name: string | null; org_id: string | null; task_id: string | null; home_id?: string | null; project?: boolean; org_ids?: string[]; last_message_at: string; members: { user: Pick<Profile, "id" | "full_name" | "avatar_path">; share_location?: boolean }[]; last?: Message | null; unread: boolean; last_read_at?: string;
  /** pinned to the top of my chats */ pinned?: boolean;
  /** I turned its alerts off: a small crossed bell shows on its row */ muted?: boolean;
  /** a message request to me that i haven't answered */ request?: boolean;
  /** i messaged them and they haven't accepted yet */ pending?: boolean;
  /** the chat began as a question about this task */ about_task?: string | null; about?: { status: string; claimer_id: string | null; poster_id: string } | null };
export const setChatLocation = async (t: string, on: boolean) => check(await supabase.rpc("set_chat_location", { t, on_: on }));
export const chatKeep = async (t: string) => check(await supabase.rpc("chat_keep", { t }));
export async function threads(): Promise<ThreadRow[]> {
  const me_ = await uid();
  const rows = check(await supabase.from("thread_members").select(`last_read_at, pinned, muted, request, thread:threads(id, school_id, kind, forum, name, org_id, task_id, home_id, project, org_ids, about_task, category, position, officers_only, photos, about:tasks!threads_about_task_fkey(status, claimer_id, poster_id), last_message_at, fades_at, members:thread_members(request, share_location, user:profiles(${card})))`).eq("user_id", me_)) as any[];
  // a person who left, was blocked, or isn't visible right now comes back empty; leave them out
  const sch = await keepTo();
  const ts = rows.filter((r) => r.thread && (!sch || r.thread.school_id === sch) && !(r.thread.fades_at && new Date(r.thread.fades_at) < new Date())).map((r) => ({ ...r.thread, members: (r.thread.members ?? []).filter((m: any) => m.user), unread: new Date(r.thread.last_message_at) > new Date(r.last_read_at), last_read_at: r.last_read_at, pinned: r.pinned, muted: !!r.muted, request: !!r.request, pending: r.thread.kind === "dm" && (r.thread.members ?? []).some((m: any) => m.user && m.user.id !== me_ && m.request) })) as ThreadRow[];
  const lasts = await Promise.all(ts.map((t) => supabase.from("messages").select("*").eq("thread_id", t.id).order("created_at", { ascending: false }).limit(1).maybeSingle()));
  ts.forEach((t, i) => (t.last = lasts[i].data as Message | null));
  return ts.sort((a, b) => b.last_message_at.localeCompare(a.last_message_at));
}
export async function thread(id: string) {
  const me_ = await uid();
  const t = check(await supabase.from("threads").select(`*, members:thread_members(request, user_id, share_location, user:profiles(${card}))`).eq("id", id).single()) as ThreadRow;
  const ms = (t.members ?? []) as any[];
  return { ...t, members: ms.filter((m) => m.user), request: ms.some((m) => m.user_id === me_ && m.request), pending: t.kind === "dm" && ms.some((m) => m.user_id !== me_ && m.request) };
}
export async function messages(threadId: string, before?: string) {
  // an unsent message comes back as an empty placeholder ("Ethan unsent a message"); other removed ones stay out
  let q = supabase.from("messages").select("*, reactions:message_reactions(user_id, reaction)").eq("thread_id", threadId).or("deleted_at.is.null,meta->>unsent.eq.true").order("created_at", { ascending: false }).limit(50);
  if (before) q = q.lt("created_at", before);
  return (check(await q) as Message[]).reverse();
}
/** Sends a chat message and gives back the saved row. `signal` lets the caller give up on a connection that has
 *  gone quiet (the request is cancelled, so a later retry can't post it twice). */
export async function sendMessage(threadId: string, body: string, imagePath?: string, replyTo?: string | null, signal?: AbortSignal) {
  track("message_sent", { photo: !!imagePath, reply: !!replyTo });
  let q = supabase.from("messages").insert({ thread_id: threadId, sender_id: await uid(), kind: imagePath ? "photo" : "text", body: body || null, image_path: imagePath ?? null, reply_to: replyTo ?? null }).select("*");
  if (signal) q = q.abortSignal(signal);
  return (check(await q) as Message[] | null)?.[0] ?? null;
}
export const createProject = async (name: string, people: string[], orgs: string[]) => check(await supabase.rpc("create_project", { project_name: name, people, orgs })) as string;
export const linkProjectOrg = async (t: string, o: string, on: boolean) => check(await supabase.rpc("link_project_org", { t, o, on_: on }));
export const renameProject = async (t: string, name: string) => check(await supabase.rpc("rename_project", { t, new_name: name }));
export const joinProject = async (t: string) => check(await supabase.rpc("join_project", { t }));
export type OrgProject = { id: string; name: string; last_message_at: string; people: number; mine: boolean; orgs: { id: string; name: string; logo_path: string | null; color: string }[] | null };
export const orgProjects = async (o: string) => (check(await supabase.rpc("org_projects", { o })) ?? []) as OrgProject[];
export const pinnedMessages = async (threadId: string) => check(await supabase.from("messages").select("*").eq("thread_id", threadId).not("pinned_at", "is", null).is("deleted_at", null).order("pinned_at", { ascending: false }).limit(20)) as Message[];
export const pinMessage = async (m: string, on: boolean) => check(await supabase.rpc("pin_message", { m, on_: on }));

// ---------- chat extras ----------
export type Reaction = "like" | "love" | "laugh" | "wow" | "sad" | "yes" | "no" | "fire" | "party" | "eyes";
export const react = async (messageId: string, reaction: Reaction) => check(await supabase.rpc("react", { m: messageId, r: reaction }));
export const unsendMessage = async (messageId: string) => check(await supabase.rpc("unsend_message", { m: messageId }));
export type ChecklistItem = { id: string; body: string; position: number; assignee: string | null; done_by: string | null; done_at: string | null };
export type Checklist = { id: string; thread_id: string; title: string; created_by: string | null; items: ChecklistItem[] };
export async function checklist(id: string) {
  const l = check(await supabase.from("checklists").select("id, thread_id, title, created_by, items:checklist_items(id, body, position, assignee, done_by, done_at)").eq("id", id).single()) as Checklist;
  l.items = [...(l.items ?? [])].sort((a, b) => a.position - b.position);
  return l;
}
export const createChecklist = async (threadId: string, title: string, items: string[]) => check(await supabase.rpc("create_checklist", { t: threadId, title, items })) as string;
export const checklistAdd = async (listId: string, body: string) => check(await supabase.rpc("checklist_add", { l: listId, body })) as string;
export const checklistToggle = async (itemId: string) => check(await supabase.rpc("checklist_toggle", { i: itemId }));
export const checklistAssign = async (itemId: string, who: string | null) => check(await supabase.rpc("checklist_assign", { i: itemId, who }));
export const checklistRemove = async (itemId: string) => check(await supabase.rpc("checklist_remove", { i: itemId }));
/** A message as plain words: mentions (<@id>) become @first name. */
export function plainMentions(body: string | null | undefined, people: { id: string; full_name: string }[]) {
  if (!body) return body ?? "";
  return body.replace(/<@([0-9a-f-]{36})>/g, (_, id) => "@" + ((people.find((p) => p.id === id)?.full_name ?? "someone").split(" ")[0]));
}
export type Poll = { id: string; question: string; options: string[]; multi: boolean; closed_at: string | null; created_by: string | null; votes: { user_id: string; option_idx: number }[] };
export async function poll(id: string) {
  return check(await supabase.from("polls").select("*, votes:poll_votes(user_id, option_idx)").eq("id", id).single()) as Poll;
}
export const createPoll = async (threadId: string, question: string, options: string[], multi = false) => check(await supabase.rpc("create_poll", { t: threadId, question, options, multi })) as string;
export const votePoll = async (pollId: string, idx: number) => check(await supabase.rpc("vote_poll", { p: pollId, idx }));
export const closePoll = async (pollId: string) => check(await supabase.rpc("close_poll", { p: pollId }));
export const shareEvent = async (threadId: string, eventId: string) => check(await supabase.rpc("share_event", { t: threadId, e: eventId }));

// ---------- chat folders + wrapped (added in a later database update; quiet until it's applied) ----------
/** My folder for each chat: thread id -> folder name. */
export async function chatFolders(): Promise<Record<string, string>> {
  const r = await supabase.from("thread_members").select("thread_id, folder").eq("user_id", await uid()).not("folder", "is", null);
  if (r.error) return {};
  return Object.fromEntries((r.data as { thread_id: string; folder: string }[]).map((x) => [x.thread_id, x.folder]));
}
export async function setChatFolder(threadId: string, folder: string | null) {
  check(await supabase.from("thread_members").update({ folder }).eq("thread_id", threadId).eq("user_id", await uid()));
}
export async function setChatPinned(threadId: string, pinned: boolean) {
  check(await supabase.from("thread_members").update({ pinned }).eq("thread_id", threadId).eq("user_id", await uid()));
}
export type Wrapped = { year: number; events: number; checked_in: number; hosted: number; tasks_done: number; tasks_posted: number; earned_cents: number; messages: number; friends: number; orgs: number; pins: number; top_org: string | null; top_org_events: number | null };
export async function wrapped(): Promise<Wrapped | null> {
  const r = await supabase.rpc("my_wrapped");
  return r.error ? null : (r.data as Wrapped);
}
// ---------- threads: channels where each conversation has a title and its own replies ----------
export type ForumPost = { id: string; thread_id: string; title: string; body: string | null; replies: number; last_reply_at: string; created_at: string; author: { id: string; full_name: string; avatar_path: string | null } | null };
export type ForumReply = { id: string; body: string; created_at: string; author: { id: string; full_name: string; avatar_path: string | null } | null };
export async function forumPosts(threadId: string) {
  return ((await supabase.from("forum_posts").select(`id, thread_id, title, body, replies, last_reply_at, created_at, author:profiles!forum_posts_author_id_fkey(${card})`).eq("thread_id", threadId).is("deleted_at", null).order("last_reply_at", { ascending: false }).limit(60)).data ?? []) as unknown as ForumPost[];
}
export async function forumReplies(postId: string) {
  return ((await supabase.from("forum_replies").select(`id, body, created_at, author:profiles!forum_replies_author_id_fkey(${card})`).eq("post_id", postId).is("deleted_at", null).order("created_at")).data ?? []) as unknown as ForumReply[];
}
export const myClassThreads = async () => { const r = await supabase.rpc("my_class_threads"); return r.error ? null : (r.data as string | null); };
export const startForumPost = async (threadId: string, title: string, body?: string) => check(await supabase.rpc("start_forum_post", { t: threadId, title, body: body ?? null })) as string;
export const replyForumPost = async (postId: string, body: string) => check(await supabase.rpc("reply_forum_post", { p: postId, body })) as string;
export const removeForumPost = async (postId: string) => check(await supabase.rpc("remove_forum_post", { p: postId }));
export const createForumChannel = async (orgId: string, name: string) => check(await supabase.rpc("create_forum_channel", { o: orgId, channel_name: name })) as string;
export const votePostPoll = async (postId: string, idx: number) => check(await supabase.rpc("vote_post_poll", { p: postId, idx }));
export const reactPost = async (postId: string, emoji: string) => check(await supabase.rpc("react_post", { p: postId, e: emoji }));
export const postToOrg = async (orgId: string, title: string, body: string) => check(await supabase.rpc("post_to_org", { o: orgId, t: title, b: body })) as string;
export const handOverOrg = async (orgId: string, to: string) => check(await supabase.rpc("hand_over_org", { o: orgId, to_user: to }));
/** The last week of drops: each day's prompt, what you said, and how many friends answered. */
export async function dropWeek() {
  const me_ = await uid();
  const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" });
  const days = Array.from({ length: 7 }, (_, i) => new Date(Date.now() - (i + 1) * 864e5));
  const r = await supabase.from("drop_answers").select("user_id, body, day").in("day", days.map((d) => fmt.format(d)));
  const rows = (r.data ?? []) as { user_id: string; body: string; day: string }[];
  const [asked, ours] = await Promise.all([supabase.from("drop_days").select("day, body").in("day", days.map((d) => fmt.format(d))), supabase.from("drop_school_days").select("day, body").in("day", days.map((d) => fmt.format(d)))]);
  const askedBy = new Map(((asked.data ?? []) as { day: string; body: string }[]).map((x) => [x.day, x.body]));
  for (const x of (ours.data ?? []) as { day: string; body: string }[]) if (!/photo of the week/.test(askedBy.get(x.day) ?? "")) askedBy.set(x.day, x.body);
  return days.map((d) => {
    const day = fmt.format(d);
    const doy = Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 0)) / 864e5);
    const of = rows.filter((x) => x.day === day);
    return { day, date: d, prompt: askedBy.get(day) ?? DROP_PROMPTS[doy % DROP_PROMPTS.length], mine: of.find((x) => x.user_id === me_)?.body ?? null, others: of.filter((x) => x.user_id !== me_).length };
  });
}

// ---------- asks in chats ----------
export type AskPerson = { id: string; full_name: string; avatar_path: string | null };
export type Ask = { id: string; thread_id: string; message_id: string; ends_at: string; created_at: string; nudged_at: string | null; body: string | null; asker: AskPerson; mine: boolean;
  my_answer: "done" | "cant" | "replied" | null; need_me: boolean; answered: (AskPerson & { answer: "done" | "cant" | "replied" })[]; waiting: AskPerson[]; thread_name?: string };
export const threadAsks = (t: string) => rj<Ask[]>("thread_asks", { t }).then((x) => x ?? []);
export const asksWaiting = async () => (((await supabase.rpc("asks_waiting")).data ?? []) as Ask[]);
export const askMake = (m: string, ends?: string | null) => rj<string>("ask_make", { m, ends: ends ?? null });
export const askAnswer = (a: string, ans: "done" | "cant") => rj<void>("ask_answer", { a, ans });
export const askNudge = (a: string) => rj<number>("ask_nudge", { a });
export const askEnd = (a: string) => rj<void>("ask_end", { a });
export const threadCatchup = (t: string, since: string) => rj<{ messages: number; asks: number } | null>("thread_catchup", { t, since });

// ---------- games in chats ----------
export type GamePlayer = { id: string; full_name: string; avatar_path: string | null; run: number | null };
export type Game = { id: string; kind: "connect4" | "tictactoe" | "goose"; board: string; turn: string | null; winner: string | null; loser: string | null; draw: boolean; stake: string | null; finished: boolean; started_by: string; moves: number; players: GamePlayer[]; going: number };
export const gameGet = async (g: string) => (((await supabase.rpc("game_get", { g })).data ?? null) as Game | null);
export const gameStart = (t: string, kind: Game["kind"], opponent?: string | null, stake?: string | null) => rj<string>("game_start", { t, kind_: kind, opponent: opponent ?? null, stake_: stake ?? null });
export const gameMove = (g: string, cell: number) => rj<{ board: string; result: string | null }>("game_move", { g, cell });
export const gooseRun = (g: string) => rj<number>("goose_run", { g });
export const gooseFinish = (g: string) => rj<void>("goose_finish", { g });
export const gamesMyTurn = async () => (((await supabase.rpc("games_my_turn")).data ?? []) as string[]);

// ---------- albums for a chat: everyone in the chat is in the album ----------
export type ChatAlbum = { id: string; thread_id: string; title: string; starts_on?: string | null; ends_on?: string | null; /** it lives somewhere else (google photos), and this is the way there */ link?: string | null; created_by: string; created_at: string; count: number; cover: string[]; who: { id: string; full_name: string; avatar_path: string | null }[] };
export type ChatAlbumPhoto = { id: string; path: string; added_by: string; created_at: string; folder?: string | null };
/** Every album in the chats you're in (or just one chat's), newest first, with a few photos for the cover. */
export async function chatAlbums(threadId?: string): Promise<ChatAlbum[]> {
  let q = supabase.from("chat_albums").select(`id, thread_id, title, starts_on, ends_on, link, created_by, created_at, photos:chat_album_photos(path, created_at, by:profiles!chat_album_photos_added_by_fkey(${card}))`).order("created_at", { ascending: false }).limit(60);
  if (threadId) q = q.eq("thread_id", threadId);
  const rows = (check(await q) ?? []) as any[];
  return rows.map((r) => {
    const ph = ((r.photos ?? []) as any[]).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    const who: ChatAlbum["who"] = [];
    for (const p of ph) if (p.by && !who.some((w) => w.id === p.by.id)) who.push(p.by);
    return { id: r.id, thread_id: r.thread_id, title: r.title, starts_on: r.starts_on, ends_on: r.ends_on, link: r.link, created_by: r.created_by, created_at: r.created_at, count: ph.length, cover: ph.slice(0, 4).map((p) => p.path as string), who };
  });
}
export const chatAlbum = async (id: string) => check(await supabase.from("chat_albums").select("id, thread_id, title, starts_on, ends_on, link, created_by, created_at").eq("id", id).maybeSingle()) as { id: string; thread_id: string; title: string; starts_on: string | null; ends_on: string | null; link: string | null; created_by: string; created_at: string } | null;
export const chatAlbumPhotos = async (id: string) => (check(await supabase.from("chat_album_photos").select("id, path, added_by, created_at, folder").eq("album_id", id).order("created_at", { ascending: false }).limit(500)) ?? []) as ChatAlbumPhoto[];
export type AlbumInfo = { title: string; starts_on?: string | null; ends_on?: string | null; link?: string | null };
const albumRow = (x: AlbumInfo) => ({ title: x.title.trim().slice(0, 60), starts_on: x.starts_on ?? null, ends_on: x.ends_on ?? null, link: x.link?.trim() || null });
export const saveChatAlbum = async (id: string, x: AlbumInfo) => { check(await supabase.from("chat_albums").update(albumRow(x)).eq("id", id)); };
export const keepsAlbum = async (id: string) => !!(await supabase.rpc("keeps_album", { a: id })).data;
export const albumFolder = async (ids: string[], folder: string | null) => { check(await supabase.from("chat_album_photos").update({ folder }).in("id", ids)); };
export const deleteAlbumPhotos = async (ids: string[]) => { check(await supabase.from("chat_album_photos").delete().in("id", ids)); };
/** the photos channel says who added to what. no-op in any other chat */
export const albumSaid = async (id: string, n: number) => { await supabase.rpc("album_said", { a: id, n }); };
export const messageAlbum = async (message: string, album: string) => { await supabase.rpc("message_album", { m: message, a: album }); };
export const createChatAlbum = async (threadId: string, info: string | AlbumInfo) => (check(await supabase.from("chat_albums").insert({ thread_id: threadId, ...albumRow(typeof info === "string" ? { title: info } : info) }).select("id").single()) as { id: string }).id;
export const addChatAlbumPhoto = async (albumId: string, path: string) => { check(await supabase.from("chat_album_photos").insert({ album_id: albumId, path })); };
export const deleteChatAlbumPhoto = async (id: string) => { check(await supabase.from("chat_album_photos").delete().eq("id", id)); };
export const deleteChatAlbum = async (id: string) => { check(await supabase.from("chat_albums").delete().eq("id", id)); };
/** Every picture shared in an org's channels that all its members can see, newest first. */
export type OrgPhoto = { id: string; sender_id: string; image_path: string; created_at: string; thread_id: string; sender: { id: string; full_name: string; avatar_path: string | null } | null; thread: { name: string | null; photos: boolean } };
export const orgPhotos = async (o: string) => (check(await supabase.from("messages").select(`id, sender_id, image_path, created_at, thread_id, sender:profiles!messages_sender_id_fkey(${card}), thread:threads!messages_thread_id_fkey!inner(name, photos, org_id, officers_only)`)
  .eq("kind", "photo").is("deleted_at", null).not("image_path", "is", null).eq("thread.org_id", o).eq("thread.officers_only", false).order("created_at", { ascending: false }).limit(240)) ?? []) as unknown as OrgPhoto[];
export const orgPhotosChannel = async (o: string) => check(await supabase.rpc("org_photos_channel", { o })) as string;
/** Links to private album pictures, good for an hour. */
export async function albumUrls(paths: string[]): Promise<Record<string, string>> {
  if (!paths.length) return {};
  const { data } = await supabase.storage.from("chat").createSignedUrls(paths, 3600);
  const out: Record<string, string> = {};
  for (const d of data ?? []) if (d.path && d.signedUrl) out[d.path] = d.signedUrl;
  return out;
}
