// What Rally learns from what you do, used to put things in your order everywhere: the feed, search, org lists.
// The database works out the numbers (feed_signals, migration 226); this file keeps a copy for ten minutes and turns
// them into one score per thing. Nothing here hides anything: it only changes the order.
import { supabase } from "@/lib/supabase";
import { track } from "@/lib/track";

export type Signals = {
  orgs: Record<string, number>;      // your pull toward each org (opens, saves, comments, follows, membership)
  ignored: Record<string, number>;   // orgs you keep scrolling past without opening anything
  people: Record<string, number>;    // hosts / authors / posters you engage with
  cats: Record<string, number>;      // org categories, from the above
  types: Record<string, number>;     // event / post / task: which kind you use most
  friends: Record<string, number>;   // 'event:<id>' → how many friends saved, upvoted or commented on it lately
  trending: { k: string; people: number; score: number }[];
};
const EMPTY: Signals = { orgs: {}, ignored: {}, people: {}, cats: {}, types: {}, friends: {}, trending: [] };
let cache: Signals | null = null, at = 0, pending: Promise<Signals> | null = null;

export async function signals(fresh = false): Promise<Signals> {
  if (!fresh && cache && Date.now() - at < 10 * 60_000) return cache;
  if (pending) return pending;
  pending = (async () => {
    try { const d = (await supabase.rpc("feed_signals")).data as Signals | null; cache = { ...EMPTY, ...(d ?? {}) }; }
    catch { cache = cache ?? EMPTY; }
    at = Date.now(); pending = null;
    return cache!;
  })();
  return pending;
}
/** The last copy, without waiting (for sorting a list that's already on screen). */
export const signalsNow = () => cache ?? EMPTY;

/** Something you did with one thing: opened it, enlarged its picture, shared it. Feeds your order and what's trending.
 *  key is 'event:<id>', 'post:<id>', 'task:<id>', 'org:<id>' or 'person:<id>'. An open counts once a minute per thing. */
const lastOpen = new Map<string, number>();
export function trackItem(key: string | null | undefined, act: "open" | "enlarge" | "share" | "hide" | "unhide" = "open", from?: string) {
  if (!key || !/^(event|post|task|org|person):[0-9a-f-]{36}$/.test(key)) return;
  if (act === "open") { const t = lastOpen.get(key) ?? 0; if (Date.now() - t < 60_000) return; lastOpen.set(key, Date.now()); }
  track("item", from ? { item: key, act, from } : { item: key, act });
}

const norm = (m: Record<string, number>) => { const top = Math.max(1, ...Object.values(m)); return (k: string | null | undefined) => (k ? (m[k] ?? 0) / top : 0); };

/** One scorer for the whole app. Each part is 0..1-ish; the caller decides how much it moves things. */
export function scorer(s: Signals = signalsNow()) {
  const org = norm(s.orgs), person = norm(s.people), cat = norm(s.cats), type = norm(s.types);
  const trendRank = new Map(s.trending.map((t, i) => [t.k, 1 - i / Math.max(1, s.trending.length)]));
  return {
    org, person, cat, type,
    ignored: (id: string | null | undefined) => (id && s.ignored[id] ? Math.min(1, s.ignored[id] / 10) : 0),
    friends: (k: string) => s.friends[k] ?? 0,
    trending: (k: string) => trendRank.get(k) ?? 0,
    isTrending: (k: string) => trendRank.has(k),
    /** for lists of orgs (search results, directories): how much this org is "yours" */
    orgFit: (o: { id: string; category?: string | null }) => org(o.id) * 2 + cat(o.category) - (s.ignored[o.id] ? 0.3 : 0),
  };
}

/** Keeps the incoming order for ties, so a list sorted by name stays sorted by name among things you've no pull to. */
export function rankBy<T>(list: T[], score: (x: T) => number): T[] {
  return list.map((x, i) => ({ x, i, s: score(x) })).sort((a, b) => b.s - a.s || a.i - b.i).map((r) => r.x);
}
