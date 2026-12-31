// Part of the data layer (see ../api.ts, which re-exports everything here). Split out of one 2,600-line file on Dec 20.
import { matchInterests } from "@/lib/interests";
import { scorer, signals } from "../signals";
import { supabase } from "../supabase";
import type { PinKind } from "../pins";
import { freeFor, myInterests } from "./admin";
import type { Listing } from "./campus";
import { asHost, card, check, dateShown, orgCard, uid } from "./core";
import type { EventDate, EventRow, Pin, Profile, Task } from "./core";
import { classBlocks } from "./money";
import type { ClassBlock } from "./money";
import { byCloseness, closeness, friends } from "./people";


// ---------- feed ----------
/** A peek at the conversation under a card: how many comments, and one worth showing. */
export type Talk = { count: number; top: { name: string; body: string; friend: boolean } | null };
export type FeedItem =
  | { type: "event"; at: string; event: EventRow; saved: string[]; savedIds?: string[]; total: number; mine: "saved" | "going" | null; talk?: Talk; trending?: boolean }
  | { type: "task"; at: string; task: Task }
  | { type: "post"; at: string; post: any; talk?: Talk; trending?: boolean }
  | { type: "update"; at: string; update: any }
  | { type: "listing"; at: string; listing: Listing }
  /** one date of a series, posted on its own as it gets close (on top of the series post) */
  | { type: "date"; at: string; event: EventRow; date: EventDate }
  | { type: "caught"; at: string };

// ---- what you've seen. read once when the app opens and again when you pull to refresh, so the feed doesn't
// reshuffle under your thumb while you scroll; marked in small batches as things pass on screen.
let seenSnap: Set<string> | null = null;
let seenQueue = new Set<string>();
let seenTimer: ReturnType<typeof setTimeout> | null = null;
export const refreshSeen = () => { seenSnap = null; };
export function markSeen(key: string) {
  if (!key || seenSnap?.has(key) && !seenQueue.has(key)) return;
  seenQueue.add(key);
  if (seenTimer) return;
  seenTimer = setTimeout(() => {
    const items = [...seenQueue]; seenQueue = new Set(); seenTimer = null;
    supabase.rpc("mark_seen", { items }).then(() => {}, () => {});
  }, 2500);
}
/** The key an item is remembered by. An event has three moments: announced, a few days out, and the day of. */
export function seenKey(i: FeedItem): string {
  if (i.type === "event") { const h = (new Date(i.event.starts_at).getTime() - Date.now()) / 3600e3; return `event:${i.event.id}${h <= 18 ? ":today" : h <= 72 ? ":soon" : ""}`; }
  if (i.type === "task") return `task:${i.task.id}`;
  if (i.type === "post") return `post:${i.post.id}`;
  if (i.type === "listing") return `listing:${i.listing.id}`;
  if (i.type === "date") return `date:${i.date.id}`;
  return "";
}
type Gate = { on: boolean; people: number; need: number; orgs: string[]; wide: string[] };
/** "how was it?" after an event you went to. 3 loved it · 2 good · 1 meh · 0 skip. */
export type ToRate = { id: string; title: string; cover_path: string | null; host: string | null; starts_at?: string; location_name?: string | null; org?: { id: string; name: string; logo_path: string | null; color: string } | null; host_avatar?: string | null };
export const eventToRate = async () => ((await supabase.rpc("event_to_rate")).data ?? null) as ToRate | null;
export async function howWasIt(id: string, score: 0 | 1 | 2 | 3) {
  check(await supabase.rpc("rate_event", { e: id, s: score }));
  // the older host summary reads a 1–5 number; keep it fed so past and new answers add up together
  if (score) await supabase.from("event_ratings").upsert({ event_id: id, user_id: await uid(), stars: score === 3 ? 5 : score === 2 ? 3 : 1 }, { onConflict: "event_id,user_id" }).then(() => {}, () => {});
}
export const eventFeedbackTotals = async (id: string) => ((await supabase.rpc("event_feedback_totals", { e: id })).data ?? null) as { loved: number; ok: number; no: number } | null;
export const extendTask = async (id: string, hint: string) => check(await supabase.rpc("extend_task", { t: id, hint })) as string;

/** Has this event finished? Its end time if it has one, otherwise two hours after it started. A series with a date
 *  still to come isn't over. */
export function eventOver(e: { starts_at: string; ends_at?: string | null; dates?: { starts_at?: string; ends_at?: string | null }[] | null }, now = Date.now()): boolean {
  const end = e.ends_at ? new Date(e.ends_at).getTime() : new Date(e.starts_at).getTime() + 2 * 3600e3;
  if (end > now) return false;
  return !(e.dates ?? []).some((d) => d.starts_at && new Date(d.ends_at ?? d.starts_at).getTime() + (d.ends_at ? 0 : 2 * 3600e3) > now);
}

