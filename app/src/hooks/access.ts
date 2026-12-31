import { useQuery } from "@tanstack/react-query";
import * as api from "@/lib/api";

/** Before launch, someone who joined through a claim link is "limited": their club's page (or their creator page) and
 *  its events, and nothing else. Everyone else (and everyone, once sign-ups open) gets `limited: false`. */
export function useAccess(enabled = true) {
  const q = useQuery({ queryKey: ["access"], queryFn: api.myAccess, enabled, staleTime: 60_000 });
  return { limited: !!q.data?.limited, /** known for sure to have the whole app */ open: q.data?.limited === false, orgs: q.data?.orgs ?? [], creator: q.data?.creator ?? null, ready: q.isFetched || !enabled, refetch: q.refetch };
}

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
/** May a limited account open this page? Their own club's or creator pages, the event composer, an event's page, and the
 *  few pages everyone needs (the "opens in january" screen, setting up the account, the public ones). */
export function limitedMayOpen(top: string | undefined, second: string | undefined, url: string, orgIds: string[], creator?: string | null) {
  if (!top) return false;
  if (top === "early" || top === "onboarding" || top === "(auth)" || top === "event") return true;
  if (top === "compose") return true;                       // the composer itself only offers an event for their club
  if (top === "creator" || top === "gigs") return !!creator;
  if (top === "c") return !!creator && [`/c/${creator}`, `c/${creator}`, `/@${creator}`].includes(decodeURIComponent(url.split("?")[0]).toLowerCase());
  if (top === "org") {
    if (second === "new") return false;
    const ids = url.match(UUID) ?? [];
    return ids.every((id) => orgIds.includes(id.toLowerCase()));
  }
  return false;
}
