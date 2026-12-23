// Private claim links: the rally team builds a club's page and hands it to the real officer with a one-time link.
import { supabase } from "../supabase";
import { check } from "./core";

export type ClaimState = "unclaimed" | "sent" | "claimed";
export type AdminClub = { id: string; name: string; slug: string; logo_path: string | null; color: string | null; initials: string; about: string | null; tagline: string | null; category: string; made_by_rally: boolean; events: number;
  state: ClaimState; link: { code: string; expires_at: string; created_at: string } | null; owner: { id: string; full_name: string; email: string | null; at: string | null; by_link: boolean | null } | null };
export type ClaimPreview =
  | { state: "gone" } | { state: "expired"; name: string } | { state: "used"; name: string; org_id: string; mine: boolean }
  | { state: "ok"; expires_at: string; same_school: boolean; signed_in: boolean;
      org: { id: string; name: string; slug: string; tagline: string | null; about: string | null; logo_path: string | null; color: string | null; initials: string; category: string; school: string; school_id: string };
      events: { id: string; title: string; starts_at: string; location_name: string | null; cover_path: string | null }[] };

const rpc = async <T,>(fn: string, args: Record<string, unknown> = {}) => check(await supabase.rpc(fn, args)) as T;
export const claimPreview = (code: string) => rpc<ClaimPreview>("claim_preview", { code });
export const claimClub = (code: string) => rpc<string>("claim_club", { code });
export const adminClubs = (school: string, q: string, state: ClaimState | null) => rpc<AdminClub[]>("admin_clubs", { school, q, state });
export const adminClubCreate = (v: { school: string; name: string; about: string; logo_path: string | null; category: string; tagline: string }) => rpc<string>("admin_club_create", v);
export const adminClubSave = (o: string, patch: Record<string, unknown>) => rpc<void>("admin_club_save", { o, patch });
export const adminClubEvent = (v: { o: string; title: string; starts_at: string; ends_at: string | null; location_name: string; description: string }) => rpc<string>("admin_club_event", v);
export const adminClaimLink = (o: string) => rpc<{ code: string; expires_at: string }>("admin_claim_link", { o });
export const adminClaimRevoke = (o: string) => rpc<void>("admin_claim_revoke", { o });
export const adminClaimUndo = (o: string) => rpc<void>("admin_claim_undo", { o });
export const claimSchools = async () => (check(await supabase.from("schools").select("id,name,short_name").order("name")) ?? []) as { id: string; name: string; short_name: string }[];
export const claimUrl = (code: string) => `https://${process.env.EXPO_PUBLIC_DOMAIN || "rallyu.app"}/claim/${code}`;
