import { patchCache } from "@/lib/queryClient";
// Data access. Screens call these through React Query hooks (src/hooks/data.ts).
import { matchInterests } from "@/lib/interests";
import { bugContext, track } from "./track";
import { scorer, signals } from "./signals";
import { supabase } from "./supabase";
import type { PinKind } from "./pins";
import type { TaskKind, TaskStatus } from "./taskFlow";

export type Profile = {
  id: string; school_id: string; full_name: string; class_year: number | null; major: string | null;
  pronouns: string | null; bio: string | null; hometown: string | null; dorm: string | null; instagram?: string | null; linkedin?: string | null; /** the album they have on repeat: a spotify or apple music album, a youtube music album, a soundcloud set */ album_url?: string | null; /** they made it */ album_mine?: boolean;
  avatar_path: string | null; verified: boolean; role: "student" | "alum"; onboarded: boolean; incoming?: boolean;
  location_mode: "off" | "friends" | "groups"; share_off_campus?: boolean; personal_email: string | null; name_changed_at: string | null;
  interests: string[]; suspended_at: string | null; muted_kinds?: string[]; banner_path?: string | null;
};
export type Org = {
  id: string; name: string; slug: string; initials: string; tagline: string | null; about: string | null;
  category: string; kind: "club" | "greek" | "official"; logo_path: string | null; color: string;
  join_policy: "open" | "request" | "invite"; listed: boolean; status: string; created_at: string;
  money_on?: boolean; pay_methods?: PayMethod[]; venmo_handle?: string | null; pay_link?: string | null; pay_link_label?: string | null; money_collect?: string[]; money_dest?: "union" | "bank" | null; dues_cents?: number | null; dues_period?: "semester" | "year" | null;
};
export type EventDate = { id: string; event_id: string; starts_at: string; title: string; note: string | null; cover_path: string | null; capacity: number | null; position: number;
  /** per-date switches (Dec 11): sign-ups open at a time, closed by hand, details shown from a time, or kept hidden */
  signups_open_at?: string | null; signups_closed?: boolean; announce_at?: string | null; hidden?: boolean };
/** Is this date announced yet? Before then people see the day and "details soon". */
export const dateShown = (d: EventDate) => !d.hidden && (!d.announce_at || new Date(d.announce_at).getTime() <= Date.now());
/** Where sign-ups stand for one date: open, not open yet (with when), or closed. */
export const dateSignup = (d: EventDate): { state: "open" } | { state: "soon"; at: string } | { state: "closed" } | { state: "hidden" } =>
  !dateShown(d) ? { state: "hidden" } : d.signups_closed ? { state: "closed" } : d.signups_open_at && new Date(d.signups_open_at).getTime() > Date.now() ? { state: "soon", at: d.signups_open_at } : { state: "open" };
export type EventRow = {
  id: string; org_id: string | null; host_user_id: string | null; title: string; description: string | null;
  starts_at: string; ends_at: string | null; location_name: string | null; lat: number | null; lng: number | null; meet_at?: string | null;
  is_online: boolean; link: string | null; cover_path: string | null; video_path?: string | null; dates?: EventDate[]; capacity: number | null;
  signup_required: boolean; signups_close_at: string | null; free_note: string | null; created_at: string; rush?: boolean; waiver?: string | null; trip?: { buses: { name: string; seats: number }[]; safety_email: string | null } | null;
  what_to_bring?: string | null; guests_max?: number;
  directions?: string | null; virtual_link?: string | null; rain_location?: string | null; signup_mode?: "first" | "pick"; highlights?: string[];
  perks?: { food?: boolean; drinks?: boolean; swag?: boolean; raffle?: boolean; food_note?: string; swag_first?: number; prizes?: { n: string; c: number }[]; volunteer?: string };
  share_code?: string; comments_on?: boolean; ticket_link?: string | null; signup_form?: string | null; cohost_org_ids?: string[]; ticket_cents?: number; visibility?: "campus" | "org" | "invite"; publish_at?: string | null;
  org?: Pick<Org, "id" | "name" | "initials" | "logo_path" | "color" | "kind"> | null;
  host?: Pick<Profile, "id" | "full_name" | "avatar_path"> | null;
};
export type Task = {
  id: string; poster_id: string; title: string; details: string | null; kind: TaskKind; pay_cents: number;
  location_name: string | null; from_name: string | null; to_name: string | null; lat: number | null; lng: number | null;
  due_at: string | null; est_minutes: number | null; status: TaskStatus; step: number; claimer_id: string | null;
  proof_path: string | null; auto_confirm_at: string | null; thread_id: string | null; created_at: string;
  when_hint?: "tonight" | "tomorrow" | "week" | "anytime" | null; expires_at?: string | null; expired?: boolean; anywhere?: boolean; edited_at?: string | null; directions?: string | null;
  poster?: Pick<Profile, "id" | "full_name" | "avatar_path"> | null;
  claimer?: Pick<Profile, "id" | "full_name" | "avatar_path"> | null;
};
export type Message = {
  id: string; thread_id: string; sender_id: string | null; kind: "text" | "photo" | "system" | "share";
  body: string | null; image_path: string | null; meta: Record<string, unknown>; created_at: string; deleted_at: string | null;
  reply_to: string | null; reactions?: { user_id: string; reaction: Reaction }[]; pinned_at?: string | null; pinned_by?: string | null; /** set once it's been edited */ edited_at?: string | null;
};
export type Pin = {
  id: string; author_id: string; kind: PinKind; body: string; location_name: string | null;
  lat: number; lng: number; image_path: string | null; expires_at: string | null; created_at: string;
};

const card = "id, full_name, avatar_path";
const orgCard = "id, name, initials, logo_path, color, kind, category";

async function uid(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const id = data.session?.user.id;
  if (!id) throw new Error("sign in first");
  return id;
}

function check<T>(r: { data: T; error: unknown }): T {
  if (r.error) {
    // our own "you can't do that" messages (raised on purpose, code P0001) and an expired sign-in are expected;
    // anything else from the server (a missing function, a permission or type error) is a bug, so it goes to the
    // error log next to crashes
    const code = (r.error as { code?: string }).code;
    if (code && code !== "P0001" && code !== "PGRST301") track("error", { message: `server ${code}: ${String((r.error as { message?: string }).message ?? "").slice(0, 160)}`, server: true });
    throw r.error;
  }
  return r.data;
}

// ---------- auth ----------
export async function sendCode(email: string) {
  // anyone can ask; the database only creates accounts for school emails and the review list,
  // and existing accounts (alumni on a personal email) just sign in
  check(await supabase.auth.signInWithOtp({ email: email.trim().toLowerCase(), options: { shouldCreateUser: true } }));
}
export async function verifyCode(email: string, token: string) {
  return check(await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token, type: "email" }));
}
export async function signInPassword(email: string, password: string) {
  return check((await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password })) as any);
}
export async function signOut() {
  await supabase.auth.signOut();
}
/** Signs you out on every phone and computer, this one included: if you think someone else got into your account. */
export async function signOutEverywhere() {
  await supabase.auth.signOut({ scope: "global" });
}

// ---------- profile ----------
export async function me(): Promise<Profile> {
  return check(await supabase.from("profiles").select("*").eq("id", await uid()).single()) as Profile;
}
export async function profile(id: string) {
  return check(await supabase.from("profile_cards").select("*").eq("id", id).single());
}
/** Several people's profiles in one go, to have them ready before anyone taps a name. */
export async function profilesMany(ids: string[]) {
  if (!ids.length) return [] as any[];
  return (check(await supabase.from("profile_cards").select("*").in("id", ids.slice(0, 80))) ?? []) as any[];
}
/** Whether friends see you while you're off campus. Off takes you off the map now if you're away. */
export async function setShareOffCampus(on: boolean) {
  check(await supabase.rpc("set_share_off_campus", { on_: on }));
}
/** Who sent you this link (their ?s= code), for "Maya shared this with you · message her". Signed in, same school only. */
export const sharerToReply = async (code: string) => (await supabase.rpc("sharer_to_reply", { code })).data as { id: string; first: string; avatar_path: string | null } | null;
export async function updateMe(patch: Partial<Pick<Profile, "class_year" | "major" | "pronouns" | "bio" | "hometown" | "dorm" | "instagram" | "linkedin" | "album_url" | "album_mine" | "avatar_path" | "location_mode" | "personal_email" | "onboarded" | "interests" | "muted_kinds" | "banner_path">>) {
  // your own profile changes on screen straight away (every switch and picker that saves to it feels instant); the
  // server's copy replaces it when it answers, and a refusal puts the old one back
  const undo = patchCache<any>(["me"], (old) => (old ? { ...old, ...patch } : old));
  try { const row = check(await supabase.from("profiles").update(patch).eq("id", await uid()).select().single()); patchCache<any>(["me"], (old) => (old ? { ...old, ...(row as object) } : old)); return row; }
  catch (e) { undo(); throw e; }
}
export async function setName(name: string) {
  return check(await supabase.rpc("set_name", { new_name: name }));
}
export async function deleteAccount() {
  check(await supabase.rpc("delete_my_account"));
  await supabase.auth.signOut();
}

// ---------- an admin looking at another school ----------
// An admin can switch which school the app shows. Their own chats, friends, orgs and friends-on-the-map belong to
// the school they were made in, so each list keeps to the school on screen: RPI's stay in RPI. For everyone else
// (one school, no switching) this is null and nothing is filtered. Worked out on the server (keep_to_school).
let keeping: Promise<string | null> | null = null;
const keepTo = () => (keeping ??= (async () => {
  // the team, and anyone with friends on the hidden sample campus, keep to the school on screen (no two-step needed)
  try { return ((await supabase.rpc("keep_to_school")).data as string | null) ?? null; } catch { return null; }
})());
supabase.auth.onAuthStateChange(() => { keeping = null; });

// ---------- friends ----------
export async function friends(): Promise<Pick<Profile, "id" | "full_name" | "avatar_path">[]> {
  const me_ = await uid();
  const rows = check(await supabase.from("friendships").select("requester_id, addressee_id").eq("status", "accepted")) as { requester_id: string; addressee_id: string }[];
  const ids = rows.map((r) => (r.requester_id === me_ ? r.addressee_id : r.requester_id));
  if (!ids.length) return [];
  const sch = await keepTo();
  const q = supabase.from("profile_cards").select(card).in("id", ids);
  return (check(await (sch ? q.eq("school_id", sch) : q)) ?? []) as any;
}
export async function friendRequests() {
  const sch = await keepTo();
  return (check(await supabase.from("friendships").select("requester_id, created_at, requester:profiles!friendships_requester_id_fkey(" + card + ", school_id)")
    .eq("addressee_id", await uid()).eq("status", "pending")) as any[]).filter((r) => !sch || r.requester?.school_id === sch);
}
/** Requests i've sent that haven't been answered yet. */
export async function sentRequests() {
  const sch = await keepTo();
  return (check(await supabase.from("friendships").select("addressee_id, created_at, addressee:profiles!friendships_addressee_id_fkey(" + card + ", school_id)")
    .eq("requester_id", await uid()).eq("status", "pending")) as any[]).filter((r) => !sch || r.addressee?.school_id === sch);
}
/** Where i stand with everyone i have any friendship row with: friends, i asked, or they asked. */
export async function friendLinks(): Promise<Record<string, "friends" | "sent" | "incoming">> {
  const me_ = await uid();
  const rows = check(await supabase.from("friendships").select("requester_id, addressee_id, status")) as { requester_id: string; addressee_id: string; status: string }[];
  const out: Record<string, "friends" | "sent" | "incoming"> = {};
  for (const r of rows) { const mine = r.requester_id === me_; out[mine ? r.addressee_id : r.requester_id] = r.status === "accepted" ? "friends" : mine ? "sent" : "incoming"; }
  return out;
}
export const requestFriend = async (id: string) => check(await supabase.rpc("request_friend", { other: id }));
export const setPhone = async (hash: string | null) => check(await supabase.rpc("set_phone", { h: hash ?? "" }));
export const hasPhone = async () => !!check(await supabase.rpc("has_phone"));
export type ContactMatch = { id: string; full_name: string; avatar_path: string | null; friend: "pending" | "accepted" | null };
export const matchContacts = async (hashes: string[]) => (check(await supabase.rpc("match_contacts", { hashes })) ?? []) as ContactMatch[];
export const removeFriend = async (id: string) => check(await supabase.rpc("remove_friend", { other: id }));
export const blockUser = async (id: string) => check(await supabase.rpc("block_user", { other: id }));
// ---------- who you're closest to ----------
// One score per person, from things you actually do with them: close friends you picked, how lately the two of you
// messaged, small group chats you share. It orders every "which friends" list (who's going, who's out on the map,
// who a suggestion knows) so the names you see first are the ones that mean most to you. Worked out on this phone
// from data it already has; nothing new is stored or shown to anyone.
let closeAt = 0, closeMap: Map<string, number> = new Map(), closeFor = "";
export async function closeness(): Promise<Map<string, number>> {
  const me_ = await uid();
  if (closeFor === me_ && Date.now() - closeAt < 5 * 60_000) return closeMap;
  const m = new Map<string, number>();
  const add = (id: string | undefined, n: number) => { if (id && id !== me_) m.set(id, (m.get(id) ?? 0) + n); };
  try {
    const [ts, gs, fr] = await Promise.all([
      threads().catch(() => [] as ThreadRow[]), shareGroups().catch(() => [] as ShareGroup[]),
      supabase.from("friendships").select("requester_id, addressee_id, close").eq("status", "accepted").eq("requester_id", me_).eq("close", true).then((r) => (r.data ?? []) as { addressee_id: string }[], () => []),
    ]);
    for (const f of fr) add(f.addressee_id, 60);
    for (const g of gs as any[]) if ((g.name ?? "").toLowerCase() === "close friends") for (const x of g.members ?? []) add(x.user_id, 60);
    for (const t of ts) {
      if (t.org_id || t.home_id || t.task_id) continue;
      const days = (Date.now() - new Date(t.last_message_at).getTime()) / 864e5;
      const fresh = Math.max(0, 1 - days / 45);   // fades to nothing over six weeks
      const others = t.members.map((x) => x.user.id).filter((id) => id !== me_);
      if (t.kind === "dm") for (const id of others) add(id, 8 + 40 * fresh);
      else if (others.length <= 8) for (const id of others) add(id, 3 + 14 * fresh);
    }
  } catch { /* no ranking, lists keep their order */ }
  closeMap = m; closeAt = Date.now(); closeFor = me_;
  return m;
}
/** Order people by how close you are to them (closest first), keeping the order they came in for ties. */
export function byCloseness<X>(xs: X[], id: (x: X) => string | undefined, score: Map<string, number>): X[] {
  return xs.map((x, i) => ({ x, i, s: score.get(id(x) ?? "") ?? 0 })).sort((a, b) => b.s - a.s || a.i - b.i).map((r) => r.x);
}

export async function suggestions() {
  // people you might know. first the friends of your friends, weighed by how close you are to the friend in
  // between; then classmates, people with a photo first
  const me_ = await uid();
  const [frs, score] = await Promise.all([friends(), closeness()]);
  const fr = new Set(frs.map((f) => f.id));
  const nameOf = new Map(frs.map((f) => [f.id, f.full_name]));
  let fof: { id: string; via: string[] }[] = [];
  try { fof = ((await supabase.rpc("friends_of_friends")).data ?? []) as typeof fof; } catch { /* older server */ }
  const weight = new Map(fof.map((f) => [f.id, f.via.reduce((n, v) => n + 1 + Math.min(3, (score.get(v) ?? 0) / 30), 0)]));
  const viaOf = new Map(fof.map((f) => [f.id, byCloseness(f.via, (v) => v, score)]));
  // people who just joined a club you're in (the last two weeks): the freshest reason there is to say hi
  const mineOrgs = (((await supabase.from("org_members").select("org_id").eq("user_id", me_).eq("status", "active")).data ?? []) as { org_id: string }[]).map((m) => m.org_id);
  const joined = new Map<string, string>();
  if (mineOrgs.length) {
    const r = ((await supabase.from("org_members").select("user_id, joined_at, org:orgs(name)").in("org_id", mineOrgs).eq("status", "active").gt("joined_at", new Date(Date.now() - 14 * 864e5).toISOString()).neq("user_id", me_).limit(40)).data ?? []) as any[];
    r.forEach((x) => { if (x.org?.name && !fr.has(x.user_id) && !joined.has(x.user_id)) joined.set(x.user_id, x.org.name); });
  }
  const [known, rows, fresh] = await Promise.all([
    fof.length ? supabase.from("profile_cards").select(card + ", class_year, major").in("id", fof.map((f) => f.id)).eq("role", "student").then((r) => (r.data ?? []) as any[], () => []) : Promise.resolve([] as any[]),
    supabase.from("profile_cards").select(card + ", class_year, major").neq("id", me_).eq("role", "student").limit(40).then((r) => (r.data ?? []) as any[], () => []),   // alumni aren't suggested to students
    joined.size ? supabase.from("profile_cards").select(card + ", class_year, major").in("id", [...joined.keys()]).eq("role", "student").then((r) => (r.data ?? []) as any[], () => []) : Promise.resolve([] as any[]),
  ]);
  const seen = new Set<string>();
  const all = [...known, ...fresh, ...rows].filter((r) => r.id !== me_ && !fr.has(r.id) && !seen.has(r.id) && seen.add(r.id));
  // an org you're both in, for the ones with no friends in common
  const shared = new Map<string, string>();
  try {
    if (mineOrgs.length && all.length) {
      const r = ((await supabase.from("org_members").select("user_id, org:orgs(name)").in("user_id", all.map((x) => x.id)).in("org_id", mineOrgs).eq("status", "active")).data ?? []) as any[];
      r.forEach((x) => { if (x.org?.name && !shared.has(x.user_id)) shared.set(x.user_id, x.org.name); });
    }
  } catch { /* no reason then */ }
  const me0 = all.length ? ((await supabase.from("profiles").select("class_year, major").eq("id", me_).maybeSingle()).data as { class_year: number | null; major: string | null } | null) : null;
  return all.map((r) => {
    const via = viaOf.get(r.id) ?? [];
    // one friend in common is named ("friends with Maya"); more is a count. with none: an org you share, then your class or major
    const first = via.length ? (nameOf.get(via[0]) ?? "").split(" ")[0] : "";
    const why = via.length > 1 ? `${via.length} mutual friends` : first ? `friends with ${first}` : joined.has(r.id) ? `just joined ${joined.get(r.id)}` : shared.has(r.id) ? `in ${shared.get(r.id)}`
      : me0?.class_year && r.class_year === me0.class_year ? `class of '${String(r.class_year).slice(2)}${r.major && r.major === me0.major ? ` · ${r.major}` : ""}`
      : r.major && me0?.major && r.major === me0.major ? r.major : null;
    return { ...r, mutual: via.length, joined: joined.get(r.id) ?? null, why };
  }).sort((a, b) => (weight.get(b.id) ?? 0) + (joined.has(b.id) ? 1.5 : 0) - (weight.get(a.id) ?? 0) - (joined.has(a.id) ? 1.5 : 0) || Number(!!b.avatar_path) - Number(!!a.avatar_path)).slice(0, 20);
}

