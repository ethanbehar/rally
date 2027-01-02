// The blocks an org's page is built from: what each one is called, what it asks for, and how the app and the website
// both read it. No drawing here (the app draws in components/OrgBlocks.tsx, the website in site/Clubs.web.tsx).
//
// Why blocks and not a free-form website editor: every club page stays good-looking and readable on a phone without
// anyone designing it, the same page works in the app and on the web, and a new officer can pick it up in a minute.
// What makes it feel like a website builder instead: a library of blocks, sub-pages, how each block sits (plain, on a
// card, on the club's colour, on a photo), photo carousels, a banner that cycles, and a background for the whole page.
import type { BlockItem, BlockKind, OrgPage, PageSection } from "./api";
import type { IconName } from "@/components/Icon";

export type BlockMeta = {
  add: string; hint: string; title: string; icon: IconName; group: Group;
  /** what each row asks for: [first line, second, third] */ fields?: [string, string?, string?];
  /** a paragraph above the rows (or the whole block, for text) */ body?: string;
  /** rows have a picture (a face, a logo, a photo) */ itemImg?: "face" | "logo" | "photo";
  /** the block fills itself from the app (upcoming events): nothing to type */ auto?: boolean;
  max?: number;
  /** still drawn, not offered in "add a block" */ legacy?: boolean;
  /** one per page: a second would just repeat it */ once?: boolean;
  /** only on a booking page (a DJ, a tutor…), never offered to a club */ book?: boolean;
  /** rows can also have a link (what the box says) */ itemUrl?: string;
};
export type Group = "top" | "about" | "when" | "people" | "pictures";
export const GROUPS: [Group, string][] = [["top", "the essentials"], ["about", "about the club"], ["when", "when & where"], ["people", "people"], ["pictures", "pictures & video"]];