export async function feed(): Promise<FeedItem[]> {
  const me_ = await uid();
  const [ev, tasks, posts, updates, fr, sells] = await Promise.all([
    supabase.from("events").select(`*, org:orgs(${orgCard}), host:profiles!events_host_user_id_fkey(${card}), dates:event_dates(*)`)
      .gte("starts_at", new Date(Date.now() - 12 * 3600e3).toISOString()).neq("status", "cancelled").order("starts_at").limit(60),
    supabase.from("tasks").select(`*, poster:profiles!tasks_poster_id_fkey(${card})`).eq("status", "open").order("created_at", { ascending: false }).limit(30),
    supabase.from("posts").select(`*, author:profiles!posts_author_id_fkey(${card}), org:orgs(${orgCard}), event:events(id, starts_at)`).is("deleted_at", null).order("created_at", { ascending: false }).limit(40),
    supabase.from("event_updates").select(`*, event:events(id, title, starts_at, location_name, cover_path, org:orgs(${orgCard}))`).order("created_at", { ascending: false }).limit(20),
    friends(),
    // things for sale or trade from the last five days: they go in the feed like any post, so selling works all year
    // without a market tab that has to look full
    supabase.from("listings").select(`*, seller:profiles!listings_seller_id_fkey(${card}, verified)`).eq("kind", "item").eq("status", "active").gte("created_at", new Date(Date.now() - 5 * 864e5).toISOString()).order("created_at", { ascending: false }).limit(8),
  ]);
  // who saved or is going to the events above. only those events, and your own answers fetched on their own: asking
  // for every RSVP at the school hit the 1000-row cap, so a fresh save could be missing and the card flipped back to
  // unsaved (Dec 11)
  const shows = ((ev.data ?? []) as EventRow[]).map(asHost);   // a creator's show goes by their stage name
  const evIds = ((ev.data ?? []) as { id: string }[]).map((e) => e.id);
  const [othersR, mineR] = evIds.length ? await Promise.all([
    supabase.from("event_rsvps").select("event_id, user_id, status").in("event_id", evIds).neq("status", "not_going").limit(5000),
    supabase.from("event_rsvps").select("event_id, user_id, status").in("event_id", evIds).eq("user_id", me_),
  ]) : [{ data: [] }, { data: [] }];
  const rsvpMap = new Map<string, { event_id: string; user_id: string; status: string }>();
  for (const r of [...((othersR.data ?? []) as any[]), ...((mineR.data ?? []) as any[])]) rsvpMap.set(r.event_id + ":" + r.user_id, r);
  const rsvps = { data: [...rsvpMap.values()] };
  if (!seenSnap) { try { seenSnap = new Set(((await supabase.rpc("my_seen")).data ?? []) as string[]); } catch { seenSnap = new Set(); } }
  const seen = seenSnap;
  let gate: Gate = { on: false, people: 0, need: 0, orgs: [], wide: [] };
  try { const g = (await supabase.rpc("feed_gate")).data as Gate | null; if (g) gate = g; } catch { /* everything to everyone */ }
  // what you're into nudges matching events up the feed (never hides anything)
  const likes = new Map<string, number>();
  try { for (const c of (await myInterests())?.categories ?? []) likes.set(c.name, c.score); } catch { /* the feed works without it */ }
  const top = Math.max(1, ...likes.values());
  let mySaid: string[] = [];
  try { mySaid = (((await supabase.from("profiles").select("interests").eq("id", me_).maybeSingle()).data)?.interests ?? []) as string[]; } catch { /* none */ }
  // and so does being free: events that don't clash with your classes or busy times come up a little sooner
  let blocks: ClassBlock[] = [];
  try { blocks = await classBlocks(me_); } catch { /* no schedule, no nudge */ }
  const lift = (e: EventRow) => {
    const s = likes.get(((e as any).org?.category ?? "") as string) ?? 0;
    // what you said you're into, matched on the event's own words
    const said = mySaid.length ? matchInterests(mySaid, `${e.title ?? ""} ${(e as any).description ?? ""} ${(e as any).org?.name ?? ""}`, (e as any).org?.category).length : 0;
    const hours = (s ? (s / top) * 12 : 0) + (said ? 10 + 4 * Math.min(2, said - 1) : 0) + (blocks.length && freeFor(blocks, e.starts_at, e.ends_at) ? 6 : 0);
    return hours ? new Date(new Date(e.created_at).getTime() + hours * 3600e3).toISOString() : e.created_at;
  };
  const friendIds = new Map(fr.map((f) => [f.id, f.full_name]));
  const byEvent = new Map<string, { saved: string[]; savedIds: string[]; total: number; mine: "saved" | "going" | null }>();
  for (const r of (rsvps.data ?? []) as { event_id: string; user_id: string; status: string }[]) {
    if (r.status === "not_going") continue;
    const e = byEvent.get(r.event_id) ?? { saved: [], savedIds: [], total: 0, mine: null };
    e.total += 1;
    if (r.user_id === me_) e.mine = r.status as "saved" | "going";
    else if (friendIds.has(r.user_id)) { e.saved.push(friendIds.get(r.user_id)!); e.savedIds.push(r.user_id); }
    byEvent.set(r.event_id, e);
  }
  // the friends named on a card are the ones you're closest to, not whoever saved it first
  try {
    const score = await closeness();
    for (const v of byEvent.values()) if (v.savedIds.length > 1) {
      const order = byCloseness(v.savedIds.map((id, i) => ({ id, name: v.saved[i] })), (x) => x.id, score);
      v.savedIds = order.map((x) => x.id); v.saved = order.map((x) => x.name);
    }
  } catch { /* keep the order they saved in */ }
  const mySaved = new Set([...byEvent.entries()].filter(([, v]) => v.mine).map(([k]) => k));
  // ---- a line of the conversation on some cards. one comment shows when a friend said something, or when a few
  // people have (two or more): a lone comment from a stranger isn't a conversation yet.
  const talk = new Map<string, Talk>();
  try {
    const rows = ((await supabase.from("comments").select(`id, target_type, target_id, body, author_id, created_at, author:profiles!comments_author_id_fkey(full_name)`).is("deleted_at", null).is("parent_id", null).in("target_type", ["event", "post"]).order("created_at", { ascending: false }).limit(400)).data ?? []) as any[];
    const by = new Map<string, any[]>();
    for (const r of rows) { const k = r.target_type + ":" + r.target_id; (by.get(k) ?? by.set(k, []).get(k)!).push(r); }
    // likes on those comments: the line under a card is the one people liked most
    const likeN = new Map<string, number>();
    try {
      const ids = rows.map((r: any) => r.id).filter(Boolean);
      if (ids.length) for (const l of ((await supabase.from("comment_likes").select("comment_id").in("comment_id", ids.slice(0, 400))).data ?? []) as { comment_id: string }[]) likeN.set(l.comment_id, (likeN.get(l.comment_id) ?? 0) + 1);
    } catch { /* no likes: newest wins */ }
    const best = (xs: any[]) => [...xs].sort((a, b) => (likeN.get(b.id) ?? 0) - (likeN.get(a.id) ?? 0))[0] ?? null;   // ties keep newest first
    for (const [k, list] of by) {
      // a friend's comment first (their most liked), then anyone's comment with 2+ likes, then the newest once 2+ people are talking
      const others = list.filter((r) => r.author && r.author_id !== me_);
      const pick = best(others.filter((r) => friendIds.has(r.author_id))) ?? best(others.filter((r) => (likeN.get(r.id) ?? 0) >= 2)) ?? (list.length >= 2 ? others[0] ?? null : null);
      talk.set(k, { count: list.length, top: pick ? { name: String(pick.author.full_name).split(" ")[0], body: pick.body, friend: friendIds.has(pick.author_id) } : null });
    }
  } catch { /* cards work without it */ }
  const now = Date.now(), H = 3600e3;
  const myOrgs = new Set(gate.orgs), wide = new Set(gate.wide);
  // what you do in rally (opens, saves, comments, who you follow), what your friends are into, what's catching on
  let sc = scorer();
  try { sc = scorer(await signals()); } catch { /* order by time alone */ }
  // ---- how far it has travelled. on a small campus everything reaches everyone (the gate is off). once it's on,
  // a new event or post starts with the people closest to it and goes campus-wide when it lands with them.
  const close = (orgId: string | null | undefined, cat: string | null | undefined, by: string | null | undefined) =>
    (!!orgId && myOrgs.has(orgId)) || (!!cat && (likes.get(cat) ?? 0) > 0) || by === me_ || (!!by && friendIds.has(by));
  const reaches = (i: FeedItem) => {
    if (!gate.on) return true;
    if (i.type === "event") {
      const e = i.event as any;
      const k = `event:${e.id}`;
      // it leaves its circle three ways: it trends, a friend of yours engages with it, or enough who saw it saved it
      return wide.has(k) || sc.isTrending(k) || sc.friends(k) > 0 || e.org?.kind === "official" || new Date(e.starts_at).getTime() - now < 24 * H || !!i.mine || i.saved.length > 0 || close(e.org_id, e.org?.category, e.host_user_id);
    }
    if (i.type === "post") { const p = i.post, k = `post:${p.id}`; return wide.has(k) || sc.isTrending(k) || sc.friends(k) > 0 || p.org?.kind === "official" || p.kind === "news" || close(p.org_id, p.org?.category, p.author_id); }
    return true;
  };
  // ---- when an event shows. announced: where a new post would be. then it steps back (it's still on campus and
  // the calendar) until about three days out, and again the day of. if you saved it you get reminders, not repeats.
  const eventAt = (e: EventRow, mine: boolean): string | null => {
    const made = new Date(e.created_at).getTime(), until = new Date(e.starts_at).getTime() - now;
    // saving it never sends it further down than it would sit anyway (it used to drop back to when it was posted,
    // so a saved event seemed to vanish from the feed, Dec 11)
    const base = now - made < 48 * H ? lift(e)
      : until <= 18 * H ? new Date(Math.max(made, Math.min(now - 1 * H, new Date(e.starts_at).getTime() - 18 * H))).toISOString()
      : until <= 72 * H ? new Date(Math.max(made, new Date(e.starts_at).getTime() - 72 * H)).toISOString()
      : null;   // the quiet stretch
    if (!mine) return base;
    const l = lift(e);
    return base && base > l ? base : l;
  };
  const fresh: FeedItem[] = [], resting: FeedItem[] = [];
  for (const e of shows) {
    if (eventOver(e)) continue;   // it ended (or started over two hours ago with no end time): it's not "today" any more
    const b = byEvent.get(e.id) ?? { saved: [], savedIds: [], total: 0, mine: null };
    const at = eventAt(e, !!b.mine);
    (at ? fresh : resting).push({ type: "event", at: at ?? e.created_at, event: e, ...b, talk: talk.get("event:" + e.id) });
  }
  // a series isn't penalised for being one post: as each of its dates gets close (5 days out), that date goes out as
  // its own post too, once it's announced (Dec 11)
  for (const e of shows) {
    if ((e.dates?.length ?? 0) < 2) continue;
    for (const d of e.dates!) {
      const st = new Date(d.starts_at).getTime(), until = st - now;
      if (until < -2 * H || until > 5 * 24 * H || !dateShown(d)) continue;
      const made = Math.max(new Date(e.created_at).getTime(), d.announce_at ? new Date(d.announce_at).getTime() : 0);
      const at = until <= 18 * H ? Math.max(made, now - 1 * H) : Math.max(made, st - 5 * 24 * H);
      fresh.push({ type: "date", at: new Date(at).toISOString(), event: e, date: d });
    }
  }
  for (const t of ((tasks.data ?? []) as Task[]).filter((t: any) => t.poster)) {
    if (t.expires_at && new Date(t.expires_at).getTime() < now) continue;   // past its time: it has come down
    // an open task is still news: it counts as posted within the last day while it's open, and as just now once it's
    // due within 18 hours (like an event coming back round), so open tasks don't sink under newer events and posts
    const made = new Date(t.created_at).getTime(), due = (t).due_at ? new Date((t).due_at).getTime() : null;
    // tasks go stale too (Dec 22: the same open ones sat on home for weeks). past its due time, or a week old with
    // nothing coming up, it leaves the feed (it's still under open tasks). and it only counts as "posted today"
    // for its first three days; after that it ranks by its real age
    if (due != null && due < now) continue;
    if (now - made > 7 * 24 * H && (due == null || due - now > 14 * 24 * H)) continue;
    const at = due != null && due - now <= 18 * H && due > now ? Math.max(made, now - 1 * H) : now - made < 3 * 24 * H ? Math.max(made, now - 20 * H) : made;
    fresh.push({ type: "task", at: new Date(at).toISOString(), task: t });
  }
  // recaps of events you went to (going, or checked in): they're yours, so they rank higher and say so on the card
  const recapIds = [...new Set(((posts.data ?? []) as any[]).filter((p) => p.kind === "recap" && p.event_id).map((p) => p.event_id as string))];
  if (recapIds.length) {
    const went = new Set((((await supabase.from("event_rsvps").select("event_id, status, checked_in_at").eq("user_id", me_).in("event_id", recapIds)).data ?? []) as any[])
      .filter((r) => r.status === "going" || r.checked_in_at).map((r) => r.event_id as string));
    for (const p of (posts.data ?? []) as any[]) if (p.kind === "recap" && went.has(p.event_id)) p.went = true;
  }
  // an ordinary post has a week in the feed; after that it lives on the org or the person's page
  // a PSA is news for now: it leaves the feed after two days (it stays on its page and on the poster's profile)
  // posts leave as well: a recap after ten days, anything else after three weeks
  const postAge = (p: any) => now - new Date(p.created_at).getTime();
  for (const p of (posts.data ?? []).filter((p: any) => postAge(p) < (p.kind === "recap" ? 10 : 21) * 24 * H).filter((p: any) => (p.author || p.org) && (!p.interest || mySaid.includes(p.interest) || p.author_id === me_) && !(p.tag === "headsup" && now - new Date(p.created_at).getTime() > 48 * H)) as any[]) (now - new Date(p.created_at).getTime() < 7 * 24 * H ? fresh : resting).push({ type: "post", at: p.created_at, post: p, talk: talk.get("post:" + p.id) });
  for (const u of (updates.data ?? []).filter((u: any) => u.event && mySaved.has(u.event_id)) as any[]) fresh.push({ type: "update", at: u.created_at, update: u });
  for (const l of ((sells).data ?? []) as Listing[]) if (l.seller) fresh.push({ type: "listing", at: l.created_at, listing: l });
  // ---- your order. everything starts at its time (when it was posted, or when an event comes back round) and is
  // moved up by hours for what makes it yours: the org and the person behind it, friends on it, it trending, the kind
  // of thing you use most. orgs you always scroll past drift down a little. nothing is hidden by this.
  for (const i of [...fresh, ...resting]) {
    if (i.type === "event") i.trending = sc.isTrending(`event:${i.event.id}`);
    else if (i.type === "post") i.trending = sc.isTrending(`post:${i.post.id}`);
  }
  const boost = (i: FeedItem): number => {
    if (i.type === "event") {
      const e = i.event, k = `event:${e.id}`;
      return 14 * sc.org(e.org_id) + 10 * sc.person(e.host_user_id) + 18 * sc.trending(k) + 6 * Math.min(3, sc.friends(k)) + 3 * sc.type("event") - 8 * sc.ignored(e.org_id);
    }
    if (i.type === "post") {
      const p = i.post, k = `post:${p.id}`;
      // a post about one of your interests, and a recap (a lot more if you were there), count as yours too (Dec 11:
      // recaps and interest posts all sat at the bottom, under every event that had come back round)
      const said = p.interest && mySaid.includes(p.interest) ? 10 : 0;
      const recap = p.kind === "recap" ? ((p).went ? 24 : 8) : 0;
      return 12 * sc.org(p.org_id) + 10 * sc.person(p.author_id) + 6 * sc.cat(p.org?.category) + 18 * sc.trending(k) + 6 * Math.min(3, sc.friends(k)) + 3 * sc.type("post") - 8 * sc.ignored(p.org_id) + said + recap;
    }
    if (i.type === "task") {
      // tasks don't collect upvotes or friends, so they used to sink under every event and post. what matters for a
      // task is that it's still open, soon and worth it: it rises as its due time gets close and with the pay
      const t = i.task, due = t.due_at ? new Date(t.due_at).getTime() - now : null;
      const soon = due == null ? 0 : due < 0 ? 0 : due < 6 * H ? 16 : due < 24 * H ? 10 : due < 72 * H ? 4 : 0;
      const pay = (t.pay_cents ?? 0) >= 3000 ? 8 : (t.pay_cents ?? 0) >= 1500 ? 5 : (t.pay_cents ?? 0) >= 500 ? 2 : 0;
      return 8 * sc.person(t.poster_id) + 3 * sc.type("task") + soon + pay + 6;
    }
    return 0;
  };
  const rankAt = new Map<FeedItem, number>();
  for (const i of [...fresh, ...resting]) rankAt.set(i, new Date(i.at).getTime() + boost(i) * H);
  // ---- posting a lot doesn't buy a lot of feed (Dec 11), the way Instagram quietly shows less of someone who floods
  // it. per person, by rank: their best thing is untouched, each one after it sinks a little further (8h, then 16h,
  // 24h...). a seller listing their whole closet or a reseller's 30 pairs of shoes: the two best listings stay in the
  // feed, the rest live on their profile and in the marketplace. orgs posting events aren't limited this way (a club's
  // calendar is the point); posts by the same person are.
  {
    const whoOf = (i: FeedItem): string | null => i.type === "listing" ? "u:" + i.listing.seller_id : i.type === "post" ? "u:" + (i.post.author_id ?? "") : i.type === "task" ? "u:" + (i.task).poster_id : null;
    const seenWho = new Map<string, number>();
    const drop = new Set<FeedItem>();
    for (const i of [...fresh, ...resting].sort((a2, b2) => (rankAt.get(b2) ?? 0) - (rankAt.get(a2) ?? 0))) {
      const w = whoOf(i); if (!w || w === "u:") continue;
      const n = (seenWho.get(w) ?? 0) + 1; seenWho.set(w, n);
      if (n > 1) rankAt.set(i, (rankAt.get(i) ?? 0) - 8 * H * (n - 1) * (i.type === "listing" ? 2 : 1));
      if (i.type === "listing" && n > 2) drop.add(i);
    }
    if (drop.size) for (const xs of [fresh, resting]) for (let k = xs.length - 1; k >= 0; k--) if (drop.has(xs[k])) xs.splice(k, 1);
  }
  const byRank = (a: FeedItem, b: FeedItem) => (rankAt.get(b) ?? 0) - (rankAt.get(a) ?? 0);
  // two things from the same org don't sit back to back when something else is close behind
  const spread = (xs: FeedItem[]) => {
    const orgOf = (i: FeedItem) => (i.type === "event" ? (i.event).org_id : i.type === "post" ? i.post.org_id : null) as string | null;
    const out = [...xs];
    for (let n = 1; n < out.length; n++) {
      const o = orgOf(out[n]);
      if (!o || o !== orgOf(out[n - 1])) continue;
      const j = out.findIndex((x, m) => m > n && m <= n + 3 && orgOf(x) !== o);
      if (j > 0) out.splice(n, 0, out.splice(j, 1)[0]);
    }
    return out;
  };
  // a feed that's all events in a row reads like a calendar: after three events, the next thing that isn't one (a post,
  // a recap, a task) moves up, as long as it's within the next six
  const mix = (xs: FeedItem[]) => {
    const out = [...xs];
    let run = 0;
    for (let n = 0; n < out.length; n++) {
      run = out[n].type === "event" ? run + 1 : 0;
      if (run < 3 || n + 1 >= out.length || out[n + 1].type !== "event") continue;
      const j = out.findIndex((x, m) => m > n + 1 && m <= n + 7 && x.type !== "event");
      if (j > 0) { out.splice(n + 1, 0, out.splice(j, 1)[0]); run = 0; }
    }
    return out;
  };
  let list = mix(spread(fresh.filter(reaches).sort(byRank)));
  // a quiet campus still gets a full feed: older things fill in underneath rather than leaving it bare
  if (list.length < 10) list = [...list, ...resting.filter(reaches).sort(byRank).slice(0, 14 - list.length)];
  // ---- new to you first, then a line, then what you've already scrolled past
  const isSeen = (i: FeedItem) => { const k = seenKey(i); return !!k && seen.has(k); };
  // what you've already scrolled past stays under the line for four days, then it's gone (events stay until they happen)
  const madeAt = (i: FeedItem): number => { const x = i as any; const d = x.task?.created_at ?? x.post?.created_at ?? x.listing?.created_at ?? x.update?.created_at; return d ? new Date(d).getTime() : now; };
  const unseen = list.filter((i) => !isSeen(i)), old = list.filter(isSeen).filter((i) => now - madeAt(i) < 4 * 24 * H);
  // there's always a task near the top when any are open: the best one moves up to third if none is in the first five
  const lift3 = (xs: FeedItem[]) => {
    const k = xs.findIndex((i) => i.type === "task");
    if (k > 4) xs.splice(2, 0, xs.splice(k, 1)[0]);
  };
  lift3(unseen.length ? unseen : old);
  return unseen.length && old.length ? [...unseen, { type: "caught", at: "" }, ...old] : unseen.length ? unseen : old;
}