/** The school the app is showing: your own, or the one an admin switched to (`home` says which). */
export async function mySchool() {
  return check(await supabase.rpc("current_school")) as { id: string; name: string; short_name: string; city: string | null; banner_path?: string | null; home: boolean; color?: string | null };
}
// ---------- referral links, founding members, public pages ----------
export const myReferrals = async () => check(await supabase.rpc("my_referrals")) as { code: string; joined: number; waiting: number };
export const claimReferral = async (code: string) => check(await supabase.rpc("claim_referral", { code }));
export const makeFounding = async (email: string, on: boolean) => check(await supabase.rpc("make_founding", { e: email, on_: on }));
export async function notifyWaitlist(key: string): Promise<{ sent: number; reason?: string; error?: string }> {
  const { data, error } = await supabase.functions.invoke("notify-waitlist", { body: { k: key } });
  if (error) return { sent: 0, error: error.message };
  return data as { sent: number; reason?: string; error?: string };
}
export type Communities = { open: { short: string; name: string; city: string | null; people: number; orgs: number; created_at: string }[]; waiting: { name: string; key: string; count: number }[]; students: number; waiting_total: number };
export const publicCommunities = async () => check(await supabase.rpc("public_communities")) as Communities;
export const inviteLink = (code: string) => `https://rallyu.app/join?r=${code}`;
export type WaitlistSchool = { key: string; name: string; count: number; reps: number; shares: number; referred: number; week: number; last: string; first: string; open: boolean; unnotified: number };
export const waitlistAdmin = async () => (check(await supabase.rpc("waitlist_admin")) ?? []) as WaitlistSchool[];
export const waitlistPeople = async (key: string) => (check(await supabase.rpc("waitlist_people", { k: key })) ?? []) as { email: string; created_at: string; shares: number; rep: boolean; rep_note: string | null; ref: string | null; brought: number; first: boolean; founding: boolean }[];
export const launchSchool = async (a: { key: string; name: string; short: string; city?: string; lat?: number | null; lng?: number | null }): Promise<string> => check(await supabase.rpc("launch_school", { k: a.key, nm: a.name, short_: a.short, city_: a.city ?? null, la: a.lat ?? null, ln: a.lng ?? null })) as string;
export type EduHit = { key: string; name: string; domains: string[]; open: boolean };
export const eduSearch = async (q: string) => ((await supabase.rpc("edu_search", { q })).data ?? []) as EduHit[];
export type SchoolSetup = { id: string; short_name: string; closed: boolean; sample: boolean; domains: string[]; accounts: number; name: string; city: string | null; located: boolean; banner: boolean; pay_set: boolean; acct_label: string | null; sid_label: string | null; people: number; mods: number; orgs: number; places: number; hours: number; drop_custom: number };
export const adminSchoolEdit = async (s: string, name: string, short: string, city: string) => check(await supabase.rpc("admin_school_edit", { s, nm: name, short_: short, city_: city }));
export const adminSchoolClose = async (s: string, closed: boolean) => check(await supabase.rpc("admin_school_close", { s, closed }));
export const adminSchoolDelete = async (s: string) => check(await supabase.rpc("admin_school_delete", { s }));
export const schoolSetup = async () => ((await supabase.rpc("school_setup")).data ?? null) as SchoolSetup | null;
/** Where a school is: looked up by its name (and town), so the map and "near campus" work from day one. */
export async function findSchoolSpot(name: string, city?: string): Promise<{ lat: number; lng: number; city: string | null } | null> {
  try {
    const r = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent([name, city].filter(Boolean).join(", "))}&limit=1&lang=en`).then((x) => x.json());
    const f = r?.features?.[0]; if (!f) return null;
    const p = f.properties ?? {};
    return { lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], city: p.city || p.town || p.county ? [p.city || p.town || p.county, p.state].filter(Boolean).join(", ") : null };
  } catch { return null; }
}
export type AdminSchool = { id: string; name: string; short_name: string; home: boolean; viewing: boolean; people: number; color: string | null; city: string | null };
export const adminSchools = async () => (check(await supabase.rpc("admin_schools")) ?? []) as AdminSchool[];
export const adminViewSchool = async (id: string | null) => { const r = check(await supabase.rpc("admin_view_school", { s: id })); keeping = null; return r; };
/** Everything on my calendar: events I'm going to or saved, events I host, tasks I'm doing. */
export type WeekItem = { key: string; kind: "event" | "hosting" | "task" | "plan" | "hours"; id: string; title: string; at: string; where: string | null; cover: string | null; pay?: number };
export async function myWeek() {
  const me_ = await uid();
  const from = new Date(); from.setHours(0, 0, 0, 0);
  const to = new Date(from.getTime() + 42 * 864e5);
  const [rs, hosted, tasks] = await Promise.all([
    supabase.from("event_rsvps").select(`status, event:events(id, title, starts_at, location_name, cover_path, created_by, org:orgs(${orgCard}))`).eq("user_id", me_).neq("status", "not_going"),
    supabase.from("events").select(`id, title, starts_at, location_name, cover_path, created_by, org:orgs(${orgCard})`).eq("created_by", me_).gte("starts_at", from.toISOString()),
    supabase.from("tasks").select("id, title, pay_cents, due_at, location_name, status, poster_id, claimer_id").or(`poster_id.eq.${me_},claimer_id.eq.${me_}`).in("status", ["open", "claimed", "proof", "review"]),
  ]);
  // an event is yours to run if you posted it, or you're an officer of the org hosting or co-hosting it
  let orgHosted: any[] = [];
  try {
    const mine = ((await supabase.from("org_members").select("org_id").eq("user_id", me_).eq("status", "active").neq("role", "member")).data ?? []).map((r: any) => r.org_id as string);
    if (mine.length) {
      const sel = `id, title, starts_at, location_name, cover_path, created_by`;
      const [a1, a2] = await Promise.all([
        supabase.from("events").select(sel).in("org_id", mine).neq("status", "cancelled").gte("starts_at", from.toISOString()).lt("starts_at", to.toISOString()),
        supabase.from("events").select(sel).overlaps("cohost_org_ids", mine).neq("status", "cancelled").gte("starts_at", from.toISOString()).lt("starts_at", to.toISOString()),
      ]);
      orgHosted = [...((a1.data ?? []) as any[]), ...((a2.data ?? []) as any[])];
    }
  } catch { /* just your own, then */ }
  type Item = WeekItem;
  type _I = { key: string; kind: "event" | "hosting" | "task"; id: string; title: string; at: string; where: string | null; cover: string | null; pay?: number };
  const out = new Map<string, Item>();
  for (const e of (hosted.data ?? []) as any[]) out.set(e.id, { key: "e" + e.id, kind: "hosting", id: e.id, title: e.title, at: e.starts_at, where: e.location_name, cover: e.cover_path });
  for (const e of orgHosted) if (!out.has(e.id)) out.set(e.id, { key: "e" + e.id, kind: "hosting", id: e.id, title: e.title, at: e.starts_at, where: e.location_name, cover: e.cover_path });
  for (const r of (rs.data ?? []) as any[]) if (r.event && !out.has(r.event.id)) out.set(r.event.id, { key: "e" + r.event.id, kind: r.event.created_by === me_ ? "hosting" : "event", id: r.event.id, title: r.event.title, at: r.event.starts_at, where: r.event.location_name, cover: r.event.cover_path });
  for (const t of (tasks.data ?? []) as any[]) if (t.due_at) out.set(t.id, { key: "t" + t.id, kind: "task", id: t.id, title: t.title, at: t.due_at, where: t.location_name, cover: null, pay: t.pay_cents });
  // plans you made or said yes to are on your calendar like anything else you're going to
  try {
    for (const p of ((await supabase.rpc("plans_mine")).data ?? []) as any[]) if (p && !p.cancelled && p.at && (p.mine || p.me === "in")) out.set("plan" + p.id, { key: "pl" + p.id, kind: "plan", id: p.id, title: p.what, at: p.at, where: p.place, cover: null });
  } catch { /* no plans on this server yet */ }
  // the weekly hours of orgs you're in: each day they're on (id is the org, so a tap opens its page)
  try {
    const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const monday = (d: Date) => { const x = new Date(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return ymd(x); };
    const put = (h: OrgHours, day: Date, hm: string) => { const [hh, mm] = hm.split(":").map(Number); const at = new Date(day); at.setHours(hh, mm || 0, 0, 0); out.set("h" + h.id + at.getTime(), { key: "h" + h.id + at.getTime(), kind: "hours", id: h.org_id, title: `${h.title} · ${h.org?.name ?? ""}`, at: at.toISOString(), where: h.place, cover: null }); };
    for (const h of ((await supabase.rpc("my_org_hours")).data ?? []) as OrgHours[]) {
      if (h.kind === "varies") { for (const w of h.weeks ?? []) for (const t of w.times) put(h, new Date(t.date + "T12:00:00"), t.starts); continue; }
      for (let d = new Date(from); d < to; d = new Date(d.getTime() + 864e5)) {
        if (!h.days?.includes(d.getDay()) || !h.starts || (h.until && ymd(d) > h.until)) continue;
        if ((h.weeks ?? []).some((w) => w.week_of === monday(d) && w.none)) continue;   // that week is off
        put(h, d, h.starts);
      }
    }
  } catch { /* no hours on this server yet */ }
  return [...out.values()].filter((i) => new Date(i.at) >= from && new Date(i.at) < to).sort((a, b) => a.at.localeCompare(b.at));
}

// ---------- feed ----------
/** A peek at the conversation under a card: how many comments, and one worth showing. */
export type Talk = { count: number; top: { name: string; body: string; friend: boolean } | null };
export type FeedItem =
  | { type: "event"; at: string; event: EventRow; saved: string[]; savedIds?: string[]; total: number; mine: "saved" | "going" | null; talk?: Talk; trending?: boolean }
  | { type: "task"; at: string; task: Task }
  | { type: "post"; at: string; post: any; talk?: Talk; trending?: boolean }
  | { type: "update"; at: string; update: any }
  | { type: "listing"; at: string; listing: Listing }
  /** one date of a series, posted on its own as it gets close (on top of the series post) */
  | { type: "date"; at: string; event: EventRow; date: EventDate }
  | { type: "caught"; at: string };

// ---- what you've seen. read once when the app opens and again when you pull to refresh, so the feed doesn't
// reshuffle under your thumb while you scroll; marked in small batches as things pass on screen.
let seenSnap: Set<string> | null = null;
let seenQueue = new Set<string>();
let seenTimer: ReturnType<typeof setTimeout> | null = null;
export const refreshSeen = () => { seenSnap = null; };
export function markSeen(key: string) {
  if (!key || seenSnap?.has(key) && !seenQueue.has(key)) return;
  seenQueue.add(key);
  if (seenTimer) return;
  seenTimer = setTimeout(() => {
    const items = [...seenQueue]; seenQueue = new Set(); seenTimer = null;
    supabase.rpc("mark_seen", { items }).then(() => {}, () => {});
  }, 2500);
}
/** The key an item is remembered by. An event has three moments: announced, a few days out, and the day of. */
export function seenKey(i: FeedItem): string {
  if (i.type === "event") { const h = (new Date(i.event.starts_at).getTime() - Date.now()) / 3600e3; return `event:${i.event.id}${h <= 18 ? ":today" : h <= 72 ? ":soon" : ""}`; }
  if (i.type === "task") return `task:${i.task.id}`;
  if (i.type === "post") return `post:${i.post.id}`;
  if (i.type === "listing") return `listing:${i.listing.id}`;
  if (i.type === "date") return `date:${i.date.id}`;
  return "";
}
type Gate = { on: boolean; people: number; need: number; orgs: string[]; wide: string[] };
/** "how was it?" after an event you went to. 3 loved it · 2 good · 1 meh · 0 skip. */
export type ToRate = { id: string; title: string; cover_path: string | null; host: string | null; starts_at?: string; location_name?: string | null; org?: { id: string; name: string; logo_path: string | null; color: string } | null; host_avatar?: string | null };
export const eventToRate = async () => ((await supabase.rpc("event_to_rate")).data ?? null) as ToRate | null;
export async function howWasIt(id: string, score: 0 | 1 | 2 | 3) {
  check(await supabase.rpc("rate_event", { e: id, s: score }));
  // the older host summary reads a 1–5 number; keep it fed so past and new answers add up together
  if (score) await supabase.from("event_ratings").upsert({ event_id: id, user_id: await uid(), stars: score === 3 ? 5 : score === 2 ? 3 : 1 }, { onConflict: "event_id,user_id" }).then(() => {}, () => {});
}
export const eventFeedbackTotals = async (id: string) => ((await supabase.rpc("event_feedback_totals", { e: id })).data ?? null) as { loved: number; ok: number; no: number } | null;
export const extendTask = async (id: string, hint: string) => check(await supabase.rpc("extend_task", { t: id, hint })) as string;

/** Has this event finished? Its end time if it has one, otherwise two hours after it started. A series with a date
 *  still to come isn't over. */
export function eventOver(e: { starts_at: string; ends_at?: string | null; dates?: { starts_at?: string; ends_at?: string | null }[] | null }, now = Date.now()): boolean {
  const end = e.ends_at ? new Date(e.ends_at).getTime() : new Date(e.starts_at).getTime() + 2 * 3600e3;
  if (end > now) return false;
  return !(e.dates ?? []).some((d) => d.starts_at && new Date(d.ends_at ?? d.starts_at).getTime() + (d.ends_at ? 0 : 2 * 3600e3) > now);
}

export async function feed(): Promise<FeedItem[]> {
  const me_ = await uid();
  const [ev, tasks, posts, updates, fr, sells] = await Promise.all([
    supabase.from("events").select(`*, org:orgs(${orgCard}), host:profiles!events_host_user_id_fkey(${card}), dates:event_dates(*)`)
      .gte("starts_at", new Date(Date.now() - 12 * 3600e3).toISOString()).neq("status", "cancelled").order("starts_at").limit(60),
    supabase.from("tasks").select(`*, poster:profiles!tasks_poster_id_fkey(${card})`).eq("status", "open").order("created_at", { ascending: false }).limit(30),
    supabase.from("posts").select(`*, author:profiles!posts_author_id_fkey(${card}), org:orgs(${orgCard}), event:events(id, starts_at)`).is("deleted_at", null).order("created_at", { ascending: false }).limit(40),
    supabase.from("event_updates").select(`*, event:events(id, title, starts_at, location_name, cover_path, org:orgs(${orgCard}))`).order("created_at", { ascending: false }).limit(20),
    friends(),
    // things for sale or trade from the last five days: they go in the feed like any post, so selling works all year
    // without a market tab that has to look full
    supabase.from("listings").select(`*, seller:profiles!listings_seller_id_fkey(${card}, verified)`).eq("kind", "item").eq("status", "active").gte("created_at", new Date(Date.now() - 5 * 864e5).toISOString()).order("created_at", { ascending: false }).limit(8),
  ]);
  // who saved or is going to the events above. only those events, and your own answers fetched on their own: asking
  // for every RSVP at the school hit the 1000-row cap, so a fresh save could be missing and the card flipped back to
  // unsaved (Dec 11)
  const evIds = ((ev.data ?? []) as { id: string }[]).map((e) => e.id);
  const [othersR, mineR] = evIds.length ? await Promise.all([
    supabase.from("event_rsvps").select("event_id, user_id, status").in("event_id", evIds).neq("status", "not_going").limit(5000),
    supabase.from("event_rsvps").select("event_id, user_id, status").in("event_id", evIds).eq("user_id", me_),
  ]) : [{ data: [] }, { data: [] }];
  const rsvpMap = new Map<string, { event_id: string; user_id: string; status: string }>();
  for (const r of [...((othersR.data ?? []) as any[]), ...((mineR.data ?? []) as any[])]) rsvpMap.set(r.event_id + ":" + r.user_id, r);
  const rsvps = { data: [...rsvpMap.values()] };
  if (!seenSnap) { try { seenSnap = new Set(((await supabase.rpc("my_seen")).data ?? []) as string[]); } catch { seenSnap = new Set(); } }
  const seen = seenSnap;
  let gate: Gate = { on: false, people: 0, need: 0, orgs: [], wide: [] };
  try { const g = (await supabase.rpc("feed_gate")).data as Gate | null; if (g) gate = g; } catch { /* everything to everyone */ }
  // what you're into nudges matching events up the feed (never hides anything)
  const likes = new Map<string, number>();
  try { for (const c of (await myInterests())?.categories ?? []) likes.set(c.name, c.score); } catch { /* the feed works without it */ }
  const top = Math.max(1, ...likes.values());
  let mySaid: string[] = [];
  try { mySaid = (((await supabase.from("profiles").select("interests").eq("id", me_).maybeSingle()).data as any)?.interests ?? []) as string[]; } catch { /* none */ }
  // and so does being free: events that don't clash with your classes or busy times come up a little sooner
  let blocks: ClassBlock[] = [];
  try { blocks = await classBlocks(me_); } catch { /* no schedule, no nudge */ }
  const lift = (e: EventRow) => {
    const s = likes.get(((e as any).org?.category ?? "") as string) ?? 0;
    // what you said you're into, matched on the event's own words
    const said = mySaid.length ? matchInterests(mySaid, `${e.title ?? ""} ${(e as any).description ?? ""} ${(e as any).org?.name ?? ""}`, (e as any).org?.category).length : 0;
    const hours = (s ? (s / top) * 12 : 0) + (said ? 10 + 4 * Math.min(2, said - 1) : 0) + (blocks.length && freeFor(blocks, e.starts_at, e.ends_at) ? 6 : 0);
    return hours ? new Date(new Date(e.created_at).getTime() + hours * 3600e3).toISOString() : e.created_at;
  };
  const friendIds = new Map(fr.map((f) => [f.id, f.full_name]));
  const byEvent = new Map<string, { saved: string[]; savedIds: string[]; total: number; mine: "saved" | "going" | null }>();
  for (const r of (rsvps.data ?? []) as { event_id: string; user_id: string; status: string }[]) {
    if (r.status === "not_going") continue;
    const e = byEvent.get(r.event_id) ?? { saved: [], savedIds: [], total: 0, mine: null };
    e.total += 1;
    if (r.user_id === me_) e.mine = r.status as "saved" | "going";
    else if (friendIds.has(r.user_id)) { e.saved.push(friendIds.get(r.user_id)!); e.savedIds.push(r.user_id); }
    byEvent.set(r.event_id, e);
  }
  // the friends named on a card are the ones you're closest to, not whoever saved it first
  try {
    const score = await closeness();
    for (const v of byEvent.values()) if (v.savedIds.length > 1) {
      const order = byCloseness(v.savedIds.map((id, i) => ({ id, name: v.saved[i] })), (x) => x.id, score);
      v.savedIds = order.map((x) => x.id); v.saved = order.map((x) => x.name);
    }
  } catch { /* keep the order they saved in */ }
  const mySaved = new Set([...byEvent.entries()].filter(([, v]) => v.mine).map(([k]) => k));
  // ---- a line of the conversation on some cards. one comment shows when a friend said something, or when a few
  // people have (two or more): a lone comment from a stranger isn't a conversation yet.
  const talk = new Map<string, Talk>();
  try {
    const rows = ((await supabase.from("comments").select(`id, target_type, target_id, body, author_id, created_at, author:profiles!comments_author_id_fkey(full_name)`).is("deleted_at", null).is("parent_id", null).in("target_type", ["event", "post"]).order("created_at", { ascending: false }).limit(400)).data ?? []) as any[];
    const by = new Map<string, any[]>();
    for (const r of rows) { const k = r.target_type + ":" + r.target_id; (by.get(k) ?? by.set(k, []).get(k)!).push(r); }
    // likes on those comments: the line under a card is the one people liked most
    const likeN = new Map<string, number>();
    try {
      const ids = rows.map((r: any) => r.id).filter(Boolean);
      if (ids.length) for (const l of ((await supabase.from("comment_likes").select("comment_id").in("comment_id", ids.slice(0, 400))).data ?? []) as { comment_id: string }[]) likeN.set(l.comment_id, (likeN.get(l.comment_id) ?? 0) + 1);
    } catch { /* no likes: newest wins */ }
    const best = (xs: any[]) => [...xs].sort((a, b) => (likeN.get(b.id) ?? 0) - (likeN.get(a.id) ?? 0))[0] ?? null;   // ties keep newest first
    for (const [k, list] of by) {
      // a friend's comment first (their most liked), then anyone's comment with 2+ likes, then the newest once 2+ people are talking
      const others = list.filter((r) => r.author && r.author_id !== me_);
      const pick = best(others.filter((r) => friendIds.has(r.author_id))) ?? best(others.filter((r) => (likeN.get(r.id) ?? 0) >= 2)) ?? (list.length >= 2 ? others[0] ?? null : null);
      talk.set(k, { count: list.length, top: pick ? { name: String(pick.author.full_name).split(" ")[0], body: pick.body, friend: friendIds.has(pick.author_id) } : null });
    }
  } catch { /* cards work without it */ }
  const now = Date.now(), H = 3600e3;
  const myOrgs = new Set(gate.orgs), wide = new Set(gate.wide);
  // what you do in rally (opens, saves, comments, who you follow), what your friends are into, what's catching on
  let sc = scorer();
  try { sc = scorer(await signals()); } catch { /* order by time alone */ }
  // ---- how far it has travelled. on a small campus everything reaches everyone (the gate is off). once it's on,
  // a new event or post starts with the people closest to it and goes campus-wide when it lands with them.
  const close = (orgId: string | null | undefined, cat: string | null | undefined, by: string | null | undefined) =>
    (!!orgId && myOrgs.has(orgId)) || (!!cat && (likes.get(cat) ?? 0) > 0) || by === me_ || (!!by && friendIds.has(by));
  const reaches = (i: FeedItem) => {
    if (!gate.on) return true;
    if (i.type === "event") {
      const e = i.event as any;
      const k = `event:${e.id}`;
      // it leaves its circle three ways: it trends, a friend of yours engages with it, or enough who saw it saved it
      return wide.has(k) || sc.isTrending(k) || sc.friends(k) > 0 || e.org?.kind === "official" || new Date(e.starts_at).getTime() - now < 24 * H || !!i.mine || i.saved.length > 0 || close(e.org_id, e.org?.category, e.host_user_id);
    }
    if (i.type === "post") { const p = i.post, k = `post:${p.id}`; return wide.has(k) || sc.isTrending(k) || sc.friends(k) > 0 || p.org?.kind === "official" || p.kind === "news" || close(p.org_id, p.org?.category, p.author_id); }
    return true;
  };
  // ---- when an event shows. announced: where a new post would be. then it steps back (it's still on campus and
  // the calendar) until about three days out, and again the day of. if you saved it you get reminders, not repeats.
  const eventAt = (e: EventRow, mine: boolean): string | null => {
    const made = new Date(e.created_at).getTime(), until = new Date(e.starts_at).getTime() - now;
    // saving it never sends it further down than it would sit anyway (it used to drop back to when it was posted,
    // so a saved event seemed to vanish from the feed, Dec 11)
    const base = now - made < 48 * H ? lift(e)
      : until <= 18 * H ? new Date(Math.max(made, Math.min(now - 1 * H, new Date(e.starts_at).getTime() - 18 * H))).toISOString()
      : until <= 72 * H ? new Date(Math.max(made, new Date(e.starts_at).getTime() - 72 * H)).toISOString()
      : null;   // the quiet stretch
    if (!mine) return base;
    const l = lift(e);
    return base && base > l ? base : l;
  };
  const fresh: FeedItem[] = [], resting: FeedItem[] = [];
  for (const e of (ev.data ?? []) as EventRow[]) {
    if (eventOver(e as any)) continue;   // it ended (or started over two hours ago with no end time): it's not "today" any more
    const b = byEvent.get(e.id) ?? { saved: [], savedIds: [], total: 0, mine: null };
    const at = eventAt(e, !!b.mine);
    (at ? fresh : resting).push({ type: "event", at: at ?? e.created_at, event: e, ...b, talk: talk.get("event:" + e.id) });
  }
  // a series isn't penalised for being one post: as each of its dates gets close (5 days out), that date goes out as
  // its own post too, once it's announced (Dec 11)
  for (const e of (ev.data ?? []) as EventRow[]) {
    if ((e.dates?.length ?? 0) < 2) continue;
    for (const d of e.dates!) {
      const st = new Date(d.starts_at).getTime(), until = st - now;
      if (until < -2 * H || until > 5 * 24 * H || !dateShown(d)) continue;
      const made = Math.max(new Date(e.created_at).getTime(), d.announce_at ? new Date(d.announce_at).getTime() : 0);
      const at = until <= 18 * H ? Math.max(made, now - 1 * H) : Math.max(made, st - 5 * 24 * H);
      fresh.push({ type: "date", at: new Date(at).toISOString(), event: e, date: d });
    }
  }
  for (const t of ((tasks.data ?? []) as Task[]).filter((t: any) => t.poster)) {
    if (t.expires_at && new Date(t.expires_at).getTime() < now) continue;   // past its time: it has come down
    // an open task is still news: it counts as posted within the last day while it's open, and as just now once it's
    // due within 18 hours (like an event coming back round), so open tasks don't sink under newer events and posts
    const made = new Date(t.created_at).getTime(), due = (t as any).due_at ? new Date((t as any).due_at).getTime() : null;
    const at = due != null && due - now <= 18 * H && due > now ? Math.max(made, now - 1 * H) : Math.max(made, now - 20 * H);
    fresh.push({ type: "task", at: new Date(at).toISOString(), task: t });
  }
  // recaps of events you went to (going, or checked in): they're yours, so they rank higher and say so on the card
  const recapIds = [...new Set(((posts.data ?? []) as any[]).filter((p) => p.kind === "recap" && p.event_id).map((p) => p.event_id as string))];
  if (recapIds.length) {
    const went = new Set((((await supabase.from("event_rsvps").select("event_id, status, checked_in_at").eq("user_id", me_).in("event_id", recapIds)).data ?? []) as any[])
      .filter((r) => r.status === "going" || r.checked_in_at).map((r) => r.event_id as string));
    for (const p of (posts.data ?? []) as any[]) if (p.kind === "recap" && went.has(p.event_id)) p.went = true;
  }
  // an ordinary post has a week in the feed; after that it lives on the org or the person's page
  // a PSA is news for now: it leaves the feed after two days (it stays on its page and on the poster's profile)
  for (const p of (posts.data ?? []).filter((p: any) => (p.author || p.org) && (!p.interest || mySaid.includes(p.interest) || p.author_id === me_) && !(p.tag === "headsup" && now - new Date(p.created_at).getTime() > 48 * H)) as any[]) (now - new Date(p.created_at).getTime() < 7 * 24 * H ? fresh : resting).push({ type: "post", at: p.created_at, post: p, talk: talk.get("post:" + p.id) });
  for (const u of (updates.data ?? []).filter((u: any) => u.event && mySaved.has(u.event_id)) as any[]) fresh.push({ type: "update", at: u.created_at, update: u });
  for (const l of ((sells as any).data ?? []) as Listing[]) if (l.seller) fresh.push({ type: "listing", at: l.created_at, listing: l });
  // ---- your order. everything starts at its time (when it was posted, or when an event comes back round) and is
  // moved up by hours for what makes it yours: the org and the person behind it, friends on it, it trending, the kind
  // of thing you use most. orgs you always scroll past drift down a little. nothing is hidden by this.
  for (const i of [...fresh, ...resting]) {
    if (i.type === "event") i.trending = sc.isTrending(`event:${i.event.id}`);
    else if (i.type === "post") i.trending = sc.isTrending(`post:${i.post.id}`);
  }
  const boost = (i: FeedItem): number => {
    if (i.type === "event") {
      const e = i.event as any, k = `event:${e.id}`;
      return 14 * sc.org(e.org_id) + 10 * sc.person(e.host_user_id) + 18 * sc.trending(k) + 6 * Math.min(3, sc.friends(k)) + 3 * sc.type("event") - 8 * sc.ignored(e.org_id);
    }
    if (i.type === "post") {
      const p = i.post, k = `post:${p.id}`;
      // a post about one of your interests, and a recap (a lot more if you were there), count as yours too (Dec 11:
      // recaps and interest posts all sat at the bottom, under every event that had come back round)
      const said = p.interest && mySaid.includes(p.interest) ? 10 : 0;
      const recap = p.kind === "recap" ? ((p as any).went ? 24 : 8) : 0;
      return 12 * sc.org(p.org_id) + 10 * sc.person(p.author_id) + 6 * sc.cat(p.org?.category) + 18 * sc.trending(k) + 6 * Math.min(3, sc.friends(k)) + 3 * sc.type("post") - 8 * sc.ignored(p.org_id) + said + recap;
    }
    if (i.type === "task") {
      // tasks don't collect upvotes or friends, so they used to sink under every event and post. what matters for a
      // task is that it's still open, soon and worth it: it rises as its due time gets close and with the pay
      const t = i.task as any, due = t.due_at ? new Date(t.due_at).getTime() - now : null;
      const soon = due == null ? 0 : due < 0 ? 0 : due < 6 * H ? 16 : due < 24 * H ? 10 : due < 72 * H ? 4 : 0;
      const pay = (t.pay_cents ?? 0) >= 3000 ? 8 : (t.pay_cents ?? 0) >= 1500 ? 5 : (t.pay_cents ?? 0) >= 500 ? 2 : 0;
      return 8 * sc.person(t.poster_id) + 3 * sc.type("task") + soon + pay + 6;
    }
    return 0;
  };
  const rankAt = new Map<FeedItem, number>();
  for (const i of [...fresh, ...resting]) rankAt.set(i, new Date(i.at).getTime() + boost(i) * H);
  // ---- posting a lot doesn't buy a lot of feed (Dec 11), the way Instagram quietly shows less of someone who floods
  // it. per person, by rank: their best thing is untouched, each one after it sinks a little further (8h, then 16h,
  // 24h...). a seller listing their whole closet or a reseller's 30 pairs of shoes: the two best listings stay in the
  // feed, the rest live on their profile and in the marketplace. orgs posting events aren't limited this way (a club's
  // calendar is the point); posts by the same person are.
  {
    const whoOf = (i: FeedItem): string | null => i.type === "listing" ? "u:" + i.listing.seller_id : i.type === "post" ? "u:" + (i.post.author_id ?? "") : i.type === "task" ? "u:" + (i.task as any).poster_id : null;
    const seenWho = new Map<string, number>();
    const drop = new Set<FeedItem>();
    for (const i of [...fresh, ...resting].sort((a2, b2) => (rankAt.get(b2) ?? 0) - (rankAt.get(a2) ?? 0))) {
      const w = whoOf(i); if (!w || w === "u:") continue;
      const n = (seenWho.get(w) ?? 0) + 1; seenWho.set(w, n);
      if (n > 1) rankAt.set(i, (rankAt.get(i) ?? 0) - 8 * H * (n - 1) * (i.type === "listing" ? 2 : 1));
      if (i.type === "listing" && n > 2) drop.add(i);
    }
    if (drop.size) for (const xs of [fresh, resting]) for (let k = xs.length - 1; k >= 0; k--) if (drop.has(xs[k])) xs.splice(k, 1);
  }
  const byRank = (a: FeedItem, b: FeedItem) => (rankAt.get(b) ?? 0) - (rankAt.get(a) ?? 0);
  // two things from the same org don't sit back to back when something else is close behind
  const spread = (xs: FeedItem[]) => {
    const orgOf = (i: FeedItem) => (i.type === "event" ? (i.event as any).org_id : i.type === "post" ? i.post.org_id : null) as string | null;
    const out = [...xs];
    for (let n = 1; n < out.length; n++) {
      const o = orgOf(out[n]);
      if (!o || o !== orgOf(out[n - 1])) continue;
      const j = out.findIndex((x, m) => m > n && m <= n + 3 && orgOf(x) !== o);
      if (j > 0) out.splice(n, 0, out.splice(j, 1)[0]);
    }
    return out;
  };
  // a feed that's all events in a row reads like a calendar: after three events, the next thing that isn't one (a post,
  // a recap, a task) moves up, as long as it's within the next six
  const mix = (xs: FeedItem[]) => {
    const out = [...xs];
    let run = 0;
    for (let n = 0; n < out.length; n++) {
      run = out[n].type === "event" ? run + 1 : 0;
      if (run < 3 || n + 1 >= out.length || out[n + 1].type !== "event") continue;
      const j = out.findIndex((x, m) => m > n + 1 && m <= n + 7 && x.type !== "event");
      if (j > 0) { out.splice(n + 1, 0, out.splice(j, 1)[0]); run = 0; }
    }
    return out;
  };
  let list = mix(spread(fresh.filter(reaches).sort(byRank)));
  // a quiet campus still gets a full feed: older things fill in underneath rather than leaving it bare
  if (list.length < 10) list = [...list, ...resting.filter(reaches).sort(byRank).slice(0, 14 - list.length)];
  // ---- new to you first, then a line, then what you've already scrolled past
  const isSeen = (i: FeedItem) => { const k = seenKey(i); return !!k && seen.has(k); };
  const unseen = list.filter((i) => !isSeen(i)), old = list.filter(isSeen);
  // there's always a task near the top when any are open: the best one moves up to third if none is in the first five
  const lift3 = (xs: FeedItem[]) => {
    const k = xs.findIndex((i) => i.type === "task");
    if (k > 4) xs.splice(2, 0, xs.splice(k, 1)[0]);
  };
  lift3(unseen.length ? unseen : old);
  return unseen.length && old.length ? [...unseen, { type: "caught", at: "" }, ...old] : unseen.length ? unseen : old;
}

// ---------- events ----------
export async function event(id: string) {
  return check(await supabase.from("events").select(`*, org:orgs(${orgCard}), host:profiles!events_host_user_id_fkey(${card}), dates:event_dates(*)`).eq("id", id).single()) as EventRow;
}
export async function eventPeople(id: string) {
  return (check(await supabase.from("event_rsvps").select(`status, checked_in_at, user:profiles(${card})`).eq("event_id", id).neq("status", "not_going")) as any[]).filter((r) => r.user);
}
export const rsvp = async (id: string, status: "saved" | "going" | "not_going") => check(await supabase.rpc("rsvp", { e: id, st: status }));
export async function unsave(id: string) {
  check(await supabase.from("event_rsvps").delete().eq("event_id", id).eq("user_id", await uid()));
}
export async function createEvent(e: Partial<EventRow> & { title: string; starts_at: string }) {
  track("event_created", { org: !!e.org_id, cover: !!e.cover_path, video: !!e.video_path });
  const me_ = await uid();
  const { data: p } = await supabase.from("profiles").select("school_id").eq("id", me_).single();
  return check(await supabase.from("events").insert({ ...e, school_id: (e as any).school_id ?? p!.school_id, created_by: me_, host_user_id: e.org_id ? null : me_ }).select().single());
}
export async function eventUpdatesFor(eventId: string) {
  return ((await supabase.from("event_updates").select("id, body, created_at").eq("event_id", eventId).order("created_at", { ascending: false }).limit(10)).data ?? []) as { id: string; body: string; created_at: string }[];
}
export async function postEventUpdate(eventId: string, body: string) {
  check(await supabase.from("event_updates").insert({ event_id: eventId, body, created_by: await uid() }));
}

// ---------- comments ----------
export async function comments(type: "event" | "post" | "task" | "pin", id: string) {
  return check(await supabase.from("comments").select(`*, author:profiles!comments_author_id_fkey(${card})`).eq("target_type", type).eq("target_id", id).is("deleted_at", null).order("created_at"));
}
export async function addComment(type: "event" | "post" | "task" | "pin", id: string, body: string, parent?: string) {
  check(await supabase.from("comments").insert({ target_type: type, target_id: id, body, parent_id: parent ?? null, author_id: await uid() }));
}

// ---------- orgs ----------
export async function orgs() {
  // member_count counts every active member (the list itself only shows the rows you're allowed to see)
  return (check(await supabase.from("orgs").select("*, member_count").eq("status", "active").eq("unclaimed", false).order("name")) as any[]).map((o) => ({ ...o, members: [{ count: o.member_count ?? 0 }] })) as Org[];
}
export async function myOrgs() {
  const sch = await keepTo();
  return (check(await supabase.from("org_members").select(`role, status, title, joined_at, org:orgs(*)`).eq("user_id", await uid()).eq("status", "active")) as any[]).filter((m) => m.org && (!sch || m.org.school_id === sch));
}
export async function org(id: string) {
  const [o, members, events] = await Promise.all([
    supabase.from("orgs").select("*, member_count").eq("id", id).single(),
    supabase.from("org_members").select(`role, title, status, notify_mode, user:profiles(${card})`).eq("org_id", id).eq("status", "active"),
    // the last two months too, so the org's calendar shows what it's been up to
    supabase.from("events").select("*").eq("org_id", id).gte("starts_at", new Date(Date.now() - 60 * 864e5).toISOString()).order("starts_at").limit(60),
  ]);
  return { org: check(o) as Org, members: (check(members) as any[]).filter((m) => m.user), events: check(events) as EventRow[] };
}
export async function myOrgStatus(id: string) {
  return (check(await supabase.from("org_members").select("status").eq("org_id", id).eq("user_id", await uid()).maybeSingle()) as { status: "active" | "requested" | "invited" } | null)?.status ?? null;
}
export const joinOrg = async (id: string, note?: string | null) => check(await supabase.rpc("join_org", { o: id, note: note?.trim() || null })) as "active" | "requested";
export type JoinInfo = { question: string | null; chat: boolean; dues: { title: string; amount_cents: number; due_at: string | null }[]; pay_methods?: PayMethod[]; acct_label?: string | null; updates: number };
export const orgJoinInfo = async (id: string) => (check(await supabase.rpc("org_join_info", { o: id })) ?? null) as JoinInfo | null;
export const setOrgJoining = async (id: string, pol: "open" | "request" | "invite", question?: string | null) => check(await supabase.rpc("set_org_joining", { o: id, pol, question: question?.trim() || null }));
export const moneyOfficers = async (o: string) => (check(await supabase.rpc("money_officers", { o })) ?? []) as string[];
export const setMoneyOfficers = async (o: string, ids: string[]) => check(await supabase.rpc("set_money_officers", { o, ids }));
export const duesRemind = async (d: string) => (check(await supabase.rpc("dues_remind", { d })) ?? 0) as number;
export const leaveOrg = async (id: string) => check(await supabase.rpc("leave_org", { o: id }));
export type ListingMatch = { id: string; name: string; tagline: string | null; category: string; score: number };
export const listingMatches = async (q: string) => (check(await supabase.rpc("listing_matches", { q })) ?? []) as ListingMatch[];
export async function createOrg(a: { name: string; tagline?: string; category?: string; kind?: Org["kind"]; join?: Org["join_policy"]; listed?: boolean; logo?: string | null; title?: string; claim?: string | null }) {
  return check(await supabase.rpc("create_org", {
    org_name: a.name, org_tagline: a.tagline ?? null, org_category: a.category ?? "interest", org_kind: a.kind ?? "club",
    org_join: a.join ?? "open", org_listed: a.listed ?? true, org_logo: a.logo ?? null, my_title: a.title ?? "president", claim_id: a.claim ?? null,
  })) as string;
}

// ---------- chat ----------
export type ThreadRow = { id: string; kind: string; /** a plan's own chat: leaves your messages after this, unless kept */ fades_at?: string | null; forum?: boolean; category?: string | null; position?: number; officers_only?: boolean; name: string | null; org_id: string | null; task_id: string | null; home_id?: string | null; project?: boolean; org_ids?: string[]; last_message_at: string; members: { user: Pick<Profile, "id" | "full_name" | "avatar_path">; share_location?: boolean }[]; last?: Message | null; unread: boolean; last_read_at?: string;
  /** pinned to the top of my chats */ pinned?: boolean;
  /** a message request to me that i haven't answered */ request?: boolean;
  /** i messaged them and they haven't accepted yet */ pending?: boolean;
  /** the chat began as a question about this task */ about_task?: string | null; about?: { status: string; claimer_id: string | null; poster_id: string } | null };
export const setChatLocation = async (t: string, on: boolean) => check(await supabase.rpc("set_chat_location", { t, on_: on }));
export const chatKeep = async (t: string) => check(await supabase.rpc("chat_keep", { t }));
export async function threads(): Promise<ThreadRow[]> {
  const me_ = await uid();
  const rows = check(await supabase.from("thread_members").select(`last_read_at, pinned, request, thread:threads(id, school_id, kind, forum, name, org_id, task_id, home_id, project, org_ids, about_task, category, position, officers_only, about:tasks!threads_about_task_fkey(status, claimer_id, poster_id), last_message_at, fades_at, members:thread_members(request, share_location, user:profiles(${card})))`).eq("user_id", me_)) as any[];
  // a person who left, was blocked, or isn't visible right now comes back empty; leave them out
  const sch = await keepTo();
  const ts = rows.filter((r) => r.thread && (!sch || r.thread.school_id === sch) && !(r.thread.fades_at && new Date(r.thread.fades_at) < new Date())).map((r) => ({ ...r.thread, members: (r.thread.members ?? []).filter((m: any) => m.user), unread: new Date(r.thread.last_message_at) > new Date(r.last_read_at), last_read_at: r.last_read_at, pinned: r.pinned, request: !!r.request, pending: r.thread.kind === "dm" && (r.thread.members ?? []).some((m: any) => m.user && m.user.id !== me_ && m.request) })) as ThreadRow[];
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
export const joinProject = async (t: string) => check(await supabase.rpc("join_project", { t }));
export type OrgProject = { id: string; name: string; last_message_at: string; people: number; mine: boolean; orgs: { id: string; name: string; logo_path: string | null; color: string }[] | null };
export const orgProjects = async (o: string) => (check(await supabase.rpc("org_projects", { o })) ?? []) as OrgProject[];
export const pinnedMessages = async (threadId: string) => check(await supabase.from("messages").select("*").eq("thread_id", threadId).not("pinned_at", "is", null).is("deleted_at", null).order("pinned_at", { ascending: false }).limit(20)) as Message[];
export const pinMessage = async (m: string, on: boolean) => check(await supabase.rpc("pin_message", { m, on_: on }));
// ---------- incoming students ----------
export type IncomingSpace = { year: number; admitted: number; guide: boolean; incoming: boolean; guides: number; channels: { id: string; name: string; mine: boolean; unread: boolean }[] };
export const incomingSpace = async () => check(await supabase.rpc("incoming_space")) as IncomingSpace | null;
export const joinAsGuide = async () => check(await supabase.rpc("join_as_guide")) as string;
export const leaveGuide = async () => check(await supabase.rpc("leave_guide"));
export const threadGuides = async (t: string) => (check(await supabase.rpc("thread_guides", { t })) ?? []) as { user_id: string; class_year: number | null }[];
export type IncomingPublic = { year: number; admitted: number; guides: number; faces: { name: string; avatar_path: string | null; year: number | null }[] };
export const incomingPublic = async (short: string) => check(await supabase.rpc("incoming_public", { short })) as IncomingPublic | null;
export async function requestIncoming(short: string, email: string, name: string, letterUri: string | null) {
  let path: string | null = null;
  if (letterUri) {
    path = `incoming/${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}.jpg`;
    const body = await (await fetch(letterUri)).arrayBuffer();
    const up = await supabase.storage.from("letters").upload(path, body, { contentType: "image/jpeg", upsert: false });
    if (up.error) path = null;
  }
  check(await supabase.rpc("request_incoming", { short, address: email, name_: name, letter: path }));
}
export type IncomingRequest = { id: string; email: string; full_name: string; class_year: number; letter_path: string | null; status: "waiting" | "ok" | "no"; created_at: string };
export const incomingRequests = async () => (check(await supabase.rpc("incoming_requests_admin")) ?? []) as IncomingRequest[];
export const decideIncoming = async (r: string, ok: boolean) => check(await supabase.rpc("decide_incoming", { r, ok }));
export const letterUrl = async (path: string) => (await supabase.storage.from("letters").createSignedUrl(path, 600)).data?.signedUrl ?? null;
export const orgActivity = async (o: string) => check(await supabase.rpc("org_activity", { o })) as { today: number; last_at: string | null } | null;
/** A share link for an event (or its vote): the short code, and who shared it so the host can see what sharing did. */
export const shareLink = (kind: "e" | "v" | "o", e: { id: string; share_code?: string | null }, ref?: string | null) =>
  `https://${process.env.EXPO_PUBLIC_DOMAIN}/${kind}/${e.share_code ?? e.id}${ref ? `?s=${ref}` : ""}`;
/** "Meet up before": a small group (up to 6) of people going to the same event, with a chat. */
export type EventPod = { thread_id: string | null; meet_spot?: string | null; meet_at?: string | null; members: { id: string; full_name: string; avatar_path: string | null }[]; groups: number; people: number };
export const eventPod = async (id: string) => check(await supabase.rpc("event_pod", { e: id })) as EventPod | null;
export const joinEventPod = async (id: string) => check(await supabase.rpc("join_event_pod", { e: id })) as string;
export const leaveEventPod = async (id: string) => check(await supabase.rpc("leave_event_pod", { e: id }));
export type ShareStats = { code: string; opens: number; week: number; signed_in: number; joined: number; sharers: { id: string; full_name: string; avatar_path: string | null; n: number }[] };
/** Count an open of a shared link: once per browser a day, credited to whoever shared it. */
export function logShareOpen(key: string, kind: "event" | "vote" | "org", ref?: string | null) {
  let v: string | null = null;
  try { v = localStorage.getItem("rally.visitor"); if (!v) { v = Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem("rally.visitor", v); } } catch { /* not on the web */ }
  supabase.rpc("log_share_open", { k: key, kind_: kind, ref: ref ?? null, visitor_: v }).then(() => {}, () => {});
}
export const orgShareStats = async (o: string) => check(await supabase.rpc("org_share_stats", { o })) as ShareStats | null;
export const eventShareStats = async (e: string) => check(await supabase.rpc("event_share_stats", { e })) as ShareStats | null;
// ---------- the town side (admins only for now) ----------
export type TownJob = { id: string; title: string; details: string | null; kind: string; pay_text: string | null; when_text: string | null; area: string | null; contact: string | null; status: "open" | "taken" | "done"; created_at: string; poster_name?: string | null; business?: boolean };
export const townJobs = async () => (check(await supabase.from("town_jobs").select("*").neq("status", "done").order("created_at", { ascending: false }).limit(60)) ?? []) as TownJob[];
export const addTownJob = async (j: Partial<TownJob>) => { const me = await uid(); const sch = (await supabase.from("profiles").select("school_id").eq("id", me).single()).data?.school_id; check(await supabase.from("town_jobs").insert({ ...j, school_id: sch })); };
export const setTownJob = async (id: string, status: TownJob["status"]) => check(await supabase.from("town_jobs").update({ status }).eq("id", id));
export type LocalPro = { id: string; name: string; trade: string; area: string | null; phone: string | null; website: string | null; about: string | null; vouches: number; again: number | null; fair: number | null; mine: boolean; notes: { note: string | null; job: string | null; again: boolean; name: string; at: string }[] };
export const localPros = async () => (check(await supabase.rpc("local_pros_list")) ?? []) as LocalPro[];
export const addLocalPro = async (p: Partial<LocalPro>) => { const me = await uid(); const sch = (await supabase.from("profiles").select("school_id").eq("id", me).single()).data?.school_id; const r = check(await supabase.from("local_pros").insert({ name: p.name, trade: p.trade, area: p.area, phone: p.phone, website: p.website, about: p.about, school_id: sch }).select("id").single()) as { id: string }; return r.id; };
export const vouchPro = async (pro: string, v: { again: boolean; fair: number | null; note: string | null; job: string | null }) => check(await supabase.from("pro_vouches").upsert({ pro_id: pro, ...v }));
export type GuideItem = { id: string; title: string; kind: string; when_text: string | null; where_text: string | null; blurb: string | null; months: number[]; link: string | null };
export const townGuide = async () => (check(await supabase.from("town_guide").select("*").order("title")) ?? []) as GuideItem[];
export const addGuideItem = async (g: Partial<GuideItem>) => { const me = await uid(); const sch = (await supabase.from("profiles").select("school_id").eq("id", me).single()).data?.school_id; check(await supabase.from("town_guide").insert({ ...g, school_id: sch })); };
/** `aboutTask`: asking the poster about their open task goes straight to their chats, not their requests. */
export const startDm = async (other: string, aboutTask?: string) => check(await supabase.rpc("start_dm", aboutTask ? { other, about_task: aboutTask } : { other })) as string;
export const acceptRequest = async (threadId: string) => check(await supabase.rpc("accept_request", { t: threadId }));
export const declineRequest = async (threadId: string) => check(await supabase.rpc("decline_request", { t: threadId }));
export const markRead = async (t: string) => check(await supabase.rpc("mark_read", { t }));
/** When i last read a chat (before opening it now marks it read). */
export const myLastRead = async (t: string) => { const { data } = await supabase.from("thread_members").select("last_read_at").eq("thread_id", t).eq("user_id", await uid()).maybeSingle(); return ((data as any)?.last_read_at ?? null) as string | null; };
export const groupInviteCode = async (t: string) => check(await supabase.rpc("group_invite_code", { t })) as string;
export const resetGroupLink = async (t: string) => check(await supabase.rpc("reset_group_link", { t })) as string;
export const joinGroup = async (code: string) => check(await supabase.rpc("join_group", { code })) as string;
export const removeFromGroup = async (t: string, uid: string) => check(await supabase.rpc("remove_from_group", { t, uid }));
export const markUnread = async (t: string) => check(await supabase.rpc("mark_unread", { t }));

// ---------- tasks ----------
export async function task(id: string) {
  return check(await supabase.from("tasks").select(`*, poster:profiles!tasks_poster_id_fkey(${card}), claimer:profiles!tasks_claimer_id_fkey(${card})`).eq("id", id).single()) as Task;
}
export async function myActiveTasks() {
  const me_ = await uid();
  return check(await supabase.from("tasks").select(`*, poster:profiles!tasks_poster_id_fkey(${card}), claimer:profiles!tasks_claimer_id_fkey(${card})`)
    .or(`claimer_id.eq.${me_},poster_id.eq.${me_}`).in("status", ["open", "claimed", "proof", "review", "disputed"]).order("created_at", { ascending: false })) as Task[];
}
export async function postTask(t: { title: string; details?: string; kind: TaskKind; pay_cents: number; location_name?: string; from_name?: string; to_name?: string; due_at?: string; when_hint?: string | null; est_minutes?: number | null; lat?: number; lng?: number; directions?: string | null; reward_text?: string | null; long_term?: boolean; photo_paths?: string[]; anywhere?: boolean }) {
  const me_ = await uid();
  const { data: p } = await supabase.from("profiles").select("school_id").eq("id", me_).single();
  return check(await supabase.from("tasks").insert({ ...t, school_id: p!.school_id, poster_id: me_ }).select().single()) as Task;
}
/** Change a task's words, time or place while nobody has it yet. The pay can't change. */
export const editTask = async (id: string, x: { title?: string; details?: string | null; due_at?: string | null; when_hint?: string | null; location_name?: string | null; directions?: string | null; anywhere?: boolean }) => check(await supabase.rpc("task_edit", { t: id, x })) as Task;
/** Fix a post's words (author, or an officer for an org's post). It then says "edited". */
export const editPost = async (id: string, title: string | null, body: string | null) => check(await supabase.rpc("edit_post", { p: id, new_title: title, new_body: body }));
/** Change an event. Moving the time or place tells everyone going or saved. */
export const editEvent = async (id: string, x: { title?: string; description?: string | null; starts_at?: string; ends_at?: string | null; location_name?: string | null; directions?: string | null }) => check(await supabase.rpc("event_edit", { e: id, x }));
export const claimTask = async (id: string) => check(await supabase.rpc("claim_task", { t: id })) as string;
export const advanceTask = async (id: string) => check(await supabase.rpc("advance_task", { t: id })) as Task;
export const submitProof = async (id: string, path: string) => check(await supabase.rpc("submit_task_proof", { t: id, photo_path: path })) as Task;
export const confirmTask = async (id: string) => check(await supabase.rpc("confirm_task", { t: id })) as Task;
export const cancelTask = async (id: string) => check(await supabase.rpc("cancel_task", { t: id }));
export const disputeTask = async (id: string, why: string) => check(await supabase.rpc("dispute_task", { t: id, why }));
/** Whether you already said if you'd work with them again on this task (the card asks once). */
export const myTaskRating = async (id: string) => !!(await supabase.from("task_ratings").select("task_id").eq("task_id", id).eq("rater_id", await uid()).maybeSingle()).data;
export const rateTask = async (id: string, again: boolean, tags: string[]) => check(await supabase.rpc("rate_task", { t: id, again, tag_list: tags }));

// ---------- money ----------
export async function balance(): Promise<number> {
  const r = check(await supabase.from("my_balance").select("balance_cents").single()) as { balance_cents: number };
  return r.balance_cents;
}
export async function ledger() {
  return check(await supabase.from("ledger_entries").select("*").order("created_at", { ascending: false }).limit(50));
}
/** Gmail or Outlook for this address's domain, worked out on the server from the domain's mail records. Null if
 *  it can't tell, or doesn't answer within a couple of seconds (the sign-in screen shouldn't wait on it). */
export async function mailProvider(email: string): Promise<"gmail" | "outlook" | null> {
  const domain = email.split("@")[1]?.trim().toLowerCase();
  if (!domain) return null;
  try {
    const ask = supabase.functions.invoke("mail-provider", { body: { domain } }).then((r) => ((r.data as { provider?: "gmail" | "outlook" | null } | null)?.provider ?? null));
    return await Promise.race([ask, new Promise<null>((ok) => setTimeout(() => ok(null), 2500))]);
  } catch { return null; }
}
async function fn<T>(name: string, body: unknown): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body: body as any });
  if (error) {
    const ctx = (error as any).context;
    const msg = ctx?.json ? (await ctx.json().catch(() => null))?.error : null;
    throw new Error(msg ?? error.message);
  }
  return data as T;
}
export const holdTaskFromBalance = async (taskId: string) => check(await supabase.rpc("hold_task_from_balance", { t: taskId }));
export const inviteToEvent = async (eventId: string, people: string[]) => check(await supabase.rpc("invite_to_event", { e: eventId, people })) as number;
export type SavedCard = { id: string; brand: string; last4: string; wallet: string | null };
/** Holds a task's pay. With `method` (a saved card) it tries to hold it there and then, with no card form: `held` says it worked. */
export const holdTaskPayment = (taskId: string, method?: string) => fn<{ held?: boolean; client_secret: string; customer: string; ephemeral_key: string; customer_session?: string | null }>("payments", { action: "hold", task_id: taskId, ...(method ? { method } : {}) });
export const savedCard = async () => { try { return (await fn<{ method: SavedCard | null }>("payments", { action: "method" })).method; } catch { return null; } };
export const forgetCard = (id: string) => fn<{ ok: boolean }>("payments", { action: "forget", method: id });
export const cardName = (m: SavedCard) => `${m.wallet === "apple_pay" ? "apple pay" : m.wallet === "google_pay" ? "google pay" : m.brand} ·· ${m.last4}`;
export const payoutOnboarding = () => fn<{ url: string }>("payments", { action: "onboard" });
export const cashOut = (amount_cents: number, instant: boolean) => fn<{ ok?: boolean; needs_onboarding?: boolean }>("cash-out", { amount_cents, instant });
export const startVerification = () => fn<{ session_id: string; ephemeral_key: string; url: string }>("verify", {});

