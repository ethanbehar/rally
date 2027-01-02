// Part of the data layer (see ../api.ts, which re-exports everything here). Split out of one 2,600-line file on Dec 20.
import { patchCache } from "@/lib/queryClient";
import { supabase } from "../supabase";
import { keepTo, resetKeeping } from "./admin";
import { shareGroups } from "./campus";
import type { ShareGroup } from "./campus";
import { threads } from "./chat";
import type { ThreadRow } from "./chat";
import { card, check, orgCard, uid } from "./core";
import type { Profile } from "./core";
import { rj } from "./feed";
import type { OrgHours } from "./orgs";


// ---------- auth ----------
export async function sendCode(email: string, claim?: string | null) {
  // anyone can ask; the database only creates accounts for school emails and the review list,
  // and existing accounts (alumni on a personal email) just sign in
  // a claim code goes with the sign-up: while sign-ups are closed it's the pass that lets a club officer in
  check(await supabase.auth.signInWithOtp({ email: email.trim().toLowerCase(), options: { shouldCreateUser: true, ...(claim ? { data: { claim } } : null) } }));
}
export async function verifyCode(email: string, token: string) {
  return check(await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token, type: "email" }));
}
export async function signInPassword(email: string, password: string) {
  return check((await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password })) as any);
}
export async function signOut() {
  import("@/lib/friendPics").then((m) => m.clearFriendPics()).catch(() => {});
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
  import("@/lib/friendPics").then((m) => m.clearFriendPics()).catch(() => {});
  await supabase.auth.signOut();
}