// ---------- comments ----------
export async function comments(type: "event" | "post" | "task" | "pin", id: string) {
  return check(await supabase.from("comments").select(`*, author:profiles!comments_author_id_fkey(${card})`).eq("target_type", type).eq("target_id", id).is("deleted_at", null).order("created_at"));
}
export async function addComment(type: "event" | "post" | "task" | "pin", id: string, body: string, parent?: string) {
  check(await supabase.from("comments").insert({ target_type: type, target_id: id, body, parent_id: parent ?? null, author_id: await uid() }));
}

// ---------- pins ----------
export async function pins() {
  return check(await supabase.from("pins").select(`*, author:profiles!pins_author_id_fkey(${card})`).order("created_at", { ascending: false })) as (Pin & { author: any })[];
}
export async function dropPin(kind: PinKind, body: string, lat: number, lng: number, place?: string, minutes?: number | null, photo?: string | null) {
  return check(await supabase.rpc("drop_pin", { k: kind, text_body: body, plat: lat, plng: lng, place: place ?? null, minutes: minutes ?? null, photo: photo ?? null })) as string;
}
export async function thankPin(id: string) {
  check(await supabase.from("pin_thanks").upsert({ pin_id: id, user_id: await uid() }));
}

// ---------- stories (added in a later database update; quiet until it's applied) ----------
export type Story = { id: string; user_id: string; image_path: string; caption: string | null; place_name: string | null; created_at: string; user?: Pick<Profile, "id" | "full_name" | "avatar_path"> };
/** Live stories from me and my friends, grouped by person, newest people first. */
export async function stories(): Promise<{ user: NonNullable<Story["user"]>; items: Story[] }[]> {
  const r = await supabase.from("stories").select(`*, user:profiles(${card})`).order("created_at");
  if (r.error) return [];
  const by = new Map<string, { user: NonNullable<Story["user"]>; items: Story[] }>();
  for (const st of r.data as Story[]) { if (!st.user) continue; const g = by.get(st.user_id) ?? { user: st.user, items: [] }; g.items.push(st); by.set(st.user_id, g); }
  return [...by.values()].sort((a, b) => b.items[b.items.length - 1].created_at.localeCompare(a.items[a.items.length - 1].created_at));
}
export async function postStory(image_path: string, caption?: string, place_name?: string) {
  check(await supabase.from("stories").insert({ image_path, caption: caption ?? null, place_name: place_name ?? null }));
}
export async function deleteStory(id: string) { check(await supabase.from("stories").delete().eq("id", id)); }
// ---------- the student wishlist ----------
export type WishCat = "academics" | "housing" | "food" | "safety" | "clubs" | "getting around" | "money" | "other";
export type WishStatus = "open" | "adopted" | "in progress" | "done" | "not happening";
export type Wish = { id: string; title: string; body: string | null; category: WishCat; status: WishStatus; at: string; votes: number; voted: boolean; mine: boolean;
  by: { id: string; full_name: string; avatar_path: string | null } | null; adopted_by: { id: string; full_name: string; avatar_path: string | null; label: string }[]; updates: number };
