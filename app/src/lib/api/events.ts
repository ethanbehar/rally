// Part of the data layer (see ../api.ts, which re-exports everything here). Split out of one 2,600-line file on Dec 20.
import { track } from "../track";
import { supabase } from "../supabase";
import { asHost, card, check, orgCard, uid } from "./core";
import type { EventRow, Profile } from "./core";
import type { PayStatus } from "./orgs";


// ---------- events ----------
export async function event(id: string) {
  return asHost(check(await supabase.from("events").select(`*, org:orgs(${orgCard}), host:profiles!events_host_user_id_fkey(${card}), dates:event_dates(*)`).eq("id", id).single()) as EventRow);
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
    const rows = ((res).data ?? []) as { candidate_id: string; votes: number }[];
    return { ...e, mine: (mine.data)?.candidate_id ?? null, turnout: (turnout.data as number) ?? 0, results: e.open ? null : Object.fromEntries(rows.map((x) => [x.candidate_id, x.votes])) } as Election;
  }));
}
export const startElection = async (orgId: string, position: string) => check(await supabase.rpc("start_election", { o: orgId, pos: position }));
export const runFor = async (electionId: string, why?: string) => check(await supabase.rpc("run_for", { e: electionId, why: why ?? null }));
export const withdrawFrom = async (electionId: string) => check(await supabase.rpc("withdraw_from", { e: electionId }));
export const castBallot = async (electionId: string, candidateId: string) => check(await supabase.rpc("cast_ballot", { e: electionId, candidate: candidateId }));
export const closeElection = async (electionId: string) => check(await supabase.rpc("close_election", { e: electionId }));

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

// ---------- an event's own space: sections the host arranges on the event page (migration 305) ----------
export type EventBlockKind = "schedule" | "note" | "picture" | "links" | "contacts" | "checklist" | "poll" | "photos" | "people" | "chat";
export type EventBlock = {
  id: string; event_id: string; kind: EventBlockKind; title: string | null; audience: "everyone" | "going"; position: number;
  body: {
    rows?: { at: string; what: string; where?: string }[];             // schedule: at is "HH:MM" on the event's day
    text?: string;                                                      // note
    path?: string; caption?: string;                                    // picture
    items?: { label: string; url?: string; role?: string; phone?: string; /** checklist: a form you only do once a year for this org */ keep?: boolean }[];   // links, contacts, checklist
    question?: string; options?: string[];                              // poll
    people?: { id: string; role?: string }[];                           // people: real rally accounts
    thread_id?: string;                                                 // chat: set by the server once someone opens it
  };
};
export const eventBlocks = async (eventId: string) =>
  (check(await supabase.from("event_blocks").select("id, event_id, kind, title, audience, position, body").eq("event_id", eventId).order("position").order("created_at")) ?? []) as EventBlock[];
export async function saveEventBlock(b: Partial<EventBlock> & { event_id: string; kind: EventBlockKind }) {
  const row = { event_id: b.event_id, kind: b.kind, title: b.title?.trim() || null, audience: b.audience ?? "everyone", body: b.body ?? {}, ...(b.position !== undefined ? { position: b.position } : null) };
  if (b.id) return check(await supabase.from("event_blocks").update(row).eq("id", b.id).select().single()) as EventBlock;
  track("event_block_added", { kind: b.kind });
  return check(await supabase.from("event_blocks").insert(row).select().single()) as EventBlock;
}
export const deleteEventBlock = async (id: string) => check(await supabase.from("event_blocks").delete().eq("id", id));
/** swap two sections' places */
export async function moveEventBlock(a: EventBlock, b: EventBlock) {
  check(await supabase.from("event_blocks").update({ position: b.position }).eq("id", a.id));
  check(await supabase.from("event_blocks").update({ position: a.position }).eq("id", b.id));
}
/** what you've ticked off in this event's checklists: "blockId:item" */
export async function myBlockChecks(blockIds: string[]) {
  if (!blockIds.length) return new Set<string>();
  const rows = (check(await supabase.from("event_block_checks").select("block_id, item").in("block_id", blockIds)) ?? []) as { block_id: string; item: number }[];
  return new Set(rows.map((r) => `${r.block_id}:${r.item}`));
}
export async function setBlockCheck(blockId: string, item: number, on: boolean) {
  const me_ = await uid();
  if (on) check(await supabase.from("event_block_checks").upsert({ block_id: blockId, item, user_id: me_ }, { onConflict: "block_id,item,user_id", ignoreDuplicates: true }));
  else check(await supabase.from("event_block_checks").delete().eq("block_id", blockId).eq("item", item).eq("user_id", me_));
}

// polls: totals for everyone, your own pick; nobody sees who chose what
export type PollState = { counts: Record<string, number>; mine: number | null };
export const eventPoll = async (blockId: string) => (check(await supabase.rpc("event_poll", { b: blockId })) ?? { counts: {}, mine: null }) as PollState;
export const eventPollVote = async (blockId: string, pick: number) => check(await supabase.rpc("event_poll_vote", { b: blockId, pick })) as PollState;
/** the event's chat (a section the host switched on): joins you and gives back the chat to open */
export const eventRoomJoin = async (blockId: string) => check(await supabase.rpc("event_room_join", { b: blockId })) as string;
/** forms you only do once a year for an org: the ones you've ticked in the last 12 months */
export async function orgFormChecks(orgId: string) {
  const since = new Date(Date.now() - 365 * 864e5).toISOString();
  const rows = (check(await supabase.from("org_form_checks").select("key").eq("org_id", orgId).gte("created_at", since)) ?? []) as { key: string }[];
  return new Set(rows.map((r) => r.key));
}
export async function setOrgFormCheck(orgId: string, key: string, on: boolean) {
  const me_ = await uid();
  if (on) { check(await supabase.from("org_form_checks").delete().eq("org_id", orgId).eq("key", key).eq("user_id", me_)); check(await supabase.from("org_form_checks").insert({ org_id: orgId, key, user_id: me_ })); }
  else check(await supabase.from("org_form_checks").delete().eq("org_id", orgId).eq("key", key).eq("user_id", me_));
}
export const peopleByIds = async (ids: string[]) =>
  ids.length ? ((check(await supabase.from("profiles").select(card).in("id", ids)) ?? []) as { id: string; full_name: string; avatar_path: string | null }[]) : [];

// ---- taking part in an event (pitching, performing, playing), next to plain "i'm going" ----
export type EventPart = { label: string; spots: number | null; ask: string | null; taken: number; mine: boolean; host: boolean; closed: boolean;
  people: { id: string; name: string; avatar_path: string | null; note: string | null }[] };
export const eventPart = async (eventId: string) => check(await supabase.rpc("event_part", { e: eventId })) as EventPart | null;
export const eventPartSave = async (eventId: string, label: string | null, spots: number | null, ask: string | null) =>
  check(await supabase.rpc("event_part_save", { e: eventId, label_: label ?? "", spots_: spots, ask_: ask }));
export const partTake = async (eventId: string, note: string | null) => check(await supabase.rpc("part_take", { e: eventId, note_: note }));
export const partLeave = async (eventId: string, userId?: string) => check(await supabase.rpc("part_leave", { e: eventId, u: userId ?? null }));
export const PART_KINDS = ["pitch", "perform", "play", "speak", "volunteer"] as const;
