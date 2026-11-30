// Data access. Screens call these through React Query hooks (src/hooks/data.ts).
import { supabase } from "./supabase";
import type { PinKind } from "./pins";
import type { TaskKind, TaskStatus } from "./taskFlow";

export type Profile = {
  id: string; school_id: string; full_name: string; class_year: number | null; major: string | null;
  pronouns: string | null; bio: string | null; hometown: string | null; dorm: string | null;
  avatar_path: string | null; verified: boolean; role: "student" | "alum"; onboarded: boolean;
  location_mode: "off" | "friends" | "groups"; personal_email: string | null; name_changed_at: string | null;
};
export type Org = {
  id: string; name: string; slug: string; initials: string; tagline: string | null; about: string | null;
  category: string; kind: "club" | "greek" | "official"; logo_path: string | null; color: string;
  join_policy: "open" | "request" | "invite"; listed: boolean; status: string; created_at: string;
};
export type EventRow = {
  id: string; org_id: string | null; host_user_id: string | null; title: string; description: string | null;
  starts_at: string; ends_at: string | null; location_name: string | null; lat: number | null; lng: number | null;
  is_online: boolean; link: string | null; cover_path: string | null; capacity: number | null;
  signup_required: boolean; signups_close_at: string | null; free_note: string | null; created_at: string;
  org?: Pick<Org, "id" | "name" | "initials" | "logo_path" | "color" | "kind"> | null;
  host?: Pick<Profile, "id" | "full_name" | "avatar_path"> | null;
};
export type Task = {
  id: string; poster_id: string; title: string; details: string | null; kind: TaskKind; pay_cents: number;
  location_name: string | null; from_name: string | null; to_name: string | null; lat: number | null; lng: number | null;
  due_at: string | null; est_minutes: number | null; status: TaskStatus; step: number; claimer_id: string | null;
  proof_path: string | null; auto_confirm_at: string | null; thread_id: string | null; created_at: string;
  poster?: Pick<Profile, "id" | "full_name" | "avatar_path"> | null;
  claimer?: Pick<Profile, "id" | "full_name" | "avatar_path"> | null;
};
export type Message = {
  id: string; thread_id: string; sender_id: string | null; kind: "text" | "photo" | "system" | "share";
  body: string | null; image_path: string | null; meta: Record<string, unknown>; created_at: string; deleted_at: string | null;
};
export type Pin = {
  id: string; author_id: string; kind: PinKind; body: string; location_name: string | null;
  lat: number; lng: number; image_path: string | null; expires_at: string | null; created_at: string;
};

const card = "id, full_name, avatar_path";
const orgCard = "id, name, initials, logo_path, color, kind";

async function uid(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const id = data.session?.user.id;
  if (!id) throw new Error("sign in first");
  return id;
}

function check<T>(r: { data: T; error: unknown }): T {
  if (r.error) throw r.error;
  return r.data;
}

// ---------- auth ----------
export async function sendCode(email: string) {
  check(await supabase.auth.signInWithOtp({ email: email.trim().toLowerCase(), options: { shouldCreateUser: true } }));
}
export async function verifyCode(email: string, token: string) {
  return check(await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token, type: "email" }));
}
export async function signOut() {
  await supabase.auth.signOut();
}

// ---------- profile ----------
export async function me(): Promise<Profile> {
  return check(await supabase.from("profiles").select("*").eq("id", await uid()).single());
}
export async function profile(id: string) {
  return check(await supabase.from("profile_cards").select("*").eq("id", id).single());
}
export async function updateMe(patch: Partial<Pick<Profile, "class_year" | "major" | "pronouns" | "bio" | "hometown" | "dorm" | "avatar_path" | "location_mode" | "personal_email" | "onboarded">>) {
  return check(await supabase.from("profiles").update(patch).eq("id", await uid()).select().single());
}
export async function setName(name: string) {
  return check(await supabase.rpc("set_name", { new_name: name }));
}
export async function deleteAccount() {
  check(await supabase.rpc("delete_my_account"));
  await supabase.auth.signOut();
}