export type WishPage = Omit<Wish, "updates"> & { me_label: string | null; adopted: boolean; updates: { id: string; body: string; status: WishStatus | null; at: string; by: { id: string; full_name: string; avatar_path: string | null; label: string } }[] };
export type SchoolElection = { id: string; race: string; day: string; candidates: number };
export const schoolElections = async () => (check(await supabase.rpc("elections_list")) ?? []) as SchoolElection[];
export const electionSave = async (id: string | null, race: string, day: string) => check(await supabase.rpc("election_save", { id_: id, race_: race, day_: day })) as string;
export const electionDelete = async (id: string) => check(await supabase.rpc("election_delete", { e: id }));
export const wishOfficialRequest = async (election: string | null, office: string | null, note: string) => check(await supabase.rpc("wish_official_request", { election_: election, office_: office, note_: note }));
export const wishOfficialRequests = async () => (check(await supabase.rpc("wish_official_requests_list")) ?? []) as { id: string; full_name: string; avatar_path: string | null; label: string; day: string | null; note: string | null; at: string }[];
export const wishOfficialDecide = async (u: string, ok: boolean) => check(await supabase.rpc("wish_official_decide", { u, ok }));
export const myWishRequest = async () => check(await supabase.rpc("my_wish_request")) as { status: "pending" | "approved" | "declined"; label: string } | null;
export const wishes = async (sort: "top" | "new" | "adopted" | "done") => check(await supabase.rpc("wishes_list", { sort_: sort })) as { me_label: string | null; wishes: Wish[] };
export const wishPage = async (id: string) => check(await supabase.rpc("wish_page", { wid: id })) as WishPage | null;
export const wishPost = async (title: string, body: string, cat: WishCat, anon: boolean) => check(await supabase.rpc("wish_post", { title_: title, body_: body, cat, anon_: anon })) as string;
export const wishVote = async (id: string, on: boolean) => check(await supabase.rpc("wish_vote", { wid: id, on_: on }));
export const wishAdopt = async (id: string, on: boolean, note?: string) => check(await supabase.rpc("wish_adopt", { wid: id, on_: on, note_: note ?? null }));
export const wishUpdate = async (id: string, body: string, status: WishStatus | null) => check(await supabase.rpc("wish_update", { wid: id, body_: body, status_: status }));
export const wishOfficialSet = async (userId: string, label: string, until: string | null) => check(await supabase.rpc("wish_official_set", { u: userId, label_: label, until_: until }));
export const wishOfficials = async () => (check(await supabase.rpc("wish_officials_list")) ?? []) as { id: string; full_name: string; avatar_path: string | null; label: string; until: string | null }[];
export const wishHide = async (id: string) => check(await supabase.rpc("wish_hide", { wid: id }));

// ---------- things to do (the catalog) and challenges ----------
export type ThingCat = "outdoors" | "active" | "food" | "night" | "culture" | "chill" | "seasonal";
export type Thing = { id: string; name: string; category: ThingCat; blurb: string | null; anywhere: boolean; in_season: boolean; seasonal: boolean; fresh: number; people: number; places: number; up: number;
  photo: string | null; place_photo: string | null; voted: boolean; saved: boolean; saved_at?: string | null; done: boolean; friends: { id: string; full_name: string; avatar_path: string | null }[] };
export const thingsCatalog = async () => (check(await supabase.rpc("things_catalog")) ?? []) as Thing[];
export type ThingPage = { id: string; name: string; category: ThingCat; blurb: string | null; anywhere: boolean; months: number[] | null; up: number; voted: boolean; saved: boolean; done: boolean; people: number;
  photos: { id: string; image_path: string; caption: string | null; at: string; place: string | null; place_id: string | null; by: { id: string; full_name: string; avatar_path: string | null } }[];
  places: { id: string; name: string; area: string | null; image_path: string | null; cover: Cover; lat: number | null; lng: number | null; when_text: string | null; up: number; went: number }[];
  challenges: { id: string; title: string; goal: number; unit: string }[] };
export const thingPage = async (id: string) => check(await supabase.rpc("thing_page", { t: id })) as ThingPage | null;
export const thingDo = async (id: string, a: { place_id?: string | null; image_path?: string | null; caption?: string | null; lat?: number | null; lng?: number | null }) =>
  check(await supabase.rpc("thing_do", { t: id, p: a.place_id ?? null, img: a.image_path ?? null, cap: a.caption ?? null, la: a.lat ?? null, ln: a.lng ?? null })) as string;
export const thingAdd = async (name: string, category: ThingCat, blurb: string, anywhere: boolean) => check(await supabase.rpc("thing_add", { name_: name, cat: category, blurb_: blurb, anywhere_: anywhere })) as string;
export const thingVote = async (id: string, on: boolean) => check(await supabase.rpc("thing_vote", { t: id, on_: on }));
export const thingSave = async (id: string, on: boolean) => check(await supabase.rpc("thing_save", { t: id, on_: on }));
export const thingHide = async (id: string) => check(await supabase.rpc("thing_hide", { t: id }));
export type Challenge = { id: string; title: string; blurb: string | null; cover_path: string | null; kind: "days" | "amount" | "count"; goal: number; unit: string; counts: "posts" | "things" | "places" | null; thing_name: string | null;
  starts_at: string | null; ends_at: string | null; sponsor_name: string | null; sponsor_url: string | null; org: { id: string; name: string; logo_path: string | null; color: string | null } | null;
  people: number; done_n: number; joined: boolean; done_at: string | null; mine: number; today: boolean; streak: number; can_backfill: boolean; friends: { id: string; full_name: string; avatar_path: string | null }[] };
export type ChallengePage = Challenge & { can_edit: boolean; log: { day: string; amount: number; note: string | null }[];
  board: { id: string; full_name: string; avatar_path: string | null; n: number; done_at: string | null; friend: boolean }[] };