// 19 to pick from, in five groups. Four older kinds (note, list, contact, spaces) still draw on pages that have them
// but aren't offered any more: note is text with a "from", list is sections, contact is social links, spaces is
// "when & where".
export const BLOCKS: Record<BlockKind, BlockMeta> = {
  // the essentials
  buttons:  { group: "top", add: "big buttons", hint: "your link-in-bio list: sign-ups, dues, merch, the group chat · the first stands out", title: "", icon: "link", fields: ["what it says (e.g. pay spring dues)", "the link"], max: 8 },
  text:     { group: "top", add: "text", hint: "what you do, who it's for · add a name to make it a note from someone", title: "what we do", icon: "list", body: "write a few lines" },
  join:     { once: true, group: "top", add: "how to join", hint: "the steps, and a join button", title: "how to join", icon: "addfriend", fields: ["a step (e.g. come to a meeting)", "a line about it"], body: "anything people should know first (optional)", max: 8 },
  plans:    { once: true, group: "top", add: "dues & prices", hint: "membership tiers and what each includes", title: "membership", icon: "idcard", fields: ["the plan (e.g. full year)", "the price (e.g. $30)", "what it includes"], max: 6 },
  faq:      { group: "top", add: "questions", hint: "do i need experience? what does it cost?", title: "questions people ask", icon: "shrug", fields: ["the question", "the answer"] },
  socials:  { once: true, group: "top", add: "socials", hint: "instagram, tiktok, discord, email · one small row", title: "", icon: "globe", fields: ["a link, @handle or email"], max: 8 },
  // about the club
  pages:    { group: "about", add: "sections", hint: "teams, programs, projects, committees · each opens its own page", title: "what we do", icon: "layers", fields: ["its name (e.g. rock climbing)", "a line about it"], itemImg: "photo", max: 24 },
  stats:    { once: true, group: "about", add: "facts", hint: "120 members · since 1998 · 14 trophies", title: "", icon: "chart", fields: ["the number (e.g. 120)", "what it counts (e.g. members)"], max: 6 },
  timeline: { group: "about", add: "steps & timeline", hint: "how joining works, the semester's plan week by week, or your history", title: "", icon: "flag", fields: ["when or which step (e.g. week 3)", "what happens"] },
  subteams: { once: true, group: "about", add: "teams & committees", hint: "your sub-teams with the time each takes and seats open, so people can pick", title: "where you'd fit", icon: "people", fields: ["the team (e.g. aerodynamics)", "what it does", "time & seats (e.g. 4 hrs a week · 3 open · no experience)"], max: 12 },
  goal:     { once: true, group: "about", add: "fundraising goal", hint: "a progress bar: $3,400 of $5,000 for nationals", title: "help us get there", icon: "dollar", fields: ["what it's for (e.g. flights to nationals)", "raised so far (e.g. 3400)", "the goal (e.g. 5000)"], itemUrl: "where to give (optional)", max: 3 },
  official: { once: true, group: "about", add: "the official stuff", hint: "advisor, constitution, minutes, the school's disclaimer", title: "the official stuff", icon: "shield", fields: ["what it is (e.g. faculty advisor)", "a name, email or link"], body: "a line like \"a registered student organization at…\" (optional)", max: 8 },
  sponsors: { group: "about", add: "partners", hint: "logos of sponsors and who supports you", title: "our partners", icon: "handshake", fields: ["their name", "their website (optional)"], itemImg: "logo", max: 16 },
  // when & where
  apply:    { once: true, group: "top", add: "applications", hint: "open or closed, the deadline, the rounds and an apply button · fills itself", title: "", icon: "idcard", auto: true },
  events:   { once: true, group: "when", add: "upcoming events", hint: "fills itself from your events in rally", title: "coming up", icon: "cal", auto: true },
  hours:    { once: true, group: "when", add: "weekly hours", hint: "tuning hours, the gear room · with \"open now\"", title: "every week", icon: "clock", auto: true },
  meetings: { group: "when", add: "when & where", hint: "meetings, practices, your room or field", title: "when we meet", icon: "pin", fields: ["what (e.g. general meeting)", "when (e.g. tuesdays 7 pm)", "where, and how to find it"] },
  trips:    { group: "when", add: "trips", hint: "where, when, the cost, a sign-up link", title: "trips", icon: "map", fields: ["where (e.g. Killington)", "when (e.g. sat, dec 18)", "cost and details (e.g. $35, bus + lift)"], itemImg: "photo", max: 30 },
  countdown: { once: true, group: "when", add: "countdown", hint: "days until the show, the trip, demo day", title: "", icon: "clock", fields: ["what (e.g. spring show)", "when (e.g. apr 18)"], max: 1 },
  // people
  team:     { group: "people", add: "the team", hint: "officers and leads, with a photo and a line", title: "meet the team", icon: "people", fields: ["their name", "their role", "class and major, or a line (optional)"], itemImg: "face", max: 24 },
  quotes:   { group: "people", add: "what members say", hint: "a line or two from people in the club", title: "", icon: "heart", fields: ["what they said", "who (e.g. maya, sophomore)"], max: 8 },
  // pictures & video
  ticker:   { group: "pictures", legacy: true, add: "moving words", hint: "a line that runs across the page: new singles, tryouts friday", title: "", icon: "megaphone", fields: ["a few words (e.g. tryouts this friday)"], max: 6 },
  stickers: { group: "pictures", legacy: true, add: "stickers", hint: "little stamps stuck on your page: est. 1998, we have snacks", title: "", icon: "star", fields: ["a word or two (e.g. est. 1998)"], max: 5 },
  now:      { once: true, group: "about", add: "right now", hint: "currently: looking for a drummer", title: "", icon: "clock", fields: ["currently…", "what (e.g. looking for a drummer)"], max: 4 },
  past:     { once: true, group: "pictures", add: "past events", hint: "what you've done, with everyone's photos · fills itself, and you can add your own", title: "what we've done", icon: "folder", auto: true, fields: ["what it was (e.g. spring show)", "when (e.g. april 2026)"], itemImg: "photo", max: 24 },
  photos:   { group: "pictures", add: "photos & videos", hint: "pick as many as you like at once · large, or small in threes", title: "photos", icon: "camera", itemImg: "photo", fields: ["a caption (optional)"], max: 30 },
  video:    { group: "pictures", add: "video link", hint: "YouTube, Vimeo, TikTok or an Instagram reel · plays right here", title: "watch", icon: "open" },
  // booking pages: what someone deciding whether to book you looks for
  listen:   { book: true, group: "top", add: "music", hint: "soundcloud, spotify, mixcloud or youtube · plays right here", title: "listen", icon: "music", fields: ["what it is (e.g. spring formal set)", "the link"], max: 6 },
  played:   { book: true, once: true, group: "about", add: "where you've been", hint: "venues, clubs and events you've done", title: "where i've played", icon: "pin", fields: ["the place or club (e.g. river street pub)", "what it was (optional)"], max: 20 },
  goodfor:  { book: true, once: true, group: "about", add: "good for", hint: "formals, bar nights, headshots", title: "good for", icon: "check", fields: ["one thing (e.g. formals)"], max: 12 },
  shows:    { book: true, once: true, group: "when", add: "shows", hint: "fills itself from the events you post", title: "see me next", icon: "cal", auto: true, fields: ["what (e.g. spring formal)", "when (e.g. apr 18, 9 pm)", "where"], max: 20 },
  dates:    { book: true, once: true, group: "when", add: "your dates", hint: "the calendar people pick a date from · tap a day to change it", title: "my dates", icon: "cal", auto: true },
  prices:   { book: true, once: true, group: "when", add: "things to book", hint: "a set price and a time, like a haircut or an hour of calc", title: "book a time", icon: "dollar", auto: true, fields: ["what (e.g. a haircut)", "price (e.g. $25)", "how long (e.g. 45 min)"], max: 20 },
  reviews:  { book: true, once: true, group: "people", add: "reviews", hint: "fills itself from people who booked you", title: "reviews", icon: "star", auto: true, fields: ["what they said", "who (e.g. maya, class of 27)", "where it's from (e.g. google, instagram)"], max: 20 },
  // no longer offered (older pages keep them)
  note:     { group: "top", legacy: true, add: "a note from an officer", hint: "", title: "a note from the president", icon: "chat", body: "what do you want people to know?" },
  list:     { group: "about", legacy: true, add: "parts of the club", hint: "", title: "what's in the club", icon: "layers", fields: ["its name", "a line or two about it"], itemImg: "photo" },
  contact:  { group: "top", legacy: true, add: "how to reach us", hint: "", title: "get in touch", icon: "mail", fields: ["what it is (e.g. email)", "the address or link"] },
  spaces:   { group: "when", legacy: true, add: "our spaces", hint: "", title: "where to find us", icon: "pin", fields: ["the place", "where it is, and when it's open"] },
};
/** the blocks a booking page can use, and the words that change when it's a person and not a club */
export const BOOK_BLOCKS: BlockKind[] = ["listen", "photos", "video", "now", "text", "buttons", "socials", "faq", "stats", "played", "goodfor", "timeline", "sponsors", "shows", "dates", "prices", "quotes", "reviews"];
const BOOK_WORDS: Partial<Record<BlockKind, Partial<BlockMeta>>> = {
  text: { hint: "what you do and how you do it", title: "" }, buttons: { hint: "photos for a flyer, your site, a playlist · the first stands out", fields: ["what it says (e.g. photos for your flyer)", "the link"] },
  faq: { hint: "what do you need from us? do you travel?" }, stats: { hint: "2,500 people · 40 shows · 3 years", fields: ["the number (e.g. 2,500)", "what it counts (e.g. people)"] },
  timeline: { add: "how it works", hint: "what happens after someone books you", title: "how it works" }, sponsors: { add: "worked with", hint: "logos of clubs and places you've worked with", title: "worked with" },
  quotes: { add: "kind words", hint: "a line from someone you've worked with", title: "" },
};
export const metaOf = (k: BlockKind, book?: boolean): BlockMeta => (book && BOOK_WORDS[k] ? { ...BLOCKS[k], ...BOOK_WORDS[k] } : BLOCKS[k]);
export const LOOKS: [NonNullable<PageSection["look"]>, string][] = [["plain", "none"], ["card", "card"], ["tint", "soft colour"], ["color", "full colour"], ["grid", "grid paper"], ["dots", "dotted paper"], ["board", "poster board"], ["photo", "a photo"]];
/** A club's page colour: the app's own deep inks (brown, rose, berry, dusty blue, honey, clay), so nothing clashes. */
export const ACCENTS = ["#4E3A2E", "#722C47", "#722C47", "#566A7C", "#7E5210", "#80522F"];
const OLD_ACCENT: Record<string, string> = { "#c4747a": "#722C47", "#3d7480": "#566A7C", "#2f6e9b": "#566A7C", "#6b5b95": "#722C47", "#5e7a52": "#566A7C", "#8a6d3b": "#7E5210", "#b8623a": "#80522F" };
/** The page colour to draw with, mapping old picks that weren't from the palette. */
export const accentOf = (hex?: string | null) => (hex ? OLD_ACCENT[hex.toLowerCase()] ?? hex : ACCENTS[0]);
export const MAX_BLOCKS = 80, MAX_TABS = 6, MAX_INNER = 30;

