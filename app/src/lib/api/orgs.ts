// Part of the data layer (see ../api.ts, which re-exports everything here). Split out of one 2,600-line file on Dec 20.
import { supabase } from "../supabase";
import { keepTo } from "./admin";
import { shareLink } from "./campus";
import { card, check, uid } from "./core";
import type { EventRow, Org } from "./core";
import { rj } from "./feed";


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
    supabase.from("orgs").select("*, member_count").eq("id", id).maybeSingle(),
    supabase.from("org_members").select(`role, title, status, notify_mode, user:profiles(${card})`).eq("org_id", id).eq("status", "active"),
    // the last two months too, so the org's calendar shows what it's been up to
    // its own events and the ones it co-hosts with another org (those were missing from the co-host's list, Dec 22)
    supabase.from("events").select("*").or(`org_id.eq.${id},cohost_org_ids.cs.{${id}}`).gte("starts_at", new Date(Date.now() - 60 * 864e5).toISOString()).order("starts_at").limit(60),
  ]);
  // another school's club: only the rally team can open those here (everyone else uses its public page)
  if (!check(o)) {
    const { data } = await supabase.rpc("admin_club_page", { o: id });
    if (!data) throw new Error("this club isn't at your school, or its page is gone");
    return { org: (data as { org: Org }).org, members: ((data as { members?: any[] }).members ?? []) as any[], events: (data as { events: EventRow[] }).events };
  }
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
export async function createOrg(a: { name: string; tagline?: string; category?: string; kind?: Org["kind"]; join?: Org["join_policy"]; listed?: boolean; logo?: string | null; title?: string; /** what shows it's theirs, for whoever reviews it */ proof: string }) {
  return check(await supabase.rpc("create_org", {
    org_name: a.name, org_tagline: a.tagline ?? null, org_category: a.category ?? "interest", org_kind: a.kind ?? "club",
    org_join: a.join ?? "open", org_listed: a.listed ?? true, org_logo: a.logo ?? null, my_title: a.title ?? "president", my_proof: a.proof,
  })) as string;
}
// ---------- student groups and committees ----------
export const createGroup = async (a: { name: string; about?: string; listed: boolean; fromChat?: string | null }) =>
  check(await supabase.rpc("create_group", { group_name: a.name, about_: a.about ?? null, listed_: a.listed, from_chat: a.fromChat ?? null })) as string;
export const setGroupListed = async (orgId: string, listed: boolean) => check(await supabase.rpc("set_group_listed", { o: orgId, listed_: listed }));
export type OrgFamily = { parent: { id: string; name: string; logo_path: string | null; color: string | null } | null; committees: { id: string; name: string; tagline: string | null; logo_path: string | null; color: string | null; members: number }[]; requests: { id: string; name: string }[] };
export const orgFamily = async (orgId: string) => (check(await supabase.rpc("org_family", { o: orgId })) ?? { parent: null, committees: [], requests: [] }) as OrgFamily;
export const requestParent = async (child: string, parent: string) => check(await supabase.rpc("request_parent", { child, parent }));
export const decideParent = async (child: string, parent: string, ok: boolean) => check(await supabase.rpc("decide_parent", { child, parent, ok }));
export const leaveParent = async (child: string) => check(await supabase.rpc("leave_parent", { child }));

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
export type PayOptions = { org: { id: string; name: string }; title: string; amount_cents: number; /** the price for two ("me + a friend"), when the host set one */ pair_cents?: number | null; methods: PayMethod[]; venmo: string | null; link?: string | null; link_label?: string | null; acct_label: string | null; sid_label: string; sid_end: string | null; paid_by_officer: boolean; charge: { id: string; method: PayMethod; status: PayStatus; created_at: string } | null };
export const payOptions = async (kind: "dues" | "ticket", ref: string) => check(await supabase.rpc("pay_options", { kind_: kind, ref })) as PayOptions;
export const payStart = async (kind: "dues" | "ticket", ref: string, method: PayMethod, seats: 1 | 2 = 1) => check(await supabase.rpc("pay_start", seats === 2 ? { kind_: kind, ref, method_: method, seats_: 2 } : { kind_: kind, ref, method_: method })) as string;
export const payCancel = async (charge: string) => check(await supabase.rpc("pay_cancel", { c: charge }));
export const paySettle = async (charge: string, got: boolean) => check(await supabase.rpc("pay_settle", { c: charge, got }));
export const setStudentId = async (sid: string) => check(await supabase.rpc("set_student_id", { sid_: sid }));
export type OrgCharge = { id: string; kind: "dues" | "ticket"; method: PayMethod; status: PayStatus; amount_cents: number; seats?: number; created_at: string; user_id: string; full_name: string; avatar_path: string | null; dues_id: string | null; event_id: string | null; title: string | null };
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
  const v = r.data;
  const [mine, res] = await Promise.all([
    supabase.from("live_ballots").select("option_idx").eq("vote_id", v.id).maybeSingle(),
    supabase.rpc("live_vote_results", { v: v.id }),
  ]);
  const rows = (res.data ?? []) as { option_idx: number; votes: number }[];
  return { id: v.id, event_id: v.event_id, question: v.question, options: v.options, open: v.open, mine: (mine.data)?.option_idx ?? null, results: rows.length ? v.options.map((_: string, i: number) => rows.find((x) => x.option_idx === i)?.votes ?? 0) : null };
}
export const startLiveVote = async (eventId: string, question: string, options: string[]) => check(await supabase.rpc("start_live_vote", { e: eventId, question, options })) as string;
export const closeLiveVote = async (voteId: string) => check(await supabase.rpc("close_live_vote", { v: voteId }));
export const castLiveVote = async (voteId: string, idx: number) => check(await supabase.rpc("cast_live_vote", { v: voteId, idx }));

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
// ---------- org page designer, inbox, announcements, claiming ----------
/** One block of an org's page. `items` are rows of up to three short fields whose meaning depends on the kind
 *  (a question and its answer; a meeting, when, where; a label and a value). */