export const challenges = async () => (check(await supabase.rpc("challenges_list")) ?? []) as Challenge[];
export const challengePage = async (id: string) => check(await supabase.rpc("challenge_page", { cid: id })) as ChallengePage | null;
export const challengeJoin = async (id: string, on: boolean) => check(await supabase.rpc("challenge_join", { cid: id, on_: on }));
export const challengeLog = async (id: string, amount = 1, note?: string, yesterday = false) => check(await supabase.rpc("challenge_log", { cid: id, amount_: amount, note_: note ?? null, yesterday_: yesterday })) as { progress: number; done: boolean; streak: number };
export const challengeSave = async (id: string | null, f: { title: string; blurb: string; kind: Challenge["kind"]; goal: number; unit: string; counts?: string | null; thing_name?: string | null; org_id?: string | null; ends_at?: string | null; cover_path?: string | null }) =>
  check(await supabase.rpc("challenge_save", { cid: id, f })) as string;
export const challengeHide = async (id: string) => check(await supabase.rpc("challenge_hide", { cid: id }));
export const challengesDone = async (userId: string) => (check(await supabase.rpc("challenges_done", { u: userId })) ?? []) as { id: string; title: string; done_at: string }[];

// ---------- recaps: photos from an event, posted afterwards ----------
export async function postRecap(a: { event_id?: string | null; org_id?: string | null; title: string; body?: string; image_paths: string[] }) {
  const me_ = await uid();
  const p = check(await supabase.from("profiles").select("school_id").eq("id", me_).single()) as { school_id: string };
  check(await supabase.from("posts").insert({ school_id: p.school_id, author_id: me_, org_id: a.org_id ?? null, kind: "recap", title: a.title, body: a.body ?? null, image_paths: a.image_paths, event_id: a.event_id ?? null }));
}

// ---------- daily drop + photo of the week (added in a later database update; quiet until it's applied) ----------
export const DROP_PROMPTS = ["best thing you ate on campus this week", "where are you studying tonight", "one event everyone should go to", "your comfort show right now", "best spot on campus nobody knows about", "what are you avoiding doing", "song on repeat", "hot take about the dining hall", "what would you teach a class on", "the last thing that made you laugh", "who should we be following", "what's your friday plan", "one thing you'd change about campus", "what are you proud of this week"];
/** Today's prompt (rotates daily), my answer, and friends' answers once I've answered. */
export async function dailyDrop() {
  // the drop stays out of sight at a school until enough people are active there to answer it (rally's team sets
  // that number; see the admin page). older servers have no such switch and show it as before
  try { const on = await supabase.rpc("feature_on", { k: "drop" }); if (on.data === false) return null; } catch { /* show it */ }
  const now = new Date();
  const me_ = await uid();
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(now);
  // the day's question comes from the list rally's team keeps (the built-in list if that can't be reached)
  const pr = await supabase.rpc("drop_today", { d: day });
  const t = (pr.data ?? null) as { prompt: string; kind: "text" | "scale" | "pick" | "song" | "photo" | "vote"; options: string[] | null; tally: Record<string, number> | null; theme?: string | null } | null;
  const dayOfYear = Math.floor((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(now.getFullYear(), 0, 0)) / 864e5);
  const prompt = t?.prompt || DROP_PROMPTS[dayOfYear % DROP_PROMPTS.length];
  const kind = t?.kind ?? "text", options = t?.options ?? null, tally = t?.tally ?? null, theme = t?.theme ?? null;
  // photo of the week days: the "answers" are this week's photos, friends' first
  const photo = kind === "photo" || kind === "vote" || !!theme ? await Promise.all([potwStatus(), supabase.rpc("potw_friend_entries")]) : null;
  const potw = photo ? { status: photo[0], friends: ((photo[1].data ?? []) as { user_id: string; full_name: string; avatar_path: string | null; image_path: string }[]).filter((f) => f.user_id !== me_)
    .map((f) => ({ user_id: f.user_id, body: f.image_path, user: { id: f.user_id, full_name: f.full_name, avatar_path: f.avatar_path } })) } : null;
  if (kind === "photo" || kind === "vote") return { prompt, kind, options, tally, theme, potw, mine: potw?.status?.mine ?? null, waiting: 0, friends: potw?.friends ?? [] };
  const r = await supabase.from("drop_answers").select(`id, user_id, body, created_at, user:profiles(${card})`).eq("day", day).order("created_at", { ascending: false });
  if (r.error) return null;
  const rows = r.data as any[] as { id?: string; user_id: string; body: string; created_at?: string; user: Pick<Profile, "id" | "full_name" | "avatar_path"> }[];
  const mine = rows.find((x) => x.user_id === me_)?.body ?? null;
  // before you answer, friends' answers are hidden from you. how many are waiting is not
  let waiting = 0;
  let friends = rows.filter((x) => x.user_id !== me_);
  if (!mine) {
    // who has answered is shown (faces and names); what they said stays hidden until you answer
    try {
      const w = ((await supabase.rpc("drop_friends_answered", { d: day })).data ?? []) as { user_id: string; full_name: string; avatar_path: string | null }[];
      waiting = w.length;
      if (w.length) friends = w.map((f) => ({ user_id: f.user_id, body: "answer to read theirs", user: { id: f.user_id, full_name: f.full_name, avatar_path: f.avatar_path } }));
    } catch { try { waiting = Number((await supabase.rpc("drop_friend_count", { d: day })).data) || 0; } catch { /* older server */ } }
  }
  return { prompt, kind, options, tally, theme, potw, mine, waiting, friends };
}
export type DropQueueDay = { day: string; body: string | null; kind: "text" | "scale" | "pick" | "song" | "photo" | "vote"; options: string[] | null; custom: boolean; locked: boolean; answers: number };
export const dropQueue = async () => (check(await supabase.rpc("drop_queue")) ?? []) as DropQueueDay[];
export const dropQueueSwap = async (a: string, b: string) => check(await supabase.rpc("drop_queue_swap", { a, b }));
export const dropQueueSet = async (d: string, b: string, k: string, o: string[] | null, suggestion?: string | null) => check(await supabase.rpc("drop_queue_set", { d, b, k, o, suggestion: suggestion ?? null }));
export const dropQueueReset = async (d: string) => check(await supabase.rpc("drop_queue_reset", { d }));
export const suggestDrop = async (b: string) => check(await supabase.rpc("suggest_drop", { b }));
export type DropSuggestion = { id: string; body: string; by: string; created_at: string; used_on: string | null };
export const dropSuggestions = async () => (check(await supabase.rpc("drop_suggestions_list")) ?? []) as DropSuggestion[];
export const dismissDropSuggestion = async (i: string) => check(await supabase.rpc("drop_suggestion_dismiss", { i }));
export type DropPrompt = { id: string; body: string; kind: "text" | "scale" | "pick" | "song"; options: string[] | null; last: string | null; times: number; answers: number | null };
type Kind = { k: string; n: number; going?: number; claimed_pct?: number; avg_pay?: number };
type Word = { w: string; n: number };
export type ContentInsights = {
  drops: { days: { day: string; body: string; answers: number }[]; top: { body: string; times: number; avg: number }[] };
  potw: { week: string; entries: number; sent: number; album: number; removed: number; voters: number; votes: number }[];
  events: { total: number; kinds: Kind[]; top: { id: string; title: string; going: number; saved: number; comments: number }[]; words: Word[] };
  tasks: { total: number; claimed_pct: number | null; avg_pay: number | null; hours_to_claim: number | null; kinds: Kind[]; words: Word[] };
  posts: { total: number; kinds: Kind[]; top: { id: string; title: string; kind: string; reactions: number; comments: number }[]; words: Word[] };
};
export type Reactions = {
  feedback: { answered: number; skipped: number; loved: number; ok: number; not: number; events: { id: string; title: string; n: number; loved_pct: number }[]; kinds: { k: string; n: number; loved_pct: number }[] };
  posts: { k: string; n: number; reactions: number; comments: number }[]; emoji: { k: string; n: number }[]; shares: { k: string; n: number; people: number }[];
  drop_kinds: { k: string; days: number; avg: number }[]; potw_themes: { k: string; entries: number; voters: number }[];
};
export type GroupInsights = {
  groups: { total: number; new: number; from_chat: number; listed: number; invite_only: number; avg_size: number | null; median_size: number | null;
    sizes: Record<"2-3" | "4-8" | "9-20" | "21+" | "just one", number>; active_week: number; quiet_2wk: number; messages: number; msgs_per_active_week: number | null;
    joins: number; events: number; people_in_one: number; talkers_in_one_pct: number | null; top: { id: string; name: string; listed: boolean; members: number; msgs: number }[] };
  chats: { total: number; new: number; avg_size: number | null; active_week: number; messages: number; turned_into_groups: number };
};
export const groupInsights = async (days: number, school: string | null) => check(await supabase.rpc("group_insights", { days, school })) as GroupInsights;
export const contentReactions = async (days: number, school: string | null) => check(await supabase.rpc("content_reactions", { days, school })) as Reactions;
export const contentInsights = async (days: number, school: string | null) => check(await supabase.rpc("content_insights", { days, school })) as ContentInsights;
export const dropPromptsAdmin = async () => ((check(await supabase.rpc("drop_prompts_admin")) ?? []) as DropPrompt[]);
export const saveDropPrompt = async (id: string | null, body: string, kind: "text" | "scale" | "pick" | "song" = "text", options: string[] | null = null) => check(await supabase.rpc("drop_prompt_save2", { i: id, b: body, k: kind, o: options })) as string;
export const deleteDropPrompt = async (id: string) => check(await supabase.rpc("drop_prompt_delete", { i: id }));
/** how many at your school gave the same answer as you today (null until you've answered) */
export async function dropRarity() {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());
  return ((await supabase.rpc("drop_rarity", { d: day })).data ?? null) as { same: number; total: number } | null;
}
export async function answerDrop(body: string) { check(await supabase.from("drop_answers").insert({ body })); }
// the weekly photo contest: send one in, vote between pairs fri–sun, the winner is next week's banner
export type PotwStatus = { open?: boolean; voting: boolean; entered: boolean; entries: number; my_votes: number; theme?: string | null; mine?: string | null };
export const potwStatus = async () => ((await supabase.rpc("potw_status")).data ?? null) as PotwStatus | null;
export type PotwPairItem = { id: string; image_path: string; author?: string; round?: number; rounds?: number };
export async function potwPair() { const r = await supabase.rpc("potw_pair"); return r.error ? [] : ((r.data ?? []) as PotwPairItem[]); }
export const potwPick = async (winner: string, loser: string) => check(await supabase.rpc("potw_pick", { w: winner, l: loser }));
/** "neither": uses up a pick, gives no one a win, and that pair won't come back. */
export const potwSkip = async (a: string, b: string) => check(await supabase.rpc("potw_skip", { a, b }));
export const potwFlag = async (entry: string) => check(await supabase.rpc("potw_flag", { e: entry }));
export type PotwAdminEntry = { id: string; week: string; image_path: string; source: "sent" | "album"; chosen: boolean; current: boolean; removed: boolean; author: string; wins: number; losses: number };
export const potwAdmin = async () => ((check(await supabase.rpc("potw_admin")) ?? []) as PotwAdminEntry[]);
export const potwChoose = async (entry: string, on: boolean) => check(await supabase.rpc("potw_choose", { e: entry, on_: on }));
export async function photoOfWeek() {
  const r = await supabase.rpc("photo_of_week");
  return r.error ? null : (((r.data ?? []) as { post_id: string; image_path: string; title: string | null; org_name: string | null; author_name: string | null; comments: number }[])[0] ?? null);
}

