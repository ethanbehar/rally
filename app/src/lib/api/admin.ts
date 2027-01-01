// Part of the data layer (see ../api.ts, which re-exports everything here). Split out of one 2,600-line file on Dec 20.
import { bugContext, track } from "../track";
import { supabase } from "../supabase";
import type { ReportReason } from "./campus";
import { asHost, card, check, orgCard, uid } from "./core";
import type { EventDate, EventRow, Org } from "./core";
import { rj } from "./feed";
import type { ClassBlock } from "./money";
import { byCloseness, closeness, friends } from "./people";


// ---------- an admin looking at another school ----------
// An admin can switch which school the app shows. Their own chats, friends, orgs and friends-on-the-map belong to
// the school they were made in, so each list keeps to the school on screen: RPI's stay in RPI. For everyone else
// (one school, no switching) this is null and nothing is filtered. Worked out on the server (keep_to_school).
let keeping: Promise<string | null> | null = null;
/** forget which school is being looked at (it is read again on the next call) */
export const resetKeeping = () => { keeping = null; };
export const keepTo = () => (keeping ??= (async () => {
  // the team, and anyone with friends on the hidden sample campus, keep to the school on screen (no two-step needed)
  try { return ((await supabase.rpc("keep_to_school")).data as string | null) ?? null; } catch { return null; }
})());
supabase.auth.onAuthStateChange(() => { keeping = null; });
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
export const myLastRead = async (t: string) => { const { data } = await supabase.from("thread_members").select("last_read_at").eq("thread_id", t).eq("user_id", await uid()).maybeSingle(); return ((data)?.last_read_at ?? null) as string | null; };
export const groupInviteCode = async (t: string) => check(await supabase.rpc("group_invite_code", { t })) as string;
export const resetGroupLink = async (t: string) => check(await supabase.rpc("reset_group_link", { t })) as string;
export const joinGroup = async (code: string) => check(await supabase.rpc("join_group", { code })) as string;
export const removeFromGroup = async (t: string, uid: string) => check(await supabase.rpc("remove_from_group", { t, uid }));
export const markUnread = async (t: string) => check(await supabase.rpc("mark_unread", { t }));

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
export const modOrgProofs = async () => ((await supabase.rpc("mod_org_proofs")).data ?? {}) as Record<string, { proof: string; name: string | null; role: string | null }>;
export const modReviewOrg = async (orgId: string, approve: boolean) => check(await supabase.rpc("mod_review_org", { o: orgId, approve }));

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
// ---------- admins: let one person in without a school email ----------
export const allowEmail = async (address: string, why: string) => check(await supabase.rpc("allow_email", { address, why }));
/** are new accounts being made right now? (closed until launch: only emails let in by hand can join) */
export const signupsOpen = async () => !!(await supabase.rpc("signups_open")).data;
export const setSignupsOpen = async (open: boolean) => check(await supabase.rpc("admin_signups_set", { open_: open })) as boolean;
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
  return ((e.data ?? []) as EventRow[]).map(asHost);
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
  for (const m of (r.data ?? []) as { org_id: string; user_id: string }[]) { const f = by.get(m.user_id); if (f) (out[m.org_id] ??= []).push({ id: f.id, full_name: f.full_name, avatar_path: (f).avatar_path ?? null }); }
  for (const k of Object.keys(out)) out[k] = byCloseness(out[k], (x) => x.id, score);
  return out;
}

export const adminSchoolFocus = async (s: string, focus: "clubs" | "events" | null) => check(await supabase.rpc("admin_school_focus", { s, focus_: focus ?? "" }));

// ---------- the top of home: school photos, the riding goose, replaceable graphics ----------
export type Stroke = { c: string; w: number; p: number[] };   // colour, width, points (x, y, x, y… on a 0–1000 square)
export type Mark = { id: string; kind: "draw" | "sticker"; strokes: Stroke[] | null; sticker: string | null; color: string | null; status: "pending" | "approved" | "removed"; user_id: string; name: string; avatar_path: string | null; founding: boolean; votes: number; voted: boolean; friend: boolean; mine: boolean };
export type DrawWeek = { id: string; prompt: string; blurb: string | null; scene: string; opens_at: string; closes_at: string; banner_from: string; banner_until: string; open: boolean; showing: boolean; n: number; mine: Mark["status"] | null };
export type HomeLook = { banners: { id: string; path: string; credit: string | null }[]; ride: string | null; art: Record<string, string>; week: DrawWeek | null; wall: Mark["status"] | null; wall_n: number; party: { key: string; goal: number; reached_at: string } | null };
export type SchoolPulse = { members: number; people: number; orgs: number; events: number; posts: number; faces: { id: string; name: string; avatar_path: string | null }[] };
/** what's new at your school in the last seven days */
export const schoolPulse = async () => (((await supabase.rpc("school_pulse")).data ?? null) as SchoolPulse | null);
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