/** One block of an org's page. Officers stack them (on one page or across a few sub-pages); the app and the website
 *  draw the same blocks. `look` is how the block sits on the page; items carry each kind's rows (see orgBlocks.ts). */
export type BlockKind = "text" | "note" | "faq" | "list" | "meetings" | "contact" | "spaces" | "photos" | "stats" | "team" | "quotes" | "timeline" | "buttons" | "events" | "video" | "sponsors" | "join" | "pages" | "trips" | "plans" | "hours" | "socials" | "countdown" | "past" | "apply" | "goal" | "subteams" | "official" | "ticker" | "stickers" | "now"
  /* only on booking pages */ | "listen" | "played" | "goodfor" | "shows" | "dates" | "prices" | "reviews";
export type BlockItem = { /** how its lines look, where they were given a look */ fmt?: Partial<Record<"a" | "b" | "c", TextLook>>; a: string; b?: string; c?: string; img?: string; url?: string; /** a person on rally (the team block): tapping them opens their profile */ uid?: string; /** their own profile picture, beside their name when the big photo is a different one */ face?: string };
/** what somebody changed about some words: theirs over the page's own */
export type TextLook = { /** colors are #rrggbb, or #rrggbbaa when they're see-through */ color?: string; align?: "left" | "center" | "right"; size?: number; bold?: boolean; italic?: boolean; under?: boolean; strike?: boolean; upper?: boolean; font?: string; /** behind the words, like a highlighter */ back?: string; fx?: "shadow" | "lift" | "block" | "outline" | "hollow" | "glow" | "echo"; fxBy?: number; fxColor?: string; /** what the letters are filled with, over their color */ tex?: "fade" | "foil" | "grain" | "worn" | "dots" | "stripes" | "check"; /** pieces of it that look different */ parts?: TextPart[] };
export type TextPart = [number, number, Omit<TextLook, "parts" | "align">];
export type PageSection = { /** by which words: the heading, the text, or the first, second or third line of each thing in it */ fmt?: Partial<Record<"title" | "body" | "by" | "a" | "b" | "c", TextLook>>; id: string; kind: BlockKind; title: string; body?: string; by?: string; items?: BlockItem[];
  /** which sub-page it's on (a tab id); none = the first */ tab?: string;
  look?: "plain" | "card" | "tint" | "color" | "grid" | "dots" | "board" | "photo"; /** the background picture for look "photo" */ img?: string;
  /** photos: a swipeable carousel or a grid */ layout?: "carousel" | "two" | "grid" | "mess" | "strip" | "full" | "tall" | /** each standing on its own block, like a display */ "steps" | /** text: as big as a poster. links: big tiles */ "big" | /** links: just their marks, or a small line each */ "icons" | "small"; /** photos: each on its own white card with its caption under it, or taped up like prints */ frame?: "card" | "print"; /** video: a YouTube / Vimeo / TikTok link */ url?: string; /** photos: what's laid over them, and how strong */ fx?: import("../vibes").Fx[]; fxBy?: number };