/** All the sub-pages, always at least one ("home"); `navTabs` only the ones in the top bar. */
export const tabsOf = (p?: OrgPage | null): { id: string; title: string; inner?: boolean }[] => (p?.tabs?.some((t) => !t.inner) ? p!.tabs! : [{ id: "home", title: "home" }, ...(p?.tabs ?? [])]);
export const navTabs = (p?: OrgPage | null) => tabsOf(p).filter((t) => !t.inner);
/** A "pages" block's card points at its page as url "page:<id>". */
export const pageOfItem = (i: BlockItem) => (i.url?.startsWith("page:") ? i.url.slice(5) : null);
/** Which page holds the card that opens this inner page (to go back to). */
export const parentOf = (p: OrgPage | null | undefined, pageId: string) => {
  const b = (p?.sections ?? []).find((s) => s.kind === "pages" && (s.items ?? []).some((i) => pageOfItem(i) === pageId));
  const tabs = tabsOf(p);
  return b ? (tabs.some((t) => t.id === b.tab) ? b.tab! : navTabs(p)[0].id) : navTabs(p)[0].id;
};
/** The blocks on one sub-page, in order. A block whose tab was deleted shows on the first page. */
export const blocksOn = (p: OrgPage | null | undefined, tab: string) => {
  const tabs = tabsOf(p), first = navTabs(p)[0].id;
  return (p?.sections ?? []).filter((s) => s.kind !== "ticker" && s.kind !== "stickers" && (tabs.some((t) => t.id === s.tab) ? s.tab : first) === tab);
};
/** Does a block have anything to show? (empty ones stay hidden from everyone but officers) */
export const hasContent = (s: PageSection) =>
  BLOCKS[s.kind]?.auto || (s.kind === "video" ? !!s.url && (ownClip(s.url) || !!videoEmbed(s.url)) : !!(s.body ?? "").trim() || (s.items ?? []).some((i) => i.a.trim() || i.img));

