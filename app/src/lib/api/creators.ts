// Creator booking profiles (migration 323): DJs, photographers, videographers and tutors who take bookings. A light
// profile, a calendar kept with one tap a date, and "request to book", which opens a normal chat with a card on top.
import { supabase } from "../supabase";
import { check } from "./core";
import type { OrgPage } from "./orgs";

export type CreatorKind = "dj" | "band" | "photographer" | "videographer" | "designer" | "artist" | "tutor" | "hair" | "tech" | "moving" | "fitness" | "food" | "other";
export const CREATOR_KINDS: [CreatorKind, string][] = [["dj", "DJ"], ["band", "band"], ["photographer", "photographer"], ["videographer", "videographer"], ["designer", "designer"], ["artist", "artist"], ["tutor", "tutor"], ["hair", "hair"], ["tech", "tech help"], ["moving", "moving"], ["fitness", "fitness"], ["food", "food"], ["other", "other"]];
/** what they do: in their own words if they typed some */
export const doesLabel = (p: { kind: string; does?: string | null; page?: { does?: string } | null }) => p.does || p.page?.does || creatorKindLabel(p.kind);
export const creatorKindLabel = (k: string) => CREATOR_KINDS.find((x) => x[0] === k)?.[1] ?? k;
export type CreatorMedia = { kind: "photo" | "video" | "audio"; path: string; label?: string };
export type DayState = "open" | "booked" | "off";
export type CreatorRow = { user_id: string; active: boolean; kind: CreatorKind; handle: string; bio: string | null; price: string | null; area: string | null; media: CreatorMedia[]; weekdays_open: boolean;
  /** a stage or band name and photo; null means their own */ name?: string | null; photo_path?: string | null; /** one line that says they're good */ proof?: string | null; /** their blocks, the same shape as a club's page */ page?: OrgPage; /** the person who made it is named on it */ show_owner?: boolean };
/** an event they host as their creator self */
export type CreatorShow = { id: string; title: string; starts_at: string; location_name: string | null; cover_path: string | null };
export type CreatorPage = {
  id: string; full_name: string; avatar_path: string | null; school: string | null; kind: CreatorKind; handle: string; bio: string | null; price: string | null; area: string | null;
  media: CreatorMedia[]; weekdays_open: boolean; mine: boolean; active: boolean; days: Record<string, DayState>; stars: number | null; shows?: CreatorShow[]; proof?: string | null; page?: OrgPage;
  /** you can change it: yours, or one you're part of */ can_edit?: boolean; /** you've been asked to be on it */ asked?: boolean; show_owner?: boolean; following?: boolean; followers?: number; people?: CreatorPerson[]; posts?: CreatorPost[];
  reviews: { stars: number; body: string | null; by: string; at: string }[];
  /** the fixed-price things they offer with time slots */ services: { id: string; title: string; price_cents: number; duration_min: number; photo: string | null }[];
};
export type CreatorCard = { does?: string | null; id: string; handle: string; full_name: string; avatar_path: string | null; kind: CreatorKind; price: string | null; area: string | null; cover: string | null; /** up to three pieces of their work */ work?: string[]; /** their best number */ proof?: string | null; stars: number | null };

export const creatorMine = async () => check(await supabase.rpc("creator_mine")) as CreatorRow | null;
/** `owner`: whose page it is, when it's one you're part of rather than yours */
export const creatorSave = async (patch: Record<string, unknown>, owner?: string) => check(await supabase.rpc("creator_save", { patch, owner: owner ?? null })) as CreatorRow;
export const creatorSetDate = async (day: string, owner?: string) => check(await supabase.rpc("creator_set_date", { day, owner: owner ?? null })) as DayState;

// ----- the people behind a page, the people who follow it, and what it posts (355, 356) -----
export type CreatorPerson = PagePerson;
/** Someone named on a page, a club's or a creator's. What they wrote and how to reach them is for that page alone. */
export type PagePerson = { id: string; full_name: string; avatar_path: string | null; role: string | null; owner: boolean; /** asked, hasn't said yes */ waiting: boolean;
  blurb?: string; contact?: string; year?: number | string; major?: string; /** not on the page. only the people who can change it (and they themselves) are told */ hidden?: boolean; /** and it's whoever runs the page who left them off */ off?: boolean; mine?: boolean };
