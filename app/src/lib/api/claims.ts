// Private claim links: the rally team builds a club's page (or a creator's) and hands it to the real person with a one-time link.
import { supabase } from "../supabase";
import { check } from "./core";
import type { OrgPage } from "./orgs";
import type { CreatorKind, CreatorMedia } from "./creators";

export type ClaimState = "unclaimed" | "sent" | "claimed";
export type AdminClub = { id: string; name: string; slug: string; logo_path: string | null; color: string | null; initials: string; about: string | null; tagline: string | null; category: string; made_by_rally: boolean; events: number;
  state: ClaimState; link: { code: string; expires_at: string; created_at: string } | null; owner: { id: string; full_name: string; email: string | null; at: string | null; by_link: boolean | null } | null };
/** a creator's page as the rally team made it, before they claim it */
export type DraftCreator = { name: string; kind: CreatorKind; handle: string; bio: string | null; price: string | null; area: string | null; photo_path: string | null; media: CreatorMedia[]; proof?: string | null; page?: OrgPage };
export type AdminCreator = DraftCreator & { id: string; state: ClaimState; link: { code: string; expires_at: string; created_at: string } | null; owner: { id: string; full_name: string; email: string | null; at: string | null } | null };
export type ClaimPreview =
  | { state: "used"; type: "creator"; name: string; mine: boolean; handle: string | null }
  | { state: "ok"; type: "creator"; expires_at: string; same_school: boolean; signed_in: boolean; /** it was made for somebody else */ not_you?: boolean; has_page: boolean; creator: DraftCreator & { school: string; school_id: string } }
  | { state: "gone" } | { state: "expired"; name: string } | { state: "used"; type?: "club"; name: string; org_id: string; mine: boolean; /** it names you too: come in as an officer */ join?: boolean; signed_in?: boolean }
  | { state: "ok"; type?: "club"; expires_at: string; same_school: boolean; signed_in: boolean; /** it was made for somebody else */ not_you?: boolean;
      org: { id: string; name: string; slug: string; tagline: string | null; about: string | null; logo_path: string | null; color: string | null; initials: string; category: string; page?: OrgPage | null; school: string; school_id: string };
      events: { id: string; title: string; starts_at: string; location_name: string | null; cover_path: string | null }[] };

const rpc = async <T,>(fn: string, args: Record<string, unknown> = {}) => check(await supabase.rpc(fn, args)) as T;
export const claimPreview = (code: string) => rpc<ClaimPreview>("claim_preview", { code });
export const claimClub = (code: string) => rpc<string>("claim_club", { code });
/** "i run this club": asks the rally team for the link. signed in, the name and email come from the account */
export const clubAsk = (club: { id?: string | null; name?: string; school?: string }, v: { name?: string; role: string; email?: string; proof: string; /** a screenshot in their own private folder */ photo?: string | null }) =>
  rpc<boolean>("club_ask", { org: club.id ?? null, club: club.name ?? null, short: club.school ?? null, name_: v.name ?? null, role_: v.role, email_: v.email ?? null, proof_: v.proof, photo_: v.photo ?? null });
export type ClubAsk = { id: string; org_id: string | null; club: string; /** false: a club we don't have yet; saying yes makes its page */ listed: boolean; logo_path: string | null; school: string; name: string; role: string; email: string; at: string; /** they asked from inside the app */ account: boolean; proof_path: string | null; proof: string };
export const adminClubAsks = () => rpc<ClubAsk[]>("admin_club_asks", {});
/** yes, in the app: it's theirs on the spot. only for somebody with an account (the rest are emailed a link) */
export const adminClubAskApprove = (ask: string) => rpc<string>("admin_club_ask_approve", { ask });
export const adminClubAskNo = (ask: string) => rpc<void>("admin_club_ask_no", { ask });
/** makes the link and emails it to them. `sent` false: the email couldn't go, send the link by hand */
export async function adminClubAskYes(ask: string) {
  const { data, error } = await supabase.functions.invoke("claim-mail", { body: { ask } });
  if (error) throw new Error("couldn't send it. try again");
  return data as { code: string; email: string; name: string; club: string; sent: boolean };
}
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

// ---------- who a page is for ----------
export type PagePerson = { email: string; name: string | null; avatar_path: string | null; id: string | null };
export const pagePeople = (kind: "club" | "creator", page: string) => rpc<PagePerson[]>("admin_page_people", { kind, page });
export const pagePersonAdd = (kind: "club" | "creator", page: string, mail: string | null, person: string | null) => rpc<PagePerson[]>("admin_page_person_add", { kind, page, mail, person });
export const pagePersonRemove = (kind: "club" | "creator", page: string, mail: string) => rpc<PagePerson[]>("admin_page_person_remove", { kind, page, mail });

/** where a page's claim stands, for the rally team */
export const adminPageClaim = (kind: "club" | "creator", page: string) => rpc<{ claimed: boolean; code: string | null; expires_at: string | null } | null>("admin_page_claim", { kind, page });

// ---------- who can change a club's page ----------
export type Editor = { id: string | null; email: string | null; name: string; avatar_path: string | null; role: string | null; owner: boolean; waiting: boolean; me: boolean; /** in the club already, and needs the verified check to be an officer */ needs_check?: boolean };
export const orgEditors = (o: string) => rpc<Editor[]>("org_editors", { o });
export const orgEditorAdd = (o: string, u: string | null, mail: string | null) => rpc<"added" | "asked" | "check" | "emailed">("org_editor_add", { o, u, mail });
export const orgEditorRemove = (o: string, u: string | null, mail: string | null) => rpc<void>("org_editor_remove", { o, u, mail });