// ---------- pins ----------
export async function pins() {
  return check(await supabase.from("pins").select(`*, author:profiles!pins_author_id_fkey(${card})`).order("created_at", { ascending: false })) as (Pin & { author: any })[];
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
  const sch = await keepTo();
  return (check(await supabase.from("user_locations").select(`*, user:profiles(${card}, school_id)`).neq("user_id", await uid())) as any[]).filter((l) => !sch || l.user?.school_id === sch);
}

// ---------- safety ----------
export type ReportReason = "photo" | "name" | "not_student" | "harassment" | "spam" | "unsafe" | "other";
export const report = async (type: "profile" | "event" | "post" | "task" | "pin" | "message" | "org" | "comment" | "drop" | "drawing" | "shoutout" | "album_photo" | "wish", id: string, reason: ReportReason, details?: string) =>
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
// ---------- student groups and committees ----------
export const createGroup = async (a: { name: string; about?: string; listed: boolean; fromChat?: string | null }) =>
  check(await supabase.rpc("create_group", { group_name: a.name, about_: a.about ?? null, listed_: a.listed, from_chat: a.fromChat ?? null })) as string;
export const setGroupListed = async (orgId: string, listed: boolean) => check(await supabase.rpc("set_group_listed", { o: orgId, listed_: listed }));
export type OrgFamily = { parent: { id: string; name: string; logo_path: string | null; color: string | null } | null; committees: { id: string; name: string; tagline: string | null; logo_path: string | null; color: string | null; members: number }[]; requests: { id: string; name: string }[] };
export const orgFamily = async (orgId: string) => (check(await supabase.rpc("org_family", { o: orgId })) ?? { parent: null, committees: [], requests: [] }) as OrgFamily;
export const requestParent = async (child: string, parent: string) => check(await supabase.rpc("request_parent", { child, parent }));
export const decideParent = async (child: string, parent: string, ok: boolean) => check(await supabase.rpc("decide_parent", { child, parent, ok }));
export const leaveParent = async (child: string) => check(await supabase.rpc("leave_parent", { child }));
// ---------- where you live ----------
export type HomeChannel = { id: string; name: string; ra_only: boolean; last_message_at: string; unread: boolean };
export type MyHome = { id: string; name: string; kind: "hall" | "off"; area: string | null; areas: string[]; joined_at: string; can_switch_at: string | null; ra: { id: string; full_name: string } | null; i_am_ra: boolean; ra_pending: boolean; people: number; channels: HomeChannel[] };
export type HomeRow = { id: string; name: string; kind: "hall" | "off"; areas: string[]; people: number; ra: boolean };
export const homes = async () => (check(await supabase.rpc("homes_list")) ?? { mine: null, homes: [] }) as { mine: MyHome | null; homes: HomeRow[] };
export const joinHome = async (homeId: string, area?: string | null) => check(await supabase.rpc("join_home", { h: homeId, area_: area ?? null }));
export const leaveHome = async () => check(await supabase.rpc("leave_home"));
export const requestRA = async (proofPath: string) => check(await supabase.rpc("request_ra", { proof: proofPath }));
export type RARequest = { id: string; proof_path: string; created_at: string; hall: string; school: string; user: { id: string; full_name: string; avatar_path: string | null; school_email: string } };
export const raRequests = async () => (check(await supabase.rpc("ra_requests")) ?? []) as RARequest[];
export const decideRA = async (id: string, ok: boolean) => check(await supabase.rpc("decide_ra", { r: id, ok }));
export const threadRAs = async (threadId: string) => (((await supabase.rpc("thread_ras", { t: threadId })).data ?? []) as string[]);
export const renameGroup = async (threadId: string, title: string) => check(await supabase.rpc("rename_group", { t: threadId, title }));
export const addToGroup = async (threadId: string, userId: string) => check(await supabase.rpc("add_to_group", { t: threadId, uid: userId }));
export const leaveGroup = async (threadId: string) => check(await supabase.rpc("leave_group", { t: threadId }));

// ---------- org tools (officers) ----------
export type OrgRequest = { user_id: string; full_name: string; avatar_path: string | null; status: "requested" | "invited"; joined_at: string; note?: string | null };
export const orgRequests = async (orgId: string) => check(await supabase.rpc("org_requests", { o: orgId })) as OrgRequest[];
export const inviteMember = async (orgId: string, userId: string) => check(await supabase.rpc("invite_member", { o: orgId, uid: userId }));
export const reviewRequest = async (orgId: string, userId: string, approve: boolean) => check(await supabase.rpc("review_request", { o: orgId, uid: userId, approve }));
export const removeMember = async (orgId: string, userId: string) => check(await supabase.rpc("remove_member", { o: orgId, uid: userId }));
export const setMember = async (orgId: string, userId: string, role: "member" | "officer" | "owner", title?: string | null) =>
  check(await supabase.rpc("set_member", { o: orgId, uid: userId, new_role: role, new_status: "active", new_title: title ?? null }));
export type Dues = { id: string; org_id: string; title: string; amount_cents: number; due_at: string | null; payments: { user_id: string; paid_at: string }[] };
export async function orgDues(orgId: string) {
  return check(await supabase.from("org_dues").select("*, payments:org_dues_payments(user_id, paid_at)").eq("org_id", orgId).order("created_at", { ascending: false })) as Dues[];
}
export async function createDues(orgId: string, title: string, amount_cents: number, due_at?: string | null) {
  check(await supabase.from("org_dues").insert({ org_id: orgId, title, amount_cents, due_at: due_at ?? null, created_by: await uid() }));
}
/** Dues from the orgs you're in, with whether you've been marked paid. */
export async function myDues() {
  const me_ = await uid();
  const r = await supabase.from("org_dues").select("id, title, amount_cents, due_at, created_at, org:orgs(id, name, logo_path, color), payments:org_dues_payments(user_id, paid_at)").order("created_at", { ascending: false }).limit(40);
  return ((r.data ?? []) as any[]).map((d) => ({ ...d, paid: (d.payments ?? []).find((p: any) => p.user_id === me_)?.paid_at ?? null }));
}
// ---------- paying a club: school account (bursar), venmo, or cash ----------
export type PayMethod = "account" | "venmo" | "cash" | "link";
export type PayStatus = "agreed" | "submitted" | "claimed" | "pending" | "paid";
export type PayOptions = { org: { id: string; name: string }; title: string; amount_cents: number; methods: PayMethod[]; venmo: string | null; link?: string | null; link_label?: string | null; acct_label: string | null; sid_label: string; sid_end: string | null; paid_by_officer: boolean; charge: { id: string; method: PayMethod; status: PayStatus; created_at: string } | null };
export const payOptions = async (kind: "dues" | "ticket", ref: string) => check(await supabase.rpc("pay_options", { kind_: kind, ref })) as PayOptions;
export const payStart = async (kind: "dues" | "ticket", ref: string, method: PayMethod) => check(await supabase.rpc("pay_start", { kind_: kind, ref, method_: method })) as string;
export const payCancel = async (charge: string) => check(await supabase.rpc("pay_cancel", { c: charge }));
export const paySettle = async (charge: string, got: boolean) => check(await supabase.rpc("pay_settle", { c: charge, got }));
export const setStudentId = async (sid: string) => check(await supabase.rpc("set_student_id", { sid_: sid }));
export type OrgCharge = { id: string; kind: "dues" | "ticket"; method: PayMethod; status: PayStatus; amount_cents: number; created_at: string; user_id: string; full_name: string; avatar_path: string | null; dues_id: string | null; event_id: string | null; title: string | null };
export const orgCharges = async (orgId: string) => (check(await supabase.rpc("org_charges_list", { o: orgId })) ?? []) as OrgCharge[];
export type SheetRow = { name: string; sid: string; email: string; amount_cents: number; for: string | null; agreed_at: string };
export const orgAccountSheet = async (orgId: string, fresh: boolean) => (check(await supabase.rpc("org_account_sheet", { o: orgId, fresh })) ?? []) as SheetRow[];
export type MyCharge = { id: string; kind: "dues" | "ticket"; method: PayMethod; status: PayStatus; amount_cents: number; dues_id: string | null; event_id: string | null; title: string | null; org: { id: string; name: string; logo_path: string | null; color: string | null } };
export const myCharges = async () => (check(await supabase.rpc("my_charges")) ?? []) as MyCharge[];
export const setOrgPay = async (orgId: string, collect: string[], methods: PayMethod[], venmo: string | null, dues?: number | null, period?: "semester" | "year", link?: string | null, linkLabel?: string | null) =>
  check(await supabase.rpc("set_org_pay", { o: orgId, collect, methods, venmo, dues: dues ?? null, period: period ?? null, link: link ?? null, link_label: linkLabel ?? null }));
export const setSchoolWays = async (ways: PayMethod[], school?: string | null) => check(await supabase.rpc("set_school_ways", { ways, s: school ?? null }));
export const schoolPay = async () => ((await supabase.rpc("school_pay")).data ?? null) as { acct_label: string | null; sid_label: string | null; digits?: number | null; ways?: PayMethod[] } | null;
export const setSchoolPay = async (acct: string | null, sid: string | null, digits: number | null, school?: string | null) => check(await supabase.rpc("set_school_pay", { acct: acct ?? "", sid, digits, s: school ?? null }));
export const payStatusLabel = (m: PayMethod, s: PayStatus, acct = "bursar") => s === "paid" ? "paid" : m === "account" ? (s === "submitted" ? `on your ${acct} bill` : `going on your ${acct} bill`) : m === "venmo" ? "sent · waiting for the treasurer" : m === "link" ? "paid online · waiting for the treasurer" : "paying in person";
export const markDues = async (duesId: string, userId: string, paid: boolean) => check(await supabase.rpc("mark_dues", { d: duesId, uid: userId, paid }));
export type Attendance = { event_id: string; title: string; starts_at: string; going: number; checked_in: number };
export const orgAttendance = async (orgId: string) => check(await supabase.rpc("org_attendance", { o: orgId })) as Attendance[];
export async function orgPoints(orgId: string) {
  return check(await supabase.from("org_points_totals").select("user_id, points").eq("org_id", orgId)) as { user_id: string; points: number }[];
}
export async function givePoints(orgId: string, userId: string, points: number, reason: string) {
  check(await supabase.from("org_points").insert({ org_id: orgId, user_id: userId, points, reason, given_by: await uid() }));
}

// ---------- check-in and ratings ----------
export const isEventHost = async (eventId: string) => check(await supabase.rpc("is_event_host", { e: eventId })) as boolean;
export const openCheckin = async (eventId: string) => check(await supabase.rpc("open_checkin", { e: eventId })) as string;
export const closeCheckin = async (eventId: string) => check(await supabase.rpc("close_checkin", { e: eventId }));
export const checkIn = async (eventId: string, code: string) => check(await supabase.rpc("check_in", { e: eventId, code }));
export const eventCheckedIn = async (eventId: string) => check(await supabase.rpc("event_checked_in", { e: eventId })) as { user_id: string; full_name: string; avatar_path: string | null; checked_in_at: string }[];
export async function rateEvent(eventId: string, stars: number) {
  check(await supabase.from("event_ratings").upsert({ event_id: eventId, user_id: await uid(), stars }, { onConflict: "event_id,user_id", ignoreDuplicates: true }));
}
export async function myEventRating(eventId: string) {
  return (check(await supabase.from("event_ratings").select("stars").eq("event_id", eventId).eq("user_id", await uid()).maybeSingle()) as { stars: number } | null)?.stars ?? null;
}
export async function eventRatingSummary(eventId: string) {
  const r = check(await supabase.rpc("event_rating_summary", { e: eventId })) as { average: number | null; ratings: number }[];
  return r[0] ?? { average: null, ratings: 0 };
}

// ---------- location groups ----------
export type ShareGroup = { id: string; name: string; active: boolean; members: { user_id: string }[] };
export async function shareGroups() {
  return check(await supabase.from("share_groups").select("id, name, active, members:share_group_members(user_id)").order("created_at")) as ShareGroup[];
}
export async function createShareGroup(name: string, memberIds: string[]) {
  const g = check(await supabase.from("share_groups").insert({ name }).select("id").single()) as { id: string };
  if (memberIds.length) check(await supabase.from("share_group_members").insert(memberIds.map((user_id) => ({ group_id: g.id, user_id }))));
  return g.id;
}
export async function setShareGroupActive(id: string, active: boolean) { check(await supabase.from("share_groups").update({ active }).eq("id", id)); }
export async function deleteShareGroup(id: string) { check(await supabase.from("share_groups").delete().eq("id", id)); }
export async function setShareGroupMember(groupId: string, userId: string, on: boolean) {
  if (on) check(await supabase.from("share_group_members").insert({ group_id: groupId, user_id: userId }));
  else check(await supabase.from("share_group_members").delete().eq("group_id", groupId).eq("user_id", userId));
}

// ---------- services and bookings ----------
export const SERVICE_CATEGORIES = ["tutoring", "hair", "photo", "tech", "moving", "music", "other"] as const;
export type ServiceCategory = (typeof SERVICE_CATEGORIES)[number];
export type Slot = { id: string; service_id: string; starts_at: string; booked_by: string | null; note: string | null; booker?: Pick<Profile, "id" | "full_name" | "avatar_path"> | null };
export type Service = {
  id: string; provider_id: string; title: string; description: string | null; category: ServiceCategory; price_cents: number;
  duration_min: number; location_name: string | null; active: boolean; photo_paths?: string[] | null; link?: string | null; tags?: string[] | null;
  provider?: Pick<Profile, "id" | "full_name" | "avatar_path"> & { verified?: boolean }; slots?: Slot[]; reviews?: { stars: number }[];
};
export async function services() {
  return check(await supabase.from("services").select(`*, provider:profiles!services_provider_id_fkey(${card}, verified), slots:service_slots(id, starts_at, booked_by), reviews:service_reviews(stars)`).eq("active", true).order("created_at", { ascending: false })) as Service[];
}
export async function service(id: string) {
  return check(await supabase.from("services").select(`*, provider:profiles!services_provider_id_fkey(${card}, verified), slots:service_slots(id, service_id, starts_at, booked_by, note, booker:profiles(${card}))`).eq("id", id).single()) as Service;
}
export async function createService(a: { title: string; description?: string; category: ServiceCategory; price_cents: number; duration_min: number; location_name?: string }) {
  const me_ = check(await supabase.from("profiles").select("school_id").eq("id", await uid()).single()) as { school_id: string };
  return (check(await supabase.from("services").insert({ ...a, school_id: me_.school_id }).select("id").single()) as { id: string }).id;
}
export async function setServiceActive(id: string, active: boolean) { check(await supabase.from("services").update({ active }).eq("id", id)); }
export async function addSlot(serviceId: string, startsAt: string) { check(await supabase.from("service_slots").insert({ service_id: serviceId, starts_at: startsAt })); }
export async function removeSlot(id: string) { check(await supabase.from("service_slots").delete().eq("id", id)); }
export const bookSlot = async (slotId: string, note?: string) => check(await supabase.rpc("book_slot", { slot: slotId, note: note ?? null })) as string;
export type ProviderPage = {
  id: string; full_name: string; avatar_path: string | null; verified: boolean; class_year: number | null; major: string | null; mine: boolean;
  headline: string | null; about: string | null; banner_path: string | null; links: string[];
  services: { id: string; title: string; description: string | null; category: ServiceCategory; price_cents: number; duration_min: number; location_name: string | null; photo: string | null; active: boolean; stars: number | null; reviews: number }[];
  slots: { id: string; service_id: string; starts_at: string }[];
  stars: number | null; review_n: number; booked_n: number;
  reviews: { stars: number; body: string; at: string; service: string; by: string; by_path: string | null; by_id: string }[];
};
export const providerPage = async (id: string) => check(await supabase.rpc("provider_page", { u: id })) as ProviderPage | null;
export const saveProviderPage = async (headline: string, about: string, banner: string | null, links: string[]) =>
  check(await supabase.rpc("provider_page_save", { headline_: headline, about_: about, banner_: banner, links_: links }));
export const cancelBooking = async (slotId: string) => check(await supabase.rpc("cancel_booking", { slot: slotId }));

// ---------- moderation (admins) ----------
export async function isAdmin() {
  return !!(check(await supabase.rpc("is_admin")) as boolean);
}
export type ModReport = { id: string; created_at: string; reason: ReportReason; details: string | null; target_type: "profile" | "event" | "post" | "task" | "pin" | "message" | "org" | "comment" | "drop" | "drawing" | "shoutout" | "album_photo"; target_id: string; reporter: string | null; summary: string | null; report_count: number; /** an album photo */ image_path?: string | null; /** where it is in the app */ link?: string | null; /** whose it is */ owner_name?: string | null };
export const modQueue = async () => check(await supabase.rpc("mod_queue")) as ModReport[];
/** A moderator removes something straight away (mods only, at their own school), instead of reporting it to themselves. */
export const modRemove = async (kind: "post" | "comment" | "message" | "drawing" | "shoutout" | "album_photo" | "profile" | "event" | "pin" | "task" | "listing" | "drop" | "deal" | "roommate", id: string) =>
  check(await supabase.rpc("mod_remove", { kind, target: id }));