// ---------- opportunities (added in a later database update; quiet until it's applied) ----------
export const OPP_KINDS = ["job", "research", "internship", "volunteer", "other"] as const;
export type Opportunity = { id: string; org_id: string | null; posted_by: string; kind: (typeof OPP_KINDS)[number]; title: string; who: string; description: string | null; pay: string | null; apply_url: string | null; closes_at: string | null; created_at: string; saved: boolean };
export async function opportunities(): Promise<Opportunity[]> {
  const [r, sv] = await Promise.all([
    supabase.from("opportunities").select("*").order("created_at", { ascending: false }).limit(100),
    supabase.from("opportunity_saves").select("opportunity_id"),
  ]);
  if (r.error) return [];
  const saved = new Set(((sv.data ?? []) as { opportunity_id: string }[]).map((x) => x.opportunity_id));
  return (r.data as any[]).map((o) => ({ ...o, saved: saved.has(o.id) }));
}
export async function createOpportunity(a: { org_id?: string | null; kind: Opportunity["kind"]; title: string; who: string; description?: string; pay?: string; apply_url?: string; closes_at?: string | null }) {
  const me_ = check(await supabase.from("profiles").select("school_id").eq("id", await uid()).single()) as { school_id: string };
  check(await supabase.from("opportunities").insert({ ...a, school_id: me_.school_id }));
}
export async function saveOpportunity(id: string, on: boolean) {
  if (on) check(await supabase.from("opportunity_saves").insert({ opportunity_id: id }));
  else check(await supabase.from("opportunity_saves").delete().eq("opportunity_id", id).eq("user_id", await uid()));
}
export async function deleteOpportunity(id: string) { check(await supabase.from("opportunities").delete().eq("id", id)); }

export const setSchoolBanner = async (path: string | null) => check(await supabase.rpc("set_school_banner", { path }));
// ---------- the local side: places with things to do, and check-ins ----------
export type LocalPlace = { id: string; name: string; category: string; area: string | null; blurb: string | null; kind: string | null; tags: string[]; image_path: string | null; when_text: string | null; lat: number | null; lng: number | null; likes: number; liked: boolean; went: number; been?: number; friends?: { id: string; full_name: string; avatar_path: string | null; activity: string | null; at: string }[]; acts: { id: string; label: string; up: number; mine: boolean }[]; cover?: Cover; rank?: number | null; pop?: number };
/** A student's photo standing in as a place's cover, with who took it. */
export type Cover = { path: string; by: string; by_id: string; at: string } | null;
export type PassportStamp = { id: string; name: string; area: string | null; kind: string | null; place_image: string | null; visits: number; first_at: string; last_at: string; activity: string | null; photo: string | null; caption: string | null; verified: boolean };
export type Passport = { been: (PassportStamp & { last_visit?: string })[]; want: { id: string; name: string; area: string | null; kind: string | null; image_path: string | null; cover?: Cover; saved_at?: string; acts?: { id: string; label: string }[] }[]; total: number; semester: number; of: number };
export const passport = async (userId?: string) => check(await supabase.rpc("passport", { uid: userId ?? null })) as Passport;
export type PassportBoard = { since: string; students: { id: string; full_name: string; avatar_path: string | null; n: number; rank: number }[]; me: { n: number; rank: number | null; of: number }; clubs: { id: string; name: string; logo_path: string | null; color: string | null; n: number; people: number }[] };
export type BucketItem = { id: string; label: string; place_id: string | null; done_at: string | null; created_at: string };
export const bucketOf = async (userId: string) => check(await supabase.from("bucket_items").select("id, label, place_id, done_at, created_at").eq("user_id", userId).order("done_at", { ascending: false, nullsFirst: false }).limit(30)) as BucketItem[];
export const bucket = async () => check(await supabase.from("bucket_items").select("id, label, place_id, done_at, created_at").eq("user_id", await uid()).order("created_at", { ascending: false })) as BucketItem[];
export const addBucket = async (label: string, placeId?: string | null) => check(await supabase.from("bucket_items").insert({ label: label.trim().slice(0, 60), place_id: placeId ?? null }));
export const tickBucket = async (id: string, done: boolean) => check(await supabase.from("bucket_items").update({ done_at: done ? new Date().toISOString() : null }).eq("id", id));
export const dropBucket = async (id: string) => check(await supabase.from("bucket_items").delete().eq("id", id));
export const bucketIdeas = async () => (check(await supabase.rpc("bucket_ideas")) ?? []) as { label: string; place_id: string; image_path: string | null; up: number }[];
export const passportBoard = async () => check(await supabase.rpc("passport_board")) as PassportBoard;
export const localPlaces = async () => (check(await supabase.rpc("local_places")) ?? []) as LocalPlace[];
export const voteAct = async (id: string, on: boolean) => check(await supabase.rpc("vote_act", { a: id, on_: on }));
export const addAct = async (placeId: string, label: string) => check(await supabase.rpc("add_act", { p: placeId, l: label }));
export const placeCheckIn = async (a: { place_id: string; activity?: string | null; image_path?: string | null; caption?: string | null; lat?: number | null; lng?: number | null }) =>
  check(await supabase.rpc("place_check_in", { p: a.place_id, act: a.activity ?? null, img: a.image_path ?? null, cap: a.caption ?? null, la: a.lat ?? null, ln: a.lng ?? null })) as string;