/** a clip uploaded to rally, kept as its path instead of a web address */
export const ownClip = (u?: string | null) => !!u && /^[\w-]+\/[\w./-]+\.(mp4|mov|webm|m4v)$/i.test(u);
/** Which network a link is, for the social row. */
export const socialOf = (v: string) => {
  const s = v.trim().toLowerCase();
  const by: [RegExp, string][] = [[/instagram\.com|^@/, "instagram"], [/tiktok\.com/, "tiktok"], [/discord\.(gg|com)/, "discord"], [/linkedin\.com/, "linkedin"], [/youtube\.com|youtu\.be/, "youtube"],
    [/(x|twitter)\.com/, "x"], [/facebook\.com/, "facebook"], [/spotify\.com/, "spotify"], [/github\.com/, "github"], [/groupme\.com/, "groupme"], [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "email"]];
  return by.find(([r]) => r.test(s))?.[1] ?? "website";
};
/** "apr 18", "april 18 2027", "2027-04-18" → the next such day (noon), or null. */
export const countdownTo = (v?: string | null) => {
  const s = (v ?? "").trim(); if (!s) return null;
  let d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(s) ? s + "T12:00:00" : s);
  if (isNaN(+d)) d = new Date(`${s} ${new Date().getFullYear()}`);
  if (isNaN(+d)) return null;
  // "apr 18" with no year: browsers guess 2001. it means the next apr 18
  if (!/\d{4}/.test(s)) { d.setFullYear(new Date().getFullYear()); if (+d < Date.now() - 864e5) d.setFullYear(d.getFullYear() + 1); }
  d.setHours(12, 0, 0, 0);
  return d;
};
export const daysUntil = (d: Date) => Math.ceil((+d - Date.now()) / 864e5);
export const newId = () => Math.random().toString(36).slice(2, 10);
export const newBlock = (kind: BlockKind, tab?: string, title?: string): PageSection => ({
  id: newId(), kind, tab, title: title ?? BLOCKS[kind].title, body: "", look: kind === "quotes" ? "color" : kind === "note" || kind === "plans" ? "card" : "plain",
  layout: kind === "photos" ? "mess" : undefined, items: BLOCKS[kind].fields || BLOCKS[kind].itemImg ? [] : undefined,
});
export const cleanBlock = (s: PageSection): PageSection => ({
  ...s, title: s.title.trim(), body: s.body?.trim() || undefined, by: s.by?.trim() || undefined, url: s.url?.trim() || undefined,
  items: s.items?.filter((i) => i.a.trim() || i.img).map((i): BlockItem => ({ a: i.a.trim(), b: i.b?.trim() || undefined, c: i.c?.trim() || undefined, img: i.img || undefined, url: i.url?.trim() || undefined, ...(i.uid ? { uid: i.uid } : null), ...(i.face ? { face: i.face } : null), ...(i.fmt ? { fmt: i.fmt } : null) })),
});

