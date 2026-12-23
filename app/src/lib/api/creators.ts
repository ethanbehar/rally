// Creator booking profiles (migration 323): DJs, photographers, videographers and tutors who take bookings. A light
// profile, a calendar kept with one tap a date, and "request to book", which opens a normal chat with a card on top.
import { supabase } from "../supabase";
import { check } from "./core";

export type CreatorKind = "dj" | "photographer" | "videographer" | "designer" | "artist" | "tutor" | "other";
export const CREATOR_KINDS: [CreatorKind, string][] = [["dj", "DJ"], ["photographer", "photographer"], ["videographer", "videographer"], ["designer", "designer"], ["artist", "artist"], ["tutor", "tutor"], ["other", "other"]];
/** the kinds shown on the talent page (tutors sit with everyday help) */
export const TALENT_KINDS = CREATOR_KINDS.filter((k) => k[0] !== "tutor");
export const creatorKindLabel = (k: string) => CREATOR_KINDS.find((x) => x[0] === k)?.[1] ?? k;
export type CreatorMedia = { kind: "photo" | "video" | "audio"; path: string; label?: string };
export type DayState = "open" | "booked" | "off";
export type CreatorRow = { user_id: string; active: boolean; kind: CreatorKind; handle: string; bio: string | null; price: string | null; area: string | null; media: CreatorMedia[]; weekdays_open: boolean };
export type CreatorPage = {
  id: string; full_name: string; avatar_path: string | null; school: string | null; kind: CreatorKind; handle: string; bio: string | null; price: string | null; area: string | null;
  media: CreatorMedia[]; weekdays_open: boolean; mine: boolean; active: boolean; days: Record<string, DayState>; stars: number | null;
  reviews: { stars: number; body: string | null; by: string; at: string }[];
  /** the fixed-price things they offer with time slots */ services: { id: string; title: string; price_cents: number; duration_min: number; photo: string | null }[];
};
export type CreatorCard = { id: string; handle: string; full_name: string; avatar_path: string | null; kind: CreatorKind; price: string | null; area: string | null; cover: string | null; /** up to three pieces of their work */ work?: string[]; stars: number | null };

export const creatorMine = async () => check(await supabase.rpc("creator_mine")) as CreatorRow | null;
export const creatorSave = async (patch: Record<string, unknown>) => check(await supabase.rpc("creator_save", { patch })) as CreatorRow;
export const creatorSetDate = async (day: string) => check(await supabase.rpc("creator_set_date", { day })) as DayState;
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