export type PageKind = "org" | "creator";
export const pagePeople = async (k: PageKind, x: string) => (check(await supabase.rpc("page_people_of", { k, x })) ?? []) as PagePerson[];
export const pagePersonMine = async (k: PageKind, x: string, patch: { listed?: boolean; blurb?: string; contact?: string }) => { check(await supabase.rpc("page_person_mine", { k, x, patch })); };
export const pagePersonSet = async (k: PageKind, x: string, u: string, patch: { off?: boolean; role?: string }) => { check(await supabase.rpc("page_person_set", { k, x, u, patch })); };
export const pagePeopleOrder = async (k: PageKind, x: string, ids: string[]) => { check(await supabase.rpc("page_people_order", { k, x, ids })); };
export type CreatorPost = { id: string; title: string | null; body: string | null; image_paths: string[] | null; created_at: string };
export type MyCreatorPage = CreatorRow & { owner: boolean; shown_name: string; shown_photo: string | null };
/** every page you can change: yours and the ones you said yes to */
export const creatorPagesMine = async () => (check(await supabase.rpc("creator_pages_mine")) ?? []) as MyCreatorPage[];
export const creatorPagesOf = async (u: string) => (check(await supabase.rpc("creator_pages_of", { u })) ?? []) as { does?: string | null; id: string; handle: string; kind: CreatorKind; name: string; photo: string | null; role: string | null }[];
export const creatorPeopleAdd = async (u: string, role?: string) => { check(await supabase.rpc("creator_people_add", { u, role: role ?? null })); };
export const creatorPeopleAnswer = async (owner: string, yes: boolean, show = true) => { check(await supabase.rpc("creator_people_answer", { owner, yes, show_me: show })); };
export const creatorPeopleRemove = async (u: string) => { check(await supabase.rpc("creator_people_remove", { u })); };
export const creatorFollow = async (owner: string, yes: boolean) => { check(await supabase.rpc("creator_follow", { owner, yes })); };
export const creatorPost = async (owner: string, body: string, images: string[] = []) => check(await supabase.rpc("creator_post", { owner, body, images })) as string;
export const creatorPage = async (v: { handle?: string; u?: string }) => check(await supabase.rpc("creator_page", { handle: v.handle ?? null, u: v.u ?? null })) as CreatorPage | null;
export const creatorsList = async (kind?: CreatorKind | null) => (check(await supabase.rpc("creators_list", { kind: kind ?? null })) ?? []) as CreatorCard[];
export const requestBooking = async (v: { creator: string; day?: string | null; event_type?: string; location?: string; hours?: string; budget?: string; note?: string }) =>
  check(await supabase.rpc("request_booking", { creator: v.creator, day: v.day ?? null, event_type: v.event_type ?? null, location: v.location ?? null, hours: v.hours ?? null, budget: v.budget ?? null, note: v.note ?? null })) as string;
export const bookingRequest = async (id: string) => check(await supabase.rpc("booking_request", { id })) as { status: "requested" | "booked"; creator_id: string; day: string | null } | null;
export const markBooked = async (request: string) => check(await supabase.rpc("mark_booked", { request }));
export const creatorReviewCtx = async (request: string) => check(await supabase.rpc("creator_review_ctx", { request })) as { other: string; other_avatar: string | null; day: string | null; creator: boolean; done: boolean; ready: boolean } | null;
export const leaveCreatorReview = async (request: string, stars: number, body?: string) => check(await supabase.rpc("leave_creator_review", { request, stars, body: body ?? null }));

/** what a date shows as when the creator hasn't touched it: weekends open, weekdays hidden */
export const dayDefault = (iso: string, weekdaysOpen: boolean): DayState => { const d = new Date(iso + "T12:00:00").getDay(); return d === 0 || d === 6 || weekdaysOpen ? "open" : "off"; };

// ----- a request from someone with no account, and the creator's own tracker -----
export const requestBookingGuest = async (v: { handle: string; name: string; contact: string; day?: string | null; event_type?: string; location?: string; hours?: string; budget?: string; note?: string }) =>
  check(await supabase.rpc("request_booking_guest", { handle_: v.handle, name_: v.name, contact_: v.contact, day: v.day ?? null, event_type: v.event_type || null, location: v.location || null, hours: v.hours || null, budget: v.budget || null, note: v.note || null })) as boolean;
export type GigStatus = "requested" | "booked" | "done" | "passed";
export type Gig = { id: string; status: GigStatus; day: string | null; event_type: string | null; location: string | null; hours: string | null; budget: string | null; note: string | null;
  /** what was agreed, in the creator's words */ price: string | null; paid: boolean; /** private */ creator_note: string | null; /** added by the creator, not requested */ manual: boolean;
  thread_id: string | null; created_at: string; name: string; avatar_path: string | null; user_id: string | null; /** how to reach someone with no account */ contact: string | null };
export const creatorGigs = async () => (check(await supabase.rpc("creator_gigs")) ?? []) as Gig[];
export const gigSave = async (id: string, patch: Partial<Pick<Gig, "status" | "price" | "paid" | "creator_note" | "day" | "event_type" | "location" | "hours">> & { name?: string }) => check(await supabase.rpc("gig_save", { id_: id, patch }));
export const gigAdd = async (patch: { name?: string; contact?: string; day?: string | null; event_type?: string; location?: string; hours?: string; price?: string; creator_note?: string }) => check(await supabase.rpc("gig_add", { patch })) as string;
export const gigRemove = async (id: string) => check(await supabase.rpc("gig_remove", { id_: id }));
