// Private claim links: the rally team builds a club's page (or a creator's) and hands it to the real person with a one-time link.
import { supabase } from "../supabase";
import { check } from "./core";
import type { CreatorKind, CreatorMedia } from "./creators";

export type ClaimState = "unclaimed" | "sent" | "claimed";
export type AdminClub = { id: string; name: string; slug: string; logo_path: string | null; color: string | null; initials: string; about: string | null; tagline: string | null; category: string; made_by_rally: boolean; events: number;
  state: ClaimState; link: { code: string; expires_at: string; created_at: string } | null; owner: { id: string; full_name: string; email: string | null; at: string | null; by_link: boolean | null } | null };
/** a creator's page as the rally team made it, before they claim it */
export type DraftCreator = { name: string; kind: CreatorKind; handle: string; bio: string | null; price: string | null; area: string | null; photo_path: string | null; media: CreatorMedia[] };
export type AdminCreator = DraftCreator & { id: string; state: ClaimState; link: { code: string; expires_at: string; created_at: string } | null; owner: { id: string; full_name: string; email: string | null; at: string | null } | null };
export type ClaimPreview =
  | { state: "used"; type: "creator"; name: string; mine: boolean; handle: string | null }
  | { state: "ok"; type: "creator"; expires_at: string; same_school: boolean; signed_in: boolean; has_page: boolean; creator: DraftCreator & { school: string; school_id: string } }
  | { state: "gone" } | { state: "expired"; name: string } | { state: "used"; type?: "club"; name: string; org_id: string; mine: boolean }
  | { state: "ok"; type?: "club"; expires_at: string; same_school: boolean; signed_in: boolean;
      org: { id: string; name: string; slug: string; tagline: string | null; about: string | null; logo_path: string | null; color: string | null; initials: string; category: string; school: string; school_id: string };
      events: { id: string; title: string; starts_at: string; location_name: string | null; cover_path: string | null }[] };

const rpc = async <T,>(fn: string, args: Record<string, unknown> = {}) => check(await supabase.rpc(fn, args)) as T;
export const claimPreview = (code: string) => rpc<ClaimPreview>("claim_preview", { code });
export const claimClub = (code: string) => rpc<string>("claim_club", { code });
export const claimCreator = (code: string) => rpc<string>("claim_creator", { code });
export const adminCreators = (school: string, q: string, state: ClaimState | null) => rpc<AdminCreator[]>("admin_creators", { school, q, state });
export const adminCreatorSave = (d: string | null, school: string, patch: Record<string, unknown>) => rpc<string>("admin_creator_save", { d, school, patch });
export const adminCreatorLink = (d: string) => rpc<{ code: string; expires_at: string }>("admin_creator_link", { d });
export const adminCreatorRevoke = (d: string) => rpc<void>("admin_creator_revoke", { d });
export const adminCreatorUndo = (d: string) => rpc<void>("admin_creator_undo", { d });
export const adminCreatorRemove = (d: string) => rpc<void>("admin_creator_remove", { d });
export const adminClubs = (school: string, q: string, state: ClaimState | null) => rpc<AdminClub[]>("admin_clubs", { school, q, state });
export const adminClubCreate = (v: { school: string; name: string; about: string; logo_path: string | null; category: string; tagline: string }) => rpc<string>("admin_club_create", v);
export const adminClubSave = (o: string, patch: Record<string, unknown>) => rpc<void>("admin_club_save", { o, patch });
export const adminClubEvent = (v: { o: string; title: string; starts_at: string; ends_at: string | null; location_name: string; description: string }) => rpc<string>("admin_club_event", v);
export const adminClaimLink = (o: string) => rpc<{ code: string; expires_at: string }>("admin_claim_link", { o });
export const adminClaimRevoke = (o: string) => rpc<void>("admin_claim_revoke", { o });
export const adminClaimUndo = (o: string) => rpc<void>("admin_claim_undo", { o });
export const claimSchools = async () => (check(await supabase.from("schools").select("id,name,short_name").order("name")) ?? []) as { id: string; name: string; short_name: string }[];
export const claimUrl = (code: string) => `https://${process.env.EXPO_PUBLIC_DOMAIN || "rallyu.app"}/claim/${code}`;
