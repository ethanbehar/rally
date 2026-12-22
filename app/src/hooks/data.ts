// React Query hooks + realtime. Keys are short arrays so screens can invalidate each other.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CAMPUS_AT, setCampus } from "@/lib/places";
import * as api from "@/lib/api";
import { supabase } from "@/lib/supabase";
import { useSession } from "./session";

export const useMe = () => {
  const { session } = useSession();
  return useQuery({ queryKey: ["me", session?.user.id], queryFn: api.me, enabled: !!session });
};
export const useSchool = () => useQuery({ queryKey: ["school"], queryFn: api.mySchool, staleTime: 3600_000 });
export const useMyWeek = () => useQuery({ queryKey: ["myWeek"], queryFn: api.myWeek });
export const useDeals = () => useQuery({ queryKey: ["deals"], queryFn: api.deals });
export const useClassSpace = () => useQuery({ queryKey: ["classSpace"], queryFn: api.classSpace, staleTime: 600_000 });
export const useClassBlocks = (userId?: string) => useQuery({ queryKey: ["classBlocks", userId ?? "me"], queryFn: () => api.classBlocks(userId) });
export const useStudySpots = () => useQuery({ queryKey: ["studySpots"], queryFn: api.studySpots, refetchInterval: 60_000 });
export const useListings = (kind: api.Listing["kind"]) => useQuery({ queryKey: ["listings", kind], queryFn: () => api.listings(kind) });
export const useStories = () => useQuery({ queryKey: ["stories"], queryFn: api.stories, refetchInterval: 120_000 });
export const useChatFolders = () => useQuery({ queryKey: ["chatFolders"], queryFn: api.chatFolders });
export const useWrapped = () => useQuery({ queryKey: ["wrapped"], queryFn: api.wrapped });
export const useDailyDrop = () => useQuery({ queryKey: ["dailyDrop"], queryFn: api.dailyDrop });
export const usePhotoOfWeek = () => useQuery({ queryKey: ["photoOfWeek"], queryFn: api.photoOfWeek, staleTime: 600_000 });
export const useFeed = () => useQuery({ queryKey: ["feed"], queryFn: api.feed, refetchInterval: 90_000 });
// Opening something you were just looking at in a list shouldn't show a loading screen: the list already has
// nearly everything the page needs. These start from what's in hand and bring it up to date quietly.
const seed = <T,>(find: () => T | null | undefined) => ({ initialData: (() => find() ?? undefined) as unknown as undefined, initialDataUpdatedAt: 0 });
const inFeed = (qc: ReturnType<typeof useQueryClient>) => (qc.getQueryData<api.FeedItem[]>(["feed"]) ?? []);
export const useEvent = (id: string) => { const qc = useQueryClient(); return useQuery({ queryKey: ["event", id], queryFn: () => api.event(id), ...seed(() => (inFeed(qc).find((i) => i.type === "event" && i.event.id === id) as Extract<api.FeedItem, { type: "event" }> | undefined)?.event) }); };
export const useEventPeople = (id: string) => useQuery({ queryKey: ["event", id, "people"], queryFn: () => api.eventPeople(id) });
export const useOrgs = () => useQuery({ queryKey: ["orgs"], queryFn: api.orgs });
export const useMyOrgs = () => useQuery({ queryKey: ["myOrgs"], queryFn: api.myOrgs });
export const useOrg = (id: string) => useQuery({ queryKey: ["org", id], queryFn: () => api.org(id), enabled: !!id });
export const useFriends = () => useQuery({ queryKey: ["friends"], queryFn: api.friends });
export const useSuggestions = () => useQuery({ queryKey: ["suggestions"], queryFn: api.suggestions });
export const useFriendLinks = () => useQuery({ queryKey: ["friendLinks"], queryFn: api.friendLinks, staleTime: 30_000 });
export const useProfile = (id: string) => useQuery({ queryKey: ["profile", id], queryFn: () => api.profile(id), staleTime: 5 * 60_000 });
/** Get these people's profiles ready ahead of time (one request), so tapping a name opens straight away. */
export function useWarmProfiles(ids: string[], on = true) {
  const qc = useQueryClient();
  const key = ids.slice(0, 80).join(",");
  useEffect(() => {
    if (!on || !key) return;
    const need = key.split(",").filter((id) => !qc.getQueryData(["profile", id]));
    if (!need.length) return;
    let live = true;
    api.profilesMany(need).then((rows) => { if (live) rows.forEach((r) => qc.setQueryData(["profile", r.id], r)); }).catch(() => {});
    return () => { live = false; };
  }, [key, on, qc]);
}
/** What we already know about a person or org from anything on screen (a name and picture), to show while the rest loads. */
export function useKnown(id: string): { name?: string; path?: string | null; square?: boolean } {
  const qc = useQueryClient();
  let hit: any = null;
  const look = (x: any, depth: number) => {
    if (hit || !x || typeof x !== "object" || depth > 5) return;
    if (Array.isArray(x)) { for (const y of x) { look(y, depth + 1); if (hit) return; } return; }
    if (x.id === id && (x.full_name || x.name)) { hit = x; return; }
    for (const k in x) { const v = x[k]; if (v && typeof v === "object") { look(v, depth + 1); if (hit) return; } }
  };
  for (const q of qc.getQueryCache().getAll()) { look(q.state.data, 0); if (hit) break; }
  return hit ? { name: hit.full_name ?? hit.name, path: hit.avatar_path ?? hit.logo_path ?? null, square: !hit.full_name } : {};
}
export const useThreads = () => useQuery({ queryKey: ["threads"], queryFn: api.threads });
export const useThread = (id: string) => { const qc = useQueryClient(); return useQuery({ queryKey: ["thread", id], queryFn: () => api.thread(id), ...seed(() => (qc.getQueryData<api.ThreadRow[]>(["threads"]) ?? []).find((t) => t.id === id)) }); };
export const useTask = (id: string) => { const qc = useQueryClient(); return useQuery({ queryKey: ["task", id], queryFn: () => api.task(id), ...seed(() => (inFeed(qc).find((i) => i.type === "task" && i.task.id === id) as Extract<api.FeedItem, { type: "task" }> | undefined)?.task) }); };
/** Your private nicknames for people, by id. They replace the person's name in your DMs and group chats and in the
 *  chat list, never in orgs (an org shows everyone's real name) and never for anyone else. */