export type OrgPage = { /** a booking page: what they do, when it isn't one of ours */ does?: string; /** how its link looks when it's shared, where that isn't just its name and photo */ share?: { title?: string; desc?: string; image?: string }; /** who hears: bookings are on unless it says no, asking to join is off unless it says yes */ tell?: { bookings?: boolean; joins?: boolean }; /** a clip that plays on the cover, over the photo */ cover_clip?: string; /** its whole look in one pick (lib/vibes.ts), which colours, and the roll of the dice that sets every tilt */ vibe?: string; tone?: number; /** what they changed from the template: colours, lettering, the button */ style?: import("../vibes").PageStyle; seed?: number; /** the built-in parts officers took off the page */ hide?: ("calendar" | "board")[]; greek?: GreekFacts; instagram?: string; cta_label?: string; cta_url?: string; video_url?: string; video_path?: string; banner_path?: string; links?: { label: string; url: string }[]; gallery?: string[]; sections?: PageSection[]; accent?: string;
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
export type OrgLink = { school: string; handle: string; slug: string; changed_at: string | null; status: string; /** it can't be changed again before this */ until?: string | null };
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
/** the top of a club's page: its logo and kind (its name only while nobody has claimed it) */
export const orgShorts = async () => ((await supabase.rpc("org_shorts")).data ?? []) as { name: string; short: string }[];
export const orgTopSave = async (o: string, patch: { name?: string; short_name?: string; logo_path?: string; category?: string }) => check(await supabase.rpc("org_top_save", { o, patch }));
export const updateOrgPage = async (orgId: string, tagline: string, about: string, page: OrgPage) => check(await supabase.rpc("update_org_page", { o: orgId, new_tagline: tagline, new_about: about, new_page: page }));
export async function orgInbox(orgId: string) {
  const r = await supabase.from("org_inbox").select(`*, sender:profiles!org_inbox_from_user_fkey(${card})`).eq("org_id", orgId).order("created_at", { ascending: false }).limit(50);
  return (r.data ?? []) as any[];
}
export async function writeToOrg(orgId: string, body: string) { check(await supabase.from("org_inbox").insert({ org_id: orgId, body: body.trim() })); }
export const replyOrgInbox = async (id: string, answer: string) => check(await supabase.rpc("reply_org_inbox", { m: id, answer }));
export const orgAnnounce = async (orgId: string, title: string, body: string) => check(await supabase.rpc("org_announce", { o: orgId, t: title, b: body })) as string;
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
export async function updateServiceDetails(id: string, patch: { tags?: string[]; link?: string | null; photo_paths?: string[]; experience?: string | null; includes?: string[] }) { check(await supabase.from("services").update(patch).eq("id", id)); }

// ---------- a school's map, look-alike org names, owner changes, officers removing messages ----------
export const adminSchoolMap = async (s: string, span: number, areas: { name: string; lat: number; lng: number; span?: number }[], at?: { lat: number; lng: number } | null) =>
  check(await supabase.rpc("admin_school_map", { s, span_: span, areas_: areas, lat_: at?.lat ?? null, lng_: at?.lng ?? null }));
export const existingMatches = async (q: string) => (((await supabase.rpc("existing_matches", { q })).data ?? []) as { id: string; name: string; tagline: string | null; score: number }[]);
export const orgOwnerRequest = async (o: string, why?: string | null) => check(await supabase.rpc("org_owner_request", { o, why_: why ?? null })) as { asked: number; need: number; officers: number };
export const orgReassignOwner = async (o: string, to: string) => check(await supabase.rpc("org_reassign_owner", { o, to_user: to }));
export const removeMessage = async (m: string) => check(await supabase.rpc("remove_message", { m }));

// ---------- most active orgs this month ----------
export type BoardRow = { id: string; name: string; logo_path: string | null; color: string | null; category: string | null; greek: boolean; events: number; checkins: number; joined: number; members: number; score: number };
export const orgBoard = async (greek: boolean | null) => (((await supabase.rpc("org_board", { greek_: greek })).data ?? []) as BoardRow[]);
export const featureOn = async (k: string) => { try { return (await supabase.rpc("feature_on", { k })).data !== false; } catch { return true; } };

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

// ----- page drafts (359): what's been changed in the editor and not published yet -----
export const pageDraft = async (k: "org" | "creator" | "booking", x: string) => check(await supabase.rpc("page_draft", { k, x })) as Record<string, unknown> | null;
export const pageDraftSave = async (k: "org" | "creator" | "booking", x: string, d: object | null) => { check(await supabase.rpc("page_draft_save", { k, x, d })); };