// ---------- friends ----------
export async function friends(): Promise<Pick<Profile, "id" | "full_name" | "avatar_path">[]> {
  const me_ = await uid();
  const rows = check(await supabase.from("friendships").select("requester_id, addressee_id").eq("status", "accepted")) as { requester_id: string; addressee_id: string }[];
  const ids = rows.map((r) => (r.requester_id === me_ ? r.addressee_id : r.requester_id));
  if (!ids.length) return [];
  return check(await supabase.from("profile_cards").select(card).in("id", ids));
}
export async function friendRequests() {
  return check(await supabase.from("friendships").select("requester_id, created_at, requester:profiles!friendships_requester_id_fkey(" + card + ")")
    .eq("addressee_id", await uid()).eq("status", "pending"));
}
export const requestFriend = async (id: string) => check(await supabase.rpc("request_friend", { other: id }));
export const removeFriend = async (id: string) => check(await supabase.rpc("remove_friend", { other: id }));
export const blockUser = async (id: string) => check(await supabase.rpc("block_user", { other: id }));
export async function suggestions() {
  // classmates you're not friends with yet; ranks people with a photo first
  const me_ = await uid();
  const fr = new Set((await friends()).map((f) => f.id));
  const rows = check(await supabase.from("profile_cards").select(card + ", class_year, major").neq("id", me_).limit(40)) as any[];
  return rows.filter((r) => !fr.has(r.id)).sort((a, b) => Number(!!b.avatar_path) - Number(!!a.avatar_path)).slice(0, 12);
}

// ---------- feed ----------
export type FeedItem =
  | { type: "event"; at: string; event: EventRow; saved: string[]; total: number; mine: "saved" | "going" | null }
  | { type: "task"; at: string; task: Task }
  | { type: "post"; at: string; post: any }
  | { type: "update"; at: string; update: any };

export async function feed(): Promise<FeedItem[]> {
  const me_ = await uid();
  const [ev, tasks, posts, updates, rsvps, fr] = await Promise.all([
    supabase.from("events").select(`*, org:orgs(${orgCard}), host:profiles!events_host_user_id_fkey(${card})`)
      .gte("starts_at", new Date(Date.now() - 3 * 3600e3).toISOString()).neq("status", "cancelled").order("starts_at").limit(60),
    supabase.from("tasks").select(`*, poster:profiles!tasks_poster_id_fkey(${card})`).eq("status", "open").order("created_at", { ascending: false }).limit(30),
    supabase.from("posts").select(`*, author:profiles(${card}), org:orgs(${orgCard})`).is("deleted_at", null).order("created_at", { ascending: false }).limit(40),
    supabase.from("event_updates").select(`*, event:events(id, title, starts_at, location_name, cover_path, org:orgs(${orgCard}))`).order("created_at", { ascending: false }).limit(20),
    supabase.from("event_rsvps").select("event_id, user_id, status"),
    friends(),
  ]);
  const friendIds = new Map(fr.map((f) => [f.id, f.full_name]));
  const byEvent = new Map<string, { saved: string[]; total: number; mine: "saved" | "going" | null }>();
  for (const r of (rsvps.data ?? []) as { event_id: string; user_id: string; status: string }[]) {
    if (r.status === "not_going") continue;
    const e = byEvent.get(r.event_id) ?? { saved: [], total: 0, mine: null };
    e.total += 1;
    if (r.user_id === me_) e.mine = r.status as "saved" | "going";
    else if (friendIds.has(r.user_id)) e.saved.push(friendIds.get(r.user_id)!);
    byEvent.set(r.event_id, e);
  }
  const mySaved = new Set([...byEvent.entries()].filter(([, v]) => v.mine).map(([k]) => k));
  const items: FeedItem[] = [
    ...((ev.data ?? []) as EventRow[]).map((e) => ({ type: "event" as const, at: e.created_at, event: e, ...(byEvent.get(e.id) ?? { saved: [], total: 0, mine: null }) })),
    ...((tasks.data ?? []) as Task[]).filter((t) => t.poster_id !== me_).map((t) => ({ type: "task" as const, at: t.created_at, task: t })),
    ...(posts.data ?? []).map((p: any) => ({ type: "post" as const, at: p.created_at, post: p })),
    ...(updates.data ?? []).filter((u: any) => mySaved.has(u.event_id)).map((u: any) => ({ type: "update" as const, at: u.created_at, update: u })),
  ];
  return items.sort((a, b) => b.at.localeCompare(a.at));
}

// ---------- events ----------
export async function event(id: string) {
  return check(await supabase.from("events").select(`*, org:orgs(${orgCard}), host:profiles!events_host_user_id_fkey(${card})`).eq("id", id).single()) as EventRow;
}
export async function eventPeople(id: string) {
  return check(await supabase.from("event_rsvps").select(`status, user:profiles(${card})`).eq("event_id", id).neq("status", "not_going"));
}
export const rsvp = async (id: string, status: "saved" | "going" | "not_going") => check(await supabase.rpc("rsvp", { e: id, st: status }));
export async function unsave(id: string) {
  check(await supabase.from("event_rsvps").delete().eq("event_id", id).eq("user_id", await uid()));
}
export async function createEvent(e: Partial<EventRow> & { title: string; starts_at: string }) {
  const me_ = await uid();
  const { data: p } = await supabase.from("profiles").select("school_id").eq("id", me_).single();
  return check(await supabase.from("events").insert({ ...e, school_id: p!.school_id, created_by: me_, host_user_id: e.org_id ? null : me_ }).select().single());
}
export async function postEventUpdate(eventId: string, body: string) {
  check(await supabase.from("event_updates").insert({ event_id: eventId, body, created_by: await uid() }));
}