// ---------- friends ----------
export async function friends(): Promise<Pick<Profile, "id" | "full_name" | "avatar_path">[]> {
  const me_ = await uid();
  const rows = check(await supabase.from("friendships").select("requester_id, addressee_id").eq("status", "accepted")) as { requester_id: string; addressee_id: string }[];
  const ids = rows.map((r) => (r.requester_id === me_ ? r.addressee_id : r.requester_id));
  if (!ids.length) return [];
  const sch = await keepTo();
  const q = supabase.from("profile_cards").select(card).in("id", ids);
  return (check(await (sch ? q.eq("school_id", sch) : q)) ?? []);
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
/** the 3D campus for your school: null until it's on (the rally team sees it before) */
export const campusSim = async () => ((await supabase.rpc("campus_sim")).data ?? null) as { url: string; on: boolean } | null;
export const setCampusSim = async (s: string, yes: boolean) => { check(await supabase.rpc("set_campus_sim", { s, yes })); };
export async function mySchool() {
  return check(await supabase.rpc("current_school")) as { id: string; name: string; short_name: string; city: string | null; banner_path?: string | null; home: boolean; color?: string | null; focus?: string | null; map_span?: number | null; lat?: number | null; lng?: number | null; potw_theme?: string | null };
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
export const adminViewSchool = async (id: string | null) => { const r = check(await supabase.rpc("admin_view_school", { s: id })); resetKeeping(); return r; };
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

// ---------- upvotes, follows, reviews, nicknames ----------
export async function tally(table: string, col: string, id: string) {
  const me_ = await uid();
  const rows = check(await supabase.from(table).select("user_id").eq(col, id)) as { user_id: string }[];
  return { count: rows.length, mine: rows.some((r) => r.user_id === me_) };
}
export async function flip(table: string, col: string, id: string, on: boolean) {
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
/** Every nickname you have given someone, by their id. Only you ever see these. */
export async function myNicknames() {
  const r = await supabase.from("person_notes").select("about_id, nickname").eq("owner_id", await uid()).not("nickname", "is", null);
  return Object.fromEntries(((r.data ?? []) as { about_id: string; nickname: string }[]).map((x) => [x.about_id, x.nickname])) as Record<string, string>;
}
/** Your own picture for each friend, by their id. Only you ever see these. */
export async function myFriendPics() {
  const r = await supabase.from("person_notes").select("about_id, pic_path").eq("owner_id", await uid()).not("pic_path", "is", null);
  return Object.fromEntries(((r.data ?? []) as { about_id: string; pic_path: string }[]).map((x) => [x.about_id, x.pic_path])) as Record<string, string>;
}
/** Set (or with null, remove) your own picture for someone. The nickname and note on the same row are left alone. */
export async function saveFriendPic(about: string, path: string | null) {
  const me = await uid();
  const has = await supabase.from("person_notes").select("about_id").eq("owner_id", me).eq("about_id", about).maybeSingle();
  if (has.data) check(await supabase.from("person_notes").update({ pic_path: path, updated_at: new Date().toISOString() }).eq("owner_id", me).eq("about_id", about));
  else if (path) check(await supabase.from("person_notes").insert({ owner_id: me, about_id: about, pic_path: path }));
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
export type BoardPost = { id: string; title: string | null; body: string | null; created_at: string; kind: string; audience: "all" | "members" | "officers"; meta: { type?: string; date?: string; where?: string; home?: boolean; /** a button under the announcement: "dues" (pay your dues), "org" (the org's page) or "link" with `url` */ button?: "dues" | "org" | "link"; url?: string; button_label?: string }; poll_options: string[] | null; image_paths: string[]; event_id: string | null; author: { id: string; full_name: string; avatar_path: string | null } | null; reactions: { user_id: string; emoji: string }[]; votes: { user_id: string; option_idx: number }[] };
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
export async function recapPhotos(eventId: string) {
  const rows = ((await supabase.from("posts").select(`id, title, image_paths, created_at, author:profiles!posts_author_id_fkey(${card})`).eq("event_id", eventId).eq("kind", "recap").is("deleted_at", null).order("created_at")).data ?? []) as any[];
  return rows.flatMap((p) => ((p.image_paths ?? []) as string[]).map((path) => ({ path, post_id: p.id as string, by: p.author?.full_name as string | undefined, by_id: p.author?.id as string | undefined, by_path: (p.author?.avatar_path ?? null) as string | null })));
}
/** Add your photos to an event's album (anyone who went, or whoever ran it). */
export const addEventPhotos = async (eventId: string, paths: string[], caption?: string) => check(await supabase.rpc("add_event_photos", { e: eventId, paths, caption: caption ?? null })) as string;
export type AlbumPerson = { id: string; full_name: string; avatar_path: string | null };
export type Album = { event_id: string; title: string; starts_at: string; photos: string[]; people: number; /** who added photos */ who: AlbumPerson[]; org: { id: string; name: string } | null };
type AlbumRow = { event_id: string; image_paths: string[] | null; author: AlbumPerson | null; event: { id: string; title: string; starts_at: string; org_id: string | null; org: { id: string; name: string } | null } | null };
function albumsFrom(rows: AlbumRow[]): Album[] {
  const by = new Map<string, Album>();
  for (const r of rows) {
    if (!r.event) continue;
    const a = by.get(r.event.id) ?? { event_id: r.event.id, title: r.event.title, starts_at: r.event.starts_at, photos: [] as string[], people: 0, who: [] as AlbumPerson[], org: r.event.org ?? null };
    a.photos.push(...(r.image_paths ?? []));
    if (r.author && !a.who.some((w) => w.id === r.author!.id)) a.who.push(r.author);
    a.people = a.who.length;
    by.set(r.event.id, a);
  }
  return [...by.values()].filter((a) => a.photos.length).sort((x, y) => y.starts_at.localeCompare(x.starts_at));
}
const ALBUM_COLS = `event_id, image_paths, author:profiles!posts_author_id_fkey(${card}), event:events!inner(id, title, starts_at, org_id, org:orgs(id, name))`;
/** An org's albums: one per event that has photos, newest event first, with who added to each. */
export async function orgAlbums(orgId: string): Promise<Album[]> {
  return albumsFrom(((await supabase.from("posts").select(ALBUM_COLS).eq("kind", "recap").is("deleted_at", null).eq("event.org_id", orgId).order("created_at")).data ?? []) as unknown as AlbumRow[]);
}
/** Every album you can see at your school (the same posts the feed can show you), newest event first. */
export async function campusAlbums(): Promise<Album[]> {
  return albumsFrom(((await supabase.from("posts").select(ALBUM_COLS).eq("kind", "recap").is("deleted_at", null).order("created_at", { ascending: false }).limit(400)).data ?? []) as unknown as AlbumRow[]);
}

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

// ---------- founding badges, given by the team ----------
export const foundingLeft = async () => (((await supabase.rpc("founding_left")).data ?? null) as { used: number; cap: number } | null);
export const foundingSet = async (u: string, on: boolean) => check(await supabase.rpc("founding_set", { u, on_: on })) as { used: number; cap: number };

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

// ---------- founding members, and the welcome when someone joins an org ----------
export type FoundingPerson = { id: string; full_name: string; avatar_path: string | null; n: number; me: boolean };
export const foundingMembers = async () => (((await supabase.rpc("founding_members")).data ?? null) as { school: string; cap: number; people: FoundingPerson[] } | null);
export type FoundingAdminRow = { id: string; full_name: string; avatar_path: string | null; at: string; how: "auto" | "hand"; by: string | null; gone: boolean };
export const foundingAdminList = (s?: string | null) => rj<{ school: string; cap: number; auto: number; people: FoundingAdminRow[] }>("founding_admin_list", { s: s ?? null });
export const orgWelcomeGet = async (o: string) => (((await supabase.rpc("org_welcome_get", { o })).data ?? null) as { note: string; org: string; by: string | null; by_id: string | null } | null);
export const orgWelcomeNote = async (o: string) => (((await supabase.rpc("org_welcome_note", { o })).data ?? null) as string | null);
export const orgWelcomeSet = (o: string, note: string) => rj<void>("org_welcome_set", { o, note });
export const orgWelcomeSeen = (o: string) => rj<void>("org_welcome_seen", { o });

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

// ---------- feature unlocks by campus size ----------
export type UnlockKey = "drop" | "people" | "tasks" | "campus";
export type UnlockStep = { key: UnlockKey; label: string; kind: "members" | "active" | "orgs"; goal: number; on: boolean; at: string | null };
export type Unlocks = { school: string | null; school_id: string | null; immune: boolean; joined_at: string | null; steps: UnlockStep[] };
export const myUnlocks = async () => (((await supabase.rpc("my_unlocks")).data ?? null) as Unlocks | null);

/** What you did this calendar month, for the share sticker. Only your own numbers. */
export const myMonth = async () => (((await supabase.rpc("my_month")).data ?? null) as { events: number; quests: number } | null);

/** Before launch, someone who joined through a claim link can only work on their club, or their creator page. `limited` turns false on
 *  its own the moment sign-ups open. */
export type Access = { limited: boolean; orgs: { id: string; name: string }[]; creator?: { handle: string; name: string } | null };
export const myAccess = async () => (((await supabase.rpc("my_access")).data ?? null) as Access | null);
/** one thing you did: what, where, when, and its picture, drawing or words if it has one */
export type Did = { id: string; title: string; said: string | null; at: string; link: string | null; pic?: string | null; strokes?: import("./admin").Mark["strokes"]; sticker?: string | null; color?: string | null; words?: string | null };
export const myHistory = async (kind: "comments" | "drawn" | "photos" | "places" | "sent" | "mod") => (check(await supabase.rpc("my_history", { kind })) ?? []) as Did[];