export const modResolve = async (reportId: string, action: "dismiss" | "hide" | "suspend", note?: string) => check(await supabase.rpc("mod_resolve", { report_id: reportId, action, note: note ?? null }));
export const modPendingOrgs = async () => check(await supabase.rpc("mod_pending_orgs")) as Org[];
export const modReviewOrg = async (orgId: string, approve: boolean) => check(await supabase.rpc("mod_review_org", { o: orgId, approve }));

// ---------- deals, class space, class schedule ----------
// These read tables added in a later database update; until it's applied they quietly return nothing.
export type CampusHours = { id: string; name: string; kind: "food" | "study" | "gym" | "services" | "shops" | "other"; days: number[]; open_min: number; close_min: number; building?: string | null; note?: string | null };
export async function campusHours(): Promise<CampusHours[]> {
  const r = await supabase.from("campus_hours").select("id, name, kind, days, open_min, close_min, building, note").order("name");
  return r.error ? [] : (r.data as CampusHours[]);
}
export async function addCampusHours(h: Omit<CampusHours, "id">) {
  const me_ = check(await supabase.from("profiles").select("school_id").eq("id", await uid()).single()) as { school_id: string };
  check(await supabase.from("campus_hours").insert({ ...h, school_id: me_.school_id, created_by: await uid() }));
}
export async function removeCampusHours(id: string) { check(await supabase.from("campus_hours").delete().eq("id", id)); }
export type Deal = { id: string; business: string; title: string; detail: string | null; redeem: string; location_name: string | null; ends_at: string | null; created_at: string; category?: DealCat; uses?: number; /** the place or the food */ image_path?: string | null };
export const DEAL_CATS = ["food", "coffee", "shopping", "services", "fun"] as const;
export type DealCat = (typeof DEAL_CATS)[number];
export const useDeal = async (id: string) => check(await supabase.rpc("use_deal", { d: id })) as number;
export async function deals(): Promise<Deal[]> {
  const r = await supabase.from("deals").select("*").order("created_at", { ascending: false });
  return r.error ? [] : (r.data as Deal[]);
}
export async function createDeal(d: { business: string; title: string; detail?: string; redeem?: string; location_name?: string; ends_at?: string | null; category?: DealCat; image_path?: string | null }) {
  const me_ = check(await supabase.from("profiles").select("school_id").eq("id", await uid()).single()) as { school_id: string };
  check(await supabase.from("deals").insert({ ...d, school_id: me_.school_id, created_by: await uid() }));
}
export async function deleteDeal(id: string) { check(await supabase.from("deals").delete().eq("id", id)); }
export async function classSpace(): Promise<string | null> {
  const r = await supabase.rpc("my_class_space");
  return r.error ? null : (r.data as string | null);
}
export type ClassBlock = { id: string; title: string; location: string | null; days: number[]; start_min: number; end_min: number; busy?: boolean };
export async function classBlocks(userId?: string): Promise<ClassBlock[]> {
  const r = await supabase.from("class_blocks").select("*").eq("user_id", userId ?? (await uid())).order("start_min");
  return r.error ? [] : (r.data as ClassBlock[]);
}
export async function addClassBlock(b: Omit<ClassBlock, "id">) { check(await supabase.from("class_blocks").insert(b)); }
export async function removeClassBlock(id: string) { check(await supabase.from("class_blocks").delete().eq("id", id)); }

// ---------- study spots (added in a later database update; quiet until it's applied) ----------
export type StudySpot = { id: string; name: string; building: string | null; vibe: "quiet" | "group" | "cafe" | "late" | "outside"; note: string | null; people: number; friends: Pick<Profile, "id" | "full_name" | "avatar_path">[] };
export async function studySpots(): Promise<{ spots: StudySpot[]; mine: { spot_id: string; until: string } | null }> {
  const me_ = await uid();
  const [sp, counts, who] = await Promise.all([
    supabase.from("study_spots").select("id, name, building, vibe, note").order("name"),
    supabase.rpc("spot_counts"),
    supabase.from("study_checkins").select(`user_id, spot_id, until, user:profiles(${card})`),
  ]);
  if (sp.error) return { spots: [], mine: null };
  const n = new Map(((counts.data ?? []) as { spot_id: string; people: number }[]).map((c) => [c.spot_id, c.people]));
  const rows = (who.data ?? []) as any[];
  const mine = rows.find((r) => r.user_id === me_) ?? null;
  return {
    spots: (sp.data as any[]).map((x) => ({ ...x, people: n.get(x.id) ?? 0, friends: rows.filter((r) => r.spot_id === x.id && r.user_id !== me_).map((r) => r.user) })),
    mine: mine ? { spot_id: mine.spot_id, until: mine.until } : null,
  };
}
export const studyCheckIn = async (spotId: string, minutes: number, about?: string) => check(await supabase.rpc("study_check_in", { spot: spotId, minutes, about: about ?? null }));
export const studyCheckOut = async () => check(await supabase.rpc("study_check_out"));
export async function addStudySpot(a: { name: string; building?: string; vibe: StudySpot["vibe"]; note?: string }) {
  const me_ = check(await supabase.from("profiles").select("school_id").eq("id", await uid()).single()) as { school_id: string };
  check(await supabase.from("study_spots").insert({ ...a, school_id: me_.school_id, created_by: await uid() }));
}

// ---------- move-out swap + housing (added in a later database update; quiet until it's applied) ----------
export const LISTING_CATEGORIES = { item: ["furniture", "electronics", "books", "kitchen", "clothes", "bike", "other"], sublet: ["room", "apartment"] } as const;
export type Listing = {
  id: string; seller_id: string; kind: "item" | "sublet"; title: string; description: string | null; price_cents: number; category: string;
  photo_paths: string[]; location_name: string | null; available_from: string | null; available_to: string | null; status: "active" | "gone"; created_at: string; /** what they would take in trade */ trade_for?: string | null; reserved_by?: string | null; video_url?: string | null; landlord_id?: string | null; lat?: number | null; lng?: number | null;
  seller?: Pick<Profile, "id" | "full_name" | "avatar_path"> & { verified?: boolean };
};
export async function listings(kind: Listing["kind"]): Promise<Listing[]> {
  const r = await supabase.from("listings").select(`*, seller:profiles!listings_seller_id_fkey(${card}, verified)`).eq("kind", kind).order("created_at", { ascending: false }).limit(100);
  return r.error ? [] : (r.data as Listing[]);
}
export async function createListing(a: Pick<Listing, "kind" | "title" | "price_cents" | "category"> & { trade_for?: string | null; description?: string; photo_paths?: string[]; location_name?: string; available_from?: string | null; available_to?: string | null; video_url?: string | null; landlord_id?: string | null; lat?: number | null; lng?: number | null }) {
  const me_ = check(await supabase.from("profiles").select("school_id").eq("id", await uid()).single()) as { school_id: string };
  check(await supabase.from("listings").insert({ ...a, school_id: me_.school_id }));
}
export async function setListingStatus(id: string, status: Listing["status"]) { check(await supabase.from("listings").update({ status }).eq("id", id)); }
/** Your listings (two or more, still for sale) become one: every photo, a line per item, the cheapest price. */
export const combineListings = async (ids: string[], title: string) => check(await supabase.rpc("combine_listings", { ids, title })) as string;
export async function deleteListing(id: string) { check(await supabase.from("listings").delete().eq("id", id)); }

// ---------- stories (added in a later database update; quiet until it's applied) ----------
export type Story = { id: string; user_id: string; image_path: string; caption: string | null; place_name: string | null; created_at: string; user?: Pick<Profile, "id" | "full_name" | "avatar_path"> };
/** Live stories from me and my friends, grouped by person, newest people first. */
export async function stories(): Promise<{ user: NonNullable<Story["user"]>; items: Story[] }[]> {
  const r = await supabase.from("stories").select(`*, user:profiles(${card})`).order("created_at");
  if (r.error) return [];
  const by = new Map<string, { user: NonNullable<Story["user"]>; items: Story[] }>();
  for (const st of r.data as Story[]) { if (!st.user) continue; const g = by.get(st.user_id) ?? { user: st.user, items: [] }; g.items.push(st); by.set(st.user_id, g); }
  return [...by.values()].sort((a, b) => b.items[b.items.length - 1].created_at.localeCompare(a.items[a.items.length - 1].created_at));
}
export async function postStory(image_path: string, caption?: string, place_name?: string) {
  check(await supabase.from("stories").insert({ image_path, caption: caption ?? null, place_name: place_name ?? null }));
}
export async function deleteStory(id: string) { check(await supabase.from("stories").delete().eq("id", id)); }

// ---------- Greek rush + live votes (added in a later database update; quiet until it's applied) ----------
export type RushStatus = "interested" | "invited" | "bid" | "accepted" | "declined";
export async function myRush(orgId: string): Promise<RushStatus | null> {
  const r = await supabase.from("rush_interest").select("status").eq("org_id", orgId).eq("user_id", await uid()).maybeSingle();
  return r.error ? null : ((r.data as { status: RushStatus } | null)?.status ?? null);
}
export async function rushList(orgId: string) {
  const r = await supabase.from("rush_interest").select(`user_id, note, status, created_at, user:profiles!rush_interest_user_id_fkey(${card}, class_year)`).eq("org_id", orgId).order("created_at");
  return r.error ? [] : (r.data as any[] as { user_id: string; note: string | null; status: RushStatus; user: Pick<Profile, "id" | "full_name" | "avatar_path" | "class_year"> }[]);
}
// ---------- the student wishlist ----------
export type WishCat = "academics" | "housing" | "food" | "safety" | "clubs" | "getting around" | "money" | "other";
export type WishStatus = "open" | "adopted" | "in progress" | "done" | "not happening";
export type Wish = { id: string; title: string; body: string | null; category: WishCat; status: WishStatus; at: string; votes: number; voted: boolean; mine: boolean;
  by: { id: string; full_name: string; avatar_path: string | null } | null; adopted_by: { id: string; full_name: string; avatar_path: string | null; label: string }[]; updates: number };
export type WishPage = Omit<Wish, "updates"> & { me_label: string | null; adopted: boolean; updates: { id: string; body: string; status: WishStatus | null; at: string; by: { id: string; full_name: string; avatar_path: string | null; label: string } }[] };
export type SchoolElection = { id: string; race: string; day: string; candidates: number };
export const schoolElections = async () => (check(await supabase.rpc("elections_list")) ?? []) as SchoolElection[];
export const electionSave = async (id: string | null, race: string, day: string) => check(await supabase.rpc("election_save", { id_: id, race_: race, day_: day })) as string;
export const electionDelete = async (id: string) => check(await supabase.rpc("election_delete", { e: id }));
export const wishOfficialRequest = async (election: string | null, office: string | null, note: string) => check(await supabase.rpc("wish_official_request", { election_: election, office_: office, note_: note }));
export const wishOfficialRequests = async () => (check(await supabase.rpc("wish_official_requests_list")) ?? []) as { id: string; full_name: string; avatar_path: string | null; label: string; day: string | null; note: string | null; at: string }[];
export const wishOfficialDecide = async (u: string, ok: boolean) => check(await supabase.rpc("wish_official_decide", { u, ok }));
export const myWishRequest = async () => check(await supabase.rpc("my_wish_request")) as { status: "pending" | "approved" | "declined"; label: string } | null;
export const wishes = async (sort: "top" | "new" | "adopted" | "done") => check(await supabase.rpc("wishes_list", { sort_: sort })) as { me_label: string | null; wishes: Wish[] };
export const wishPage = async (id: string) => check(await supabase.rpc("wish_page", { wid: id })) as WishPage | null;
export const wishPost = async (title: string, body: string, cat: WishCat, anon: boolean) => check(await supabase.rpc("wish_post", { title_: title, body_: body, cat, anon_: anon })) as string;
export const wishVote = async (id: string, on: boolean) => check(await supabase.rpc("wish_vote", { wid: id, on_: on }));
export const wishAdopt = async (id: string, on: boolean, note?: string) => check(await supabase.rpc("wish_adopt", { wid: id, on_: on, note_: note ?? null }));
export const wishUpdate = async (id: string, body: string, status: WishStatus | null) => check(await supabase.rpc("wish_update", { wid: id, body_: body, status_: status }));
export const wishOfficialSet = async (userId: string, label: string, until: string | null) => check(await supabase.rpc("wish_official_set", { u: userId, label_: label, until_: until }));
export const wishOfficials = async () => (check(await supabase.rpc("wish_officials_list")) ?? []) as { id: string; full_name: string; avatar_path: string | null; label: string; until: string | null }[];
export const wishHide = async (id: string) => check(await supabase.rpc("wish_hide", { wid: id }));

// ---------- things to do (the catalog) and challenges ----------
export type ThingCat = "outdoors" | "active" | "food" | "night" | "culture" | "chill" | "seasonal";
export type Thing = { id: string; name: string; category: ThingCat; blurb: string | null; anywhere: boolean; in_season: boolean; seasonal: boolean; fresh: number; people: number; places: number; up: number;
  photo: string | null; place_photo: string | null; voted: boolean; saved: boolean; saved_at?: string | null; done: boolean; friends: { id: string; full_name: string; avatar_path: string | null }[] };
export const thingsCatalog = async () => (check(await supabase.rpc("things_catalog")) ?? []) as Thing[];
export type ThingPage = { id: string; name: string; category: ThingCat; blurb: string | null; anywhere: boolean; months: number[] | null; up: number; voted: boolean; saved: boolean; done: boolean; people: number;
  photos: { id: string; image_path: string; caption: string | null; at: string; place: string | null; place_id: string | null; by: { id: string; full_name: string; avatar_path: string | null } }[];
  places: { id: string; name: string; area: string | null; image_path: string | null; cover: Cover; lat: number | null; lng: number | null; when_text: string | null; up: number; went: number }[];
  challenges: { id: string; title: string; goal: number; unit: string }[] };
export const thingPage = async (id: string) => check(await supabase.rpc("thing_page", { t: id })) as ThingPage | null;
export const thingDo = async (id: string, a: { place_id?: string | null; image_path?: string | null; caption?: string | null; lat?: number | null; lng?: number | null }) =>
  check(await supabase.rpc("thing_do", { t: id, p: a.place_id ?? null, img: a.image_path ?? null, cap: a.caption ?? null, la: a.lat ?? null, ln: a.lng ?? null })) as string;
export const thingAdd = async (name: string, category: ThingCat, blurb: string, anywhere: boolean) => check(await supabase.rpc("thing_add", { name_: name, cat: category, blurb_: blurb, anywhere_: anywhere })) as string;
export const thingVote = async (id: string, on: boolean) => check(await supabase.rpc("thing_vote", { t: id, on_: on }));
export const thingSave = async (id: string, on: boolean) => check(await supabase.rpc("thing_save", { t: id, on_: on }));
export const thingHide = async (id: string) => check(await supabase.rpc("thing_hide", { t: id }));
export type Challenge = { id: string; title: string; blurb: string | null; cover_path: string | null; kind: "days" | "amount" | "count"; goal: number; unit: string; counts: "posts" | "things" | "places" | null; thing_name: string | null;
  starts_at: string | null; ends_at: string | null; sponsor_name: string | null; sponsor_url: string | null; org: { id: string; name: string; logo_path: string | null; color: string | null } | null;
  people: number; done_n: number; joined: boolean; done_at: string | null; mine: number; today: boolean; streak: number; can_backfill: boolean; friends: { id: string; full_name: string; avatar_path: string | null }[] };
export type ChallengePage = Challenge & { can_edit: boolean; log: { day: string; amount: number; note: string | null }[];
  board: { id: string; full_name: string; avatar_path: string | null; n: number; done_at: string | null; friend: boolean }[] };
export const challenges = async () => (check(await supabase.rpc("challenges_list")) ?? []) as Challenge[];
export const challengePage = async (id: string) => check(await supabase.rpc("challenge_page", { cid: id })) as ChallengePage | null;
export const challengeJoin = async (id: string, on: boolean) => check(await supabase.rpc("challenge_join", { cid: id, on_: on }));
export const challengeLog = async (id: string, amount = 1, note?: string, yesterday = false) => check(await supabase.rpc("challenge_log", { cid: id, amount_: amount, note_: note ?? null, yesterday_: yesterday })) as { progress: number; done: boolean; streak: number };
export const challengeSave = async (id: string | null, f: { title: string; blurb: string; kind: Challenge["kind"]; goal: number; unit: string; counts?: string | null; thing_name?: string | null; org_id?: string | null; ends_at?: string | null; cover_path?: string | null }) =>
  check(await supabase.rpc("challenge_save", { cid: id, f })) as string;
export const challengeHide = async (id: string) => check(await supabase.rpc("challenge_hide", { cid: id }));
export const challengesDone = async (userId: string) => (check(await supabase.rpc("challenges_done", { u: userId })) ?? []) as { id: string; title: string; done_at: string }[];

// ---------- club extras: officer notifications, renewal, picked roles, free times, door codes, passes ----------
export type NotifyMode = "now" | "daily" | "all";
export const setOrgNotify = async (orgId: string, mode: NotifyMode) => check(await supabase.rpc("set_org_notify", { o: orgId, mode_: mode }));
export const setOrgRenewal = async (orgId: string, on: boolean) => check(await supabase.rpc("set_org_renewal", { o: orgId, on_: on }));
export const renewMembership = async (orgId: string) => check(await supabase.rpc("renew_membership", { o: orgId }));
export async function myLapsed(orgId: string) { const r = await supabase.from("org_lapsed").select("lapsed_at").eq("org_id", orgId).eq("user_id", await uid()).maybeSingle(); return !!r.data; }
export type PickRole = { id: string; name: string; chat: boolean; n: number; mine: boolean };
export const orgRolesPickable = async (orgId: string) => (check(await supabase.rpc("org_roles_pickable", { o: orgId })) ?? []) as PickRole[];
export const orgRolePick = async (teamId: string, on: boolean) => check(await supabase.rpc("org_role_pick", { t: teamId, on_: on }));
export const orgTeamSelf = async (teamId: string, on: boolean) => check(await supabase.rpc("org_team_self", { t: teamId, on_: on }));
export type FreeGrid = { people: number; with_schedule: number; first_hour: number; free: number[][]; mine: boolean };
export const threadFreeGrid = async (threadId: string) => check(await supabase.rpc("thread_free_grid", { t: threadId })) as FreeGrid;
export const checkinCode = async (eventId: string) => check(await supabase.rpc("checkin_code", { e: eventId })) as { code: string; rotating: boolean; secs?: number } | null;
export const setCheckinRotating = async (eventId: string, on: boolean) => check(await supabase.rpc("set_checkin_rotating", { e: eventId, on_: on }));
export const passToken = async () => check(await supabase.rpc("pass_token")) as { token: string; secs: number };
export const myOpenCheckins = async () => (check(await supabase.rpc("my_open_checkins")) ?? []) as { id: string; title: string }[];
export const hostCheckIn = async (eventId: string, userId: string, token: string) => check(await supabase.rpc("host_check_in", { e: eventId, u: userId, token })) as string;

export type Trending = { posts: { id: string; votes: number; comments: number }[]; events: { id: string; going: number }[] };
export const trendingNow = async () => check(await supabase.rpc("trending_now")) as Trending;

// ---------- fundraisers ----------
export type FundPage = {
  id: string; title: string; cause: string | null; about: string | null; goal_cents: number; raised_cents: number; ends_at: string | null; closed: boolean;
  boost: "none" | "asked" | "approved" | "declined"; boost_until: string | null; created_at: string; officer: boolean;
  org: { id: string; name: string; logo_path: string | null; color: string | null; venmo: string | null; link: string | null; link_label: string | null };
  event: { id: string; title: string; starts_at: string; ticket_cents: number | null; cover_path: string | null } | null;
  methods: PayMethod[]; acct_label: string | null; supporters: number;
  recent: { name: string | null; avatar_path: string | null; id: string | null; at: string }[];
  mine: { id: string; amount_cents: number; method: PayMethod; status: PayStatus; at: string }[];
  waiting: { id: string; amount_cents: number; method: PayMethod; at: string; name: string }[] | null;
};
export type FundCard = { id: string; title: string; cause?: string | null; goal_cents: number; raised_cents: number; boosted?: boolean; closed?: boolean; boost?: string; org?: { id: string; name: string; logo_path: string | null; color: string | null } };
export const fundPage = async (id: string) => check(await supabase.rpc("fund_page", { f: id })) as FundPage;
export const fundSave = async (org: string, id: string | null, f: { title: string; cause: string; about: string; goal_cents: number; ends_at: string | null; event_id: string | null }) =>
  check(await supabase.rpc("fund_save", { o: org, f: id, title_: f.title, cause_: f.cause, about_: f.about, goal_: f.goal_cents, ends_: f.ends_at, event_: f.event_id })) as string;
export const fundClose = async (id: string) => check(await supabase.rpc("fund_close", { f: id }));
export const fundLogOffline = async (id: string, cents: number) => check(await supabase.rpc("fund_log_offline", { f: id, cents }));
export const fundGive = async (id: string, cents: number, method: PayMethod, anon: boolean) => check(await supabase.rpc("fund_give", { f: id, cents, method_: method, anon_: anon })) as string;
export const fundBoostAsk = async (id: string) => check(await supabase.rpc("fund_boost_ask", { f: id }));
export const fundBoostDecide = async (id: string, yes: boolean) => check(await supabase.rpc("fund_boost_decide", { f: id, yes }));
export const fundsLive = async () => (check(await supabase.rpc("funds_live")) ?? []) as FundCard[];
export const orgFunds = async (org: string) => (check(await supabase.rpc("org_funds", { o: org })) ?? []) as FundCard[];
export const fundsBoostQueue = async () => (check(await supabase.rpc("funds_boost_queue")) ?? []) as { id: string; title: string; cause: string | null; about: string | null; goal_cents: number; org: { id: string; name: string } }[];

// ---------- greek recruiting ----------
export type RushBoard = {
  events: { id: string; title: string; starts_at: string; visibility: string; came: number; going: number }[];
  people: { user_id: string; status: "interested" | "invited" | "bid" | "accepted" | "declined"; note: string | null; at: string; full_name: string; avatar_path: string | null; class_year: number | null; major: string | null; came: string[]; going: string[] }[];
  week: { new: number };
};
export const rushBoard = async (orgId: string) => check(await supabase.rpc("rush_board", { o: orgId })) as RushBoard;
export type GreekCouncil = { name: string; for: "sororities" | "fraternities" | "all"; about: string; dates: string; url: string | null };
export type GreekChapter = { id: string; name: string; tagline: string | null; logo_path: string | null; color: string | null; about: string | null; banner_path: string | null; members: number; founded: string | null; council: string | null; gpa: string | null; house: boolean; rush_next: string | null; mine: string | null };
export const greekChapters = async () => (check(await supabase.rpc("greek_chapters")) ?? []) as GreekChapter[];
export type MyRush = { info: { councils?: GreekCouncil[] }; chapters: { id: string; name: string; logo_path: string | null; color: string | null; status: string; at: string }[];
  events: { id: string; title: string; starts_at: string; location_name: string | null; cover_path: string | null; org: { id: string; name: string; logo_path: string | null; color: string | null }; me: string | null }[] };
export const myRushAll = async () => check(await supabase.rpc("my_rush")) as MyRush;
export const saveGreekInfo = async (councils: GreekCouncil[]) => check(await supabase.rpc("greek_info_save", { info: { councils } }));
/** What a chapter shows people comparing chapters. Kept in the org's page. */
export type GreekFacts = { founded?: number | null; gpa?: string | null; show_gpa?: boolean; house?: boolean; council?: string | null; quotes?: { body: string; by: string }[] };
export const rushSignUp = async (orgId: string, about?: string) => check(await supabase.rpc("rush_sign_up", { o: orgId, about: about ?? null }));
export const rushWithdraw = async (orgId: string) => check(await supabase.rpc("rush_withdraw", { o: orgId }));
export const rushSet = async (orgId: string, userId: string, status: "interested" | "invited" | "bid" | "declined") => check(await supabase.rpc("rush_set", { o: orgId, uid: userId, new_status: status }));
export const rushRespond = async (orgId: string, accept: boolean) => check(await supabase.rpc("rush_respond", { o: orgId, accept }));

export type LiveVote = { id: string; event_id: string; question: string; options: string[]; open: boolean; mine: number | null; results: number[] | null };
/** The newest vote at an event, with my ballot and (for hosts, or once closed) the tally. */
export async function liveVote(eventId: string): Promise<LiveVote | null> {
  const r = await supabase.from("live_votes").select("*").eq("event_id", eventId).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (r.error || !r.data) return null;
  const v = r.data as any;
  const [mine, res] = await Promise.all([
    supabase.from("live_ballots").select("option_idx").eq("vote_id", v.id).maybeSingle(),
    supabase.rpc("live_vote_results", { v: v.id }),
  ]);
  const rows = (res.data ?? []) as { option_idx: number; votes: number }[];
  return { id: v.id, event_id: v.event_id, question: v.question, options: v.options, open: v.open, mine: (mine.data as any)?.option_idx ?? null, results: rows.length ? v.options.map((_: string, i: number) => rows.find((x) => x.option_idx === i)?.votes ?? 0) : null };
}
export const startLiveVote = async (eventId: string, question: string, options: string[]) => check(await supabase.rpc("start_live_vote", { e: eventId, question, options })) as string;
export const closeLiveVote = async (voteId: string) => check(await supabase.rpc("close_live_vote", { v: voteId }));
export const castLiveVote = async (voteId: string, idx: number) => check(await supabase.rpc("cast_live_vote", { v: voteId, idx }));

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

// ---------- org notes (added in a later database update; quiet until it's applied) ----------
export type OrgNote = { id: string; org_id: string; kind: "meeting" | "handoff"; title: string; body: string; created_at: string; updated_at: string };
export async function orgNotes(orgId: string): Promise<OrgNote[]> {
  const r = await supabase.from("org_notes").select("*").eq("org_id", orgId).order("created_at", { ascending: false });
  return r.error ? [] : (r.data as OrgNote[]);
}
export async function saveOrgNote(n: { id?: string; org_id: string; kind: OrgNote["kind"]; title: string; body: string }) {
  if (n.id) check(await supabase.from("org_notes").update({ title: n.title, body: n.body, updated_at: new Date().toISOString() }).eq("id", n.id));
  else check(await supabase.from("org_notes").insert({ org_id: n.org_id, kind: n.kind, title: n.title, body: n.body, author_id: await uid() }));
}
export async function deleteOrgNote(id: string) { check(await supabase.from("org_notes").delete().eq("id", id)); }

// ---------- elections (added in a later database update; quiet until it's applied) ----------
export type Election = {
  id: string; org_id: string; position: string; open: boolean; created_at: string;
  candidates: { user_id: string; statement: string | null; user: Pick<Profile, "id" | "full_name" | "avatar_path"> }[];
  mine: string | null; turnout: number; results: Record<string, number> | null;
};
export async function elections(orgId: string): Promise<Election[]> {
  const r = await supabase.from("elections").select(`*, candidates:election_candidates(user_id, statement, user:profiles(${card}))`).eq("org_id", orgId).order("created_at", { ascending: false });
  if (r.error) return [];
  const me_ = await uid();
  return Promise.all((r.data as any[]).map(async (e) => {
    const [mine, turnout, res] = await Promise.all([
      supabase.from("election_votes").select("candidate_id").eq("election_id", e.id).eq("voter_id", me_).maybeSingle(),
      supabase.rpc("election_turnout", { e: e.id }),
      e.open ? Promise.resolve({ data: [] as any[] }) : supabase.rpc("election_results", { e: e.id }),
    ]);
    const rows = ((res as any).data ?? []) as { candidate_id: string; votes: number }[];
    return { ...e, mine: (mine.data as any)?.candidate_id ?? null, turnout: (turnout.data as number) ?? 0, results: e.open ? null : Object.fromEntries(rows.map((x) => [x.candidate_id, x.votes])) } as Election;
  }));
}
export const startElection = async (orgId: string, position: string) => check(await supabase.rpc("start_election", { o: orgId, pos: position }));
export const runFor = async (electionId: string, why?: string) => check(await supabase.rpc("run_for", { e: electionId, why: why ?? null }));
export const withdrawFrom = async (electionId: string) => check(await supabase.rpc("withdraw_from", { e: electionId }));
export const castBallot = async (electionId: string, candidateId: string) => check(await supabase.rpc("cast_ballot", { e: electionId, candidate: candidateId }));
export const closeElection = async (electionId: string) => check(await supabase.rpc("close_election", { e: electionId }));

// ---------- recaps: photos from an event, posted afterwards ----------
export async function postRecap(a: { event_id?: string | null; org_id?: string | null; title: string; body?: string; image_paths: string[] }) {
  const me_ = await uid();
  const p = check(await supabase.from("profiles").select("school_id").eq("id", me_).single()) as { school_id: string };
  check(await supabase.from("posts").insert({ school_id: p.school_id, author_id: me_, org_id: a.org_id ?? null, kind: "recap", title: a.title, body: a.body ?? null, image_paths: a.image_paths, event_id: a.event_id ?? null }));
}