// ---------- comments ----------
export async function comments(type: "event" | "post" | "task" | "pin", id: string) {
  return check(await supabase.from("comments").select(`*, author:profiles(${card})`).eq("target_type", type).eq("target_id", id).order("created_at"));
}
export async function addComment(type: "event" | "post" | "task" | "pin", id: string, body: string, parent?: string) {
  check(await supabase.from("comments").insert({ target_type: type, target_id: id, body, parent_id: parent ?? null, author_id: await uid() }));
}

// ---------- orgs ----------
export async function orgs() {
  return check(await supabase.from("orgs").select("*").eq("status", "active").order("name")) as Org[];
}
export async function myOrgs() {
  return check(await supabase.from("org_members").select(`role, status, title, org:orgs(*)`).eq("user_id", await uid()).eq("status", "active"));
}
export async function org(id: string) {
  const [o, members, events] = await Promise.all([
    supabase.from("orgs").select("*").eq("id", id).single(),
    supabase.from("org_members").select(`role, title, status, user:profiles(${card})`).eq("org_id", id).eq("status", "active"),
    supabase.from("events").select("*").eq("org_id", id).gte("starts_at", new Date().toISOString()).order("starts_at").limit(10),
  ]);
  return { org: check(o) as Org, members: check(members) as any[], events: check(events) as EventRow[] };
}
export const joinOrg = async (id: string) => check(await supabase.rpc("join_org", { o: id }));
export const leaveOrg = async (id: string) => check(await supabase.rpc("leave_org", { o: id }));
export async function createOrg(a: { name: string; tagline?: string; category?: string; kind?: Org["kind"]; join?: Org["join_policy"]; listed?: boolean; logo?: string | null; title?: string }) {
  return check(await supabase.rpc("create_org", {
    org_name: a.name, org_tagline: a.tagline ?? null, org_category: a.category ?? "interest", org_kind: a.kind ?? "club",
    org_join: a.join ?? "open", org_listed: a.listed ?? true, org_logo: a.logo ?? null, my_title: a.title ?? "president",
  })) as string;
}

// ---------- chat ----------
export type ThreadRow = { id: string; kind: string; name: string | null; org_id: string | null; task_id: string | null; last_message_at: string; members: { user: Pick<Profile, "id" | "full_name" | "avatar_path"> }[]; last?: Message | null; unread: boolean };
export async function threads(): Promise<ThreadRow[]> {
  const me_ = await uid();
  const rows = check(await supabase.from("thread_members").select(`last_read_at, pinned, thread:threads(id, kind, name, org_id, task_id, last_message_at, members:thread_members(user:profiles(${card})))`).eq("user_id", me_)) as any[];
  const ts = rows.map((r) => ({ ...r.thread, unread: new Date(r.thread.last_message_at) > new Date(r.last_read_at), pinned: r.pinned })) as ThreadRow[];
  const lasts = await Promise.all(ts.map((t) => supabase.from("messages").select("*").eq("thread_id", t.id).order("created_at", { ascending: false }).limit(1).maybeSingle()));
  ts.forEach((t, i) => (t.last = lasts[i].data as Message | null));
  return ts.sort((a, b) => b.last_message_at.localeCompare(a.last_message_at));
}
export async function thread(id: string) {
  return check(await supabase.from("threads").select(`*, members:thread_members(user:profiles(${card}))`).eq("id", id).single()) as ThreadRow;
}
export async function messages(threadId: string, before?: string) {
  let q = supabase.from("messages").select("*").eq("thread_id", threadId).is("deleted_at", null).order("created_at", { ascending: false }).limit(50);
  if (before) q = q.lt("created_at", before);
  return (check(await q) as Message[]).reverse();
}
export async function sendMessage(threadId: string, body: string, imagePath?: string) {
  check(await supabase.from("messages").insert({ thread_id: threadId, sender_id: await uid(), kind: imagePath ? "photo" : "text", body: body || null, image_path: imagePath ?? null }));
}
export const startDm = async (other: string) => check(await supabase.rpc("start_dm", { other })) as string;
export const markRead = async (t: string) => check(await supabase.rpc("mark_read", { t }));

