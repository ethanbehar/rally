// Local businesses: class spots sold to students (see docs "rally: local business playbook" and migration 322).
// Students: classesList / bookClass / myClassBookings. A business runs its side from a private page opened with its
// key (portal*). The rally team: bizAdmin*.
import { supabase } from "../supabase";
import { check } from "./core";

export type ClassSession = {
  session_id: string; class_id: string; business_id: string; business: string; kind: string; address: string | null;
  title: string; about: string | null; cover_path: string | null; starts_at: string; minutes: number;
  normal_cents: number; price_cents: number; promoted: boolean; first_visit_only: boolean; left: number; closes_at: string;
  mine: "booked" | "attended" | null; been: boolean; friends: { id: string; full_name: string; avatar_path: string | null }[];
};
export const classesList = async () => (check(await supabase.rpc("classes_list")) ?? []) as ClassSession[];
export const bookClass = async (session: string) => check(await supabase.rpc("book_class", { session })) as { id: string; code: string };
export const cancelClassBooking = async (booking: string) => check(await supabase.rpc("cancel_class_booking", { booking }));
export type ClassTicket = { id: string; code: string; status: "booked" | "attended"; paid_cents: number; starts_at: string; minutes: number; title: string; business: string; business_id: string; address: string | null; cover_path: string | null; refundable: boolean };
export const myClassBookings = async () => (check(await supabase.rpc("my_class_bookings")) ?? []) as ClassTicket[];

// ----- the "for businesses" form -----
export const businessLead = async (v: { business: string; name: string; email: string; phone?: string; kind?: string; near?: string; note?: string }) =>
  check(await supabase.rpc("business_lead", { business: v.business, name: v.name, email: v.email, phone: v.phone ?? null, kind: v.kind ?? null, near: v.near ?? null, note: v.note ?? null }));

// ----- a business's own page -----
export type BizClass = { id: string; title: string; about: string | null; cover_path: string | null; weekday: number | null; start_time: string | null; minutes: number; normal_cents: number; price_cents: number; spots: number; release_hours: number; first_visit_only: boolean; active: boolean; promoted: boolean };
export type BizSession = { id: string; class_id: string; title: string; starts_at: string; minutes: number; spots: number; paused: boolean; price_cents: number; closes_at: string; roster: { id: string; name: string; avatar_path: string | null; status: "booked" | "attended" }[] };
export type BizMoney = { students: number; gross_cents: number; fee_cents: number; coming_cents: number; sent_cents: number; owed_cents: number };
export type BizPortal = {
  business: { id: string; name: string; kind: string; about: string | null; address: string | null; cover_path: string | null; contact_email: string | null; contact_phone: string | null; status: "active" | "paused"; fee_pct: number; agreed_at: string | null; school: string | null };
  classes: BizClass[]; sessions: BizSession[]; money: BizMoney; payouts: { amount_cents: number; sent_at: string; note: string | null }[];
};
export const bizPortal = async (key: string) => check(await supabase.rpc("biz_portal", { key })) as BizPortal;
export const bizPortalSave = async (key: string, patch: Record<string, unknown>) => check(await supabase.rpc("biz_portal_save", { key, patch }));
export const bizClassSave = async (key: string, k: Record<string, unknown>) => check(await supabase.rpc("biz_class_save", { key, k })) as string;
export const bizClassRemove = async (key: string, id: string) => check(await supabase.rpc("biz_class_remove", { key, class: id }));
export const bizSessionSet = async (key: string, session: string, v: { spots?: number; paused?: boolean }) => check(await supabase.rpc("biz_session_set", { key, session, spots: v.spots ?? null, paused: v.paused ?? null }));
export const bizCheckIn = async (key: string, v: { code?: string; booking?: string; undo?: boolean }) =>
  check(await supabase.rpc("biz_check_in", { key, code: v.code ?? null, booking: v.booking ?? null, undo: !!v.undo })) as { name: string; title: string; starts_at: string; already: boolean };

// ----- the rally team (mods only) -----
export type BizLead = { id: string; created_at: string; business: string; name: string; email: string; phone: string | null; kind: string | null; near: string | null; note: string | null; handled_at: string | null };
export type BizAdminRow = { id: string; name: string; kind: string; status: "active" | "paused"; fee_pct: number; portal_key: string; agreed_at: string | null; contact_email: string | null; money: BizMoney; classes: { id: string; title: string; promoted: boolean; active: boolean; price_cents: number }[] };
export const bizAdmin = async () => check(await supabase.rpc("biz_admin")) as { leads: BizLead[]; businesses: BizAdminRow[] };
export const bizAdminSave = async (b: Record<string, unknown>) => check(await supabase.rpc("biz_admin_save", { b })) as { id: string; portal_key: string };
export const bizPromote = async (id: string, on: boolean) => check(await supabase.rpc("biz_promote", { class: id, on_: on }));
export const bizPayoutMark = async (b: string, amount_cents: number, note?: string) => check(await supabase.rpc("biz_payout_mark", { b, amount_cents, note: note ?? null }));
export const bizLeadDone = async (lead: string) => check(await supabase.rpc("biz_lead_done", { lead }));

export const usd = (cents: number) => (cents % 100 ? `$${(cents / 100).toFixed(2)}` : `$${cents / 100}`);