// ---------- daily drop + photo of the week (added in a later database update; quiet until it's applied) ----------
export const DROP_PROMPTS = ["best thing you ate on campus this week", "where are you studying tonight", "one event everyone should go to", "your comfort show right now", "best spot on campus nobody knows about", "what are you avoiding doing", "song on repeat", "hot take about the dining hall", "what would you teach a class on", "the last thing that made you laugh", "who should we be following", "what's your friday plan", "one thing you'd change about campus", "what are you proud of this week"];
/** Today's prompt (rotates daily), my answer, and friends' answers once I've answered. */
export async function dailyDrop() {
  // the drop stays out of sight at a school until enough people are active there to answer it (rally's team sets
  // that number; see the admin page). older servers have no such switch and show it as before
  try { const on = await supabase.rpc("feature_on", { k: "drop" }); if (on.data === false) return null; } catch { /* show it */ }
  const now = new Date();
  const me_ = await uid();
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(now);
  // the day's question comes from the list rally's team keeps (the built-in list if that can't be reached)
  const pr = await supabase.rpc("drop_today", { d: day });
  const t = (pr.data ?? null) as { prompt: string; kind: "text" | "scale" | "pick" | "song" | "photo" | "vote"; options: string[] | null; tally: Record<string, number> | null; theme?: string | null } | null;
  const dayOfYear = Math.floor((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(now.getFullYear(), 0, 0)) / 864e5);
  const prompt = t?.prompt || DROP_PROMPTS[dayOfYear % DROP_PROMPTS.length];
  const kind = t?.kind ?? "text", options = t?.options ?? null, tally = t?.tally ?? null, theme = t?.theme ?? null;
  // photo of the week days: the "answers" are this week's photos, friends' first
  const photo = kind === "photo" || kind === "vote" || !!theme ? await Promise.all([potwStatus(), supabase.rpc("potw_friend_entries")]) : null;
  const potw = photo ? { status: photo[0], friends: ((photo[1].data ?? []) as { user_id: string; full_name: string; avatar_path: string | null; image_path: string }[]).filter((f) => f.user_id !== me_)
    .map((f) => ({ user_id: f.user_id, body: f.image_path, user: { id: f.user_id, full_name: f.full_name, avatar_path: f.avatar_path } })) } : null;
  if (kind === "photo" || kind === "vote") return { prompt, kind, options, tally, theme, potw, mine: potw?.status?.mine ?? null, waiting: 0, friends: potw?.friends ?? [] };
  const r = await supabase.from("drop_answers").select(`id, user_id, body, created_at, user:profiles(${card})`).eq("day", day).order("created_at", { ascending: false });
  if (r.error) return null;
  const rows = r.data as any[] as { id?: string; user_id: string; body: string; created_at?: string; user: Pick<Profile, "id" | "full_name" | "avatar_path"> }[];
  const mine = rows.find((x) => x.user_id === me_)?.body ?? null;
  // before you answer, friends' answers are hidden from you. how many are waiting is not
  let waiting = 0;
  let friends = rows.filter((x) => x.user_id !== me_);
  if (!mine) {
    // who has answered is shown (faces and names); what they said stays hidden until you answer
    try {
      const w = ((await supabase.rpc("drop_friends_answered", { d: day })).data ?? []) as { user_id: string; full_name: string; avatar_path: string | null }[];
      waiting = w.length;
      if (w.length) friends = w.map((f) => ({ user_id: f.user_id, body: "answer to read theirs", user: { id: f.user_id, full_name: f.full_name, avatar_path: f.avatar_path } }));
    } catch { try { waiting = Number((await supabase.rpc("drop_friend_count", { d: day })).data) || 0; } catch { /* older server */ } }
  }
  return { prompt, kind, options, tally, theme, potw, mine, waiting, friends };
}
export type DropQueueDay = { day: string; body: string | null; kind: "text" | "scale" | "pick" | "song" | "photo" | "vote"; options: string[] | null; custom: boolean; locked: boolean; answers: number };
export const dropQueue = async () => (check(await supabase.rpc("drop_queue")) ?? []) as DropQueueDay[];
export const dropQueueSwap = async (a: string, b: string) => check(await supabase.rpc("drop_queue_swap", { a, b }));
export const dropQueueSet = async (d: string, b: string, k: string, o: string[] | null, suggestion?: string | null) => check(await supabase.rpc("drop_queue_set", { d, b, k, o, suggestion: suggestion ?? null }));
export const dropQueueReset = async (d: string) => check(await supabase.rpc("drop_queue_reset", { d }));
export const suggestDrop = async (b: string) => check(await supabase.rpc("suggest_drop", { b }));
export type DropSuggestion = { id: string; body: string; by: string; created_at: string; used_on: string | null };
export const dropSuggestions = async () => (check(await supabase.rpc("drop_suggestions_list")) ?? []) as DropSuggestion[];
export const dismissDropSuggestion = async (i: string) => check(await supabase.rpc("drop_suggestion_dismiss", { i }));
export type DropPrompt = { id: string; body: string; kind: "text" | "scale" | "pick" | "song"; options: string[] | null; last: string | null; times: number; answers: number | null };
type Kind = { k: string; n: number; going?: number; claimed_pct?: number; avg_pay?: number };
type Word = { w: string; n: number };
export type ContentInsights = {
  drops: { days: { day: string; body: string; answers: number }[]; top: { body: string; times: number; avg: number }[] };
  potw: { week: string; entries: number; sent: number; album: number; removed: number; voters: number; votes: number }[];
  events: { total: number; kinds: Kind[]; top: { id: string; title: string; going: number; saved: number; comments: number }[]; words: Word[] };
  tasks: { total: number; claimed_pct: number | null; avg_pay: number | null; hours_to_claim: number | null; kinds: Kind[]; words: Word[] };
  posts: { total: number; kinds: Kind[]; top: { id: string; title: string; kind: string; reactions: number; comments: number }[]; words: Word[] };
};
export type Reactions = {
  feedback: { answered: number; skipped: number; loved: number; ok: number; not: number; events: { id: string; title: string; n: number; loved_pct: number }[]; kinds: { k: string; n: number; loved_pct: number }[] };
  posts: { k: string; n: number; reactions: number; comments: number }[]; emoji: { k: string; n: number }[]; shares: { k: string; n: number; people: number }[];
  drop_kinds: { k: string; days: number; avg: number }[]; potw_themes: { k: string; entries: number; voters: number }[];
};
export type GroupInsights = {
  groups: { total: number; new: number; from_chat: number; listed: number; invite_only: number; avg_size: number | null; median_size: number | null;
    sizes: Record<"2-3" | "4-8" | "9-20" | "21+" | "just one", number>; active_week: number; quiet_2wk: number; messages: number; msgs_per_active_week: number | null;
    joins: number; events: number; people_in_one: number; talkers_in_one_pct: number | null; top: { id: string; name: string; listed: boolean; members: number; msgs: number }[] };
  chats: { total: number; new: number; avg_size: number | null; active_week: number; messages: number; turned_into_groups: number };
};
export const groupInsights = async (days: number, school: string | null) => check(await supabase.rpc("group_insights", { days, school })) as GroupInsights;
export const contentReactions = async (days: number, school: string | null) => check(await supabase.rpc("content_reactions", { days, school })) as Reactions;
export const contentInsights = async (days: number, school: string | null) => check(await supabase.rpc("content_insights", { days, school })) as ContentInsights;
export const dropPromptsAdmin = async () => ((check(await supabase.rpc("drop_prompts_admin")) ?? []) as DropPrompt[]);
export const saveDropPrompt = async (id: string | null, body: string, kind: "text" | "scale" | "pick" | "song" = "text", options: string[] | null = null) => check(await supabase.rpc("drop_prompt_save2", { i: id, b: body, k: kind, o: options })) as string;
export const deleteDropPrompt = async (id: string) => check(await supabase.rpc("drop_prompt_delete", { i: id }));
export async function answerDrop(body: string) { check(await supabase.from("drop_answers").insert({ body })); }
// the weekly photo contest: send one in, vote between pairs fri–sun, the winner is next week's banner
export type PotwStatus = { open?: boolean; voting: boolean; entered: boolean; entries: number; my_votes: number; theme?: string | null; mine?: string | null };
export const potwStatus = async () => ((await supabase.rpc("potw_status")).data ?? null) as PotwStatus | null;
export type PotwPairItem = { id: string; image_path: string; author?: string; round?: number; rounds?: number };
export async function potwPair() { const r = await supabase.rpc("potw_pair"); return r.error ? [] : ((r.data ?? []) as PotwPairItem[]); }
export const potwPick = async (winner: string, loser: string) => check(await supabase.rpc("potw_pick", { w: winner, l: loser }));
/** "neither": uses up a pick, gives no one a win, and that pair won't come back. */
export const potwSkip = async (a: string, b: string) => check(await supabase.rpc("potw_skip", { a, b }));
export const potwFlag = async (entry: string) => check(await supabase.rpc("potw_flag", { e: entry }));
export type PotwAdminEntry = { id: string; week: string; image_path: string; source: "sent" | "album"; chosen: boolean; current: boolean; removed: boolean; author: string; wins: number; losses: number };
export const potwAdmin = async () => ((check(await supabase.rpc("potw_admin")) ?? []) as PotwAdminEntry[]);
export const potwChoose = async (entry: string, on: boolean) => check(await supabase.rpc("potw_choose", { e: entry, on_: on }));
export async function photoOfWeek() {
  const r = await supabase.rpc("photo_of_week");
  return r.error ? null : (((r.data ?? []) as { post_id: string; image_path: string; title: string | null; org_name: string | null; author_name: string | null; comments: number }[])[0] ?? null);
}

// ---------- mute a chat, blocked people ----------
export async function chatMuted(threadId: string): Promise<boolean> {
  const r = await supabase.from("thread_members").select("muted").eq("thread_id", threadId).eq("user_id", await uid()).maybeSingle();
  return !!(r.data as { muted?: boolean } | null)?.muted;
}
export async function setChatMuted(threadId: string, muted: boolean) {
  check(await supabase.from("thread_members").update({ muted }).eq("thread_id", threadId).eq("user_id", await uid()));
}
export async function myBlocks(): Promise<{ user_id: string; full_name: string; avatar_path: string | null }[]> {
  const r = await supabase.rpc("my_blocks");
  return r.error ? [] : (r.data as any[]);
}
export const unblockUser = async (id: string) => check(await supabase.rpc("unblock_user", { other: id }));

// ---------- opportunities (added in a later database update; quiet until it's applied) ----------
export const OPP_KINDS = ["job", "research", "internship", "volunteer", "other"] as const;
export type Opportunity = { id: string; org_id: string | null; posted_by: string; kind: (typeof OPP_KINDS)[number]; title: string; who: string; description: string | null; pay: string | null; apply_url: string | null; closes_at: string | null; created_at: string; saved: boolean };
export async function opportunities(): Promise<Opportunity[]> {
  const [r, sv] = await Promise.all([
    supabase.from("opportunities").select("*").order("created_at", { ascending: false }).limit(100),
    supabase.from("opportunity_saves").select("opportunity_id"),
  ]);
  if (r.error) return [];
  const saved = new Set(((sv.data ?? []) as { opportunity_id: string }[]).map((x) => x.opportunity_id));
  return (r.data as any[]).map((o) => ({ ...o, saved: saved.has(o.id) }));
}
export async function createOpportunity(a: { org_id?: string | null; kind: Opportunity["kind"]; title: string; who: string; description?: string; pay?: string; apply_url?: string; closes_at?: string | null }) {
  const me_ = check(await supabase.from("profiles").select("school_id").eq("id", await uid()).single()) as { school_id: string };
  check(await supabase.from("opportunities").insert({ ...a, school_id: me_.school_id }));
}
export async function saveOpportunity(id: string, on: boolean) {
  if (on) check(await supabase.from("opportunity_saves").insert({ opportunity_id: id }));
  else check(await supabase.from("opportunity_saves").delete().eq("opportunity_id", id).eq("user_id", await uid()));
}
export async function deleteOpportunity(id: string) { check(await supabase.from("opportunities").delete().eq("id", id)); }

export const setSchoolBanner = async (path: string | null) => check(await supabase.rpc("set_school_banner", { path }));

// ---------- upvotes, follows, reviews, nicknames ----------
async function tally(table: string, col: string, id: string) {
  const me_ = await uid();
  const rows = check(await supabase.from(table).select("user_id").eq(col, id)) as { user_id: string }[];
  return { count: rows.length, mine: rows.some((r) => r.user_id === me_) };
}
async function flip(table: string, col: string, id: string, on: boolean) {
  const me_ = await uid();
  if (on) check(await supabase.from(table).upsert({ [col]: id, user_id: me_ }));
  else check(await supabase.from(table).delete().eq(col, id).eq("user_id", me_));
}
export const postVotes = (id: string) => tally("post_votes", "post_id", id);
export const votePost = (id: string, on: boolean) => flip("post_votes", "post_id", id, on);
export const orgFollow = (id: string) => tally("org_follows", "org_id", id);
export const followOrg = (id: string, on: boolean) => flip("org_follows", "org_id", id, on);
/** The orgs you follow, as ids: for "follow" buttons that only show when you don't. */
export const followedOrgIds = async () => ((check(await supabase.from("org_follows").select("org_id").eq("user_id", await uid())) ?? []) as { org_id: string }[]).map((r) => r.org_id);
export const providerFollow = (id: string) => tally("service_follows", "provider_id", id);
export const followProvider = (id: string, on: boolean) => flip("service_follows", "provider_id", id, on);
export async function commentLikes(ids: string[]) {
  if (!ids.length) return {} as Record<string, { count: number; mine: boolean }>;
  const me_ = await uid();
  const rows = check(await supabase.from("comment_likes").select("comment_id, user_id").in("comment_id", ids)) as { comment_id: string; user_id: string }[];
  const out: Record<string, { count: number; mine: boolean }> = {};
  for (const r of rows) { const o = (out[r.comment_id] ??= { count: 0, mine: false }); o.count++; if (r.user_id === me_) o.mine = true; }
  return out;
}
export const likeComment = (id: string, on: boolean) => flip("comment_likes", "comment_id", id, on);
export type ServiceReview = { service_id: string; author_id: string; stars: number; body: string | null; created_at: string; author?: Pick<Profile, "id" | "full_name" | "avatar_path"> };
export async function serviceReviews(id: string) {
  return check(await supabase.from("service_reviews").select(`*, author:profiles(${card})`).eq("service_id", id).order("created_at", { ascending: false })) as ServiceReview[];
}
export async function reviewService(id: string, stars: number, body: string) {
  check(await supabase.from("service_reviews").upsert({ service_id: id, author_id: await uid(), stars, body: body.trim() || null }));
}
export async function personNote(about: string) {
  const r = await supabase.from("person_notes").select("nickname, note").eq("owner_id", await uid()).eq("about_id", about).maybeSingle();
  return (r.data ?? { nickname: null, note: null }) as { nickname: string | null; note: string | null };
}
export async function savePersonNote(about: string, nickname: string, note: string) {
  check(await supabase.from("person_notes").upsert({ owner_id: await uid(), about_id: about, nickname: nickname.trim() || null, note: note.trim() || null, updated_at: new Date().toISOString() }));
}
export async function orgsOf(userId: string) {
  const r = await supabase.from("org_members").select("role, title, org:orgs(id, name, logo_path)").eq("user_id", userId).eq("status", "active").limit(12);
  return ((r.data ?? []) as any[]).filter((m) => m.org) as { role: string; title: string | null; org: { id: string; name: string; logo_path: string | null } }[];
}
export const reserveListing = async (id: string) => check(await supabase.rpc("reserve_listing", { l: id })) as "reserved" | "released" | "cleared";
export async function requestCommunity(name: string) { check(await supabase.from("community_requests").insert({ name: name.trim() })); }
export async function orgPosts(orgId: string) {
  const r = await supabase.from("posts").select(`id, title, body, created_at, kind, author:profiles!posts_author_id_fkey(${card})`).eq("org_id", orgId).is("deleted_at", null).order("created_at", { ascending: false }).limit(10);
  return (r.data ?? []) as any[];
}
export type BoardPost = { id: string; title: string | null; body: string | null; created_at: string; kind: string; audience: "all" | "members" | "officers"; meta: { type?: string; date?: string; where?: string; home?: boolean }; poll_options: string[] | null; image_paths: string[]; event_id: string | null; author: { id: string; full_name: string; avatar_path: string | null } | null; reactions: { user_id: string; emoji: string }[]; votes: { user_id: string; option_idx: number }[] };
/** The org's board, newest first, with reactions and poll votes. */
export async function boardPosts(orgId: string) {
  const r = await supabase.from("posts").select(`id, title, body, created_at, kind, audience, meta, poll_options, image_paths, event_id, author:profiles!posts_author_id_fkey(${card}), reactions:post_reactions(user_id, emoji), votes:post_poll_votes(user_id, option_idx)`).eq("org_id", orgId).is("deleted_at", null).order("created_at", { ascending: false }).limit(40);
  return (r.data ?? []) as unknown as BoardPost[];
}
export const postToBoard = async (orgId: string, a: { title: string; body: string; audience: "all" | "members" | "officers"; poll?: string[] | null; extra?: Record<string, unknown> }) =>
  check(await supabase.rpc("post_to_board", { o: orgId, t: a.title, b: a.body, aud: a.audience, poll: a.poll?.length ? a.poll : null, extra: a.extra ?? {} })) as string;
export async function orgPastEvents(orgId: string) {
  return ((await supabase.from("events").select("id, title, starts_at, cover_path").eq("org_id", orgId).lt("starts_at", new Date().toISOString()).order("starts_at", { ascending: false }).limit(8)).data ?? []) as { id: string; title: string; starts_at: string; cover_path: string | null }[];
}
/** When each of these orgs last posted to its board (the newest 100 posts across them). */
export async function boardTimes(orgIds: string[]) {
  if (!orgIds.length) return [] as { org_id: string; created_at: string; author_id: string | null }[];
  return ((await supabase.from("posts").select("org_id, created_at, author_id").in("org_id", orgIds).is("deleted_at", null).neq("kind", "recap").order("created_at", { ascending: false }).limit(100)).data ?? []) as { org_id: string; created_at: string; author_id: string | null }[];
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
// ---------- campus guide: questions from visitors ----------
export async function guestQuestions() {
  const r = await supabase.from("guest_questions").select(`id, asker_name, body, answer, answered_at, created_at, answerer:profiles(${card})`).order("created_at", { ascending: false }).limit(40);
  return (r.data ?? []) as any[];
}
export const answerGuest = async (id: string, reply: string) => check(await supabase.rpc("answer_guest_question", { q: id, reply }));
export const hideGuest = async (id: string) => check(await supabase.rpc("hide_guest_question", { q: id }));
export const submitPhoto = async (path: string, caption: string) => check(await supabase.rpc("submit_photo", { path, caption })) as string;
// ---------- org page designer, inbox, announcements, claiming ----------
/** One block of an org's page. `items` are rows of up to three short fields whose meaning depends on the kind
 *  (a question and its answer; a meeting, when, where; a label and a value). */
/** One block of an org's page. Officers stack them (on one page or across a few sub-pages); the app and the website
 *  draw the same blocks. `look` is how the block sits on the page; items carry each kind's rows (see orgBlocks.ts). */
export type BlockKind = "text" | "note" | "faq" | "list" | "meetings" | "contact" | "spaces" | "photos" | "stats" | "team" | "quotes" | "timeline" | "buttons" | "events" | "video" | "sponsors" | "join" | "pages" | "trips" | "plans" | "hours" | "socials" | "countdown" | "past" | "apply" | "goal" | "subteams" | "official";
export type BlockItem = { a: string; b?: string; c?: string; img?: string; url?: string; /** a person on rally (the team block): tapping them opens their profile */ uid?: string };
export type PageSection = { id: string; kind: BlockKind; title: string; body?: string; by?: string; items?: BlockItem[];
  /** which sub-page it's on (a tab id); none = the first */ tab?: string;
  look?: "plain" | "card" | "tint" | "color" | "photo"; /** the background picture for look "photo" */ img?: string;
  /** photos: a swipeable carousel or a grid */ layout?: "carousel" | "grid"; /** video: a YouTube / Vimeo / TikTok link */ url?: string };
export type OrgPage = { /** the built-in parts officers took off the page */ hide?: ("calendar" | "board")[]; greek?: GreekFacts; instagram?: string; cta_label?: string; cta_url?: string; video_url?: string; video_path?: string; banner_path?: string; links?: { label: string; url: string }[]; gallery?: string[]; sections?: PageSection[]; accent?: string;
  /** sub-pages, in order (the first is the page people land on). `inner` pages aren't in the top bar: each is one
   *  card of a "pages" block (an activity, a project, a team) and opens from it */ tabs?: { id: string; title: string; inner?: boolean }[];
  /** more banner pictures: the top of the page slowly cycles through them */ banners?: string[];
  /** officers closed the "suggested order" card for this club */ order_tip_off?: boolean;
  /** behind the blocks: the plain page, a soft wash of the accent, or a photo */ bg?: { kind: "plain" | "wash" | "photo"; path?: string } };
/** Link-in-bio things for a club page: where it lives on the web, views and taps for officers, and logging taps. */
export const orgHome = async (o: string) => ((await supabase.rpc("public_org_home", { o })).data ?? null) as { school: string; slug: string } | null;
export type OrgPageStats = { app_views: number; web_views: number; prev_views: number; people: number; clicks: { label: string; n: number; web: number }[] };
export const orgPageStats = async (o: string) => check(await supabase.rpc("org_page_stats", { o })) as OrgPageStats;
export const logOrgClick = (o: string, label: string, src: "app" | "web" = "app") => { supabase.rpc("log_org_click", { o, label, src }).then(() => {}, () => {}); };
export const logOrgWebView = (o: string, ref?: string | null) => { supabase.rpc("log_org_view_web", { o, ref: ref ?? null }).then(() => {}, () => {}); };
/** A club's short link: rallyu.app/<school>/<handle> (and /<school>/<handle>/e/<code> for its events). */
export type OrgLink = { school: string; handle: string; slug: string; changed_at: string | null; status: string };
export const orgLink = async (o: string) => ((await supabase.rpc("org_link", { o })).data ?? null) as OrgLink | null;
export const setOrgHandle = async (o: string, h: string) => check(await supabase.rpc("set_org_handle", { o, h })) as string;
export const resolveHandle = async (short: string, h: string) => ((await supabase.rpc("resolve_handle", { short, h })).data ?? null) as { school: string; slug: string; id: string; handle: string } | null;
export const shortClubLink = (l: OrgLink) => `https://${process.env.EXPO_PUBLIC_DOMAIN ?? "rallyu.app"}/${l.school}/${l.handle}`;
/** The one link to hand out for a club, from anywhere: its short link (rallyu.app/rpi/ski) with your ?s= so sign-ups
 *  count for you. Opens the club in the app for anyone signed in, and its public page for everyone else. */
export const clubShareUrl = async (o: { id: string; share_code?: string | null }, ref?: string | null) => {
  const l = await orgLink(o.id).catch(() => null);
  return l?.handle ? `${shortClubLink(l)}${ref ? `?s=${ref}` : ""}` : shareLink("o", o, ref);
};
/** Invite links that drop someone straight into a club. */
export type OrgInvite = { code: string; expires_at: string | null; max_uses: number | null; uses: number; created_at: string };
export const createOrgInvite = async (o: string, days: number | null, max: number | null) => check(await supabase.rpc("create_org_invite", { o, days, max })) as string;
export const orgInvites = async (o: string) => (check(await supabase.rpc("org_invites_list", { o })) ?? []) as OrgInvite[];
export const revokeOrgInvite = async (c: string) => check(await supabase.rpc("revoke_org_invite", { c }));
export const orgInviteInfo = async (c: string) => ((await supabase.rpc("org_invite_info", { c })).data ?? null) as { org: { id: string; name: string; logo_path: string | null; color: string | null; tagline: string | null }; school: string; members: number; ok: boolean; mine: boolean } | null;
export const acceptOrgInvite = async (c: string) => check(await supabase.rpc("accept_org_invite", { c })) as string;
export const orgInviteLink = (c: string) => `https://${process.env.EXPO_PUBLIC_DOMAIN ?? "rallyu.app"}/i/${c}`;
export const updateOrgPage = async (orgId: string, tagline: string, about: string, page: OrgPage) => check(await supabase.rpc("update_org_page", { o: orgId, new_tagline: tagline, new_about: about, new_page: page }));
export async function orgInbox(orgId: string) {
  const r = await supabase.from("org_inbox").select(`*, sender:profiles!org_inbox_from_user_fkey(${card})`).eq("org_id", orgId).order("created_at", { ascending: false }).limit(50);
  return (r.data ?? []) as any[];
}
export async function writeToOrg(orgId: string, body: string) { check(await supabase.from("org_inbox").insert({ org_id: orgId, body: body.trim() })); }
export const replyOrgInbox = async (id: string, answer: string) => check(await supabase.rpc("reply_org_inbox", { m: id, answer }));
export const orgAnnounce = async (orgId: string, title: string, body: string) => check(await supabase.rpc("org_announce", { o: orgId, t: title, b: body })) as string;
export const claimOrg = async (orgId: string, code: string) => check(await supabase.rpc("claim_org", { o: orgId, code }));
// ---------- housing hub: places, structured reviews, landlords ----------
export type PlaceStats = { n: number; overall: number | null; again: number | null; rent_lo: number | null; rent_hi: number | null; repairs: number | null; responsive: number | null; deposit: number | null; value: number | null; quiet?: number | null; tags: string[]; places?: number };
export type HousingPlace = { id: string; photo: string | null; address: string; name: string | null; area: string | null; kind: string; lat: number | null; lng: number | null; landlord: { id: string; name: string } | null; stats: PlaceStats; sublets: number };
export type PlaceReview = { overall: number; repairs: number | null; responsive: number | null; deposit: number | null; value: number | null; quiet: number | null; would_again: boolean | null; rent_cents: number | null; beds: number | null; years: string | null; tags: string[]; body: string | null; at: string; mine: boolean; year: number | null; verified: boolean | null; place?: string };
export type HousingPlaceFull = Omit<HousingPlace, "landlord" | "sublets"> & { landlord: { id: string; name: string; phone: string | null; site: string | null; stats: PlaceStats } | null; reviews: PlaceReview[]; sublets: { id: string; title: string; price_cents: number }[] };
export type HousingLandlord = { id: string; name: string; area: string | null; phone: string | null; site: string | null; stats: PlaceStats };
export type HousingLandlordFull = HousingLandlord & { places: { id: string; photo: string | null; address: string; name: string | null; area: string | null; stats: PlaceStats }[]; reviews: PlaceReview[]; older: { stars: number; body: string; at: string }[] };
export const HOUSING_TAGS = ["fast repairs", "slow repairs", "got my deposit back", "kept my deposit", "easy to reach", "hard to reach", "quiet", "loud", "close to campus", "good value", "pricey", "pests", "heat works", "cold in winter", "parking", "laundry inside", "great landlord", "would avoid"] as const;
export const GOOD_TAGS = new Set(["fast repairs", "got my deposit back", "easy to reach", "quiet", "close to campus", "good value", "heat works", "parking", "laundry inside", "great landlord"]);
/** Albums people at your school have on their profiles, newest profiles first. */
export const schoolAlbums = async () => ((check(await supabase.from("profile_cards").select("id, full_name, avatar_path, album_url, album_mine, class_year").not("album_url", "is", null).order("album_mine", { ascending: false }).limit(60)) ?? []) as { id: string; full_name: string; avatar_path: string | null; album_url: string; album_mine: boolean; class_year: number | null }[]);
export type RoommateKind = "need" | "forming" | "looking";
export const ROOMMATE_TAGS = ["quiet", "social", "early riser", "night owl", "very clean", "relaxed about mess", "pets ok", "no smoking", "cooks a lot", "gone weekends"];
export type RoommatePost = { id: string; kind: RoommateKind; body: string; spots: number; term: string | null; budget_cents: number | null; tags: string[]; at: string; mine: boolean;
  place: { id: string; name: string; area: string | null; photo: string | null; stars: number | null } | null;
  by: { id: string; full_name: string; avatar_path: string | null; class_year: number | null; major: string | null } };
export const roommates = async () => (check(await supabase.rpc("roommates_list")) ?? []) as RoommatePost[];
export const postRoommate = async (f: { kind: RoommateKind; body: string; spots: number; term: string | null; budget_cents: number | null; place: string | null; tags: string[] }) =>
  check(await supabase.rpc("roommate_post", { kind_: f.kind, body_: f.body, spots_: f.spots, term_: f.term, budget_: f.budget_cents, place_: f.place, tags_: f.tags })) as string;
export const closeRoommate = async (id: string) => check(await supabase.rpc("roommate_close", { p: id }));
export const housingPlaces = async (sort: "top" | "cheap" | "reviewed", q: string) => (check(await supabase.rpc("housing_places_list", { sort, q: q.trim() || null })) ?? []) as HousingPlace[];
export const housingLandlords = async () => (check(await supabase.rpc("housing_landlords_list")) ?? []) as HousingLandlord[];
export const housingPlace = async (id: string) => check(await supabase.rpc("housing_place", { p: id })) as HousingPlaceFull | null;
export const housingLandlord = async (id: string) => check(await supabase.rpc("housing_landlord", { l: id })) as HousingLandlordFull | null;
export const housingAddPlace = async (a: { address: string; name?: string; area?: string; kind?: string; landlord?: string | null; landlordName?: string; lat?: number | null; lng?: number | null; photo?: string | null }) =>
  check(await supabase.rpc("housing_add_place", { address_: a.address, name_: a.name ?? null, area_: a.area ?? null, kind_: a.kind ?? "apartment", landlord_: a.landlord ?? null, landlord_name: a.landlordName ?? null, lat_: a.lat ?? null, lng_: a.lng ?? null, photo_: a.photo ?? null })) as string;
export type ReviewInput = { overall: number; repairs?: number | null; responsive?: number | null; deposit?: number | null; value?: number | null; quiet?: number | null; would_again?: boolean | null; rent_cents?: number | null; beds?: number | null; years?: string | null; tags: string[]; body?: string | null };
export const housingReview = async (place: string, r: ReviewInput) => check(await supabase.rpc("housing_review", { p: place, overall_: r.overall, repairs_: r.repairs ?? null, responsive_: r.responsive ?? null, deposit_: r.deposit ?? null,
  value_: r.value ?? null, quiet_: r.quiet ?? null, would_again_: r.would_again ?? null, rent_cents_: r.rent_cents ?? null, beds_: r.beds ?? null, years_: r.years ?? null, tags_: r.tags, body_: r.body ?? null }));
export const housingReviewDelete = async (place: string) => check(await supabase.rpc("housing_review_delete", { p: place }));
export const rentRange = (s: PlaceStats) => (s.rent_lo == null ? null : s.rent_lo === s.rent_hi ? `$${Math.round(s.rent_lo / 100)}` : `$${Math.round(s.rent_lo / 100)}–${Math.round((s.rent_hi ?? 0) / 100)}`);

// ---------- housing: landlords, reviews, alerts ----------
export type Landlord = { id: string; name: string; area: string | null; phone: string | null; site: string | null; reviews: { stars: number }[] };
export async function landlords() {
  return ((await supabase.from("landlords").select("id, name, area, phone, site, reviews:landlord_reviews(stars)").order("name")).data ?? []) as Landlord[];
}
export async function addLandlord(name: string, area: string, phone: string, site: string) {
  const row = check(await supabase.from("landlords").insert({ name: name.trim(), area: area.trim() || null, phone: phone.trim() || null, site: site.trim() || null }).select("id").single()) as { id: string };
  return row.id;
}
export async function landlordReviews(id: string) {
  return ((await supabase.from("landlord_reviews").select(`*, author:profiles(${card})`).eq("landlord_id", id).order("helpful", { ascending: false })).data ?? []) as any[];
}
export async function reviewLandlord(id: string, stars: number, body: string, lived: boolean) {
  check(await supabase.from("landlord_reviews").upsert({ landlord_id: id, author_id: await uid(), stars, body: body.trim() || null, lived_there: lived }));
}
export const markHelpful = async (landlord: string, author: string) => check(await supabase.rpc("mark_review_helpful", { l: landlord, author }));
export async function housingAlert() { return ((await supabase.from("housing_alerts").select("max_rent_cents").eq("user_id", await uid()).maybeSingle()).data ?? null) as { max_rent_cents: number | null } | null; }
export async function setHousingAlert(on: boolean, maxRentCents: number | null) {
  const me_ = await uid();
  if (on) check(await supabase.from("housing_alerts").upsert({ user_id: me_, max_rent_cents: maxRentCents }));
  else check(await supabase.from("housing_alerts").delete().eq("user_id", me_));
}
export async function openToMeet() { return ((await supabase.rpc("open_to_meet")).data ?? []) as { id: string; full_name: string; avatar_path: string | null; class_year: number | null; major: string | null }[]; }
export type LinkCard = { ok: boolean; title?: string; description?: string | null; image?: string | null; site?: string };
export const linkPreview = (url: string) => fn<LinkCard>("link-preview", { url }).catch(() => ({ ok: false }) as LinkCard);
// ---------- class space, town visits ----------
export async function spacePosts() {
  const me_ = await uid();
  const rows = ((await supabase.from("space_posts").select(`*, author:profiles!space_posts_author_id_fkey(${card}), votes:space_post_votes(user_id)`).order("pinned", { ascending: false }).order("created_at", { ascending: false }).limit(60)).data ?? []) as any[];
  return rows.map((r) => ({ ...r, up: (r.votes ?? []).length, mine: (r.votes ?? []).some((v: any) => v.user_id === me_), own: r.author_id === me_ }));
}
export const postToSpace = async (body: string) => check(await supabase.rpc("post_to_space", { b: body }));
export const setSpacePost = async (id: string, pin: boolean | null, hide: boolean | null) => check(await supabase.rpc("set_space_post", { p: id, pin, hide }));
export const voteSpacePost = (id: string, on: boolean) => flip("space_post_votes", "post_id", id, on);
export async function classmates() {
  const me_ = check(await supabase.from("profiles").select("class_year").eq("id", await uid()).single()) as { class_year: number | null };
  if (!me_.class_year) return { year: null as number | null, people: [] as any[] };
  const people = ((await supabase.from("profile_cards").select(card + ", major").eq("class_year", me_.class_year).limit(60)).data ?? []) as any[];
  return { year: me_.class_year, people };
}
export async function visits() {
  const me_ = await uid();
  const rows = ((await supabase.from("visits").select(`*, author:profiles!visits_author_id_fkey(${card}), likes:visit_likes(user_id)`).order("created_at", { ascending: false }).limit(80)).data ?? []) as any[];
  return rows.map((r) => ({ ...r, likeCount: (r.likes ?? []).length, liked: (r.likes ?? []).some((v: any) => v.user_id === me_), own: r.author_id === me_ }));
}
export async function postVisit(a: { place: string; category: string; caption?: string; image_path?: string | null }) { check(await supabase.from("visits").insert({ place: a.place.trim(), category: a.category, caption: a.caption?.trim() || null, image_path: a.image_path ?? null })); }
export const likeVisit = (id: string, on: boolean) => flip("visit_likes", "visit_id", id, on);
export async function deleteVisit(id: string) { check(await supabase.from("visits").delete().eq("id", id)); }
// ---------- the local side: places with things to do, and check-ins ----------
export type LocalPlace = { id: string; name: string; category: string; area: string | null; blurb: string | null; kind: string | null; tags: string[]; image_path: string | null; when_text: string | null; lat: number | null; lng: number | null; likes: number; liked: boolean; went: number; been?: number; friends?: { id: string; full_name: string; avatar_path: string | null; activity: string | null; at: string }[]; acts: { id: string; label: string; up: number; mine: boolean }[]; cover?: Cover; rank?: number | null; pop?: number };
/** A student's photo standing in as a place's cover, with who took it. */
export type Cover = { path: string; by: string; by_id: string; at: string } | null;
export type PassportStamp = { id: string; name: string; area: string | null; kind: string | null; place_image: string | null; visits: number; first_at: string; last_at: string; activity: string | null; photo: string | null; caption: string | null; verified: boolean };
export type Passport = { been: (PassportStamp & { last_visit?: string })[]; want: { id: string; name: string; area: string | null; kind: string | null; image_path: string | null; cover?: Cover; saved_at?: string; acts?: { id: string; label: string }[] }[]; total: number; semester: number; of: number };
export const passport = async (userId?: string) => check(await supabase.rpc("passport", { uid: userId ?? null })) as Passport;
export type PassportBoard = { since: string; students: { id: string; full_name: string; avatar_path: string | null; n: number; rank: number }[]; me: { n: number; rank: number | null; of: number }; clubs: { id: string; name: string; logo_path: string | null; color: string | null; n: number; people: number }[] };
export type BucketItem = { id: string; label: string; place_id: string | null; done_at: string | null; created_at: string };
export const bucketOf = async (userId: string) => check(await supabase.from("bucket_items").select("id, label, place_id, done_at, created_at").eq("user_id", userId).order("done_at", { ascending: false, nullsFirst: false }).limit(30)) as BucketItem[];
export const bucket = async () => check(await supabase.from("bucket_items").select("id, label, place_id, done_at, created_at").eq("user_id", await uid()).order("created_at", { ascending: false })) as BucketItem[];
export const addBucket = async (label: string, placeId?: string | null) => check(await supabase.from("bucket_items").insert({ label: label.trim().slice(0, 60), place_id: placeId ?? null }));
export const tickBucket = async (id: string, done: boolean) => check(await supabase.from("bucket_items").update({ done_at: done ? new Date().toISOString() : null }).eq("id", id));
export const dropBucket = async (id: string) => check(await supabase.from("bucket_items").delete().eq("id", id));
export const bucketIdeas = async () => (check(await supabase.rpc("bucket_ideas")) ?? []) as { label: string; place_id: string; image_path: string | null; up: number }[];
export const passportBoard = async () => check(await supabase.rpc("passport_board")) as PassportBoard;
export const localPlaces = async () => (check(await supabase.rpc("local_places")) ?? []) as LocalPlace[];
export const voteAct = async (id: string, on: boolean) => check(await supabase.rpc("vote_act", { a: id, on_: on }));
export const addAct = async (placeId: string, label: string) => check(await supabase.rpc("add_act", { p: placeId, l: label }));
export const placeCheckIn = async (a: { place_id: string; activity?: string | null; image_path?: string | null; caption?: string | null; lat?: number | null; lng?: number | null }) =>
  check(await supabase.rpc("place_check_in", { p: a.place_id, act: a.activity ?? null, img: a.image_path ?? null, cap: a.caption ?? null, la: a.lat ?? null, ln: a.lng ?? null })) as string;
/** Things to do at places around your school, most popular first. */
export type Activity = { id: string; label: string; place_id: string; place: string; area: string | null; kind: string | null; category: string; tags: string[]; image_path: string | null; cover: Cover; when_text: string | null; up: number; voted: boolean; saves: number; went: number; saved: boolean; done: boolean; friends: { full_name: string; avatar_path: string | null }[] };
export const activities = async () => (check(await supabase.rpc("activities_list")) ?? []) as Activity[];
export const saveActivity = async (id: string, on: boolean) => check(await supabase.rpc("save_activity", { a: id, on_: on }));
export type WentNudge = { id: string; name: string; area: string | null; image_path: string | null; cover: Cover; saved_at: string; act: string | null };
export const wentNudges = async () => (check(await supabase.rpc("went_nudges")) ?? []) as WentNudge[];
export const wentLater = async (placeId: string, drop = false) => check(await supabase.rpc("went_later", { p: placeId, drop_: drop }));
/** Your list: everything you want to do that has no date. */
export type ListItem = { id: string; label: string; done_at: string | null; created_at: string; kind: "place" | "activity" | "own"; place_id: string | null; act_id: string | null; place: string | null; area: string | null; image_path: string | null; cover: Cover; stale: boolean; friends: number };
export const myList = async () => (check(await supabase.rpc("my_list")) ?? []) as ListItem[];
export const listCross = async (id: string, on: boolean) => check(await supabase.rpc("list_cross", { i: id, on_: on })) as string | null;
export const listKeep = async (id: string) => check(await supabase.rpc("list_keep", { i: id }));
export type ListMatch = { kind: "place" | "activity"; id: string | null; place_id: string; label: string; place: string; image_path: string | null };
export const listMatch = async (q: string) => (check(await supabase.rpc("list_match", { q })) ?? []) as ListMatch[];
export const suggestIdea = async (label: string) => check(await supabase.from("idea_suggestions").insert({ label: label.trim().slice(0, 60) }));
export type Quest = { id: string; slug: string; title: string; blurb: string | null; cover_path: string | null; verb: "rate" | "visit"; ends_at: string | null; stops: number; mine: number; joined: boolean; people: number; friends: number };
export const quests = async () => (check(await supabase.rpc("quests_list")) ?? []) as Quest[];
export type QuestStop = { id: string; name: string; area: string | null; image_path: string | null; lat: number | null; lng: number | null; cover: Cover; sort: number; my_score: number | null; done: boolean; before: boolean; picks: number; avg: number | null; n: number; friends: { name: string; score: number | null; note: string | null }[] };
export type QuestDetail = { quest: { id: string; slug: string; title: string; blurb: string | null; cover_path: string | null; verb: "rate" | "visit"; ends_at: string | null; starts_at: string }; joined: boolean; people: number; me: number; stops: QuestStop[]; ranking: { id: string; name: string; avg: number; n: number }[]; picks: { id: string; name: string; n: number }[]; my_pick: string | null; board: { id: string; full_name: string; avatar_path: string | null; n: number; friend: boolean; me: boolean }[] };
export const questDetail = async (id: string) => check(await supabase.rpc("quest_detail", { qid: id })) as QuestDetail | null;
export const joinQuest = async (id: string, on: boolean) => check(await supabase.rpc("join_quest", { qid: id, on_: on }));
/** Rate (or reach) a stop. With your location it counts if you're there; otherwise `before` scores it from memory. */
export const questMark = async (id: string, place: string, score: number | null, note: string | undefined, at: { lat: number; lng: number } | null, before = false) =>
  check(await supabase.rpc("quest_mark", { qid: id, p: place, score_: score, note_: note ?? null, la: at?.lat ?? null, ln: at?.lng ?? null, before_: before })) as { here: boolean; far?: number | null; located?: boolean; visit?: string | null };
export const questPick = async (id: string, place: string) => check(await supabase.rpc("quest_pick", { qid: id, p: place }));
// admin: make, edit and delete quests
export type QuestRow = { id: string; school_id: string; slug: string; title: string; blurb: string | null; cover_path: string | null; verb: "rate" | "visit"; starts_at: string; ends_at: string | null; hidden: boolean; created_at: string };
export const adminQuests = async () => (check(await supabase.from("quests").select("*").order("created_at", { ascending: false })) ?? []) as QuestRow[];
export const adminQuestStops = async (id: string) => (check(await supabase.from("quest_stops").select("place_id, sort").eq("quest_id", id).order("sort")) ?? []) as { place_id: string; sort: number }[];
export async function saveQuest(q: Partial<QuestRow>, stops: string[]) {
  const me = await uid();
  const school = (await supabase.from("profiles").select("school_id").eq("id", me).single()).data?.school_id;
  const row = { title: q.title, blurb: q.blurb ?? null, cover_path: q.cover_path ?? null, verb: q.verb ?? "rate", starts_at: q.starts_at ?? new Date().toISOString(), ends_at: q.ends_at ?? null, hidden: !!q.hidden,
    slug: q.slug || (q.title ?? "quest").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) + "-" + Math.random().toString(36).slice(2, 6) };
  const id = q.id ? (check(await supabase.from("quests").update(row).eq("id", q.id).select("id").single()) as { id: string }).id
    : (check(await supabase.from("quests").insert({ ...row, school_id: school }).select("id").single()) as { id: string }).id;
  check(await supabase.from("quest_stops").delete().eq("quest_id", id));
  if (stops.length) check(await supabase.from("quest_stops").insert(stops.map((p, i) => ({ quest_id: id, place_id: p, sort: i + 1 }))));
  return id;
}
export const deleteQuest = async (id: string) => check(await supabase.from("quests").delete().eq("id", id));
export const setPlaceLocation = async (place: string, lat: number, lng: number) => check(await supabase.rpc("admin_set_place_location", { p: place, la: lat, ln: lng }));
export const setVisitPhoto = async (visitId: string, path: string) => check(await supabase.rpc("set_visit_photo", { v: visitId, img: path }));