// ---------- tasks ----------
export async function task(id: string) {
  return check(await supabase.from("tasks").select(`*, poster:profiles!tasks_poster_id_fkey(${card}), claimer:profiles!tasks_claimer_id_fkey(${card})`).eq("id", id).single()) as Task;
}
export async function myActiveTasks() {
  const me_ = await uid();
  return check(await supabase.from("tasks").select(`*, poster:profiles!tasks_poster_id_fkey(${card}), claimer:profiles!tasks_claimer_id_fkey(${card})`)
    .or(`claimer_id.eq.${me_},poster_id.eq.${me_}`).in("status", ["open", "claimed", "proof", "review", "disputed"]).order("created_at", { ascending: false })) as Task[];
}
export async function postTask(t: { title: string; details?: string; kind: TaskKind; pay_cents: number; location_name?: string; from_name?: string; to_name?: string; due_at?: string; est_minutes?: number; lat?: number; lng?: number }) {
  const me_ = await uid();
  const { data: p } = await supabase.from("profiles").select("school_id").eq("id", me_).single();
  return check(await supabase.from("tasks").insert({ ...t, school_id: p!.school_id, poster_id: me_ }).select().single()) as Task;
}
export const claimTask = async (id: string) => check(await supabase.rpc("claim_task", { t: id })) as string;
export const advanceTask = async (id: string) => check(await supabase.rpc("advance_task", { t: id })) as Task;
export const submitProof = async (id: string, path: string) => check(await supabase.rpc("submit_task_proof", { t: id, photo_path: path })) as Task;
export const confirmTask = async (id: string) => check(await supabase.rpc("confirm_task", { t: id })) as Task;
export const cancelTask = async (id: string) => check(await supabase.rpc("cancel_task", { t: id }));
export const disputeTask = async (id: string, why: string) => check(await supabase.rpc("dispute_task", { t: id, why }));
export const rateTask = async (id: string, again: boolean, tags: string[]) => check(await supabase.rpc("rate_task", { t: id, again, tag_list: tags }));

// ---------- money ----------
export async function balance(): Promise<number> {
  const r = check(await supabase.from("my_balance").select("balance_cents").single()) as { balance_cents: number };
  return r.balance_cents;
}
export async function ledger() {
  return check(await supabase.from("ledger_entries").select("*").order("created_at", { ascending: false }).limit(50));
}
async function fn<T>(name: string, body: unknown): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    const ctx = (error as any).context;
    const msg = ctx?.json ? (await ctx.json().catch(() => null))?.error : null;
    throw new Error(msg ?? error.message);
  }
  return data as T;
}
export const holdTaskPayment = (taskId: string) => fn<{ client_secret: string; customer: string; ephemeral_key: string }>("payments", { action: "hold", task_id: taskId });
export const payoutOnboarding = () => fn<{ url: string }>("payments", { action: "onboard" });
export const cashOut = (amount_cents: number, instant: boolean) => fn<{ ok?: boolean; needs_onboarding?: boolean }>("cash-out", { amount_cents, instant });
export const startVerification = () => fn<{ session_id: string; ephemeral_key: string; url: string }>("verify", {});

// ---------- pins ----------
export async function pins() {
  return check(await supabase.from("pins").select(`*, author:profiles(${card})`).order("created_at", { ascending: false })) as (Pin & { author: any })[];
}
export async function dropPin(kind: PinKind, body: string, lat: number, lng: number, place?: string, minutes?: number | null, photo?: string | null) {
  return check(await supabase.rpc("drop_pin", { k: kind, text_body: body, plat: lat, plng: lng, place: place ?? null, minutes: minutes ?? null, photo: photo ?? null })) as string;
}
export async function thankPin(id: string) {
  check(await supabase.from("pin_thanks").upsert({ pin_id: id, user_id: await uid() }));
}

// ---------- location ----------
export const setMyLocation = async (lat: number, lng: number, place?: string) => check(await supabase.rpc("set_my_location", { lat, lng, place: place ?? null }));
export async function friendLocations() {
  return check(await supabase.from("user_locations").select(`*, user:profiles(${card})`)) as any[];
}

// ---------- safety ----------
export type ReportReason = "photo" | "name" | "not_student" | "harassment" | "spam" | "unsafe" | "other";
export const report = async (type: "profile" | "event" | "post" | "task" | "pin" | "message" | "org", id: string, reason: ReportReason, details?: string) =>
  check(await supabase.rpc("report", { tt: type, tid: id, why: reason, more: details ?? null }));

// ---------- notifications ----------
export async function notifications() {
  return check(await supabase.from("notifications").select("*").order("created_at", { ascending: false }).limit(50));
}
export async function markNotificationsRead() {
  check(await supabase.from("notifications").update({ read_at: new Date().toISOString() }).is("read_at", null));
}
export async function savePushToken(token: string, platform: "ios" | "android" | "web") {
  check(await supabase.from("push_tokens").upsert({ user_id: await uid(), token, platform }));
}
