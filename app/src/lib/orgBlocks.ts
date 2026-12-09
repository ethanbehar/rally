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
};
export type Group = "basics" | "happening" | "people" | "pictures" | "reach";
export const GROUPS: [Group, string][] = [["basics", "the basics"], ["happening", "what you do"], ["people", "people"], ["pictures", "pictures & video"], ["reach", "getting in touch"]];

export const BLOCKS: Record<BlockKind, BlockMeta> = {
  text:     { group: "basics", add: "text", hint: "what you do, who it's for, your story", title: "what we do", icon: "list", body: "write a few lines" },
  pages:    { group: "basics", add: "sections with their own pages", hint: "activities, projects, teams, committees · each opens its own page", title: "what we do", icon: "layers", fields: ["its name (e.g. rock climbing)", "a line about it"], itemImg: "photo", max: 24 },
  join:     { group: "basics", add: "how to join", hint: "the steps, what it costs, a join button", title: "how to join", icon: "addfriend", fields: ["a step (e.g. come to a meeting)", "a line about it"], body: "anything people should know first (optional)", max: 8 },
  faq:      { group: "basics", add: "questions people ask", hint: "do i need experience? what does it cost?", title: "questions people ask", icon: "shrug", fields: ["the question", "the answer"] },
  note:     { group: "basics", add: "a note from an officer", hint: "a message in someone's own words", title: "a note from the president", icon: "chat", body: "what do you want people to know?" },
  countdown: { group: "happening", add: "a countdown", hint: "days until the show, the trip, demo day", title: "", icon: "clock", fields: ["what (e.g. spring show)", "when (e.g. apr 18)"], max: 1 },
  events:   { group: "happening", add: "upcoming events", hint: "fills itself from your events in rally", title: "coming up", icon: "cal", auto: true },
  hours:    { group: "happening", add: "weekly hours", hint: "tuning hours, the gear room, open studio · with \"open now\"", title: "every week", icon: "clock", auto: true },
  meetings: { group: "happening", add: "when we meet", hint: "weekly meetings, practices, regular trips", title: "when we meet", icon: "clock", fields: ["what", "when (e.g. tuesdays 7 pm)", "where"] },
  list:     { group: "happening", add: "parts of the club", hint: "each team, committee, program or trip", title: "what's in the club", icon: "layers", fields: ["its name", "a line or two about it"], itemImg: "photo" },
  stats:    { group: "happening", add: "a few facts", hint: "120 members · since 1998 · 14 trophies", title: "", icon: "chart", fields: ["the number (e.g. 120)", "what it counts (e.g. members)"], max: 6 },
  trips:    { group: "happening", add: "trips", hint: "where you go, when, what it costs, a sign-up link", title: "trips", icon: "map", fields: ["where (e.g. Killington)", "when (e.g. sat, dec 18)", "cost and details (e.g. $35, bus + lift)"], itemImg: "photo", max: 30 },
  plans:    { group: "basics", add: "membership & prices", hint: "dues, tiers, what each includes", title: "membership", icon: "idcard", fields: ["the plan (e.g. full year)", "the price (e.g. $30)", "what it includes"], max: 6 },
  timeline: { group: "happening", add: "a timeline", hint: "your history, wins, what's planned this year", title: "our story", icon: "flag", fields: ["when (e.g. 2019)", "what happened"] },
  team:     { group: "people", add: "the team", hint: "officers and leads, with a photo and a line", title: "meet the team", icon: "people", fields: ["their name", "their role", "a line about them (optional)"], itemImg: "face", max: 24 },
  quotes:   { group: "people", add: "what members say", hint: "a line or two from people in the club", title: "what members say", icon: "heart", fields: ["what they said", "who (e.g. maya, sophomore)"], max: 8 },
  sponsors: { group: "people", add: "sponsors & partners", hint: "logos of who supports you", title: "our partners", icon: "handshake", fields: ["their name", "their website (optional)"], itemImg: "logo", max: 16 },
  photos:   { group: "pictures", add: "photos", hint: "a swipeable carousel or a grid", title: "photos", icon: "camera", itemImg: "photo", fields: ["a caption (optional)"], max: 20 },
  video:    { group: "pictures", add: "a video", hint: "YouTube, Vimeo or TikTok", title: "watch", icon: "open" },
  socials:  { group: "reach", add: "social links", hint: "instagram, tiktok, discord, linkedin, a website · one row", title: "", icon: "globe", fields: ["a link or @handle"], max: 8 },
  buttons:  { group: "reach", add: "buttons", hint: "sign-up form, store, donate, website", title: "", icon: "link", fields: ["what it says (e.g. buy merch)", "the link"], max: 6 },
  contact:  { group: "reach", add: "how to reach us", hint: "email, instagram, a website, a form", title: "get in touch", icon: "mail", fields: ["what it is (e.g. email)", "the address or link"] },
  spaces:   { group: "reach", add: "our spaces", hint: "a room, a gear locker, a field", title: "where to find us", icon: "pin", fields: ["the place", "where it is, and when it's open"] },
};
export const LOOKS: [NonNullable<PageSection["look"]>, string][] = [["plain", "plain"], ["card", "on a card"], ["color", "on your colour"], ["photo", "on a photo"]];
export const ACCENTS = ["#4E4440", "#C4747A", "#3d7480", "#8A6D3B", "#5E7A52", "#6B5B95", "#B8623A", "#2F6E9B"];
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
  return (p?.sections ?? []).filter((s) => (tabs.some((t) => t.id === s.tab) ? s.tab : first) === tab);
};
/** Does a block have anything to show? (empty ones stay hidden from everyone but officers) */
export const hasContent = (s: PageSection) =>
  BLOCKS[s.kind]?.auto || (s.kind === "video" ? !!videoEmbed(s.url) : !!(s.body ?? "").trim() || (s.items ?? []).some((i) => i.a.trim() || i.img));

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
  if (!/\d{4}/.test(s) && +d < Date.now() - 864e5) d.setFullYear(d.getFullYear() + 1);
  d.setHours(12, 0, 0, 0);
  return d;
};
export const daysUntil = (d: Date) => Math.ceil((+d - Date.now()) / 864e5);
export const newId = () => Math.random().toString(36).slice(2, 10);
export const newBlock = (kind: BlockKind, tab?: string, title?: string): PageSection => ({
  id: newId(), kind, tab, title: title ?? BLOCKS[kind].title, body: "", look: kind === "quotes" ? "color" : kind === "note" || kind === "plans" ? "card" : "plain",
  layout: kind === "photos" ? "carousel" : undefined, items: BLOCKS[kind].fields || BLOCKS[kind].itemImg ? [] : undefined,
});
export const cleanBlock = (s: PageSection): PageSection => ({
  ...s, title: s.title.trim(), body: s.body?.trim() || undefined, by: s.by?.trim() || undefined, url: s.url?.trim() || undefined,
  items: s.items?.filter((i) => i.a.trim() || i.img).map((i): BlockItem => ({ a: i.a.trim(), b: i.b?.trim() || undefined, c: i.c?.trim() || undefined, img: i.img || undefined, url: i.url?.trim() || undefined })),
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
/** For the website's inline player (no autoplay); anything else just opens. */
export const videoEmbed = (u?: string | null) => { const p = playerFor(u); return p ? p.replace(/[?&]autoplay=1/, "").replace("?&", "?") : linkFor(u); };
export const youtubeThumb = (u?: string | null) => { const y = /(?:youtube\.com\/(?:watch\?v=|shorts\/)|youtu\.be\/)([\w-]{6,})/.exec(u ?? ""); return y ? `https://img.youtube.com/vi/${y[1]}/hqdefault.jpg` : null; };