/** Things to do at places around your school, most popular first. */
export type Activity = { id: string; label: string; place_id: string; place: string; area: string | null; kind: string | null; category: string; tags: string[]; image_path: string | null; cover: Cover; when_text: string | null; up: number; voted: boolean; saves: number; went: number; saved: boolean; done: boolean; friends: { full_name: string; avatar_path: string | null }[] };
export const activities = async () => (check(await supabase.rpc("activities_list")) ?? []) as Activity[];
export const saveActivity = async (id: string, on: boolean) => check(await supabase.rpc("save_activity", { a: id, on_: on }));
export type WentNudge = { id: string; name: string; area: string | null; image_path: string | null; cover: Cover; saved_at: string; act: string | null };
export const wentNudges = async () => (check(await supabase.rpc("went_nudges")) ?? []) as WentNudge[];
export const wentLater = async (placeId: string, drop = false) => check(await supabase.rpc("went_later", { p: placeId, drop_: drop }));
/** Your list: everything you want to do that has no date. */
export type ListItem = { id: string; label: string; done_at: string | null; created_at: string; kind: "place" | "activity" | "own"; place_id: string | null; act_id: string | null; place: string | null; area: string | null; image_path: string | null; cover: Cover; stale: boolean; friends: number };
export const myList = async () => (check(await supabase.rpc("my_list")) ?? []) as ListItem[];
export const listCross = async (id: string, on: boolean) => check(await supabase.rpc("list_cross", { i: id, on_: on })) as string | null;
export const listKeep = async (id: string) => check(await supabase.rpc("list_keep", { i: id }));
export type ListMatch = { kind: "place" | "activity"; id: string | null; place_id: string; label: string; place: string; image_path: string | null };
export const listMatch = async (q: string) => (check(await supabase.rpc("list_match", { q })) ?? []) as ListMatch[];
export const suggestIdea = async (label: string) => check(await supabase.from("idea_suggestions").insert({ label: label.trim().slice(0, 60) }));
export type Quest = { id: string; slug: string; title: string; blurb: string | null; cover_path: string | null; verb: "rate" | "visit"; ends_at: string | null; stops: number; mine: number; joined: boolean; people: number; friends: number };
export const quests = async () => (check(await supabase.rpc("quests_list")) ?? []) as Quest[];
export type QuestStop = { id: string; name: string; area: string | null; image_path: string | null; lat: number | null; lng: number | null; cover: Cover; sort: number; my_score: number | null; done: boolean; before: boolean; picks: number; avg: number | null; n: number; friends: { name: string; score: number | null; note: string | null }[] };
export type QuestDetail = { quest: { id: string; slug: string; title: string; blurb: string | null; cover_path: string | null; verb: "rate" | "visit"; ends_at: string | null; starts_at: string }; joined: boolean; people: number; me: number; stops: QuestStop[]; ranking: { id: string; name: string; avg: number; n: number }[]; picks: { id: string; name: string; n: number }[]; my_pick: string | null; board: { id: string; full_name: string; avatar_path: string | null; n: number; friend: boolean; me: boolean }[] };
export const questDetail = async (id: string) => check(await supabase.rpc("quest_detail", { qid: id })) as QuestDetail | null;
export const joinQuest = async (id: string, on: boolean) => check(await supabase.rpc("join_quest", { qid: id, on_: on }));
/** Rate (or reach) a stop. With your location it counts if you're there; otherwise `before` scores it from memory. */
export const questMark = async (id: string, place: string, score: number | null, note: string | undefined, at: { lat: number; lng: number } | null, before = false) =>
  check(await supabase.rpc("quest_mark", { qid: id, p: place, score_: score, note_: note ?? null, la: at?.lat ?? null, ln: at?.lng ?? null, before_: before })) as { here: boolean; far?: number | null; located?: boolean; visit?: string | null };
export const questPick = async (id: string, place: string) => check(await supabase.rpc("quest_pick", { qid: id, p: place }));
// admin: make, edit and delete quests
export type QuestRow = { id: string; school_id: string; slug: string; title: string; blurb: string | null; cover_path: string | null; verb: "rate" | "visit"; starts_at: string; ends_at: string | null; hidden: boolean; created_at: string };
export const adminQuests = async () => (check(await supabase.from("quests").select("*").order("created_at", { ascending: false })) ?? []) as QuestRow[];
export const adminQuestStops = async (id: string) => (check(await supabase.from("quest_stops").select("place_id, sort").eq("quest_id", id).order("sort")) ?? []) as { place_id: string; sort: number }[];
export async function saveQuest(q: Partial<QuestRow>, stops: string[]) {
  const me = await uid();
  const school = (await supabase.from("profiles").select("school_id").eq("id", me).single()).data?.school_id;
  const row = { title: q.title, blurb: q.blurb ?? null, cover_path: q.cover_path ?? null, verb: q.verb ?? "rate", starts_at: q.starts_at ?? new Date().toISOString(), ends_at: q.ends_at ?? null, hidden: !!q.hidden,
    slug: q.slug || (q.title ?? "quest").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) + "-" + Math.random().toString(36).slice(2, 6) };
  const id = q.id ? (check(await supabase.from("quests").update(row).eq("id", q.id).select("id").single()) as { id: string }).id
    : (check(await supabase.from("quests").insert({ ...row, school_id: school }).select("id").single()) as { id: string }).id;
  check(await supabase.from("quest_stops").delete().eq("quest_id", id));
  if (stops.length) check(await supabase.from("quest_stops").insert(stops.map((p, i) => ({ quest_id: id, place_id: p, sort: i + 1 }))));
  return id;
}
export const deleteQuest = async (id: string) => check(await supabase.from("quests").delete().eq("id", id));
export const setPlaceLocation = async (place: string, lat: number, lng: number) => check(await supabase.rpc("admin_set_place_location", { p: place, la: lat, ln: lng }));
export const setVisitPhoto = async (visitId: string, path: string) => check(await supabase.rpc("set_visit_photo", { v: visitId, img: path }));

// ---------- interest pages ----------
export type InterestPage = { people: number; mine: boolean; friends: { id: string; full_name: string; avatar_path: string | null }[]; others: { id: string; full_name: string; avatar_path: string | null; class_year: number | null }[] };
export const interestPage = async (name: string) => check(await supabase.rpc("interest_page", { name })) as InterestPage;
export const interestCounts = async () => ((await supabase.rpc("interest_counts")).data ?? {}) as Record<string, number>;
/** An interest's board: newest first, with how many replies each has. */
export async function interestPosts(name: string) {
  const rows = (check(await supabase.from("posts").select(`*, author:profiles!posts_author_id_fkey(${card})`).eq("interest", name).is("deleted_at", null).order("created_at", { ascending: false }).limit(50)) ?? []) as any[];
  if (rows.length) {
    const cm = ((await supabase.from("comments").select("target_id").eq("target_type", "post").in("target_id", rows.map((r) => r.id)).is("deleted_at", null)).data ?? []) as { target_id: string }[];
    const by = new Map<string, number>(); for (const x of cm) by.set(x.target_id, (by.get(x.target_id) ?? 0) + 1);
    for (const r of rows) r.replies = by.get(r.id) ?? 0;
  }
  return rows;
}
export async function postToInterest(interest: string, title: string, body: string, image?: string | null) {
  const me_ = await uid();
  const p = check(await supabase.from("profiles").select("school_id").eq("id", me_).single()) as { school_id: string };
  return check(await supabase.from("posts").insert({ school_id: p.school_id, author_id: me_, kind: "text", title: title.trim() || null, body: body.trim() || null, interest, image_paths: image ? [image] : [] }).select("id").single()) as { id: string };
}
/** Add an interest to yours, or take it off. */
export async function toggleInterest(name: string, on: boolean) {
  const me_ = await uid();
  const cur = ((check(await supabase.from("profiles").select("interests").eq("id", me_).single()) as any).interests ?? []) as string[];
  if (on && !cur.includes(name) && cur.length >= 8) throw new Error("that's 8 interests · take one off first");
  const next = on ? [...new Set([...cur, name])] : cur.filter((x) => x !== name);
  check(await supabase.from("profiles").update({ interests: next }).eq("id", me_));
  return next;
}
/** Upcoming events at your school, light: for matching to an interest. */
export async function upcomingLite() {
  return ((await supabase.from("events").select("id, title, description, starts_at, cover_path, org:orgs(id, name, category)").gte("starts_at", new Date().toISOString()).neq("status", "cancelled").order("starts_at").limit(150)).data ?? []) as any[];
}
export const setGraduation = async (j: Record<string, unknown>) => { check(await supabase.rpc("set_graduation", { j })); };
export const myCalendarToken = async () => check(await supabase.rpc("my_calendar_token")) as string;

// ---------- free right now ----------
export type FreeNow = { kind: "pin" | "event" | "deal"; id: string; what: string; where: string | null; until: string | null; link: string };
/** Free stuff you can still get: food pins that haven't run out, events with free food, drinks or swag that are on now or
 *  start within two hours, and deals with "free" in them that end today. Soonest to go first. */
