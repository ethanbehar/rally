// The answers a group chat asks for the moment an event link lands: how much, what's free, how many spots, by when.
// (From Eventbrite's 2026 Social Study: most people hear about events from friends, and about half need the details
// before they'll commit. So the link itself should answer the questions, and give a reason to answer now.)
// The same wording is used in the link preview (api/preview.js keeps its own copy: it can't import app code), on the
// public event page and in "copy for the group chat".
export type EventFacts = { price: string | null; /** "$16": the price for two, when there is one */ pair_price?: string | null; free_note: string | null; highlights: string[]; bring: string | null; signup: boolean; closes_at: string | null; spots_left: number | null };

/** "by tonight", "by tomorrow", "by fri": only when it's within the week */
export function closesText(iso: string | null, now = Date.now()): string | null {
  if (!iso) return null;
  const t = new Date(iso), ms = t.getTime() - now;
  if (ms <= 0 || ms > 7 * 864e5) return null;
  const today = new Date(now), day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((day(t) - day(today)) / 864e5);
  return days === 0 ? (t.getHours() >= 17 ? "sign up by tonight" : "sign up today") : days === 1 ? "sign up by tomorrow" : `sign up by ${t.toLocaleDateString("en", { weekday: "short" }).toLowerCase()}`;
}

/** the reason to answer now, if there is one: few spots, or sign-ups closing soon */
export function urgency(f: EventFacts | null | undefined): string | null {
  if (!f) return null;
  if (f.spots_left === 0) return "full · join the waitlist";
  if (f.spots_left !== null && f.spots_left <= 10) return `${f.spots_left} spot${f.spots_left === 1 ? "" : "s"} left`;
  return closesText(f.closes_at);
}

/** price and what's free, short: ["$5", "free pizza"] or ["free", "free pizza"] */
export function costBits(f: EventFacts | null | undefined): string[] {
  if (!f) return [];
  const perks = (f.highlights ?? []).filter(Boolean).slice(0, 2);
  // "free" next to "free pizza" reads fine; a paid event leads with its price
  return [f.price, f.pair_price ? `2 for ${f.pair_price}` : null, ...perks].filter((x): x is string => !!x);
}

/** A message that can be forwarded as it is: what, when and where, what it costs, the reason to answer, the link. */
export function groupChatText(e: { title: string; when: string; where?: string | null; going?: number | null }, f: EventFacts | null | undefined, url: string): string {
  const l2 = [e.when, e.where].filter(Boolean).join(" · ");
  const l3 = [...costBits(f), urgency(f), e.going && e.going > 2 ? `${e.going} going` : null].filter(Boolean).join(" · ");
  const l4 = f?.bring ? `bring: ${f.bring}` : "";
  return [e.title, l2, l3, l4, url].filter(Boolean).join("\n");
}