// ---------- news access for orgs ----------
export const NEWS_CATS = [["campus", "campus news", "clubs and orgs sharing campus-wide news"], ["deals", "deals", "student discounts and offers from local partners"], ["stugov", "student gov", "senate, union and class council updates"], ["press", "student press", "student publications"], ["official", "official", "school departments · registrar, dining, housing, safety"]] as const;
export const newsCatLabel = (c?: string | null) => NEWS_CATS.find((x) => x[0] === c)?.[1] ?? c ?? "news";
export type NewsRequest = { id: string; org_id: string; category: string; why: string; status: "wait" | "ok" | "no"; note: string | null; created_at: string };
export async function newsStatus(orgId: string) {
  const [o, r] = await Promise.all([
    supabase.from("orgs").select("id, name, status, kind, news_cat").eq("id", orgId).single(),
    supabase.from("news_requests").select("*").eq("org_id", orgId).order("created_at", { ascending: false }).limit(1),
  ]);
  const org = o.data as { id: string; name: string; status: string; kind: string; news_cat: string | null } | null;
  return { org, cat: org ? (org.kind === "official" ? org.news_cat ?? "official" : org.news_cat) : null, last: ((r.data ?? [])[0] ?? null) as NewsRequest | null };
}
export const requestNews = async (orgId: string, cat: string, why: string) => check(await supabase.rpc("request_news", { o: orgId, cat, w: why }));
export const cancelNewsRequest = async (orgId: string) => check(await supabase.rpc("cancel_news_request", { o: orgId }));
export const postNews = async (a: { org_id: string; headline: string; body?: string; sub?: string; image_path?: string | null }) => check(await supabase.rpc("post_news", { o: a.org_id, headline: a.headline, b: a.body ?? null, s: a.sub ?? null, img: a.image_path ?? null })) as string;
export type ModNews = { requests: { id: string; org_id: string; category: string; why: string; status: string; created_at: string; open: boolean; name: string; logo_path: string | null; color: string | null; initials: string | null; members: number; officers: number }[]; have: { id: string; name: string; logo_path: string | null; color: string | null; initials: string | null; cat: string; official: boolean }[] ; off?: { id: string; name: string; logo_path: string | null; color: string | null; initials: string | null }[] };
export const modNews = async () => { const d = (check(await supabase.rpc("mod_news")) ?? {}) as Partial<ModNews>; return { requests: d.requests ?? [], have: d.have ?? [], off: d.off ?? [] } as ModNews; };
export const decideNews = async (id: string, ok: boolean, cat?: string, note?: string) => check(await supabase.rpc("decide_news", { r: id, ok, cat: cat ?? null, n: note ?? null }));
export const revokeNews = async (orgId: string) => check(await supabase.rpc("revoke_news", { o: orgId }));
export const restoreNews = async (orgId: string) => check(await supabase.rpc("restore_news", { o: orgId }));
// ---------- the team: admins, and moderators (the mod tools for one school) ----------
export const myRole = async () => ((await supabase.rpc("my_role")).data ?? null) as "admin" | "mod" | "admin_2fa" | "mod_2fa" | null;
export const myGraduation = async (answer: string, y?: number, m?: number) => check(await supabase.rpc("my_graduation", { answer, y: y ?? null, m: m ?? null }));
export const setPotwTheme = async (t: string) => check(await supabase.rpc("set_potw_theme", { t }));
export type AutomodItem = { id: number; kind: string; target_id: string; status: "hidden" | "review" | "alert"; categories: string[] | null; score: number | null; body: string | null; images: string[]; at: string; author: string | null; author_id: string | null };
export const automodRecent = async () => ((check(await supabase.rpc("automod_recent", { lim: 80 })) ?? []) as AutomodItem[]);
export const modRestore = async (id: number) => check(await supabase.rpc("mod_restore", { q: id }));
export const resetTwoStep = async (uid: string) => check(await supabase.rpc("admin_reset_two_step", { uid }));
export type AdminLogRow = { id: number; at: string; role: string; tbl: string; op: string; row_id: string | null; changed: string[] | null; summary: string | null; actor: string | null; who: string | null; who_id: string | null };
export const adminLog = async (before?: number) => ((check(await supabase.rpc("admin_log_list", { lim: 100, before_id: before ?? null })) ?? []) as AdminLogRow[]);
export type TeamRow = { id: string; full_name: string; avatar_path: string | null; email: string; school: string | null; since: string };
export const adminTeam = async () => { const d = (check(await supabase.rpc("admin_team")) ?? {}) as { admins?: TeamRow[]; mods?: TeamRow[] }; return { admins: d.admins ?? [], mods: d.mods ?? [] }; };
export const adminSetMod = async (who: string, make: boolean) => check(await supabase.rpc("admin_set_mod", { who, make })) as string;
/** Everything rally holds that you made or that is about you. */
export const exportMyData = async () => check(await supabase.rpc("export_my_data")) as Record<string, unknown>;

// ---------- places around town (thumbs up) and the recs on a profile ----------
export type Place = { id: string; name: string; category: string; area: string | null; blurb: string | null; lat: number | null; lng: number | null; likes: number; liked: boolean; recs: number; friends: string[]; friend_count: number };
export const places = async () => (check(await supabase.rpc("town_places")) ?? []) as Place[];
export const likePlace = async (id: string, on: boolean) => check(await supabase.rpc("like_place", { p: id, on_: on }));
export const addPlace = async (name: string, category: string) => check(await supabase.rpc("add_place", { n: name, cat: category })) as string;
export const REC_KINDS = [["song", "song"], ["place", "place"], ["order", "my order"], ["watch", "watch"], ["class", "class"], ["thing", "anything"]] as const;
export type RecKind = (typeof REC_KINDS)[number][0];
export type Rec = { id: string; user_id: string; kind: RecKind; title: string; sub: string | null; place_id: string | null; url: string | null; image_url: string | null; position: number };
export const recs = async (userId: string) => ((await supabase.from("profile_recs").select("*").eq("user_id", userId).order("position")).data ?? []) as Rec[];
export const setRec = async (r: { id?: string; kind: RecKind; title: string; sub?: string | null; place_id?: string | null; url?: string | null; image_url?: string | null }) =>
  check(await supabase.rpc("set_rec", { k: r.kind, t: r.title, s: r.sub ?? null, p: r.place_id ?? null, u: r.url ?? null, img: r.image_url ?? null, rec: r.id ?? null })) as string;
export async function deleteRec(id: string) { check(await supabase.from("profile_recs").delete().eq("id", id)); }
/** Songs matching what you typed, from Apple's public music search (title, artist, cover, link). */
export async function findSongs(q: string): Promise<{ title: string; artist: string; art: string; url: string }[]> {
  try {
    const r = await fetch(`https://itunes.apple.com/search?media=music&entity=song&limit=6&term=${encodeURIComponent(q)}`);
    const j = await r.json();
    return ((j.results ?? []) as any[]).map((x) => ({ title: String(x.trackName ?? ""), artist: String(x.artistName ?? ""), art: String(x.artworkUrl100 ?? "").replace("100x100", "300x300"), url: String(x.trackViewUrl ?? "") })).filter((x) => x.title);
  } catch { return []; }
}
export const setOrgClaimCode = async (orgId: string, code: string) => check(await supabase.rpc("set_org_claim_code", { o: orgId, code }));
export async function recapPhotos(eventId: string) {
  const rows = ((await supabase.from("posts").select(`id, title, image_paths, created_at, author:profiles!posts_author_id_fkey(${card})`).eq("event_id", eventId).eq("kind", "recap").is("deleted_at", null).order("created_at")).data ?? []) as any[];
  return rows.flatMap((p) => ((p.image_paths ?? []) as string[]).map((path) => ({ path, post_id: p.id as string, by: p.author?.full_name as string | undefined, by_id: p.author?.id as string | undefined, by_path: (p.author?.avatar_path ?? null) as string | null })));
}
/** Add your photos to an event's album (anyone who went, or whoever ran it). */
export const addEventPhotos = async (eventId: string, paths: string[], caption?: string) => check(await supabase.rpc("add_event_photos", { e: eventId, paths, caption: caption ?? null })) as string;
export type Album = { event_id: string; title: string; starts_at: string; photos: string[]; people: number };
/** An org's albums: one per event that has photos, newest event first. */
export async function orgAlbums(orgId: string): Promise<Album[]> {
  const rows = ((await supabase.from("posts").select("event_id, image_paths, author_id, event:events!inner(id, title, starts_at, org_id)").eq("kind", "recap").is("deleted_at", null).eq("event.org_id", orgId).order("created_at")).data ?? []) as any[];
  const by = new Map<string, Album & { who: Set<string> }>();
  for (const r of rows) {
    if (!r.event) continue;
    const a = by.get(r.event.id) ?? { event_id: r.event.id, title: r.event.title, starts_at: r.event.starts_at, photos: [] as string[], people: 0, who: new Set<string>() };
    a.photos.push(...((r.image_paths ?? []) as string[])); a.who.add(r.author_id); a.people = a.who.size;
    by.set(r.event.id, a);
  }
  return [...by.values()].filter((a) => a.photos.length).sort((x, y) => y.starts_at.localeCompare(x.starts_at)).map(({ who: _w, ...a }) => a);
}
// ---------- applications: clubs you apply to ----------
export type CycleQuestion = { id: string; q: string; kind: "short" | "long" | "choice"; options?: string[]; required?: boolean };
export type CycleRound = { id: string; title: string; kind: "review" | "interview" };
export type InterviewSlot = { id: string; starts_at: string; minutes: number; place: string | null };
export type MyApplication = { id: string; answers: Record<string, string>; roles: string[]; round: number; status: "active" | "accepted" | "declined" | "withdrawn"; message: string | null; submitted_at: string;
  booking: { slot_id: string; starts_at: string; minutes: number; place: string | null } | null; slots: InterviewSlot[] };
export type Cycle = { id: string; org_id: string; title: string; about: string | null; roles: string[]; questions: CycleQuestion[]; rounds: CycleRound[]; closes_at: string | null;
  state: "draft" | "open" | "closed" | "done"; mine: MyApplication | null; applicants: number | null };
export type BoardApp = { id: string; user_id: string; full_name: string; avatar_path: string | null; class_year: number | null; answers: Record<string, string>; roles: string[];
  round: number; status: "active" | "accepted" | "declined" | "withdrawn"; pending: boolean; message: string | null; submitted_at: string; score: number | null; reviews: number;
  my_score: number | null; my_note: string | null; notes: { who: string; score: number | null; note: string | null }[]; interview: { starts_at: string; place: string | null; minutes: number } | null };
export type BoardSlot = { id: string; round: number; starts_at: string; minutes: number; place: string | null; capacity: number; booked: { app_id: string; full_name: string }[] };
export type MyApp = { id: string; cycle_id: string; org_id: string; org_name: string; logo_path: string | null; color: string; title: string; round: number; round_title: string; round_kind: string; rounds: number; status: string; interview: string | null };
export const orgCycle = async (orgId: string) => check(await supabase.rpc("org_cycle", { o: orgId })) as Cycle | null;
export const cycleOrg = async (cycleId: string) => check(await supabase.rpc("cycle_org", { cy: cycleId })) as string | null;
export const saveOrgCycle = async (orgId: string, c: Partial<Cycle>) => check(await supabase.rpc("save_org_cycle", { o: orgId, c })) as string;
export const submitApplication = async (cycleId: string, answers: Record<string, string>, roles: string[]) => check(await supabase.rpc("submit_application", { cy: cycleId, answers, roles })) as string;
export const withdrawApplication = async (id: string) => check(await supabase.rpc("withdraw_application", { a: id }));
export const bookInterview = async (appId: string, slotId: string) => check(await supabase.rpc("book_interview", { a: appId, s: slotId }));
export const myApplications = async () => check(await supabase.rpc("my_applications")) as MyApp[];
export const cycleBoard = async (cycleId: string) => check(await supabase.rpc("cycle_board", { cy: cycleId })) as { apps: BoardApp[]; slots: BoardSlot[] };
export const reviewApplication = async (id: string, score: number | null, note: string | null) => check(await supabase.rpc("review_application", { a: id, score, note }));
export const moveApplications = async (ids: string[], act: "next" | "back" | "accept" | "decline" | "undo", msg?: string | null) => check(await supabase.rpc("move_applications", { ids, act, msg: msg ?? null })) as number;
export const sendCycleUpdates = async (cycleId: string) => check(await supabase.rpc("send_cycle_updates", { cy: cycleId })) as number;
export const addInterviewSlots = async (cycleId: string, round: number, starts: string, howMany: number, minutes: number, place: string, capacity = 1) =>
  check(await supabase.rpc("add_interview_slots", { cy: cycleId, rnd: round, starts, how_many: howMany, minutes, place, capacity })) as number;
export const deleteInterviewSlot = async (id: string) => check(await supabase.rpc("delete_interview_slot", { s: id }));
// ---------- org channels, saved places, service details ----------
export const createOrgChannel = async (orgId: string, name: string, officers: boolean) => check(await supabase.rpc("create_org_channel", { o: orgId, channel_name: name, officers })) as string;
export const renameOrgChannel = async (threadId: string, name: string) => check(await supabase.rpc("rename_org_channel", { t: threadId, channel_name: name }));
/** Mods only: "officers only" takes members out of the channel; back to everyone puts every member in. */
export const setChannelAccess = async (threadId: string, officers: boolean) => check(await supabase.rpc("set_org_channel_access", { t: threadId, officers }));
export const deleteOrgChannel = async (threadId: string) => check(await supabase.rpc("delete_org_channel", { t: threadId }));
/** An org's channels in their saved order, with the category each sits in, and the categories in order. */
export async function channelLayout(orgId: string) {
  const [o, t] = await Promise.all([
    supabase.from("orgs").select("channel_categories").eq("id", orgId).single(),
    supabase.from("threads").select("id, name, category, position, forum, officers_only, created_at").eq("org_id", orgId).eq("kind", "org_channel").order("position").order("created_at"),
  ]);
  return { cats: ((check(o) as any).channel_categories ?? []) as string[], chans: (check(t) ?? []) as { id: string; name: string | null; category: string | null; position: number; forum: boolean; officers_only: boolean }[] };
}
export const setChannelLayout = async (orgId: string, cats: string[], ids: string[], catOf: (string | null)[]) => check(await supabase.rpc("set_org_channel_layout", { o: orgId, cats, ids, cat_of: catOf.map((x) => x ?? "") }));
export const createChannelIn = async (orgId: string, name: string, officers: boolean, cat: string | null, forum: boolean) => check(await supabase.rpc("create_org_channel_in", { o: orgId, channel_name: name, officers, cat: cat ?? "", is_forum: forum })) as string;
export async function orgChannels(orgId: string) { return ((await supabase.from("threads").select("id, name, officers_only").eq("org_id", orgId).eq("kind", "org_channel").order("created_at")).data ?? []) as { id: string; name: string | null; officers_only: boolean }[]; }
export type SavedPlace = { id: string; name: string; lat: number; lng: number };
export async function savedPlaces() { return ((await supabase.from("saved_places").select("id, name, lat, lng").order("created_at")).data ?? []) as SavedPlace[]; }
export async function savePlace(name: string, lat: number, lng: number) { check(await supabase.from("saved_places").insert({ name: name.trim(), lat, lng })); }
export async function removePlace(id: string) { check(await supabase.from("saved_places").delete().eq("id", id)); }
export async function updateServiceDetails(id: string, patch: { tags?: string[]; link?: string | null; photo_paths?: string[] }) { check(await supabase.from("services").update(patch).eq("id", id)); }
// ---------- admins: let one person in without a school email ----------
export const allowEmail = async (address: string, why: string) => check(await supabase.rpc("allow_email", { address, why }));
export const disallowEmail = async (address: string) => check(await supabase.rpc("disallow_email", { address }));
export async function allowedEmails() { return ((await supabase.rpc("allowed_emails")).data ?? []) as { email: string; note: string | null }[]; }
export const createOrgRoom = async (orgId: string, name: string, members: string[], ends: string | null) => check(await supabase.rpc("create_org_room", { o: orgId, room_name: name, members, ends })) as string;
export const sweepOrgRooms = async (orgId: string) => { await supabase.rpc("sweep_org_rooms", { o: orgId }); };
export const setPlaceName = async (place: string) => check(await supabase.rpc("set_place_name", { place }));