export const useNicknames = () => useQuery({ queryKey: ["nicknames"], queryFn: api.myNicknames, staleTime: 300_000 });
export const useActiveTasks = () => useQuery({ queryKey: ["activeTasks"], queryFn: api.myActiveTasks });
/** You're in the middle of a task you claimed: you can't take another until it's done (the server says the same). */
export function useBusyOnTask() {
  const me = useMe(), tasks = useActiveTasks();
  return !!me.data && (tasks.data ?? []).some((t) => t.claimer_id === me.data!.id && (t.status === "claimed" || t.status === "proof"));
}
export const BUSY_LINE = "finish the task you're on first";
export const usePins = () => useQuery({ queryKey: ["pins"], queryFn: api.pins, refetchInterval: 60_000 });
export const useBalance = () => useQuery({ queryKey: ["balance"], queryFn: api.balance });
export const useLedger = () => useQuery({ queryKey: ["ledger"], queryFn: api.ledger });
export const useNotifications = () => useQuery({ queryKey: ["notifications"], queryFn: api.notifications });
export const useComments = (type: "event" | "post" | "task" | "pin", id: string) =>
  useQuery({ queryKey: ["comments", type, id], queryFn: () => api.comments(type, id), enabled: !!id });
export const useFriendLocations = () => useQuery({ queryKey: ["friendLocations"], queryFn: api.friendLocations, refetchInterval: 30_000 });