export async function freeNow(): Promise<FreeNow[]> {
  const now = new Date(), soon = new Date(now.getTime() + 2 * 3600e3), dayEnd = new Date(now); dayEnd.setHours(23, 59, 59, 999);
  const [p, e, d] = await Promise.all([
    supabase.from("pins").select("id, body, location_name, expires_at").eq("kind", "food").gt("expires_at", now.toISOString()).order("expires_at").limit(10),
    supabase.from("events").select("id, title, starts_at, ends_at, location_name, free_note, status").not("free_note", "is", null).lte("starts_at", soon.toISOString()).gte("starts_at", new Date(now.getTime() - 6 * 3600e3).toISOString()).neq("status", "cancelled").order("starts_at").limit(20),
    supabase.from("deals").select("id, business, title, location_name, ends_at").ilike("title", "%free%").gt("ends_at", now.toISOString()).lte("ends_at", dayEnd.toISOString()).limit(10),
  ]);
  const out: FreeNow[] = [];
  for (const x of (p.data ?? []) as any[]) out.push({ kind: "pin", id: x.id, what: x.body, where: x.location_name, until: x.expires_at, link: `/map?pin=${x.id}` });
  for (const x of (e.data ?? []) as any[]) {
    // on now, or not started yet; an event with no end counts as two hours long
    const end = x.ends_at ? new Date(x.ends_at) : new Date(new Date(x.starts_at).getTime() + 2 * 3600e3);
    if (end <= now) continue;
    out.push({ kind: "event", id: x.id, what: `${x.free_note} · ${x.title}`, where: x.location_name, until: end.toISOString(), link: `/event/${x.id}` });
  }
  for (const x of (d.data ?? []) as any[]) out.push({ kind: "deal", id: x.id, what: `${x.title} · ${x.business}`, where: x.location_name, until: x.ends_at, link: "/deals" });
  return out.sort((a, b) => (a.until ?? "9").localeCompare(b.until ?? "9"));
}

// ---------- "heard about something?" ----------
export type Tip = { id: string; body: string; image_path: string | null; link: string | null; created_at: string; user_id: string | null; by: string | null; avatar_path: string | null };
export type FlyerRead = { ok: boolean; title?: string | null; date?: string | null; time?: string | null; place?: string | null; host?: string | null; details?: string | null };
/** Reads a flyer photo already uploaded to media. { ok: false } when it couldn't (or it isn't a flyer). */
export type AlbumHit = { title: string; artist: string; art: string | null; url: string; year: string | null };
/** Albums by name, for the album on a profile: Spotify's catalog when the app has keys, otherwise Apple's. */
export const musicSearch = async (q: string) => { const { data } = await supabase.functions.invoke("music-search", { body: { q } }); return ((data as { albums?: AlbumHit[] } | null)?.albums ?? []) as AlbumHit[]; };
export const readFlyer = async (path: string): Promise<FlyerRead> => { try { const { data } = await supabase.functions.invoke("read-flyer", { body: { path, today: new Date().toISOString() } }); return (data as FlyerRead) ?? { ok: false }; } catch { return { ok: false }; } };
export const eventsLikeFlyer = async (title: string, day: string | null) => (check(await supabase.rpc("events_like_flyer", { title_: title, day_: day })) ?? []) as { id: string; title: string; starts_at: string; location_name: string | null; cover_path: string | null }[];
export const tipSend = async (body: string, image?: string | null, link?: string | null) => check(await supabase.rpc("tip_send", { body_: body, image_: image ?? null, link_: link ?? null })) as string;
export const tipsList = async () => (check(await supabase.rpc("tips_list")) ?? []) as Tip[];
export const tipClose = async (t: string, ev?: string | null) => check(await supabase.rpc("tip_close", { t, ev: ev ?? null }));
export const spottedCount = async (u: string) => (((await supabase.rpc("spotted_count", { u })).data ?? 0) as number);

// ---------- campus life: regular spots, moments, goals, shoutouts, traditions, borrowing, the first-week quest ----------
export const rj = async <T,>(fn: string, args?: Record<string, unknown>) => (check(await supabase.rpc(fn, args as never)) as T);
export type SpotPerson = { id: string; full_name: string; avatar_path: string | null; friend: boolean };
export const spotsMine = () => rj<{ place: string; key: string; people: SpotPerson[] }[]>("spots_mine").then((x) => x ?? []);
export const spotsPopular = () => rj<{ place: string; n: number }[]>("spots_popular").then((x) => x ?? []);
export const spotSet = (place: string, on: boolean) => rj<void>("spot_set", { place_: place, on_: on });
export type Moment = { id: string; title: string; blurb: string | null; closes_at: string | null; live: boolean; created_at: string; open: boolean; n: number; covers: string[]; /** how many more i can add (30 each) */ left?: number };
export type MomentPhoto = { id: string; image_path: string; caption: string | null; created_at: string; user_id: string; name: string; mine: boolean };
export const momentsList = () => rj<Moment[]>("moments_list").then((x) => x ?? []);
export const momentPhotos = (id: string) => rj<MomentPhoto[]>("moment_photos_list", { m: id }).then((x) => x ?? []);
export const momentAdd = (id: string, path: string, caption?: string | null) => rj<string>("moment_add", { m: id, path_: path, caption_: caption ?? null });
export const momentPhotoRemove = (id: string) => rj<void>("moment_photo_remove", { ph: id });
export const momentSave = (w: { id?: string; title: string; blurb?: string | null; closes_at?: string | null; live?: boolean }) => rj<string>("moment_save", { w });
export const momentDelete = (id: string) => rj<void>("moment_delete", { m: id });
export type Goal = { /** what everyone gets when it is hit */ reward?: string | null; org_id?: string | null; org_name?: string | null; mine?: boolean; id: string; title: string; blurb: string | null; kind: "visits" | "checkins" | "manual"; place: string | null; target: number; count: number; manual_count: number; starts_at: string; ends_at: string | null; live: boolean };
export const goalsList = () => rj<Goal[]>("goals_list").then((x) => x ?? []);
export const goalSave = (w: Partial<Goal> & { title: string; target: number }) => rj<string>("goal_save", { w });
export const goalDelete = (id: string) => rj<void>("goal_delete", { g: id });
export type Shoutout = { id: string; to_name: string; to_where: string | null; body: string; created_at: string; from_id: string; from_name: string; from_path: string | null; mine: boolean; hearts: number; hearted: boolean };
export const shoutoutsList = () => rj<Shoutout[]>("shoutouts_list").then((x) => x ?? []);
export const shoutoutPost = (to: string, where: string | null, body: string) => rj<string>("shoutout_post", { to_name_: to, to_where_: where, body_: body });
export const shoutoutHeart = (id: string) => rj<boolean>("shoutout_heart", { s: id });
export const shoutoutRemove = (id: string) => rj<void>("shoutout_remove", { s: id });
export type Tradition = { id: string; title: string; body: string | null; when_text: string | null; position: number; done: boolean; people: number };
export const traditionsList = () => rj<Tradition[]>("traditions_list").then((x) => x ?? []);
export const traditionMark = (id: string, on: boolean) => rj<void>("tradition_mark", { t: id, on_: on });
export const traditionSave = (w: { id?: string; title: string; body?: string | null; when_text?: string | null }) => rj<string>("tradition_save", { w });
export const traditionDelete = (id: string) => rj<void>("tradition_delete", { t: id });
export type Borrow = { id: string; kind: "need" | "have"; what: string; note: string | null; created_at: string; user_id: string; full_name: string; avatar_path: string | null; mine: boolean; friend: boolean };
export const borrowsList = () => rj<Borrow[]>("borrows_list").then((x) => x ?? []);
export const borrowPost = (kind: "need" | "have", what: string, note?: string | null) => rj<string>("borrow_post", { kind_: kind, what_: what, note_: note ?? null });
export const borrowClose = (id: string) => rj<void>("borrow_close", { b: id });
export const questFirstWeek = (id: string, on: boolean) => rj<void>("quest_first_week", { q: id, on_: on });
export const firstWeekQuest = async () => (((await supabase.rpc("first_week_quest")).data ?? null) as { id: string; title: string; blurb: string | null; stops: number; mine: number } | null);

export const eggFound = (egg: string) => rj<{ first: boolean; rank: number; total: number }>("egg_found", { egg_: egg });
export const eggsMine = async () => (((await supabase.rpc("eggs_mine")).data ?? []) as string[]);

/** Covers of events you went to in the last few months, newest first, for the prints in your recap. */
export async function wrappedPhotos(): Promise<string[]> {
  const me_ = await uid();
  const since = new Date(Date.now() - 150 * 864e5).toISOString();
  const r = await supabase.from("event_rsvps").select("status, event:events(cover_path, starts_at)").eq("user_id", me_).neq("status", "not_going").limit(80);
  const rows = ((r.data ?? []) as any[]).map((x) => x.event).filter((e) => e?.cover_path && e.starts_at >= since && e.starts_at <= new Date().toISOString());
  rows.sort((a, b) => String(b.starts_at).localeCompare(String(a.starts_at)));
  return [...new Set(rows.map((e) => e.cover_path as string))].slice(0, 6);
}

export const taskSpot = async (id: string) => (((await supabase.rpc("task_spot", { t: id })).data ?? null) as string | null);
export const orgGoalSave = (orgId: string, v: { title: string; target: number; count: number; blurb?: string | null; done?: boolean }) => rj<string>("org_goal_save", { o: orgId, title_: v.title, target_: v.target, count_: v.count, blurb_: v.blurb ?? null, done_: v.done ?? false });