export type Usage = { people: number; today: number; sessions: number; daily: { day: string; people: number }[]; screens: { name: string; views: number; people: number }[]; actions: { name: string; count: number; people: number }[]; searches: { q: string; count: number; people: number }[]; errors: { message: string; count: number; people: number; last: string }[] };
export type Overview = {
  people: number; people_before: number; today: number; sessions: number; users: number; signups: number; signups_before: number; verified_pct: number | null; came_back_pct: number | null;
  daily: { day: string; people: number; sessions: number }[]; features: { name: string; views: number; people: number; before: number }[];
  screens: { name: string; views: number; people: number }[]; actions: { name: string; count: number; people: number }[]; searches: { q: string; count: number; people: number }[];
  schools: { id: string; name: string; users: number; active: number; orgs: number }[]; years: { k: string; n: number }[]; majors: { k: string; n: number }[]; platforms: { k: string; n: number }[];
  kinds: Record<"in_an_org" | "officers" | "has_friends" | "shares_location" | "did_task", number | null>; regulars: Record<"once" | "few" | "often" | "daily", number>;
  when: { d: number; h: number; n: number }[]; funnel: Record<"signed_up" | "set_up" | "joined_org" | "went_to_event" | "messaged", number>;
};
export type DeepNumbers = {
  dau: number; wau: number; mau: number; session_min: number | null; screens_per_session: number | null; sessions_per_person: number | null;
  new_vs_back: { day: string; new: number; back: number }[];
  cohorts: { week: string; size: number; w1: number | null; w2: number | null; w3: number | null; w4: number | null }[];
  growth: { week: string; total: number }[];
  made: { day: string; messages: number; events: number; tasks: number; posts: number; comments: number }[];
  orgs: { id: string; name: string; messages: number; joined: number; events: number }[];
  notes: { kind: string; sent: number; read_pct: number }[];
  versions: { k: string; n: number }[];
};
export type Retention = {
  growth: { week: string; total: number; signups: number; by: Record<string, number> }[];
  weekly: { week: string; active: number; avg_day: number | null }[];
  day_n: { d1: number | null; d7: number | null; d30: number | null; w2: number | null; people: number };
  drivers: { label: string; did: number; didnt: number; did_pct: number | null; didnt_pct: number | null; gap: number | null }[];
  first_opened: { k: string; n: number }[];
  slipping: number; came_back: number;
  schools: { short: string; id: string }[];
};
export type Flow = {
  sources: { k: string; visits: number; people: number }[]; entries: { k: string; n: number }[]; sites: { k: string; n: number }[];
  pages: { k: string; feature: string; views: number; people: number }[];
  page: { views: number; people: number; from: { k: string; n: number }[]; next: { k: string; n: number }[]; taps: { k: string; n: number; people: number }[] } | null;
  notes: { kind: string; sent: number; people: number; opened_people: number; opened: number }[];
};
export const analyticsFlow = async (days: number, school: string | null, page: string | null) => check(await supabase.rpc("analytics_flow", { days, school, page })) as Flow;
export const analyticsDevices = async (days: number, school: string | null) => check(await supabase.rpc("analytics_devices", { days, school })) as { devices: { k: string; n: number }[]; how: { k: string; n: number }[] };
export type Holding = { k: string; avg: number; median: number; max: number; people: number; buckets: number[] };
export const analyticsHoldings = async (school: string | null) => ((check(await supabase.rpc("analytics_holdings", { school })) ?? []) as Holding[]);
export const analyticsRetention = async (school: string | null) => check(await supabase.rpc("analytics_retention", { school })) as Retention;
export const analyticsDeep = async (days: number, school: string | null) => check(await supabase.rpc("analytics_deep", { days, school })) as DeepNumbers;
/** phase: null = everything; "settled" = only repeat use by people who know the app; "learning" = only exploring
 *  (someone's first 3 visits, or the first time anyone opens a page or taps a button). */
export const analyticsOverview = async (days: number, school: string | null, phase: "settled" | "learning" | null = null) => check(await supabase.rpc("analytics_overview", { days, school, phase })) as Overview;
export type FirstVisits = {
  people: number; opened: number; activated: number; first_visit: { mins: number | null; screens: number | null; taps: number | null };
  paths: { k: string; n: number }[]; tried: { k: string; new: number; reg: number }[]; regulars: number;
  firsts: { k: string; n: number; visit: number }[]; came_back: { second: number; fourth: number; of: number };
  stopped: { k: string; n: number }[]; taps: { k: string; n: number }[];
};
export type FeatureNumbers = {
  features: { k: string; people: number; n: number; before: number }[];
  events: { count: number; upcoming: number; opened: number; saved: number; going: number; came: number; going_checked: number;
    top: { id: string; title: string; org: string | null; starts_at: string; going: number; saved: number; opened: number; came: number | null }[] };
  orgs: { count: number; active_pct: number | null; quiet_count: number;
    top: { id: string; name: string; members: number; joined: number; events: number; pct: number | null }[];
    quiet: { id: string; name: string; members: number; last_event: string | null }[] };
};
/** Which features people use (and the period before), events from opened to turned up, and how healthy each org is. */
export const analyticsFeatures = async (days: number, school: string | null) => check(await supabase.rpc("analytics_features", { days, school })) as FeatureNumbers;
export type SchoolRow = { id: string; name: string; short: string; people: number; new: number; active: number; active_before: number;
  back_w2: number | null; events: number; going: number; came: number; active_orgs: number; orgs: number };
/** Admins: every school side by side (people, who came this period and the one before, week-2 return, events, turnout, active orgs). */
export const analyticsSchools = async (days: number) => check(await supabase.rpc("analytics_schools", { days })) as SchoolRow[];
/** Profile banners: what profiles show now, and what people picked in the period (scene key, "photo" or "plain"). Admins only. */
export type BannerStats = { people: number; changed: number; /** new profiles handed a random scene, and how many still have it */ given: number; kept_given: number; now: { k: string; n: number }[]; picks: { k: string; n: number; people: number }[] };
export const analyticsBanners = async (days: number, school?: string | null) => check(await supabase.rpc("analytics_banners", { days, school: school ?? null })) as BannerStats;
export type EventHostStats = { opened: number; shared: number; link_opens: number; saved: number; going: number; came: number; going_week: { day: string; n: number }[] };
/** An event's own numbers, for its hosts: opened, shared, saved, going, came. */
export const eventHostStats = async (e: string) => check(await supabase.rpc("event_host_stats", { e })) as EventHostStats;
export const analyticsFirstVisits = async (days: number, school: string | null) => check(await supabase.rpc("analytics_first_visits", { days, school })) as FirstVisits;
export type ErrorGroup = { fp: string; message: string; count: number; people: number; first: string; last: string; today: number; fatal: boolean; platforms: string[] | null; version: string | null; screen: string | null; stack: string | null; resolved_at: string | null; note: string | null; status: "new" | "open" | "back" | "fixed"; since_fix: number; trend: number[] };
export const errorsOverview = async (days: number) => check(await supabase.rpc("errors_overview", { days })) as { errors: ErrorGroup[]; people_hit: number; people_active: number };
export const setErrorStatus = async (fp: string, fixed: boolean, why?: string) => check(await supabase.rpc("set_error_status", { f: fp, fixed, why: why ?? null }));
export type OrgInsights = {
  members: number; joined_30: number; joined_prev_30: number; growth: { week: string; total: number }[]; years: { k: string; n: number }[]; majors: { k: string; n: number }[];
  show_rate: number | null; show_rate_prev: number | null; events: { id: string; title: string; at: string; cover: string | null; going: number; saved: number; came: number; new: number }[];
  active_members_pct: number | null; regulars: number; drifting: number; never_came: number; saved_not_going: number;
  by_day: { d: number; avg: number; n: number }[]; by_time: { k: string; avg: number; n: number }[];
  interest: { page_views_30: number; viewers_30: number; viewers_not_members: number; followers: number }; top: { id: string; full_name: string; avatar_path: string | null; n: number }[];
};
export const orgInsights = async (o: string) => check(await supabase.rpc("org_insights", { o })) as OrgInsights;
export const analyticsSummary = async (days: number) => check(await supabase.rpc("analytics_summary", { days })) as Usage;

export type Interests = { user_id: string; categories: { name: string; score: number }[]; terms: { q: string; count: number }[]; stats: { orgs?: number; events?: number; checked_in?: number; active_days?: number }; updated_at: string };
let interestsAt = 0, interestsCache: Interests | null = null;
/** My interest profile, asked for at most every ten minutes. */
export async function myInterests(fresh = false): Promise<Interests | null> {
  if (!fresh && interestsCache && Date.now() - interestsAt < 10 * 60_000) return interestsCache;
  interestsCache = check(await supabase.rpc("my_interests")) as Interests | null;
  interestsAt = Date.now();
  return interestsCache;
}

/** True when nothing on my schedule overlaps this time (an event with no end is taken as an hour long). */
export function freeFor(blocks: Pick<ClassBlock, "days" | "start_min" | "end_min">[], startsAt: string, endsAt?: string | null): boolean {
  const st = new Date(startsAt);
  const a = st.getHours() * 60 + st.getMinutes();
  const en = endsAt ? new Date(endsAt) : null;
  const b = en && en.toDateString() === st.toDateString() ? en.getHours() * 60 + en.getMinutes() : en ? 1440 : Math.min(a + 60, 1440);
  return !blocks.some((k) => k.days.includes(st.getDay()) && k.start_min < b && k.end_min > a);
}

/** Which of these people (my friends) are members of an org. */
export async function orgFriends(orgId: string, friendIds: string[]): Promise<string[]> {
  if (!friendIds.length) return [];
  const r = await supabase.from("org_members").select("user_id").eq("org_id", orgId).eq("status", "active").in("user_id", friendIds.slice(0, 200));
  return ((r.data ?? []) as { user_id: string }[]).map((x) => x.user_id);
}

/** Events that were sent into a chat (as links), soonest first. */
export async function threadEvents(threadId: string): Promise<EventRow[]> {
  const r = await supabase.from("messages").select("body").eq("thread_id", threadId).is("deleted_at", null).ilike("body", "%/event/%").order("created_at", { ascending: false }).limit(100);
  const ids = Array.from(new Set(((r.data ?? []) as { body: string | null }[]).flatMap((m) => Array.from((m.body ?? "").matchAll(/\/event\/([0-9a-f-]{36})/gi)).map((x) => x[1]))));
  if (!ids.length) return [];
  const e = await supabase.from("events").select(`*, org:orgs(${orgCard}), host:profiles!events_host_user_id_fkey(${card}), dates:event_dates(*)`).in("id", ids.slice(0, 40)).neq("status", "cancelled").order("starts_at");
  return (e.data ?? []) as EventRow[];
}

/** Sign up for one date of a several-date event (or step out). Returns "going", "waitlist" or "out". */
export const dateRsvp = async (dateId: string, going: boolean) => { track(going ? "date_signup" : "date_dropout"); return check(await supabase.rpc("date_rsvp", { d: dateId, going })) as "going" | "waitlist" | "out"; };
/** The dates I'm signed up for: date id → "going" | "waitlist". */
export async function myDateRsvps(): Promise<Record<string, "going" | "waitlist">> {
  const r = await supabase.from("event_date_rsvps").select("date_id, status").eq("user_id", await uid());
  return Object.fromEntries(((r.data ?? []) as { date_id: string; status: "going" | "waitlist" }[]).map((x) => [x.date_id, x.status]));
}
export const setEventDates = async (eventId: string, dates: { id?: string; starts_at: string; title: string; note?: string | null; cover_path?: string | null; capacity?: number | null; signups_open_at?: string | null; announce_at?: string | null; signups_closed?: boolean; hidden?: boolean }[]) =>
  check(await supabase.rpc("set_event_dates", { e: eventId, dates }));
/** An event's dates in order. */
/** How many are going and waiting for each date of an event: { [dateId]: { going, waitlist } } */
export const dateCounts = async (eventId: string) => {
  const r = await supabase.rpc("date_counts", { e: eventId });
  const out: Record<string, { going: number; waitlist: number }> = {};
  for (const x of (r.data ?? []) as { date_id: string; going: number; waitlist: number }[]) out[x.date_id] = { going: x.going, waitlist: x.waitlist };
  return out;
};
/** The host's quick switches on one date: close sign-ups, hide it, or set when sign-ups open / it gets announced. */
export const setDateSwitch = async (dateId: string, what: "closed" | "hidden" | "open_at" | "announce_at", val?: boolean | null, at?: string | null) =>
  check(await supabase.rpc("set_date_switch", { d: dateId, what, val: val ?? null, at_: at ?? null }));
/** Your other upcoming single-date events from the same host (the same org, or you), that could be combined into this one. */
export async function combinable(eventId: string) {
  const e = check(await supabase.from("events").select("id, org_id, host_user_id").eq("id", eventId).single()) as { id: string; org_id: string | null; host_user_id: string | null };
  let q = supabase.from("events").select("id, title, starts_at, cover_path, dates:event_dates(id)").neq("id", eventId).neq("status", "cancelled").is("merged_into", null)
    .gte("starts_at", new Date(Date.now() - 3 * 3600e3).toISOString()).order("starts_at").limit(30);
  q = e.org_id ? q.eq("org_id", e.org_id) : q.eq("host_user_id", e.host_user_id ?? "");
  return ((check(await q) as any[]) ?? []).filter((x) => !(x.dates?.length)) as { id: string; title: string; starts_at: string; cover_path: string | null }[];
}
/** Combine events you host into one series: the others become dates of `keep`. Returns how many moved. */
export const mergeEvents = async (keep: string, others: string[]) => check(await supabase.rpc("merge_events", { keep, others })) as number;
export const sortedDates = (e: { dates?: EventDate[] }) => [...(e.dates ?? [])].sort((a, b) => a.starts_at.localeCompare(b.starts_at));

// ---- signing up for an event, and bringing guests ----
export type Guest = { id: string; event_id: string; host_user_id: string; name: string; guest_user_id: string | null; status: "unconfirmed" | "confirmed" | "declined" };
export const signUp = async (eventId: string, note: string, firstTime: boolean, canMessage: boolean, waiverName?: string | null, emergency?: string | null) =>
  check(await supabase.rpc("sign_up", { e: eventId, note, first_time: firstTime, can_message: canMessage, waiver_name: waiverName ?? null, emergency: emergency ?? null })) as "going" | "waitlist";
export type SignupState = { waitlisted: boolean; offered_until: string | null; place: number | null; waiver_at: string | null; bus: string | null } | null;
export const mySignupState = async (eventId: string) => check(await supabase.rpc("my_signup_state", { e: eventId })) as SignupState;
export type SignupRow = { user_id: string; full_name: string; avatar_path: string | null; class_year: number | null; email: string | null; note: string | null; first_time: boolean; waitlisted: boolean;
  offered_until: string | null; waiver_name: string | null; waiver_at: string | null; emergency: string | null; bus: string | null; at: string; paid: PayStatus | null; came: boolean | null };
export type TripInfo = { buses: { name: string; seats: number }[]; safety_email: string | null };
export type SignupSheetData = { capacity: number | null; waiver: string | null; trip: TripInfo | null; ticket_cents: number | null; title: string; starts_at: string; rows: SignupRow[] };
export const signupSheet = async (eventId: string) => check(await supabase.rpc("signup_sheet", { e: eventId })) as SignupSheetData;
export const signupSetBus = async (eventId: string, userId: string, bus: string | null) => check(await supabase.rpc("signup_set_bus", { e: eventId, u: userId, bus_: bus ?? "" }));
export const eventTripSave = async (eventId: string, waiver: string, trip: TripInfo | null) => check(await supabase.rpc("event_trip_save", { e: eventId, waiver_: waiver, trip_: trip }));
export const cancelSignup = async (eventId: string) => check(await supabase.rpc("cancel_signup", { e: eventId }));
export const addGuest = async (eventId: string, name: string, guestId?: string | null) => check(await supabase.rpc("add_guest", { e: eventId, guest_name: name, guest: guestId ?? null })) as string;
export const answerGuestInvite = async (guestRowId: string, yes: boolean) => check(await supabase.rpc("answer_guest", { g: guestRowId, yes }));
export const removeGuest = async (guestRowId: string) => check(await supabase.rpc("remove_guest", { g: guestRowId }));
export const findPeople = async (q: string) => (check(await supabase.rpc("find_people", { q })) ?? []) as { id: string; full_name: string; avatar_path: string | null }[];
/** My sign-up for an event (or null) and the guests I'm bringing. */
export async function mySignup(eventId: string) {
  const me_ = await uid();
  const [s, g] = await Promise.all([
    supabase.from("event_signups").select("*").eq("event_id", eventId).eq("user_id", me_).maybeSingle(),
    supabase.from("event_guests").select("*").eq("event_id", eventId).eq("host_user_id", me_).order("created_at"),
  ]);
  return { signup: (s.data ?? null) as { note: string | null; first_time: boolean; can_message: boolean; waiver_name?: string | null; emergency?: string | null } | null, guests: (g.data ?? []) as Guest[] };
}
/** A guest invite addressed to me. */
export async function guestInvite(rowId: string) {
  const r = await supabase.from("event_guests").select(`*, host:profiles!event_guests_host_user_id_fkey(${card})`).eq("id", rowId).maybeSingle();
  return r.data as (Guest & { host: { id: string; full_name: string; avatar_path: string | null } }) | null;
}
/** For organizers: everyone signed up, with their note and guests. */
export async function eventSignups(eventId: string) {
  const [s, g] = await Promise.all([
    supabase.from("event_signups").select(`*, user:profiles(${card}, class_year, school_email)`).eq("event_id", eventId).order("created_at"),
    supabase.from("event_guests").select("*").eq("event_id", eventId).neq("status", "declined").order("created_at"),
  ]);
  return { signups: (s.data ?? []) as any[], guests: (g.data ?? []) as Guest[] };
}

// ---------- interest pages ----------
export type InterestPage = { people: number; mine: boolean; friends: { id: string; full_name: string; avatar_path: string | null }[]; others: { id: string; full_name: string; avatar_path: string | null; class_year: number | null }[] };
export const interestPage = async (name: string) => check(await supabase.rpc("interest_page", { name })) as InterestPage;
export const interestCounts = async () => ((await supabase.rpc("interest_counts")).data ?? {}) as Record<string, number>;
/** An interest's board: newest first, with how many replies each has. */
export async function interestPosts(name: string) {
  const rows = (check(await supabase.from("posts").select(`*, author:profiles!posts_author_id_fkey(${card})`).eq("interest", name).is("deleted_at", null).order("created_at", { ascending: false }).limit(50)) ?? []) as any[];
  if (rows.length) {
    const cm = ((await supabase.from("comments").select("target_id").eq("target_type", "post").in("target_id", rows.map((r) => r.id)).is("deleted_at", null)).data ?? []) as { target_id: string }[];
    const by = new Map<string, number>(); for (const x of cm) by.set(x.target_id, (by.get(x.target_id) ?? 0) + 1);
    for (const r of rows) r.replies = by.get(r.id) ?? 0;
  }
  return rows;
}
export async function postToInterest(interest: string, title: string, body: string, image?: string | null) {
  const me_ = await uid();
  const p = check(await supabase.from("profiles").select("school_id").eq("id", me_).single()) as { school_id: string };
  return check(await supabase.from("posts").insert({ school_id: p.school_id, author_id: me_, kind: "text", title: title.trim() || null, body: body.trim() || null, interest, image_paths: image ? [image] : [] }).select("id").single()) as { id: string };
}
/** Add an interest to yours, or take it off. */
export async function toggleInterest(name: string, on: boolean) {
  const me_ = await uid();
  const cur = ((check(await supabase.from("profiles").select("interests").eq("id", me_).single()) as any).interests ?? []) as string[];
  if (on && !cur.includes(name) && cur.length >= 8) throw new Error("that's 8 interests · take one off first");
  const next = on ? [...new Set([...cur, name])] : cur.filter((x) => x !== name);
  check(await supabase.from("profiles").update({ interests: next }).eq("id", me_));
  return next;
}
/** Upcoming events at your school, light: for matching to an interest. */
export async function upcomingLite() {
  return ((await supabase.from("events").select("id, title, description, starts_at, cover_path, org:orgs(id, name, category)").gte("starts_at", new Date().toISOString()).neq("status", "cancelled").order("starts_at").limit(150)).data ?? []) as any[];
}
export const setGraduation = async (j: Record<string, unknown>) => { check(await supabase.rpc("set_graduation", { j })); };
export const myCalendarToken = async () => check(await supabase.rpc("my_calendar_token")) as string;

// ---------- free right now ----------
export type FreeNow = { kind: "pin" | "event" | "deal"; id: string; what: string; where: string | null; until: string | null; link: string };
/** Free stuff you can still get: food pins that haven't run out, events with free food, drinks or swag that are on now or
 *  start within two hours, and deals with "free" in them that end today. Soonest to go first. */
export async function freeNow(): Promise<FreeNow[]> {
  const now = new Date(), soon = new Date(now.getTime() + 2 * 3600e3), dayEnd = new Date(now); dayEnd.setHours(23, 59, 59, 999);
  const [p, e, d] = await Promise.all([
    supabase.from("pins").select("id, body, location_name, expires_at").eq("kind", "food").gt("expires_at", now.toISOString()).order("expires_at").limit(10),
    supabase.from("events").select("id, title, starts_at, ends_at, location_name, free_note, status").not("free_note", "is", null).lte("starts_at", soon.toISOString()).gte("starts_at", new Date(now.getTime() - 6 * 3600e3).toISOString()).neq("status", "cancelled").order("starts_at").limit(20),
    supabase.from("deals").select("id, business, title, location_name, ends_at").ilike("title", "%free%").gt("ends_at", now.toISOString()).lte("ends_at", dayEnd.toISOString()).limit(10),
  ]);
  const out: FreeNow[] = [];
  for (const x of (p.data ?? []) as any[]) out.push({ kind: "pin", id: x.id, what: x.body, where: x.location_name, until: x.expires_at, link: `/map?pin=${x.id}` });
  for (const x of (e.data ?? []) as any[]) {
    // on now, or not started yet; an event with no end counts as two hours long
    const end = x.ends_at ? new Date(x.ends_at) : new Date(new Date(x.starts_at).getTime() + 2 * 3600e3);
    if (end <= now) continue;
    out.push({ kind: "event", id: x.id, what: `${x.free_note} · ${x.title}`, where: x.location_name, until: end.toISOString(), link: `/event/${x.id}` });
  }
  for (const x of (d.data ?? []) as any[]) out.push({ kind: "deal", id: x.id, what: `${x.title} · ${x.business}`, where: x.location_name, until: x.ends_at, link: "/deals" });
  return out.sort((a, b) => (a.until ?? "9").localeCompare(b.until ?? "9"));
}

// ---------- an org's event starting soon or happening now ----------
export type OrgLive = { org_id: string; now: boolean; event: { id: string; title: string; starts_at: string; ends_at: string | null; location_name: string | null }; going: number; update: { body: string; created_at: string } | null };
/** For each of these orgs: its event starting within the hour or on right now (the soonest one), with its newest update. */
export async function orgLive(orgIds: string[]): Promise<Record<string, OrgLive>> {
  if (!orgIds.length) return {};
  const now = Date.now();
  const rows = ((await supabase.from("events").select("id, title, starts_at, ends_at, location_name, org_id, status").in("org_id", orgIds.slice(0, 100)).in("status", ["scheduled", "live"])
    .lte("starts_at", new Date(now + 60 * 6e4).toISOString()).gte("starts_at", new Date(now - 12 * 36e5).toISOString()).order("starts_at")).data ?? []) as any[];
  const on = rows.filter((e) => new Date(e.ends_at ?? new Date(e.starts_at).getTime() + 3 * 36e5).getTime() > now);
  if (!on.length) return {};
  const ids = on.map((e) => e.id);
  const [ups, rs] = await Promise.all([
    supabase.from("event_updates").select("event_id, body, created_at").in("event_id", ids).order("created_at", { ascending: false }),
    supabase.from("event_rsvps").select("event_id").in("event_id", ids).eq("status", "going"),
  ]);
  const out: Record<string, OrgLive> = {};
  for (const e of on) {
    if (out[e.org_id]) continue;
    const u = ((ups.data ?? []) as any[]).find((x) => x.event_id === e.id);
    out[e.org_id] = { org_id: e.org_id, now: new Date(e.starts_at).getTime() <= now, event: e, going: ((rs.data ?? []) as any[]).filter((x) => x.event_id === e.id).length, update: u ? { body: u.body, created_at: u.created_at } : null };
  }
  return out;
}
export type OrgBusy = { officers: number; officers_busy: number; members: number; members_busy: number };
export const orgBusyAt = async (orgId: string, s: Date, e?: Date | null) => ((await supabase.rpc("org_busy_at", { o: orgId, s: s.toISOString(), e: e ? e.toISOString() : null })).data ?? null) as OrgBusy | null;
/** The org's most recent event that has started: for "same time as last time". */
export async function orgLastEvent(orgId: string) {
  return ((await supabase.from("events").select("starts_at, ends_at").eq("org_id", orgId).lte("starts_at", new Date().toISOString()).order("starts_at", { ascending: false }).limit(1)).data ?? [])[0] as { starts_at: string; ends_at: string | null } | undefined;
}
/** The same check the database runs on titles and text, asked before posting (so nothing is half-made or held on a card). */
export async function textProblem(title?: string | null, body?: string | null): Promise<string | null> {
  const r = await supabase.rpc("check_text", { title: title ?? null, body: body ?? null });
  const why = (r.data ?? null) as string | null;
  return why === "swearing" ? "keep the title clean · people browse these" : why === "slur" ? "that word isn't allowed on rally" : why ? "that reads as aimed at someone · rally doesn't allow that" : null;
}

// ---------- launch features ----------
export type PostTag = "ask" | "looking" | "headsup" | "opportunity";
export const POST_TAGS: { key: PostTag; label: string; hint: string }[] = [
  { key: "ask", label: "ask", hint: "a question for campus" },
  { key: "looking", label: "looking for", hint: "a teammate, a ride, a sublet, a fourth for trivia" },
  { key: "headsup", label: "PSA", hint: "something people should know · leaves the feed after two days" },
  { key: "opportunity", label: "opportunity", hint: "a job, research spot or something to apply to · also shows on opportunities" },
];
export const postTagLabel = (t?: string | null) => POST_TAGS.find((x) => x.key === t)?.label ?? null;
export async function postToCampus(tag: PostTag, title: string, body: string, image?: string | null, interest?: string | null) {
  const me_ = await uid();
  const p = check(await supabase.from("profiles").select("school_id").eq("id", me_).single()) as { school_id: string };
  track("post_created", { tag, photo: !!image });
  return check(await supabase.from("posts").insert({ school_id: p.school_id, author_id: me_, kind: "text", tag, interest: interest ?? null, title: title.trim() || null, body: body.trim() || null, image_paths: image ? [image] : [] }).select("id").single()) as { id: string };
}
export const taggedPosts = async (tag: PostTag) => (check(await supabase.from("posts").select(`*, author:profiles!posts_author_id_fkey(${card})`).eq("tag", tag).is("deleted_at", null).order("created_at", { ascending: false }).limit(40)) ?? []) as any[];
export type PageCounts = { study: number; opportunities: number; services: number; sublets: number; items: number; deals: number; greek: number; alumni: number };
export const pageCounts = async () => ((await supabase.rpc("page_counts")).data ?? null) as PageCounts | null;
export type NewPlace = { id: string; name: string; category: string; area: string | null; blurb: string | null; likes: number; liked: boolean; by: string | null };
export const newPlaceForMe = async () => check(await supabase.rpc("new_place_for_me")) as NewPlace | null;
export const placeCardSeen = async (id: string) => check(await supabase.rpc("place_card_seen", { p: id }));
export const suggestCampus = async (kind: "place" | "deal" | "deal_ended" | "idea" | "app" | "bug" | "other", body: string, ref?: string | null, photo?: string | null, context?: BugContext | null) => check(await supabase.rpc("suggest_campus", { kind_: kind, body_: body, ref_: ref ?? null, photo_: photo ?? null, ctx: context ?? null }));
export type BugContext = ReturnType<typeof bugContext>;
export type CampusSuggestion = { id: string; kind: string; body: string; ref: string | null; by: string | null; created_at: string; photo_path: string | null; context: BugContext | null };
export const campusSuggestions = async () => (check(await supabase.rpc("campus_suggestions_list")) ?? []) as CampusSuggestion[];
export const closeCampusSuggestion = async (s: string, done: boolean) => check(await supabase.rpc("campus_suggestion_close", { s, done }));
export const dealTap = async (d: string) => { await supabase.rpc("deal_tap", { d }); };
export const dealToCheck = async () => ((await supabase.rpc("deal_to_check")).data ?? null) as { id: string; business: string; title: string } | null;
export const dealAnswer = async (d: string, worked: boolean | null) => check(await supabase.rpc("deal_answer", { d, worked_: worked }));
export const adminAlert = async () => ((await supabase.rpc("admin_alert")).data ?? null) as { id: string; title: string; body: string | null; created_at: string } | null;
export const clearAdminAlert = async (a: string) => check(await supabase.rpc("admin_alert_clear", { a }));
export const orgInviteEmails = async (o: string, emails: string[]) => check(await supabase.rpc("org_invite_emails", { o, emails })) as { invited: number; waiting: number; already: number; skipped: number };
export const orgEmailInvites = async (o: string) => (check(await supabase.rpc("org_email_invites_list", { o })) ?? []) as { email: string; joined: boolean; created_at: string }[];
export type ClassChat = { title: string; key: string; classmates: number; thread_id: string | null; joined: boolean; members: number };
export const classChats = async () => ((await supabase.rpc("class_chats")).data ?? []) as ClassChat[];
export const classChatJoin = async (title: string) => check(await supabase.rpc("class_chat_join", { title_: title })) as string;
export const gooseQuotes = async () => (((await supabase.rpc("goose_quotes")).data ?? []) as string[]);
export const setGooseQuotes = async (lines: string[]) => check(await supabase.rpc("set_goose_quotes", { lines })) as number;

// ---------- teams and titles ----------
export type OrgTeam = { id: string; name: string; thread_id: string | null; lead: { id: string; full_name: string; avatar_path: string | null } | null; members: { id: string; full_name: string; avatar_path: string | null }[] };
export const orgTeams = async (o: string) => (((await supabase.rpc("org_teams", { o })).data ?? []) as OrgTeam[]);
export const orgTeamSave = async (o: string, t: string | null, name: string, lead: string | null, ids: string[], chat = true) => check(await supabase.rpc("org_team_save", { o, t, nm: name, lead, ids, chat })) as string;
export const orgTeamDelete = async (t: string) => check(await supabase.rpc("org_team_delete", { t }));
export const setMemberTitle = async (o: string, uid: string, title: string | null) => check(await supabase.rpc("set_member_title", { o, uid, title_: title ?? "" }));

// ---------- milestones, the Rally account, programs ----------
export type Milestone = { key: string; label: string; kind: "members" | "active"; goal: number; unlocks: string | null; note: string | null; position: number };
export type MilestoneBoard = { can_edit: boolean; milestones: Milestone[]; schools: { id: string; name: string; members: number; active: number; state: Record<string, { near_at: string | null; reached_at: string | null }> }[] };
export const adminMilestones = async () => check(await supabase.rpc("admin_milestones")) as MilestoneBoard;
export const adminMilestoneSet = async (k: string, goal: number, label?: string | null, note?: string | null) => check(await supabase.rpc("admin_milestone_set", { k, goal_: goal, label_: label ?? null, note_: note ?? null }));
export const adminMilestoneForce = async (s: string, k: string, on: boolean) => check(await supabase.rpc("admin_milestone_force", { s, k, on_: on }));
/** The Rally account at this school (team only). Asking for it also makes you one of the people who can post as it. */
export const rallyOrg = async () => check(await supabase.rpc("rally_org")) as string;