export const useIsAdmin = () => useQuery({ queryKey: ["isAdmin"], queryFn: api.isAdmin, staleTime: 600_000 });
export const useModQueue = () => useQuery({ queryKey: ["modQueue"], queryFn: api.modQueue });
export const useModOrgs = () => useQuery({ queryKey: ["modOrgs"], queryFn: api.modPendingOrgs });
export const useOrgRequests = (id: string, on: boolean) => useQuery({ queryKey: ["org", id, "requests"], queryFn: () => api.orgRequests(id), enabled: on });
export const useOrgDues = (id: string) => useQuery({ queryKey: ["org", id, "dues"], queryFn: () => api.orgDues(id) });
export const useOrgAttendance = (id: string, on: boolean) => useQuery({ queryKey: ["org", id, "attendance"], queryFn: () => api.orgAttendance(id), enabled: on });
export const useOrgPoints = (id: string) => useQuery({ queryKey: ["org", id, "points"], queryFn: () => api.orgPoints(id) });
export const useIsEventHost = (id: string) => useQuery({ queryKey: ["event", id, "host"], queryFn: () => api.isEventHost(id) });
export const useShareGroups = () => useQuery({ queryKey: ["shareGroups"], queryFn: api.shareGroups });
export const useServices = () => useQuery({ queryKey: ["services"], queryFn: api.services });
export const useService = (id: string) => useQuery({ queryKey: ["service", id], queryFn: () => api.service(id) });
export const usePoll = (id: string) => useQuery({ queryKey: ["poll", id], queryFn: () => api.poll(id) });
export const useChecklist = (id: string) => useQuery({ queryKey: ["checklist", id], queryFn: () => api.checklist(id) });

/** How close you are to each person (see api.closeness). Kept out of the saved cache: it is a Map, and cheap to redo. */
export function useCloseness(): Map<string, number> {
  const [m, setM] = useState<Map<string, number>>(() => new Map());
  useEffect(() => { let live = true; api.closeness().then((x) => { if (live) setM(x); }).catch(() => {}); return () => { live = false; }; }, []);
  return m;
}

/** The school's place on the map (middle, zoom, areas). Reading it also points every "near campus" sum at this school. */
export function useCampus() {
  const school = useSchool();
  const d = school.data as any;
  return useMemo(() => { setCampus(d); return { lat: CAMPUS_AT.lat, lng: CAMPUS_AT.lng, span: CAMPUS_AT.span, areas: [...CAMPUS_AT.areas] }; }, [d?.lat, d?.lng, d?.map_span, JSON.stringify(d?.areas ?? [])]);   // eslint-disable-line react-hooks/exhaustive-deps
}

let chanSeq = 0;

/** Who is typing in a chat right now (Dec 22), the way Discord shows it. Nothing is stored: each person's app sends a
 *  small "typing" signal on the chat's live channel every couple of seconds while they type, and it lapses after five. */
type Typers = { ch: ReturnType<typeof supabase.channel>; n: number; subs: Set<() => void>; who: Map<string, number> };
const typers = new Map<string, Typers>();
export function useTyping(threadId: string | null | undefined, myId: string) {
  const [ids, setIds] = useState<string[]>([]);
  const last = useRef(0);
  useEffect(() => {
    if (!threadId) return;
    let e = typers.get(threadId);
    if (!e) {
      const who = new Map<string, number>(), subs = new Set<() => void>();
      const ch = supabase.channel("typing:" + threadId, { config: { broadcast: { self: false } } })
        .on("broadcast", { event: "typing" }, (p) => {
          const u = (p.payload as { u?: unknown; stop?: boolean } | undefined)?.u;
          if (typeof u !== "string") return;
          if ((p.payload as { stop?: boolean }).stop) who.delete(u); else who.set(u, Date.now());
          subs.forEach((f) => f());
        }).subscribe();
      e = { ch, n: 0, subs, who }; typers.set(threadId, e);
    }
    const ent = e; ent.n += 1;
    const f = () => { const now = Date.now(); const next = [...ent.who].filter(([u, t]) => now - t < 5000 && u !== myId).map(([u]) => u); setIds((old) => (old.join() === next.join() ? old : next)); };
    ent.subs.add(f);
    const iv = setInterval(f, 1500);
    return () => { clearInterval(iv); ent.subs.delete(f); ent.n -= 1; if (ent.n === 0) { void supabase.removeChannel(ent.ch); typers.delete(threadId); } };
  }, [threadId, myId]);
  const ping = useCallback((stop?: boolean) => {
    const e = threadId ? typers.get(threadId) : null;
    if (!e || !myId) return;
    const now = Date.now();
    if (stop ? !last.current : now - last.current < 2500) return;
    last.current = stop ? 0 : now;
    void e.ch.send({ type: "broadcast", event: "typing", payload: { u: myId, stop: !!stop } });
  }, [threadId, myId]);
  return { ids, ping };
}
/** Messages in a thread, kept live with a realtime subscription. With `read` (the chat itself, not a side panel),
 * the chat counts as read the moment it opens: the list loses its bold and dot right away, before the server answers,
 * and anything that arrives while you're looking at it is read too. */