/** A typed link, email or @handle → something you can open. */
export const linkFor = (v?: string | null) => {
  const s = (v ?? "").trim();
  return /^https?:\/\//i.test(s) ? s : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? `mailto:${s}` : /^@[\w.]+$/.test(s) ? `https://instagram.com/${s.slice(1)}` : /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(s) ? `https://${s}` : null;
};
/** A video link → a player that plays inside rally (YouTube, Vimeo, TikTok, Instagram reels and posts, Loom). Null if
 *  it isn't one we can play in place; then it opens as a link. */
export const playerFor = (u?: string | null) => {
  if (!u) return null;
  const y = /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{6,})/.exec(u); if (y) return `https://www.youtube-nocookie.com/embed/${y[1]}?autoplay=1&playsinline=1&rel=0`;
  const v = /vimeo\.com\/(?:video\/)?(\d+)/.exec(u); if (v) return `https://player.vimeo.com/video/${v[1]}?autoplay=1`;
  const t = /tiktok\.com\/@[\w.-]+\/video\/(\d+)/.exec(u); if (t) return `https://www.tiktok.com/embed/v2/${t[1]}`;
  const ig = /instagram\.com\/(?:p|reel|reels|tv)\/([\w-]+)/.exec(u); if (ig) return `https://www.instagram.com/p/${ig[1]}/embed`;
  const l = /loom\.com\/share\/(\w+)/.exec(u); if (l) return `https://www.loom.com/embed/${l[1]}?autoplay=1`;
  return null;
};
/** The player for a track or set (SoundCloud, Spotify, Mixcloud, YouTube), or null: then it's just a link. */
export const trackPlayer = (url?: string | null): { src: string; height: number } | null => {
  const u = (url ?? "").trim();
  if (/^https:\/\/(www\.|m\.|on\.)?soundcloud\.com\//i.test(u)) return { src: `https://w.soundcloud.com/player/?url=${encodeURIComponent(u)}&color=%234e3a2e&show_comments=false&show_teaser=false`, height: 120 };
  const sp = u.match(/^https:\/\/open\.spotify\.com\/(?:intl-[a-z]+\/)?(track|album|playlist|artist|episode)\/([A-Za-z0-9]+)/i);
  if (sp) return { src: `https://open.spotify.com/embed/${sp[1]}/${sp[2]}`, height: sp[1] === "track" ? 80 : 152 };
  const mx = u.match(/^https:\/\/(?:www\.)?mixcloud\.com(\/[^?#]+)/i);
  if (mx) return { src: `https://player-widget.mixcloud.com/widget/iframe/?hide_cover=1&feed=${encodeURIComponent(mx[1])}`, height: 120 };
  const yt = /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/)|youtu\.be\/)([\w-]{11})/i.exec(u);
  return yt ? { src: `https://www.youtube-nocookie.com/embed/${yt[1]}`, height: 210 } : null;
};
/** A club's page used to keep its main button, video, instagram and gallery in fields of their own, fixed in place.
 *  They're blocks like everything else now: this turns the old fields into blocks, and the next save keeps them so. */
/** the strip of moving words and the stickers are gone (Jan 2): a page that had them is drawn without */
const GONE: BlockKind[] = ["ticker", "stickers"];
export const noStrip = (p: OrgPage): OrgPage => onePage(p.sections?.some((s) => GONE.includes(s.kind)) ? { ...p, sections: p.sections.filter((s) => !GONE.includes(s.kind)) } : p);
/** A club has one page (Jan 2): nobody was pressing the tabs, so what was on the others follows on under the first, in the order
 *  they were. What a card in "sections" opens stays its own small page, and that comes in from the side. */
export const onePage = (p: OrgPage): OrgPage => {
  const tabs = tabsOf(p), nav = tabs.filter((t) => !t.inner); if (nav.length < 2 && !(p.sections ?? []).some((s) => s.tab && !tabs.some((t) => t.id === s.tab))) return p;
  const isIn = (s: PageSection) => tabs.some((t) => t.inner && t.id === s.tab), at = (s: PageSection) => Math.max(0, nav.findIndex((t) => t.id === s.tab)), had = new Map<BlockKind, PageSection>(), out: PageSection[] = [];
  for (const s of (p.sections ?? []).filter((x) => !isIn(x)).map((s, i) => [s, i] as const).sort((a, b) => at(a[0]) - at(b[0]) || a[1] - b[1]).map((x) => x[0])) {
    const first = BLOCKS[s.kind]?.once ? had.get(s.kind) : undefined;
    // one of each of these to a page: the second one's rows join the first
    if (first) { const i = out.indexOf(first), both = { ...first, items: [...(first.items ?? []), ...(s.items ?? [])].slice(0, BLOCKS[s.kind].max ?? 30) }; out[i] = both; had.set(s.kind, both); continue; }
    const one = { ...s, tab: undefined }; had.set(s.kind, one); out.push(one);
  }
  const inner = tabs.filter((t) => t.inner);
  return { ...p, tabs: inner.length ? inner : undefined, sections: [...out, ...(p.sections ?? []).filter(isIn)] };
};
/** The way down a long page: what people come for, as a word each, in the order it's there. A short page doesn't need one. */
const JUMP: Partial<Record<BlockKind, string>> = { events: "events", shows: "shows", join: "join", team: "people", photos: "photos", pages: "what we do", subteams: "teams", trips: "trips", faq: "questions", plans: "dues", meetings: "meetings", prices: "book", dates: "dates", listen: "music", reviews: "reviews" };
export const jumpsOf = (p: OrgPage | null | undefined, skip: BlockKind[] = []) => {
  const on = blocksOn(p, navTabs(p)[0].id).filter((b) => hasContent(b) && !skip.includes(b.kind)); if (on.length < 6) return [];
  const all = on.flatMap((b, i) => (JUMP[b.kind] && on.findIndex((x) => x.kind === b.kind) === i ? [{ id: b.id, title: JUMP[b.kind]!, rank: Object.keys(JUMP).indexOf(b.kind) }] : []));
  const keep = new Set([...all].sort((a, b) => a.rank - b.rank).slice(0, 4)); return all.filter((x) => keep.has(x));
};
/** to that block. it's the same mark in the app, on the website and in the editor */
export const jumpTo = (id: string) => { const el = typeof document === "undefined" ? null : Array.from(document.querySelectorAll<HTMLElement>(`[data-sec="${id}"]`)).find((x) => x.offsetParent); if (el) { el.style.scrollMarginTop = "84px"; el.scrollIntoView({ behavior: "smooth", block: "start" }); } };
/** How long each part can get. Short enough that a card stays a card: a heading is a few words, a row is a line or two, and only
 *  the text block holds a paragraph or so (and past a few lines of that, people press "read more"). Links aren't cut. */
const LONG: Partial<Record<BlockKind, Partial<Record<"a" | "b" | "c", number>>>> = { stats: { a: 10, b: 30 }, now: { a: 24, b: 80 }, goodfor: { a: 30 }, quotes: { a: 220, b: 60 }, reviews: { a: 300, b: 60, c: 40 }, faq: { a: 100, b: 500 }, photos: { a: 80 }, team: { c: 160 }, plans: { b: 24, c: 160 }, timeline: { a: 30, b: 160 }, join: { b: 160 }, pages: { b: 120 }, subteams: { b: 160, c: 80 }, buttons: { a: 40 }, prices: { b: 16, c: 24 } };
const LINKY: BlockKind[] = ["buttons", "listen", "sponsors", "official", "contact", "played"];
export const maxOf = (k: BlockKind, f: string, layout?: string) => f === "title" ? 40 : f === "by" ? 60 : f === "body" ? (layout === "big" ? 120 : k === "text" || k === "note" ? 800 : 240) : f === "url" || (k === "socials" && f === "a") || (f === "b" && LINKY.includes(k)) ? 500 : LONG[k]?.[f as "a"] ?? ({ a: 60, b: 80, c: 160 } as Record<string, number>)[f] ?? 160;
/** how many of a long card's rows the page shows before "see all" */
const FEW: Partial<Record<BlockKind, number>> = { team: 8, photos: 12, past: 6, trips: 4, timeline: 6, subteams: 6, faq: 6, plans: 6, official: 5, played: 8, reviews: 4, meetings: 6, pages: 9, listen: 3 };
/** Past that the rest comes in from the side. One more than fits isn't worth a press, so it just shows. */
export const fewOf = (k: BlockKind, all: number) => { const n = FEW[k]; return n && all > n + 1 ? n : 0; };
export const liftLegacy = (was?: OrgPage | null): OrgPage => {
  if (!was) return {};
  const p = noStrip(was);
  const { cta_label, cta_url, video_url, video_path, instagram, gallery, ...rest } = p;
  if (!cta_label && !cta_url && !video_url && !video_path && !instagram && !gallery?.length) return p;
  const s = [...(p.sections ?? [])];
  const blank = (id: string, kind: BlockKind, more: Partial<PageSection>): PageSection => ({ id, kind, title: "", look: "plain", ...more });
  if (cta_label && cta_url) s.unshift(blank("old-cta", "buttons", { items: [{ a: cta_label, b: cta_url }] }));
  if (video_path) s.push(blank("old-clip", "video", { url: video_path }));
  if (video_url) s.push(blank("old-video", "video", { url: video_url }));
  if (gallery?.length) s.push(blank("old-gallery", "photos", { layout: "grid", items: gallery.map((g) => ({ a: "", img: g })) }));
  if (instagram) {
    const at = s.findIndex((x) => x.kind === "socials"), item = { a: `@${instagram.replace(/^@/, "")}` };
    if (at < 0) s.push(blank("old-ig", "socials", { items: [item] }));
    else if (!(s[at].items ?? []).some((i) => socialOf(i.a) === "instagram")) s[at] = { ...s[at], items: [item, ...(s[at].items ?? [])] };
  }
  return { ...rest, sections: s };
};
/** For the website's inline player (no autoplay); anything else just opens. */
export const videoEmbed = (u?: string | null) => { const p = playerFor(u); return p ? p.replace(/[?&]autoplay=1/, "").replace("?&", "?") : linkFor(u); };
export const youtubeThumb = (u?: string | null) => { const y = /(?:youtube\.com\/(?:watch\?v=|shorts\/)|youtu\.be\/)([\w-]{6,})/.exec(u ?? ""); return y ? `https://img.youtube.com/vi/${y[1]}/hqdefault.jpg` : null; };

/** What people opening a club page look for first, most first: what it is, can I join, when and where and what it costs, what's coming
 *  up; then proof it's real (photos, numbers, the people who run it), the questions that stop someone coming, and how to reach it. */
const FIRST: BlockKind[] = ["apply", "text", "pages", "join", "buttons", "meetings", "hours", "plans", "events", "countdown", "photos", "video", "stats", "past", "trips",
  "team", "subteams", "quotes", "faq", "timeline", "goal", "note", "list", "now", "sponsors", "socials", "contact", "spaces", "official"];
const rank = (k: BlockKind) => { const i = FIRST.indexOf(k); return i < 0 ? FIRST.length : i; };
/** The blocks in that order (ties keep the club's own order). */
export const suggestedOrder = <T extends { kind: BlockKind }>(list: T[]) => list.map((b, i) => [b, i] as const).sort((x, y) => rank(x[0].kind) - rank(y[0].kind) || x[1] - y[1]).map((x) => x[0]);

/** A whole club page to start from: the cards people look for, in that order, and the questions everyone asks. What's left empty isn't
 *  shown to anyone. */
export const starterPage = (): PageSection[] => {
  const b = (kind: BlockKind, more?: Partial<PageSection>): PageSection => ({ ...newBlock(kind), ...more });
  return [b("text"), b("pages"), b("meetings"), b("plans"), b("events"), b("photos"), b("stats"), b("team"),
    b("faq", { items: ["can i join in the middle of the semester?", "do i need experience, or my own gear?", "how much time does it take?", "how do i get in the group chat?"].map((a) => ({ a })) }), b("socials", { layout: "icons" }), b("official")];
};

/** what one more of each is called, on the button inside the block */
export const ONE: Partial<Record<BlockKind, string>> = { past: "past event", listen: "song", played: "place", goodfor: "one", buttons: "link", socials: "link", faq: "question", stats: "fact", timeline: "step", team: "person", quotes: "quote", sponsors: "partner", meetings: "time", trips: "trip", pages: "section", join: "step", plans: "plan", subteams: "team", goal: "goal", official: "line", ticker: "line", stickers: "sticker", now: "line", shows: "show", prices: "thing to book", reviews: "review", contact: "way", spaces: "place", list: "part" };
/** one or two words in an empty box on the page, by field */
const SHORT: Partial<Record<BlockKind, [string, string?, string?]>> = { buttons: ["label", "link"], join: ["step", "detail"], plans: ["plan", "price", "includes"], faq: ["question", "answer"], socials: ["link or @handle"], pages: ["name", "about it"], stats: ["number", "what"], timeline: ["when", "what happens"],
  subteams: ["team", "what it does", "time, seats"], official: ["what", "link or name"], sponsors: ["name", "website"], meetings: ["what", "when", "where"], trips: ["where", "when", "details"], team: ["name", "role", "class and major"], quotes: ["quote", "who"], ticker: ["words"], stickers: ["words"], now: ["currently", "what"],
  listen: ["title", "link"], played: ["venue", "what"], goodfor: ["formals"], shows: ["show", "when", "where"], prices: ["what", "price", "how long"], reviews: ["review", "who", "where from"], contact: ["what", "address"], spaces: ["place", "where"], list: ["name", "about it"], photos: ["caption"] };
export const shortPh = (k: BlockKind, n: number) => SHORT[k]?.[n] ?? "";