export const LEVELS = [["bachelors", "bachelor's"], ["masters", "master's"], ["phd", "phd"], ["other", "other"]] as const;
export type Program = { id?: string; school_id?: string | null; school_name: string; level: (typeof LEVELS)[number][0]; majors: string[]; grad_year: number | null; grad_month: 5 | 12; current: boolean };
export async function programs(userId?: string): Promise<Program[]> {
  const r = await supabase.from("profile_programs").select("id, school_id, school_name, level, majors, grad_year, grad_month, current").eq("user_id", userId ?? (await uid())).order("position");
  return (r.data ?? []) as Program[];   // an older server has no such table: no programs, the profile shows the single major
}
export const setPrograms = async (rows: Program[]) => check(await supabase.rpc("set_programs", { rows_: rows.map((r) => ({ school_name: r.school_name, level: r.level, majors: r.majors, grad_year: r.grad_year, grad_month: r.grad_month, current: r.current })) }));
/** "bs business analytics + finance · '26" for one program. */
export function programLine(p: Program, withSchool: boolean): string {
  const lvl = p.level === "bachelors" ? "bachelor's" : p.level === "masters" ? "master's" : p.level === "phd" ? "phd" : "";
  const what = p.majors.length ? p.majors.join(" + ") : lvl || "program";
  return [p.majors.length && lvl ? `${lvl} · ${what}` : what, withSchool ? p.school_name : null, p.grad_year ? `'${String(p.grad_year).slice(2)}` : null].filter(Boolean).join(" · ");
}

// ---------- "heard about something?" ----------
export type Tip = { id: string; body: string; image_path: string | null; link: string | null; created_at: string; user_id: string | null; by: string | null; avatar_path: string | null };
export type FlyerRead = { ok: boolean; title?: string | null; date?: string | null; time?: string | null; place?: string | null; host?: string | null; details?: string | null };
/** Reads a flyer photo already uploaded to media. { ok: false } when it couldn't (or it isn't a flyer). */
export type AlbumHit = { title: string; artist: string; art: string | null; url: string; year: string | null };
/** Albums by name, for the album on a profile: Spotify's catalog when the app has keys, otherwise Apple's. */
export const musicSearch = async (q: string) => { const { data } = await supabase.functions.invoke("music-search", { body: { q } }); return ((data as { albums?: AlbumHit[] } | null)?.albums ?? []) as AlbumHit[]; };
export const readFlyer = async (path: string): Promise<FlyerRead> => { try { const { data } = await supabase.functions.invoke("read-flyer", { body: { path, today: new Date().toISOString() } }); return (data as FlyerRead) ?? { ok: false }; } catch { return { ok: false }; } };
export const eventsLikeFlyer = async (title: string, day: string | null) => (check(await supabase.rpc("events_like_flyer", { title_: title, day_: day })) ?? []) as { id: string; title: string; starts_at: string; location_name: string | null; cover_path: string | null }[];
export const tipSend = async (body: string, image?: string | null, link?: string | null) => check(await supabase.rpc("tip_send", { body_: body, image_: image ?? null, link_: link ?? null })) as string;
export const tipsList = async () => (check(await supabase.rpc("tips_list")) ?? []) as Tip[];
export const tipClose = async (t: string, ev?: string | null) => check(await supabase.rpc("tip_close", { t, ev: ev ?? null }));
export const spottedCount = async (u: string) => (((await supabase.rpc("spotted_count", { u })).data ?? 0) as number);

// ---------- a school's map, look-alike org names, owner changes, officers removing messages ----------
export const adminSchoolMap = async (s: string, span: number, areas: { name: string; lat: number; lng: number; span?: number }[], at?: { lat: number; lng: number } | null) =>
  check(await supabase.rpc("admin_school_map", { s, span_: span, areas_: areas, lat_: at?.lat ?? null, lng_: at?.lng ?? null }));
export const existingMatches = async (q: string) => (((await supabase.rpc("existing_matches", { q })).data ?? []) as { id: string; name: string; tagline: string | null; score: number }[]);
export const orgOwnerRequest = async (o: string, why?: string | null) => check(await supabase.rpc("org_owner_request", { o, why_: why ?? null })) as { asked: number; need: number; officers: number };
export const orgReassignOwner = async (o: string, to: string) => check(await supabase.rpc("org_reassign_owner", { o, to_user: to }));
export const removeMessage = async (m: string) => check(await supabase.rpc("remove_message", { m }));

// ---------- student moderators for a space's chat ----------
export type SpaceModRow = { user_id: string; full_name: string; avatar_path: string | null; messages?: number };
export const spaceMods = async (t: string) => (((await supabase.rpc("space_mods_list", { t })).data ?? { mods: [], candidates: [] }) as { mods: SpaceModRow[]; candidates: SpaceModRow[] });
export const spaceModSet = async (t: string, u: string, on: boolean) => check(await supabase.rpc("space_mod_set", { t, u, on_: on }));

/** Which of my friends are in which orgs: org id → those friends, closest first. */
export async function friendsInOrgs(): Promise<Record<string, { id: string; full_name: string; avatar_path: string | null }[]>> {
  const [fr, score] = await Promise.all([friends(), closeness()]);
  if (!fr.length) return {};
  const by = new Map(fr.map((f) => [f.id, f]));
  const r = await supabase.from("org_members").select("org_id, user_id").in("user_id", fr.slice(0, 200).map((f) => f.id)).eq("status", "active");
  const out: Record<string, { id: string; full_name: string; avatar_path: string | null }[]> = {};
  for (const m of (r.data ?? []) as { org_id: string; user_id: string }[]) { const f = by.get(m.user_id); if (f) (out[m.org_id] ??= []).push({ id: f.id, full_name: f.full_name, avatar_path: (f as any).avatar_path ?? null }); }
  for (const k of Object.keys(out)) out[k] = byCloseness(out[k], (x) => x.id, score);
  return out;
}

export const adminSchoolFocus = async (s: string, focus: "clubs" | "events" | null) => check(await supabase.rpc("admin_school_focus", { s, focus_: focus ?? "" }));

// ---------- founding badges, given by the team ----------
export const foundingLeft = async () => (((await supabase.rpc("founding_left")).data ?? null) as { used: number; cap: number } | null);
export const foundingSet = async (u: string, on: boolean) => check(await supabase.rpc("founding_set", { u, on_: on })) as { used: number; cap: number };

// ---------- most active orgs this month ----------
export type BoardRow = { id: string; name: string; logo_path: string | null; color: string | null; category: string | null; greek: boolean; events: number; checkins: number; joined: number; members: number; score: number };
export const orgBoard = async (greek: boolean | null) => (((await supabase.rpc("org_board", { greek_: greek })).data ?? []) as BoardRow[]);
export const featureOn = async (k: string) => { try { return (await supabase.rpc("feature_on", { k })).data !== false; } catch { return true; } };

// ---------- the top of home: school photos, the riding goose, replaceable graphics ----------
export type Stroke = { c: string; w: number; p: number[] };   // colour, width, points (x, y, x, y… on a 0–1000 square)
export type Mark = { id: string; kind: "draw" | "sticker"; strokes: Stroke[] | null; sticker: string | null; color: string | null; status: "pending" | "approved" | "removed"; user_id: string; name: string; avatar_path: string | null; founding: boolean; votes: number; voted: boolean; friend: boolean; mine: boolean };
export type DrawWeek = { id: string; prompt: string; blurb: string | null; scene: string; opens_at: string; closes_at: string; banner_from: string; banner_until: string; open: boolean; showing: boolean; n: number; mine: Mark["status"] | null };
export type HomeLook = { banners: { id: string; path: string; credit: string | null }[]; ride: string | null; art: Record<string, string>; week: DrawWeek | null; wall: Mark["status"] | null; wall_n: number; party: { key: string; goal: number; reached_at: string } | null };
export const homeLook = async () => (((await supabase.rpc("home_look")).data ?? null) as HomeLook | null);
export const drawField = async (week: string | null) => ((check(await supabase.rpc("draw_field", { week_: week })) ?? []) as Mark[]);
export const drawingSubmit = async (week: string | null, d: { kind: "draw"; strokes: Stroke[] } | { kind: "sticker"; sticker: string; color: string | null }) =>
  check(await supabase.rpc("drawing_submit", { week_: week, kind_: d.kind, strokes_: d.kind === "draw" ? d.strokes : null, sticker_: d.kind === "sticker" ? d.sticker : null, color_: d.kind === "sticker" ? d.color : null })) as Mark["status"];
export const drawingMineRemove = async (week: string | null) => check(await supabase.rpc("drawing_mine_remove", { week_: week }));
export const drawingVote = async (id: string) => check(await supabase.rpc("drawing_vote", { d: id })) as boolean;
export type PendingDrawing = { id: string; kind: "draw" | "sticker"; strokes: Stroke[] | null; sticker: string | null; color: string | null; name: string; user_id: string; created_at: string; where: string };
export const drawingsPending = async () => ((check(await supabase.rpc("drawings_pending")) ?? []) as PendingDrawing[]);
export const drawingReview = async (id: string, ok: boolean) => check(await supabase.rpc("drawing_review", { d: id, ok }));
export type DrawWeekRow = { id: string; school_id: string | null; prompt: string; blurb: string | null; scene: string; opens_at: string; closes_at: string; banner_from: string; banner_until: string; live: boolean; n: number };
export const drawWeeksList = async () => ((check(await supabase.rpc("draw_weeks_list")) ?? []) as DrawWeekRow[]);
export const drawWeekSave = async (w: { id?: string; prompt: string; blurb?: string | null; scene: string; opens_at: string; closes_at: string; banner_from: string; banner_until: string; live?: boolean; every?: boolean }) => check(await supabase.rpc("draw_week_save", { w })) as string;
export const drawWeekDelete = async (id: string) => check(await supabase.rpc("draw_week_delete", { id_: id }));
export type BannerRow = { id: string; path: string; credit: string | null; active: boolean; position: number };
export const bannersList = async () => ((check(await supabase.rpc("banners_list")) ?? []) as BannerRow[]);
export const bannerAdd = async (path: string, credit?: string | null) => check(await supabase.rpc("banner_add", { path_: path, credit_: credit ?? null })) as string;
export const bannerSet = async (id: string, v: { active?: boolean; position?: number; credit?: string }) => check(await supabase.rpc("banner_set", { id_: id, active_: v.active ?? null, position_: v.position ?? null, credit_: v.credit ?? null }));
export const bannerDelete = async (id: string) => check(await supabase.rpc("banner_delete", { id_: id }));
export const schoolGoose = async (ride: string | null) => check(await supabase.rpc("school_goose", { ride_: ride ?? "" }));
export const artSet = async (key: string, path: string | null) => check(await supabase.rpc("art_set", { key_: key, path_: path ?? "" }));

// ---------- going together: event groups' meetup, and plans with friends ----------
export const podMeetSet = async (eventId: string, spot: string, at?: string | null) => check(await supabase.rpc("pod_meet_set", { e: eventId, spot_: spot, at_: at ?? null }));
export const podCounts = async (ids: string[]) => (ids.length ? (((await supabase.rpc("pod_counts", { ids })).data ?? {}) as Record<string, { groups: number; people: number }>) : {});
export type PlanPerson = { id: string; full_name: string; avatar_path: string | null; status: "asked" | "in" | "out" };
export type Plan = { /** stops after the first */ stops?: { what: string; place: string | null; at: string | null }[]; id: string; what: string; place: string | null; /** null: no set time */ at: string | null; timeless?: boolean; seats: number | null; everyone: boolean; thread_id: string | null; cancelled: boolean; mine: boolean; host: { id: string; full_name: string; avatar_path: string | null }; me: PlanPerson["status"] | null; people: PlanPerson[] };
export const plansMine = async () => (((await supabase.rpc("plans_mine")).data ?? []) as Plan[]).filter(Boolean);
export const planSetStops = async (id: string, stops: { what: string; place: string | null; at: string | null }[]) => check(await supabase.rpc("plan_set_stops", { p: id, stops_: stops }));
export const planGet = async (id: string) => (check(await supabase.rpc("plan_get", { p: id })) as Plan | null);
export const planMake = async (v: { what: string; place?: string | null; at: string | null; seats: number | null; ask: string[]; everyone: boolean; fromChat?: string | null }) =>
  check(await supabase.rpc("plan_make", { what_: v.what, place_: v.place ?? null, at_: v.at, seats_: v.seats, ask: v.ask, everyone_: v.everyone, from_chat: v.fromChat ?? null })) as string;
export const planAnswer = async (id: string, yes: boolean) => check(await supabase.rpc("plan_answer", { p: id, in_: yes })) as "in" | "out";
export const planCancel = async (id: string) => check(await supabase.rpc("plan_cancel", { p: id }));

// ---------- campus life: regular spots, moments, goals, shoutouts, traditions, borrowing, the first-week quest ----------
const rj = async <T,>(fn: string, args?: Record<string, unknown>) => (check(await supabase.rpc(fn, args as never)) as T);
export type SpotPerson = { id: string; full_name: string; avatar_path: string | null; friend: boolean };
export const spotsMine = () => rj<{ place: string; key: string; people: SpotPerson[] }[]>("spots_mine").then((x) => x ?? []);
export const spotsPopular = () => rj<{ place: string; n: number }[]>("spots_popular").then((x) => x ?? []);
export const spotSet = (place: string, on: boolean) => rj<void>("spot_set", { place_: place, on_: on });
export type Moment = { id: string; title: string; blurb: string | null; closes_at: string | null; live: boolean; created_at: string; open: boolean; n: number; covers: string[]; /** how many more i can add (30 each) */ left?: number };
export type MomentPhoto = { id: string; image_path: string; caption: string | null; created_at: string; user_id: string; name: string; mine: boolean };
export const momentsList = () => rj<Moment[]>("moments_list").then((x) => x ?? []);
export const momentPhotos = (id: string) => rj<MomentPhoto[]>("moment_photos_list", { m: id }).then((x) => x ?? []);
export const momentAdd = (id: string, path: string, caption?: string | null) => rj<string>("moment_add", { m: id, path_: path, caption_: caption ?? null });
export const momentPhotoRemove = (id: string) => rj<void>("moment_photo_remove", { ph: id });
export const momentSave = (w: { id?: string; title: string; blurb?: string | null; closes_at?: string | null; live?: boolean }) => rj<string>("moment_save", { w });
export const momentDelete = (id: string) => rj<void>("moment_delete", { m: id });
export type Goal = { org_id?: string | null; org_name?: string | null; mine?: boolean; id: string; title: string; blurb: string | null; kind: "visits" | "checkins" | "manual"; place: string | null; target: number; count: number; manual_count: number; starts_at: string; ends_at: string | null; live: boolean };
export const goalsList = () => rj<Goal[]>("goals_list").then((x) => x ?? []);
export const goalSave = (w: Partial<Goal> & { title: string; target: number }) => rj<string>("goal_save", { w });
export const goalDelete = (id: string) => rj<void>("goal_delete", { g: id });
export type Shoutout = { id: string; to_name: string; to_where: string | null; body: string; created_at: string; from_id: string; from_name: string; from_path: string | null; mine: boolean; hearts: number; hearted: boolean };
export const shoutoutsList = () => rj<Shoutout[]>("shoutouts_list").then((x) => x ?? []);
export const shoutoutPost = (to: string, where: string | null, body: string) => rj<string>("shoutout_post", { to_name_: to, to_where_: where, body_: body });
export const shoutoutHeart = (id: string) => rj<boolean>("shoutout_heart", { s: id });
export const shoutoutRemove = (id: string) => rj<void>("shoutout_remove", { s: id });
export type Tradition = { id: string; title: string; body: string | null; when_text: string | null; position: number; done: boolean; people: number };
export const traditionsList = () => rj<Tradition[]>("traditions_list").then((x) => x ?? []);
export const traditionMark = (id: string, on: boolean) => rj<void>("tradition_mark", { t: id, on_: on });
export const traditionSave = (w: { id?: string; title: string; body?: string | null; when_text?: string | null }) => rj<string>("tradition_save", { w });
export const traditionDelete = (id: string) => rj<void>("tradition_delete", { t: id });
export type Borrow = { id: string; kind: "need" | "have"; what: string; note: string | null; created_at: string; user_id: string; full_name: string; avatar_path: string | null; mine: boolean; friend: boolean };
export const borrowsList = () => rj<Borrow[]>("borrows_list").then((x) => x ?? []);
export const borrowPost = (kind: "need" | "have", what: string, note?: string | null) => rj<string>("borrow_post", { kind_: kind, what_: what, note_: note ?? null });
export const borrowClose = (id: string) => rj<void>("borrow_close", { b: id });
export const questFirstWeek = (id: string, on: boolean) => rj<void>("quest_first_week", { q: id, on_: on });
export const firstWeekQuest = async () => (((await supabase.rpc("first_week_quest")).data ?? null) as { id: string; title: string; blurb: string | null; stops: number; mine: number } | null);

export const eggFound = (egg: string) => rj<{ first: boolean; rank: number; total: number }>("egg_found", { egg_: egg });
export const eggsMine = async () => (((await supabase.rpc("eggs_mine")).data ?? []) as string[]);

/** Covers of events you went to in the last few months, newest first, for the prints in your recap. */
export async function wrappedPhotos(): Promise<string[]> {
  const me_ = await uid();
  const since = new Date(Date.now() - 150 * 864e5).toISOString();
  const r = await supabase.from("event_rsvps").select("status, event:events(cover_path, starts_at)").eq("user_id", me_).neq("status", "not_going").limit(80);
  const rows = ((r.data ?? []) as any[]).map((x) => x.event).filter((e) => e?.cover_path && e.starts_at >= since && e.starts_at <= new Date().toISOString());
  rows.sort((a, b) => String(b.starts_at).localeCompare(String(a.starts_at)));
  return [...new Set(rows.map((e) => e.cover_path as string))].slice(0, 6);
}

export const taskSpot = async (id: string) => (((await supabase.rpc("task_spot", { t: id })).data ?? null) as string | null);
export const orgGoalSave = (orgId: string, v: { title: string; target: number; count: number; blurb?: string | null; done?: boolean }) => rj<string>("org_goal_save", { o: orgId, title_: v.title, target_: v.target, count_: v.count, blurb_: v.blurb ?? null, done_: v.done ?? false });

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

// ---------- quests on a schedule (rally's team) ----------
export type QueuedQuest = { id: string; title: string; cover_path: string | null; stops: number };
export type QuestSchedule = { every_days: number; min_active: number; paused: boolean; next_at: string | null; active: number; holding: "paused" | "empty" | "few" | null; school: string;
  queue: QueuedQuest[]; drafts: QueuedQuest[]; released: { id: string; title: string; released_at: string; by_hand: boolean }[] };
export const questSchedule = () => rj<QuestSchedule | null>("quest_schedule_get");
export const questQueueAdd = (q: string) => rj<void>("quest_queue_add", { q });
export const questQueueRemove = (q: string) => rj<void>("quest_queue_remove", { q });
export const questQueueMove = (q: string, by: -1 | 1) => rj<void>("quest_queue_move", { q, by_: by });
export const questQueueSkip = () => rj<void>("quest_queue_skip");
export const questReleaseNow = (q?: string | null) => rj<string>("quest_release_now", { q: q ?? null });
export const questScheduleSet = (v: { every?: number | null; min?: number | null; next?: string | null; paused?: boolean | null }) => rj<void>("quest_schedule_set", { every_: v.every ?? null, min_: v.min ?? null, next_: v.next ?? null, paused_: v.paused ?? null });

// ---------- the golden goose egg hunt ----------
export type Hunt = { id: string; title: string; prize: string; blurb: string | null; ends_at: string | null; total: number; found: number[]; hunters: number; done: boolean; place: number | null; won: boolean; i_won: boolean; winner_name: string | null; team: boolean };
export type HuntScan = { ok: boolean; why?: "none" | "over" | "slow"; first?: boolean; piece?: number; mine?: number; total?: number; found?: number[]; title?: string; prize?: string; done?: boolean; place?: number | null; i_won?: boolean; winner_name?: string | null; team?: boolean };
export type HuntEgg = { id: string; code: string; label: string | null; position: number; finds: number };
export type HuntAdmin = { id: string; title: string; prize: string; blurb: string | null; starts_at: string; ends_at: string | null; live: boolean; won_at: string | null; winner_id: string | null; winner_name: string | null; hunters: number; eggs: HuntEgg[] };
export type HuntStanding = { user_id: string; full_name: string; avatar_path: string | null; n: number; last_at: string; done: boolean; place: number | null; winner: boolean };
export const huntNow = async () => (((await supabase.rpc("hunt_now")).data ?? null) as Hunt | null);
export const huntScan = (code: string) => rj<HuntScan>("hunt_scan", { code_: code });
export const huntAdminList = () => rj<HuntAdmin[]>("hunt_admin_list").then((x) => x ?? []);
export const huntSave = (w: { id?: string; title: string; prize: string; blurb?: string | null; starts_at?: string | null; ends_at?: string | null }) => rj<string>("hunt_save", { w });
export const huntEggAdd = (h: string, label?: string | null) => rj<HuntEgg>("hunt_egg_add", { h, label_: label ?? null });
export const huntEggLabel = (e: string, label: string) => rj<void>("hunt_egg_label", { e, label_: label });
export const huntEggRemove = (e: string) => rj<void>("hunt_egg_remove", { e });
export const huntSetLive = (h: string, on: boolean) => rj<void>("hunt_set_live", { h, on_: on });
export const huntStandings = (h: string) => rj<HuntStanding[]>("hunt_standings", { h }).then((x) => x ?? []);
export const huntDelete = (h: string) => rj<void>("hunt_delete", { h });
export const eggLink = (code: string) => `https://${process.env.EXPO_PUBLIC_DOMAIN ?? "rallyu.app"}/egg/${code}`;

// ---------- founding members, and the welcome when someone joins an org ----------
export type FoundingPerson = { id: string; full_name: string; avatar_path: string | null; n: number; me: boolean };
export const foundingMembers = async () => (((await supabase.rpc("founding_members")).data ?? null) as { school: string; cap: number; people: FoundingPerson[] } | null);
export type FoundingAdminRow = { id: string; full_name: string; avatar_path: string | null; at: string; how: "auto" | "hand"; by: string | null; gone: boolean };
export const foundingAdminList = (s?: string | null) => rj<{ school: string; cap: number; auto: number; people: FoundingAdminRow[] }>("founding_admin_list", { s: s ?? null });
export const orgWelcomeGet = async (o: string) => (((await supabase.rpc("org_welcome_get", { o })).data ?? null) as { note: string; org: string; by: string | null; by_id: string | null } | null);
export const orgWelcomeNote = async (o: string) => (((await supabase.rpc("org_welcome_note", { o })).data ?? null) as string | null);
export const orgWelcomeSet = (o: string, note: string) => rj<void>("org_welcome_set", { o, note });
export const orgWelcomeSeen = (o: string) => rj<void>("org_welcome_seen", { o });

// ---------- games in chats ----------
export type GamePlayer = { id: string; full_name: string; avatar_path: string | null; run: number | null };
export type Game = { id: string; kind: "connect4" | "tictactoe" | "goose"; board: string; turn: string | null; winner: string | null; loser: string | null; draw: boolean; stake: string | null; finished: boolean; started_by: string; moves: number; players: GamePlayer[]; going: number };
export const gameGet = async (g: string) => (((await supabase.rpc("game_get", { g })).data ?? null) as Game | null);
export const gameStart = (t: string, kind: Game["kind"], opponent?: string | null, stake?: string | null) => rj<string>("game_start", { t, kind_: kind, opponent: opponent ?? null, stake_: stake ?? null });
export const gameMove = (g: string, cell: number) => rj<{ board: string; result: string | null }>("game_move", { g, cell });
export const gooseRun = (g: string) => rj<number>("goose_run", { g });
export const gooseFinish = (g: string) => rj<void>("goose_finish", { g });
export const gamesMyTurn = async () => (((await supabase.rpc("games_my_turn")).data ?? []) as string[]);

// ---------- moderators: find a person ----------
export type FoundPerson = { id: string; full_name: string; avatar_path: string | null; class_year: number | null; joined: string; suspended: boolean; suspended_reason: string | null; email: string | null; reports: number; orgs: number };
export const modFindPeople = async (q: string) => ((check(await supabase.rpc("mod_find_people", { q })) ?? []) as FoundPerson[]);
export const modSuspend = (uid: string, why: string) => rj<void>("mod_suspend", { uid, why });
export const modUnsuspend = (uid: string) => rj<void>("mod_unsuspend", { uid });
/** Friends who are in a community other than the one on screen (only rally's team can be looking at another). */
export const friendsElsewhere = async () => (Number((await supabase.rpc("friends_elsewhere")).data) || 0);
/** Link (or with null, unlink) a Google Photos album on an event's album page. */
export const eventAlbumLink = (e: string, link: string | null) => rj<void>("event_album_link", { e, link });
/** Who sees an event's photos: everyone who can see the event, or only people who went. */
export const eventAlbumWho = (e: string, who: "everyone" | "went") => rj<void>("event_album_who", { e, who });
export type EventsBoard = { month: string; people: { id: string; full_name: string; avatar_path: string | null; ride: string | null; n: number; rank: number; me: boolean }[] };
/** You and your friends, by how many events each went to this month. */
export const eventsBoard = async () => (((await supabase.rpc("events_board")).data ?? null) as EventsBoard | null);
/** How many events I've saved or said I'm going to (for the first-week checklist). */
export const savedCount = async () => (((await supabase.from("event_rsvps").select("event_id", { count: "exact", head: true }).eq("user_id", await uid()).in("status", ["saved", "going"])).count) ?? 0);
/** Anyone at the school on screen by name, for starting a chat: friends first, never anyone blocked either way. */
export const peopleFind = async (q: string) => (((await supabase.rpc("people_find", { q })).data ?? []) as { id: string; full_name: string; avatar_path: string | null; class_year: number | null; major: string | null; friend: boolean }[]);
/** A group chat with friends (the database keeps groups to friends). */
export const startGroupChat = async (title: string, ids: string[]) => check(await supabase.rpc("create_group", { title, member_ids: ids } as never)) as string;

/** Change one of your messages, for 15 minutes after sending (it then says "edited"). */
export const editMessage = (m: string, body: string) => rj<void>("edit_message", { m, body_: body });
/** What a message said before each edit, oldest first. */
export const messageEdits = async (m: string) => (check(await supabase.from("message_edits").select("body, edited_at").eq("message_id", m).order("edited_at")) ?? []) as { body: string | null; edited_at: string }[];

// ---------- an org's weekly hours ----------
export type HoursWeek = { week_of: string; none: boolean; times: { date: string; starts: string; ends: string }[] };
export type OrgHours = { id: string; org_id: string; title: string; kind: "weekly" | "varies"; place: string | null; days: number[] | null; starts: string | null; ends: string | null; note: string | null; until: string | null; updated_at: string;
  /** the weeks from this one that have been set (changes week to week) or taken off */ weeks: HoursWeek[];
  org?: { id: string; name: string; logo_path: string | null; color: string | null } };
export const orgHours = async (o: string) => (((await supabase.rpc("org_hours_list", { o })).data ?? []) as OrgHours[]);
export const myOrgHours = async () => (((await supabase.rpc("my_org_hours")).data ?? []) as OrgHours[]);
export const orgHoursSave = (o: string, h: { id?: string; title: string; kind: "weekly" | "varies"; days?: number[]; starts?: string; ends?: string; place: string | null; note: string | null }) => rj<string>("org_hours_save", { o, h });
/** One week: the times (changes week to week; none = an empty list), or for the same-every-week kind, whether that week is off. */
export const orgHoursWeek = (h: string, weekOf: string, times: { date: string; starts: string; ends: string }[], none = false) => rj<void>("org_hours_week", { h, week_of_: weekOf, times, none_: none });
export const orgHoursDelete = (id: string) => rj<void>("org_hours_delete", { id_: id });

/** The analytics view: taps and text-box uses on one screen (and one tab inside it), for admins. */
export type TapCounts = { visitors: number; items: { label: string; kind: "tap" | "field"; taps: number; people: number }[] };
export const analyticsTaps = async (days: number, school: string | null, page: string, section: string | null, device: string | null, who: string | null) =>
  check(await supabase.rpc("analytics_taps", { days, school, page, section, device, who })) as TapCounts;

/** What you have out right now, for the button beside the bell: tasks you posted that aren't finished, events you
 *  made that haven't ended, pins still up, and your posts from the last week. Saved things live on the calendar. */
export async function myOut() {
  const me_ = await uid();
  const now = new Date(), since = new Date(Date.now() - 7 * 864e5).toISOString(), fromEv = new Date(Date.now() - 6 * 3600e3).toISOString();
  const [t, e, p, q] = await Promise.all([
    supabase.from("tasks").select("id, title, status, pay_cents, reward, due_at, when_hint, expires_at, created_at").eq("poster_id", me_).in("status", ["open", "claimed", "proof", "review", "disputed"]).order("created_at", { ascending: false }).limit(20),
    supabase.from("events").select("id, title, starts_at, location_name, status").eq("created_by", me_).neq("status", "cancelled").gte("starts_at", fromEv).order("starts_at").limit(20),
    supabase.from("pins").select("id, kind, body, location_name, expires_at, created_at").eq("author_id", me_).order("created_at", { ascending: false }).limit(20),
    supabase.from("posts").select("id, title, body, tag, created_at").eq("author_id", me_).is("deleted_at", null).gte("created_at", since).order("created_at", { ascending: false }).limit(20),
  ]);
  return {
    tasks: (t.data ?? []) as { id: string; title: string; status: string; pay_cents: number | null; reward: string | null; when_hint: string | null; expires_at: string | null; created_at: string }[],
    events: (e.data ?? []) as { id: string; title: string; starts_at: string; location_name: string | null }[],
    pins: ((p.data ?? []) as { id: string; kind: string; body: string; location_name: string | null; expires_at: string | null; created_at: string }[]).filter((x) => !x.expires_at || new Date(x.expires_at) > now),
    posts: (q.data ?? []) as { id: string; title: string | null; body: string | null; tag: string | null; created_at: string }[],
  };
}
