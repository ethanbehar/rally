// Part of the data layer (see ../api.ts, which re-exports everything here). Split out of one 2,600-line file on Dec 20.
import { track } from "../track";
import { supabase } from "../supabase";
import type { PinKind } from "../pins";
import type { TaskKind, TaskStatus } from "../taskFlow";
import type { Reaction } from "./chat";
import type { PayMethod } from "./orgs";


export type Profile = {
  id: string; school_id: string; full_name: string; class_year: number | null; major: string | null;
  pronouns: string | null; bio: string | null; hometown: string | null; dorm: string | null; instagram?: string | null; linkedin?: string | null; /** the album they have on repeat: a spotify or apple music album, a youtube music album, a soundcloud set */ album_url?: string | null; /** they made it */ album_mine?: boolean;
  avatar_path: string | null; verified: boolean; role: "student" | "alum"; onboarded: boolean; incoming?: boolean;
  location_mode: "off" | "friends" | "groups"; share_off_campus?: boolean; personal_email: string | null; name_changed_at: string | null;
  interests: string[]; suspended_at: string | null; muted_kinds?: string[]; banner_path?: string | null;
  // columns that screens read but the type never listed (each was reached through a loose cast, Dec 21)
  ref_code?: string | null; privacy?: Record<string, unknown> | null; grad_student?: boolean | null; grad_month?: number | null; grad_status?: string | null; ride?: string | null;
};
export type Org = {
  id: string; name: string; slug: string; initials: string; tagline: string | null; about: string | null;
  category: string; kind: "club" | "greek" | "official"; logo_path: string | null; color: string;
  join_policy: "open" | "request" | "invite"; listed: boolean; status: string; created_at: string;
  money_on?: boolean; pay_methods?: PayMethod[]; venmo_handle?: string | null; pay_link?: string | null; pay_link_label?: string | null; money_collect?: string[]; money_dest?: "union" | "bank" | null; dues_cents?: number | null; dues_period?: "semester" | "year" | null;
  join_question?: string | null; page?: import("./orgs").OrgPage | null;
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
  /** the person hosting. on a creator's show it's their stage name and photo, and `creator` is their page's handle */
  host?: (Pick<Profile, "id" | "full_name" | "avatar_path"> & { creator?: string | null }) | null;
  as_creator?: boolean; creator_card?: { name: string; /** a stage or band name, not the person's own */ stage?: boolean; handle: string; kind: string; photo: string | null; active: boolean } | null;
};
/** A show hosted by a creator carries their stage name, photo and page: put those where the host's own would be, so
 *  every card and page that names the host says "DJ Maya" and opens her page. */
export function asHost<E extends { host?: EventRow["host"]; creator_card?: EventRow["creator_card"] }>(e: E): E {
  const k = e?.creator_card;
  return k && e.host ? { ...e, host: { ...e.host, full_name: k.stage ? k.name : e.host.full_name, avatar_path: k.photo, creator: k.active ? k.handle : null } } : e;
}
/** A post made as a creator page (the server writes meta.creator) shows that page's name and photo, and opens it. */
export function asPage<P extends { meta?: any; author?: any; org?: any }>(p: P): P {
  const k = p?.meta?.creator; return k && !p.org ? { ...p, author: { ...(p.author ?? {}), full_name: k.name, avatar_path: k.photo, creator: k.handle } } : p;
}
export const authorPath = (a: { id: string; creator?: string | null }) => (a.creator ? `/c/${a.creator}` : `/u/${a.id}`);
/** where tapping an event's host goes */
export const hostPath = (h: NonNullable<EventRow["host"]>) => (h.creator ? `/c/${h.creator}` : `/u/${h.id}`);
export type Task = {
  id: string; poster_id: string; title: string; details: string | null; kind: TaskKind; pay_cents: number;
  location_name: string | null; from_name: string | null; to_name: string | null; lat: number | null; lng: number | null;
  due_at: string | null; est_minutes: number | null; status: TaskStatus; step: number; claimer_id: string | null;
  proof_path: string | null; auto_confirm_at: string | null; thread_id: string | null; created_at: string;
  when_hint?: "tonight" | "tomorrow" | "week" | "anytime" | null; expires_at?: string | null; expired?: boolean; anywhere?: boolean; edited_at?: string | null; directions?: string | null; /** a favour: what it's paid in */ reward_text?: string | null;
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

export const card = "id, full_name, avatar_path";
export const orgCard = "id, name, initials, logo_path, color, kind, category";

export async function uid(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const id = data.session?.user.id;
  if (!id) throw new Error("sign in first");
  return id;
}

export function check<T>(r: { data: T; error: unknown }): T {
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