export function useMessages(threadId: string | null | undefined, read = true) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["messages", threadId], queryFn: () => api.messages(threadId!), enabled: !!threadId });
  useEffect(() => {
    if (!threadId) return;
    const ch = supabase
      .channel("thread:" + threadId + ":" + ++chanSeq)   // its own channel each time: the same chat can be on screen twice (sliding in over its preview)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `thread_id=eq.${threadId}` }, (p) => {
        qc.setQueryData<api.Message[]>(["messages", threadId], (old) => (old?.some((m) => m.id === (p.new as api.Message).id) ? old : [...(old ?? []), p.new as api.Message]));
        if (read) seen();
        else qc.invalidateQueries({ queryKey: ["threads"] });
      })
      // unsends, reactions and poll votes: refetch (these tables carry no thread filter)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "messages", filter: `thread_id=eq.${threadId}` }, () => qc.invalidateQueries({ queryKey: ["messages", threadId] }))
      .on("postgres_changes", { event: "*", schema: "public", table: "message_reactions" }, () => qc.invalidateQueries({ queryKey: ["messages", threadId] }))
      .on("postgres_changes", { event: "*", schema: "public", table: "poll_votes" }, () => qc.invalidateQueries({ queryKey: ["poll"] }))
      .on("postgres_changes", { event: "*", schema: "public", table: "checklist_items" }, () => qc.invalidateQueries({ queryKey: ["checklist"] }))
      .subscribe();
    let timer: ReturnType<typeof setTimeout> | null = null;
    // when i'd last read this chat before this open, kept for the "catch me up" line. Read from the server before the
    // first mark, so it's right however the chat was opened (from a notification the chat list may not be loaded yet).
    let before: Promise<unknown> | null = null;
    function seen() {
      qc.setQueryData<api.ThreadRow[]>(["threads"], (old) => old?.map((t) => (t.id === threadId ? { ...t, unread: false } : t)));
      if (!before) before = api.myLastRead(threadId!).then((v) => qc.setQueryData(["readBefore", threadId], v ?? null)).catch(() => qc.setQueryData(["readBefore", threadId], null));
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        before!.then(() => api.markRead(threadId!)).then(() => { qc.invalidateQueries({ queryKey: ["notifications"] }); qc.invalidateQueries({ queryKey: ["threads"] }); }).catch(() => {});
      }, 250);
    }
    if (read) seen();
    return () => { if (timer) clearTimeout(timer); supabase.removeChannel(ch); if (read) qc.removeQueries({ queryKey: ["readBefore", threadId] }); };
  }, [threadId, qc, read]);
  return q;
}

/** A task's row, kept live (the other person advancing it updates your screen). */
export function useLiveTask(id: string) {
  const qc = useQueryClient();
  const q = useTask(id);
  useEffect(() => {
    const ch = supabase
      .channel("task:" + id + ":" + ++chanSeq)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "tasks", filter: `id=eq.${id}` }, () => {
        qc.invalidateQueries({ queryKey: ["task", id] });
        qc.invalidateQueries({ queryKey: ["activeTasks"] });
        qc.invalidateQueries({ queryKey: ["balance"] });
      })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [id, qc]);
  return q;
}

/** Wrap an api call so success refreshes the given queries. */
export function useAction<A extends unknown[], R>(fn: (...a: A) => Promise<R>, refresh: string[][] = []) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (args: A) => fn(...args),
    onSuccess: () => refresh.forEach((k) => qc.invalidateQueries({ queryKey: k })),
  });
}

export const useMyDateRsvps = () => useQuery({ queryKey: ["myDateRsvps"], queryFn: api.myDateRsvps });
/** Your orgs' events starting within the hour or on now, checked every minute. */
export function useOrgLive() {
  const orgs = useMyOrgs();
  const ids = ((orgs.data ?? []) as any[]).map((m) => m.org?.id).filter(Boolean).sort() as string[];
  return useQuery({ queryKey: ["orgLive", ids.join()], queryFn: () => api.orgLive(ids), enabled: ids.length > 0, refetchInterval: 60_000, staleTime: 50_000 });
}
