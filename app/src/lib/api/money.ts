// Part of the data layer (see ../api.ts, which re-exports everything here). Split out of one 2,600-line file on Dec 20.
import { supabase } from "../supabase";
import type { TaskKind, TaskStatus } from "../taskFlow";
import { card, check, uid } from "./core";
import type { Profile, Task } from "./core";


// ---------- tasks ----------
export async function task(id: string) {
  return check(await supabase.from("tasks").select(`*, poster:profiles!tasks_poster_id_fkey(${card}), claimer:profiles!tasks_claimer_id_fkey(${card})`).eq("id", id).single()) as Task;
}
export async function myActiveTasks() {
  const me_ = await uid();
  return check(await supabase.from("tasks").select(`*, poster:profiles!tasks_poster_id_fkey(${card}), claimer:profiles!tasks_claimer_id_fkey(${card})`)
    .or(`claimer_id.eq.${me_},poster_id.eq.${me_}`).in("status", ["open", "claimed", "proof", "review", "disputed"]).order("created_at", { ascending: false })) as Task[];
}
/** Tasks of yours that were confirmed in the last 12 hours (as the doer or the poster), newest first: the bottom
 *  circle brings the newest back once, so you can say thanks or say how it went. */
export async function myJustDoneTasks() {
  const me_ = await uid();
  return check(await supabase.from("tasks").select(`*, poster:profiles!tasks_poster_id_fkey(${card}), claimer:profiles!tasks_claimer_id_fkey(${card})`)
    .or(`claimer_id.eq.${me_},poster_id.eq.${me_}`).eq("status", "completed").gt("completed_at", new Date(Date.now() - 12 * 3600_000).toISOString()).order("completed_at", { ascending: false }).limit(3)) as Task[];
}
export const TASK_TAGS = ["errand", "moving", "ride", "tutoring", "other"] as const;
export type TaskTag = (typeof TASK_TAGS)[number];
export async function postTask(t: { title: string; details?: string; kind: TaskKind; pay_cents: number; location_name?: string; from_name?: string; to_name?: string; due_at?: string; when_hint?: string | null; est_minutes?: number | null; lat?: number; lng?: number; directions?: string | null; reward_text?: string | null; long_term?: boolean; photo_paths?: string[]; anywhere?: boolean; tag?: TaskTag | null }) {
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
export async function fn<T>(name: string, body: unknown): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body: body as any });
  if (error) {
    const ctx = (error).context;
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

// ---------- services and bookings ----------
export const SERVICE_CATEGORIES = ["tutoring", "hair", "photo", "food", "tech", "music", "moving", "fitness", "other"] as const;
export type ServiceCategory = (typeof SERVICE_CATEGORIES)[number];
export type Slot = { /** paid through rally and held until a day after (0: paying the provider directly) */ paid_cents?: number; released_at?: string | null; id: string; service_id: string; starts_at: string; booked_by: string | null; note: string | null; booker?: Pick<Profile, "id" | "full_name" | "avatar_path"> | null };
export type Service = {
  id: string; provider_id: string; title: string; description: string | null; category: ServiceCategory; price_cents: number;
  duration_min: number; location_name: string | null; active: boolean; photo_paths?: string[] | null; link?: string | null; tags?: string[] | null; /** how long they have done this, in their words */ experience?: string | null; /** what a booking comes with */ includes?: string[] | null;
  provider?: Pick<Profile, "id" | "full_name" | "avatar_path"> & { verified?: boolean }; slots?: Slot[]; reviews?: { stars: number }[];
};
export async function services() {
  return check(await supabase.from("services").select(`*, provider:profiles!services_provider_id_fkey(${card}, verified), slots:service_slots(id, starts_at, booked_by), reviews:service_reviews(stars)`).eq("active", true).order("created_at", { ascending: false })) as Service[];
}
/** everything you offer, paused ones too */
export const myServices = async (u: string) => (check(await supabase.from("services").select("id, title, price_cents, active").eq("provider_id", u).order("created_at", { ascending: false })) ?? []) as { id: string; title: string; price_cents: number; active: boolean }[];
export async function service(id: string) {
  return check(await supabase.from("services").select(`*, provider:profiles!services_provider_id_fkey(${card}, verified), slots:service_slots(id, service_id, starts_at, booked_by, note, paid_cents, released_at, booker:profiles(${card}))`).eq("id", id).single()) as Service;
}
export async function createService(a: { title: string; description?: string; category: ServiceCategory; price_cents: number; duration_min: number; location_name?: string; photo_paths?: string[] }) {
  const me_ = check(await supabase.from("profiles").select("school_id").eq("id", await uid()).single()) as { school_id: string };
  return (check(await supabase.from("services").insert({ ...a, school_id: me_.school_id }).select("id").single()) as { id: string }).id;
}
export async function setServiceActive(id: string, active: boolean) { check(await supabase.from("services").update({ active }).eq("id", id)); }
export async function addSlot(serviceId: string, startsAt: string) { check(await supabase.from("service_slots").insert({ service_id: serviceId, starts_at: startsAt })); }
export async function removeSlot(id: string) { check(await supabase.from("service_slots").delete().eq("id", id)); }
export const bookSlot = async (slotId: string, note?: string, pay = false) => check(await supabase.rpc("book_slot", { slot: slotId, note: note ?? null, pay })) as string;
/** "it happened": lets the held money go to the provider now instead of a day later */
export const confirmBooking = async (slotId: string) => check(await supabase.rpc("confirm_booking", { slot: slotId }));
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
