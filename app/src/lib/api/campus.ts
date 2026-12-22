// Part of the data layer (see ../api.ts, which re-exports everything here). Split out of one 2,600-line file on Dec 20.
import { supabase } from "../supabase";
import { keepTo } from "./admin";
import { card, check, uid } from "./core";
import type { Profile } from "./core";
import { fn } from "./money";
import { flip } from "./people";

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
// ---------- campus guide: questions from visitors ----------
export async function guestQuestions() {
  const r = await supabase.from("guest_questions").select(`id, asker_name, body, answer, answered_at, created_at, answerer:profiles(${card})`).order("created_at", { ascending: false }).limit(40);
  return (r.data ?? []) as any[];
}
export const answerGuest = async (id: string, reply: string) => check(await supabase.rpc("answer_guest_question", { q: id, reply }));
export const hideGuest = async (id: string) => check(await supabase.rpc("hide_guest_question", { q: id }));
export const submitPhoto = async (path: string, caption: string) => check(await supabase.rpc("submit_photo", { path, caption })) as string;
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
export const postToSpace = async (body: string, image?: string | null, kind: "note" | "flyer" | "announcement" = "note") => check(await supabase.rpc("post_to_space", { b: body, image: image ?? null, k: kind }));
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
