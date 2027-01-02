import { useWindowDimensions, View } from "react-native";
import { CoverPage, faceOf } from "@/components/Cover";
import { OrgPageBlocks } from "@/components/OrgBlocks";
import { Plain, VibePage } from "@/components/Vibe";
import { Button, T } from "@/components/ui";
import { vibeOf } from "@/lib/vibes";
import { router } from "expo-router";
import { schoolKey } from "@/lib/schoolKey";
import { accentOf, navTabs, linkFor, noStrip, ownClip } from "@/lib/orgBlocks";
// The public club directory for a school, and each club's own page, on the website. Every page is prebuilt from the
// data fetched at build time (so search engines see the names), then refreshed live in the browser.
import { fold, found } from "@/lib/fold";
import Head from "expo-router/head";
import { useEffect, useMemo, useState } from "react";
import { clubAsk } from "@/lib/api/claims";
import { friendlyError, publicUrl, supabase } from "@/lib/supabase";
import SITE from "@/generated/site.json";
import { Go, SiteShell } from "./SiteChrome.web";
import { Flyer, Rise } from "./motion.web";
import { ClubBlocks, HeroBanners, HoursList, BLOCK_CSS, WebCal, type WebEv } from "./ClubBlocks.web";
import type { OrgHours } from "@/lib/api";
import { logOrgClick, logOrgWebView, logShareOpen } from "@/lib/api";
import type { OrgPage } from "@/lib/api";

import { colorKey, fx, inkOn, lightPalette, pastelFor, rad } from "@/lib/theme";
type Built = { short: string; name: string; city: string | null; added?: string; clubs: { slug: string; name: string; tagline: string | null; about: string | null; category: string; unclaimed: boolean }[] };
const BUILT = SITE as unknown as Built[];
export const builtSchool = (k: string) => BUILT.find((s) => schoolKey(s.short) === schoolKey(String(k))) ?? null;
export const builtSchools = () => BUILT;

const CAT: Record<string, string> = { sports: "sports", arts: "arts & music", tech: "tech & engineering", career: "academic & career", culture: "culture & faith", greek: "fraternities & sororities", service: "service", games: "games", campus: "student government", media: "media", interest: "interest" };
const catLabel = (c: string) => (c === "__groups" ? "student groups" : CAT[c] ?? c);
/** The arrow at the end of every row: just the chevron, no stem. */
const Chev = () => <svg className="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9 5l7 7-7 7" /></svg>;
const shortWhen = (iso: string) => new Date(iso).toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric" }).toLowerCase();
const SORORITIES = /\b(alpha chi omega|alpha delta pi|alpha gamma delta|alpha omicron pi|alpha phi|alpha sigma alpha|alpha sigma tau|alpha xi delta|chi omega|delta delta delta|delta gamma|delta phi epsilon|delta zeta|gamma phi beta|kappa alpha theta|kappa delta|kappa kappa gamma|phi mu|phi sigma sigma|pi beta phi|sigma delta tau|sigma kappa|sigma sigma sigma|theta phi alpha|zeta tau alpha|alpha omega epsilon|alpha kappa alpha|delta sigma theta|zeta phi beta|sigma gamma rho|lambda theta alpha|sigma lambda gamma|alpha nu delta)\b|sorority|sisterhood|women/i;
const isSorority = (c: { name: string; tagline: string | null }) => SORORITIES.test(`${c.name} ${c.tagline ?? ""}`);
const isGreek = (c: { category: string; kind?: string }) => c.category === "greek" || c.kind === "greek";
const initials = (n: string) => n.replace(/[^A-Za-z0-9 ]/g, "").split(/\s+/).filter((w) => !/^(of|the|and|at|for|rpi|rensselaer)$/i.test(w)).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || n[0];

const CSS = `
.rs .dirtools { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; margin-bottom: 26px; }
.rs .dirtools input { flex: 1 1 260px; height: 54px; border-radius: 12px; border: 2px solid var(--ink); padding: 0 16px; font: inherit; font-size: 17px; background: var(--card); color: var(--ink); }
.rs .cats { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 34px; }
.rs .cats button { height: 36px; padding: 0 14px; border-radius: 10px; border: 2px solid rgba(78,68,64,0.25); background: transparent; color: var(--ink); font: inherit; font-family: Figtree_700Bold, Figtree, sans-serif; font-size: 14px; cursor: pointer; }
.rs .cats button[aria-pressed="true"] { background: var(--ink); color: var(--paper); border-color: var(--ink); }
.rs .letter { font-family: RallyDisplay, sans-serif; font-weight: 900; font-size: 44px; letter-spacing: -0.04em; margin: 34px 0 6px; color: #b4a294; }
.rs .clubrow { display: grid; grid-template-columns: 52px minmax(0, 1fr) auto; gap: 16px; align-items: center; padding: 12px 4px; border-bottom: 1px solid #e3d6c8; text-decoration: none; }
.rs .clubrow:hover .cn { text-decoration: underline; text-decoration-thickness: 2px; text-underline-offset: 4px; }
.rs .badge { width: 52px; height: 52px; border-radius: 14px; display: flex; align-items: center; justify-content: center; font-family: RallyDisplay, sans-serif; font-weight: 900; font-size: 18px; overflow: hidden; }
.rs .badge img { width: 100%; height: 100%; object-fit: cover; }
.rs .cn { font-family: Figtree_700Bold, Figtree, sans-serif; font-size: 18px; }
.rs .cm { display: block; font-size: 14.5px; color: #6b5d55; }
.rs .cr { font-size: 14px; color: #6b5d55; white-space: nowrap; }
.rs .club-hero { position: relative; border-radius: 14px; overflow: hidden; min-height: 240px; display: flex; align-items: flex-end; padding: 24px; margin-bottom: 30px; }
.rs .club-hero img.bn { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.rs .club-hero::after { content: ""; position: absolute; inset: 0; background: linear-gradient(transparent 35%, rgba(40,24,12,0.55)); }
.rs .club-hero .in { position: relative; z-index: 1; display: flex; gap: 18px; align-items: flex-end; color: #fffdf6; }
.rs .club-hero .badge { width: 84px; height: 84px; border-radius: 22px; font-size: 28px; color: var(--ink); border: 4px solid #fffdf6; }
.rs .club-hero h1 { font-size: clamp(36px, 5vw, 60px); color: #fffdf6; }
.rs .quick { display: flex; flex-direction: column; gap: 10px; max-width: 620px; margin: -8px auto 36px; }
.rs .quick a.q { display: flex; align-items: center; justify-content: center; min-height: 56px; padding: 0 20px; border-radius: 16px; background: var(--card); border: 1px solid #e8dccd; color: var(--ink); text-decoration: none; font-family: Figtree_700Bold, Figtree, sans-serif; font-size: 17px; text-align: center; }
.rs .quick a.q.main { background: var(--ink); color: #fffdf6; border-color: var(--ink); }
.rs .club-grid { display: grid; grid-template-columns: minmax(0, 1fr) 300px; gap: 48px; align-items: start; }
.rs .club-grid aside { position: sticky; top: 20px; display: flex; flex-direction: column; gap: 12px; padding: 20px; border-radius: 20px; background: var(--card); border: 1px solid #e8dccd; }
.rs .club-about { font-size: 19px; line-height: 1.6; color: #4E3A2E; white-space: pre-wrap; }
.rs .club-sec { margin-top: 40px; }
.rs .club-sec h2 { font-size: 36px; margin-bottom: 16px; }
.rs .ev { display: grid; grid-template-columns: 64px minmax(0, 1fr); gap: 14px; align-items: center; padding: 10px 0; border-bottom: 1px solid #e3d6c8; text-decoration: none; }
.rs .ev img, .rs .ev .ph { width: 64px; height: 64px; border-radius: 12px; object-fit: cover; background: var(--kraft); }
.rs .gal { display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 10px; }
.rs .gal img { width: 100%; aspect-ratio: 1; object-fit: cover; border-radius: 12px; }
.rs .lnk { display: block; padding: 12px 14px; border-radius: 12px; border: 2px solid rgba(78,68,64,0.2); text-decoration: none; font-family: Figtree_700Bold, Figtree, sans-serif; margin-bottom: 8px; }
.rs .catsec { margin-bottom: 46px; }
.rs .cath { font-size: clamp(32px, 8.6vw, 52px); margin-bottom: 16px; flex-wrap: wrap; display: flex; align-items: baseline; gap: 14px; }
.rs .cath span { font-family: Figtree_700Bold, Figtree, sans-serif; font-size: 14px; letter-spacing: 0; color: var(--blueInk); }
.rs .clubrow.live .cn { font-size: 19px; }
.rs .dot { display: inline-block; width: 8px; height: 8px; border-radius: 4px; background: var(--blueInk); margin-right: 7px; vertical-align: 1px; }
.rs .cr { color: var(--blueInk); font-family: Figtree_700Bold, Figtree, sans-serif; }
.rs .sharedby { display: flex; align-items: center; gap: 10px; margin: -12px 0 22px; font-size: 16px; color: #4E3A2E; }
.rs .sharedby img { width: 30px; height: 30px; border-radius: 15px; object-fit: cover; }
.rs .subclub { padding-left: 34px; border-left: 3px solid #e3d6c8; margin-left: 24px; }
.rs .listed { margin-top: 10px; opacity: 0.78; }
.rs .listed .badge { width: 40px; height: 40px; font-size: 14px; border-radius: 11px; filter: saturate(0.4); }
.rs .listed .clubrow { grid-template-columns: 40px minmax(0, 1fr) auto; padding: 8px 4px; }
.rs .listed .cn { font-size: 16px; font-family: Figtree_500Medium, Figtree, sans-serif; }
.rs .lh { font-size: 13.5px; color: #7a6d66; margin: 6px 0 2px; }
.rs .morebtn { margin-top: 8px; background: transparent; border: 0; font: inherit; font-family: Figtree_700Bold, Figtree, sans-serif; font-size: 14.5px; color: var(--ink); text-decoration: underline; text-underline-offset: 4px; cursor: pointer; padding: 6px 0; }
.rs .onrally { padding: 0; margin-bottom: 8px; }
.rs .unclaimed { padding: 18px; border-radius: 18px; border: 2px dashed rgba(78,68,64,0.35); }
.rs .chev { flex: none; width: 18px; height: 18px; color: #9a8a80; }
.rs .clubrow { grid-template-columns: 52px minmax(0, 1fr) auto 18px; }
.rs .listed .clubrow { grid-template-columns: 40px minmax(0, 1fr) auto 18px; }
.rs .cards { display: grid; width: 100%; align-self: stretch; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 16px; margin-top: 6px; }
.rs .card { position: relative; display: flex; flex-direction: column; border-radius: 14px; overflow: hidden; background: var(--card); text-decoration: none; color: var(--ink);
  box-shadow: 0 1px 0 rgba(78,68,64,0.08), 0 10px 22px rgba(60,38,18,0.08); transition: transform .18s ease, box-shadow .18s ease; }
.rs .card:hover { transform: translateY(-3px); box-shadow: 0 1px 0 rgba(78,68,64,0.08), 0 18px 30px rgba(60,38,18,0.14); }
.rs .card:focus-visible { outline: 3px solid var(--ink); outline-offset: 3px; }
.rs .card .bnr { height: 96px; background-size: cover; background-position: center; }
.rs .card .lg { position: absolute; top: 60px; left: 16px; width: 60px; height: 60px; border-radius: 16px; border: 4px solid var(--card); display: flex; align-items: center; justify-content: center; overflow: hidden;
  font-family: RallyDisplay, sans-serif; font-weight: 900; font-size: 20px; }
.rs .card .lg img { width: 100%; height: 100%; object-fit: cover; }
.rs .card .bd { padding: 36px 16px 16px; display: flex; flex-direction: column; gap: 6px; flex: 1; }
.rs .card .nm { font-family: Figtree_700Bold, Figtree, sans-serif; font-size: 19px; line-height: 1.2; display: flex; align-items: center; gap: 8px; }
.rs .card .tg { font-size: 14.5px; color: #6b5d55; line-height: 1.4; }
.rs .card .chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: auto; padding-top: 8px; }
.rs .card .chip2 { font-size: 12.5px; font-family: Figtree_700Bold, Figtree, sans-serif; padding: 4px 9px; border-radius: 6px; background: #f1e8da; color: #4E3A2E; white-space: nowrap; }
.rs .card .chip2.live { background: var(--blue); color: #3c4d5d; }
.rs .card .go { position: absolute; right: 14px; bottom: 14px; }
.rs .newtag { font-size: 11.5px; font-family: Figtree_700Bold, Figtree, sans-serif; padding: 3px 8px; border-radius: 6px; background: var(--pinkInk); color: #fffdf6; }
.rs .greeklink { display: flex; align-items: center; gap: 14px; padding: 18px; border-radius: 12px; background: var(--blue); text-decoration: none; color: var(--ink); margin-bottom: 30px; }
.rs .greeklink b { font-family: RallyDisplay, sans-serif; font-size: 22px; letter-spacing: -0.02em; }
.rs .greeklink span { color: #6b5d55; font-size: 15px; }
@media (max-width: 600px) { .rs .club-hero { min-height: 190px; padding: 18px; margin-bottom: 20px; } .rs .club-hero .badge { width: 62px; height: 62px; border-radius: 17px; font-size: 22px; } .rs .club-hero .in { gap: 12px; } .rs .club-hero h1 { font-size: 30px; line-height: 1.05; overflow-wrap: anywhere; } .rs .club-hero p { font-size: 15px !important; } .rs .club-about { font-size: 17px; } }
@media (max-width: 860px) { .rs .club-grid { grid-template-columns: 1fr; gap: 28px; } .rs .club-grid aside { position: static; order: -1; padding: 14px; } .rs .cr { display: none; } .rs .clubrow { grid-template-columns: 52px minmax(0, 1fr) 18px; } .rs .listed .clubrow { grid-template-columns: 40px minmax(0, 1fr) 18px; } }
`;

type DirClub = { id?: string; slug: string; name: string; tagline: string | null; category: string; kind?: string; logo_path?: string | null; color?: string | null; members?: number; unclaimed: boolean; group?: boolean; parent?: string | null;
  banner_path?: string | null; events?: number; next_at?: string | null; posts?: number; new_members?: number; is_new?: boolean };

function Row({ c, k, on }: { c: DirClub; k: string; on: boolean }) {
  return (
    <Go to={`/clubs/${k}/${c.slug}`} className={`clubrow${on ? " live" : ""}`}>
      <span className="badge" style={{ background: c.color || fx.pink }}>{c.logo_path ? <img src={publicUrl("media", c.logo_path)!} alt="" loading="lazy" /> : initials(c.name)}</span>
      <span><span className="cn">{c.name}</span><span className="cm">{c.tagline || (c.parent ? `part of ${c.parent}` : "")}</span></span>
      <span className="cr">{on ? <><i className="dot" />{c.members ? `${c.members} on rally` : "on rally"}</> : null}</span>
      <Chev />
    </Go>
  );
}
/** A club running on rally: its banner, logo, and signs of life. The whole card is the link. */
function Card({ c, k }: { c: DirClub; k: string }) {
  const banner = c.banner_path ? publicUrl("media", c.banner_path) : null;
  const chips = [
    c.members ? { t: `${c.members} member${c.members === 1 ? "" : "s"}`, live: true } : null,
    c.events ? { t: `${c.events} event${c.events === 1 ? "" : "s"} coming up` } : null,
    c.next_at ? { t: `next: ${shortWhen(c.next_at)}` } : null,
    c.new_members ? { t: `+${c.new_members} joined this month` } : null,
    c.posts ? { t: `${c.posts} post${c.posts === 1 ? "" : "s"} this month` } : null,
  ].filter(Boolean).slice(0, 3) as { t: string; live?: boolean }[];
  return (
    <Go to={`/clubs/${k}/${c.slug}`} className="card" label={`${c.name}${c.tagline ? ", " + c.tagline : ""}`}>
      <span className="bnr" style={{ background: banner ? `url(${banner}) center / cover` : `linear-gradient(135deg, ${c.color || fx.pink}, #f1e8da)` }} />
      <span className="lg" style={{ background: c.color || fx.pink }}>{c.logo_path ? <img src={publicUrl("media", c.logo_path)!} alt="" loading="lazy" /> : initials(c.name)}</span>
      <span className="bd">
        <span className="nm">{c.name}{c.is_new ? <span className="newtag">new</span> : null}</span>
        <span className="tg">{c.tagline || catLabel(c.category)}</span>
        <span className="chips">{chips.map((x) => <span key={x.t} className={`chip2${x.live ? " live" : ""}`}>{x.t}</span>)}</span>
      </span>
      <span className="go"><Chev /></span>
    </Go>
  );
}
/** Clubs that are only listed: quieter, and folded after a few. */
function Listed({ list, k, committeesOf, open }: { list: DirClub[]; k: string; committeesOf: Map<string, DirClub[]>; open: boolean }) {
  const [more, setMore] = useState(open);
  const shown = more ? list : list.slice(0, 4);
  return (
    <div className="listed">
      {shown.map((c) => <div key={c.slug}><Row c={c} k={k} on={false} />{(committeesOf.get(c.name) ?? []).map((x) => <div key={x.slug} className="subclub"><Row c={x} k={k} on={false} /></div>)}</div>)}
      {list.length > 4 && !more ? <button type="button" className="morebtn" onClick={() => setMore(true)}>show {list.length - 4} more</button> : null}
    </div>
  );
}

/** Every club at a school, by kind: the ones running on rally first, then the ones that are only listed. */
export function ClubDirectory({ school }: { school: string }) {
  const built = builtSchool(school);
  const [liveData, setLiveData] = useState<{ school: { short: string; name: string; city: string | null }; clubs: DirClub[] } | null>(null);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  useEffect(() => { supabase.rpc("public_club_directory", { short: school }).then(({ data }) => { if (data) setLiveData(data as never); }, () => {}); }, [school]);
  const sch = liveData?.school ?? (built ? { short: built.short, name: built.name, city: built.city } : null);
  const clubs: DirClub[] = liveData?.clubs ?? built?.clubs ?? [];
  const cats = useMemo(() => [...new Set(clubs.filter((c) => !c.group).map((c) => c.category))].sort((a, b) => catLabel(a).localeCompare(catLabel(b))), [clubs]);
  const term = q.trim().toLowerCase();
  const shown = clubs.filter((c) => (!cat || (cat === "__groups" ? !!c.group : c.category === cat && !c.group)) && (!term || found(`${c.name} ${c.tagline ?? ""} ${catLabel(c.category)}`, term)));
  // on rally = claimed by its officers; the rest are only listed (some may be inactive)
  const live = (c: DirClub) => !c.unclaimed;   // "on rally" = its own officers have the page
  const committeesOf = new Map<string, DirClub[]>();
  for (const c of shown) if (c.parent) committeesOf.set(c.parent, [...(committeesOf.get(c.parent) ?? []), c]);
  const tops = shown.filter((c) => !c.parent || !shown.some((x) => x.name === c.parent));
  const secs = new Map<string, { live: DirClub[]; listed: DirClub[] }>();
  for (const c of tops) {
    const key = c.group ? "__groups" : c.category;
    const sec = secs.get(key) ?? { live: [], listed: [] };
    (live(c) || (committeesOf.get(c.name) ?? []).some(live) ? sec.live : sec.listed).push(c);
    secs.set(key, sec);
  }
  const order = [...secs.entries()].sort((a, b) => (a[0] === "__groups" ? 1 : 0) - (b[0] === "__groups" ? 1 : 0) || b[1].live.length - a[1].live.length || (b[1].live.length + b[1].listed.length) - (a[1].live.length + a[1].listed.length));
  for (const [, v] of order) v.live.sort((a, b) => (b.members ?? 0) - (a.members ?? 0) || a.name.localeCompare(b.name));
  const liveCount = clubs.filter(live).length;
  const onRally = order.flatMap(([, v]) => v.live).sort((a, b) => (b.members ?? 0) - (a.members ?? 0) || a.name.localeCompare(b.name));
  const k = schoolKey(school);
  const short = sch?.short ?? school.toUpperCase();
  const title = `${short} clubs and organizations · every club at ${sch?.name ?? short}`;
  const desc = `All ${clubs.length || ""} clubs and student organizations at ${sch?.name ?? short}: sports, arts, tech, culture, Greek life and more. See what each club does, when they meet and what's coming up, on rally.`;
  return (
    <>
      <Head>
        <title>{title}</title>
        <meta name="description" content={desc} />
        <link rel="canonical" href={`https://rallyu.app/clubs/${k}`} />
        <meta property="og:title" content={`${short} clubs and organizations`} />
        <meta property="og:description" content={desc} />
        <meta property="og:url" content={`https://rallyu.app/clubs/${k}`} />
        <meta property="og:image" content="https://rallyu.app/site/og.jpg" />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ "@context": "https://schema.org", "@type": "ItemList", name: `${short} clubs and organizations`, numberOfItems: clubs.length,
          itemListElement: clubs.slice(0, 300).map((c, i) => ({ "@type": "ListItem", position: i + 1, url: `https://rallyu.app/clubs/${k}/${c.slug}`, name: c.name })) }) }} />
      </Head>
      <SiteShell tone="denim" head={<header className="pagehead small"><h1><Rise>{`${short} clubs`}</Rise></h1><p>{clubs.length ? `every club at ${sch?.name ?? short}, by kind. ${liveCount ? `${liveCount} ${liveCount === 1 ? "is" : "are"} on rally so far, and the rest are listed so you can find them` : "listed here so you can find them"}.` : `the club directory for ${sch?.name ?? short}. clubs show up here as they join rally.`}</p></header>}>
        <style dangerouslySetInnerHTML={{ __html: CSS }} />
        <div className="wrap" style={{ paddingTop: 56, paddingBottom: 100, maxWidth: 1180 }}>
          <div className="dirtools">
            <input type="search" aria-label={`Search ${short} clubs`} placeholder={`search ${clubs.length || ""} clubs`} value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          {clubs.some(isGreek) ? (
            <Go to={`/clubs/${k}/greek-life`} className="greeklink"><span style={{ flex: 1 }}><b>fraternities & sororities at {short}</b><br /><span>every chapter, what they're about, and rush</span></span><Chev /></Go>
          ) : null}
          {cats.length > 1 ? (
            <div className="cats" role="group" aria-label="Kinds of clubs">
              <button type="button" aria-pressed={!cat} onClick={() => setCat("")}>all</button>
              {cats.map((x) => <button key={x} type="button" aria-pressed={cat === x} onClick={() => setCat(cat === x ? "" : x)}>{catLabel(x)}</button>)}
              {clubs.some((x) => x.group) ? <button type="button" aria-pressed={cat === "__groups"} onClick={() => setCat(cat === "__groups" ? "" : "__groups")}>student groups</button> : null}
            </div>
          ) : null}
          {!clubs.length ? (
            <div className="unclaimed"><p style={{ fontSize: 18, marginBottom: 14 }}>no clubs here yet. run one? yours can be the first.</p><ClubForm school={short} label="add your club" /></div>
          ) : !shown.length ? <p style={{ fontSize: 18, color: fx.inkSoft }}>no club matches "{q}". if it's yours, add it below.</p> : (
            <>
              {onRally.length ? (
                <section className="catsec onrally" aria-label="On rally">
                  <h2 className="cath">on rally<span>{onRally.length} {onRally.length === 1 ? "club" : "clubs"} you can join today</span></h2>
                  <div className="cards">{onRally.map((c) => <Card key={c.slug} c={c} k={k} />)}</div>
                </section>
              ) : null}
              {order.filter(([, sec]) => sec.listed.length).length ? <h2 className="cath" style={{ marginTop: 40 }}>more clubs<span>listed so you can find them · not on rally yet, and some may be inactive</span></h2> : null}
              {order.filter(([, sec]) => sec.listed.length).map(([key, sec]) => (
                <section key={key} className="catsec" aria-label={catLabel(key)}>
                  <h3 className="cath" style={{ fontSize: 26, marginBottom: 4 }}>{catLabel(key)}<span>{sec.listed.length}</span></h3>
                  <Listed list={sec.listed} k={k} committeesOf={committeesOf} open={!!term || !!cat} />
                </section>
              ))}
            </>
          )}
          {clubs.length ? (
            <section style={{ marginTop: 56 }}>
              <h2 className="cath" style={{ marginBottom: 6 }}>run a club?</h2>
              <p style={{ marginBottom: 16, color: fx.inkSoft }}>add it, or ask for its page if it's already here.</p>
              <ClubForm key={shown.length ? "" : "none"} clubs={clubs} school={short} label="add your club" start={shown.length ? "" : q.trim()} />
            </section>
          ) : null}
        </div>
      </SiteShell>
    </>
  );
}

type Club = { id: string; slug: string; name: string; tagline: string | null; about: string | null; category: string; logo_path: string | null; color: string | null; unclaimed: boolean; source_url: string | null;
  page: { instagram?: string; banner_path?: string; cta_label?: string; cta_url?: string; video_url?: string; video_path?: string; links?: { label: string; url: string }[]; gallery?: string[] };
  school: string; school_name: string; city: string | null; members: number; events: { id: string; title: string; starts_at: string; location_name: string | null; cover_path: string | null }[]; parent?: { slug: string; name: string } | null; committees?: { slug: string; name: string; tagline: string | null }[] };

const embed = (u?: string) => { if (!u) return null; const y = /(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]{6,})/.exec(u); if (y) return `https://www.youtube-nocookie.com/embed/${y[1]}`; const v = /vimeo\.com\/(\d+)/.exec(u); if (v) return `https://player.vimeo.com/video/${v[1]}`; return null; };
/** No banner: the same gradient the app and its event cards use (the default picture's colour into its ink). */
const heroWash = (name: string) => { const bg = pastelFor(colorKey(name), lightPalette), ink = inkOn(bg, lightPalette); return `linear-gradient(135deg, ${bg} 5%, color-mix(in srgb, ${bg} 30%, ${ink}) 95%)`; };
const safe = (u?: string) => (u && /^https?:\/\//i.test(u) ? u : null);

/** Adding your club, or asking for one that's listed. It goes to the rally team with proof, and they email the private link:
 *  nothing is handed over by pressing a button. With `club` it's about that one; without, you type it, and one we already
 *  have is offered as you go. */
function ClubForm({ club, clubs = [], school, label, start = "" }: { club?: { id: string; name: string }; clubs?: DirClub[]; school: string; label: string; start?: string }) {
  const [open, setOpen] = useState(false);
  const [v, setV] = useState({ club: start, name: "", role: "", email: "", proof: "" });
  const [st, setSt] = useState<"" | "busy" | "sent">("");
  const [err, setErr] = useState("");
  if (st === "sent") return <p role="status" style={{ fontSize: 16 }}>got it. we'll check, then email your link to {v.email.trim().toLowerCase()}.</p>;
  if (!open) return <button type="button" className={club ? "morebtn" : "btn"} onClick={() => { setV({ ...v, club: start }); setOpen(true); }}>{label}</button>;
  const style = { display: "block", width: "100%", boxSizing: "border-box", marginTop: 4, padding: "11px 12px", fontSize: 16, fontFamily: "inherit", fontWeight: 400, borderRadius: 12, border: "1.5px solid rgba(78,68,64,0.25)", background: "#fffdf6", color: fx.ink } as const;
  const lab = { display: "block", fontSize: 13, fontFamily: "Figtree_700Bold, Figtree, sans-serif" } as const;
  const box = (k: "club" | "name" | "role" | "email", text: string, ph: string, type = "text", auto = "off") => (
    <label style={lab}>{text}<input required type={type} value={v[k]} placeholder={ph} autoComplete={auto} maxLength={k === "email" ? 120 : 60} autoCapitalize={k === "name" || k === "club" ? "words" : "none"} onChange={(e) => setV({ ...v, [k]: e.target.value })} style={style} /></label>
  );
  const same = clubs.find((c) => fold(c.name) === fold(v.club));
  const near = !club && !same && v.club.trim().length >= 2 ? clubs.filter((c) => !c.group && found(c.name, v.club)).slice(0, 4) : [];
  return (
    <form style={{ display: "grid", gap: 12, maxWidth: 440 }} onSubmit={async (e) => {
      e.preventDefault(); setErr(""); setSt("busy");
      try { await clubAsk(club ? { id: club.id } : { name: v.club, school }, v); setSt("sent"); } catch (x) { setErr(friendlyError(x)); setSt(""); }
    }}>
      {club ? null : box("club", "your club", "Chess Club")}
      {near.length ? <div><p style={{ fontSize: 13, color: fx.inkSoft }}>is it one of these?</p>{near.map((c) => <button key={c.slug} type="button" className="morebtn" style={{ display: "block", textAlign: "left", marginTop: 0 }} onClick={() => setV({ ...v, club: c.name })}>{c.name}</button>)}</div> : null}
      {box("name", "your name", "Sam Lee", "text", "name")}
      {box("role", "what you do in it", "president")}
      {box("email", `your ${school} email`, "you@school.edu", "email", "email")}
      <label style={lab}>something that shows it's yours<textarea required minLength={4} maxLength={500} rows={2} value={v.proof} placeholder="the club's instagram, an officer list, a link" onChange={(e) => setV({ ...v, proof: e.target.value })} style={{ ...style, resize: "vertical" }} /></label>
      {err ? <p role="alert" style={{ fontSize: 14, color: "#8a3b44" }}>{err}</p> : null}
      <button type="submit" className="btn" disabled={st === "busy"} style={{ justifySelf: "start" }}>{st === "busy" ? "sending" : club ? "ask for the page" : "add my club"}</button>
      <p style={{ fontSize: 13, color: fx.inkFaint }}>we check it's you, then email you a link to run the page.</p>
    </form>
  );
}

/** One club's page: what its officers designed in the app, what's coming up, and a link to share. */
export function ClubPage({ school, slug }: { school: string; slug: string }) {
  const built = builtSchool(school);
  const b = built?.clubs.find((c) => c.slug === slug);
  const [c, setC] = useState<Club | null>(null);
  const [gone, setGone] = useState(false);
  const [copied, setCopied] = useState(false);
  const [pageTab, setPageTab] = useState<string | undefined>(undefined), winH = useWindowDimensions().height;
  useEffect(() => { supabase.rpc("public_club", { short: school, club: slug }).then(({ data }) => { if (data) setC(data as Club); else setGone(true); }, () => {}); }, [school, slug]);
  // came in on the club's short link and already signed in: straight into the club in the app
  useEffect(() => { if (!c?.id || typeof location === "undefined" || !/[?&]via=short/.test(location.search)) return;
    supabase.auth.getSession().then(({ data }) => { if (data.session) router.replace(`/org/${c.id}` as never); }); }, [c?.id]);
  const [hours, setHours] = useState<OrgHours[]>([]);
  // a view of the page, for the club's officers; where it came from if the link says (?from=ig in an instagram bio)
  useEffect(() => { if (c?.id) logOrgWebView(c.id, new URLSearchParams(location.search).get("from") ?? (document.referrer ? new URL(document.referrer).hostname : null)); }, [c?.id]);
  // ?s=<code>: who shared it. Their share is counted, and if this visitor signs up, it's credited to them
  const sharer = typeof location !== "undefined" ? (new URLSearchParams(location.search).get("s") ?? "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 20) : "";
  const [sharedBy, setSharedBy] = useState<{ first: string; avatar_path: string | null } | null>(null);
  useEffect(() => { if (sharer) supabase.rpc("sharer", { code: sharer }).then(({ data }) => setSharedBy((data) ?? null), () => {}); }, [sharer]);
  useEffect(() => { if (c?.id && sharer) { logShareOpen(c.id, "org", sharer); try { localStorage.setItem("rally.ref", sharer); } catch { /* private mode */ } } }, [c?.id]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (c?.id) supabase.rpc("public_org_hours", { o: c.id }).then(({ data }) => setHours((data ?? []) as OrgHours[]), () => {}); }, [c?.id]);
  const k = schoolKey(school);
  const name = c?.name ?? b?.name ?? slug.replace(/-/g, " ");
  const short = c?.school ?? built?.short ?? school.toUpperCase();
  const tagline = c?.tagline ?? b?.tagline ?? null;
  const about = c?.about ?? b?.about ?? null;
  const category = c?.category ?? b?.category ?? "";
  const url = `https://rallyu.app/clubs/${k}/${slug}`;   // the canonical page, for search engines
  // what people hand out: the club's short link, the same one sharing from the app gives (rallyu.app/rpi/ski)
  const shortUrl = (c as { handle?: string } | null)?.handle ? `https://rallyu.app/${k}/${(c as { handle?: string }).handle}` : url;
  const desc = (tagline ? `${tagline}. ` : "") + (about ? about.slice(0, 140) : `${name} is a student organization at ${built?.name ?? short}. See what it does, what's coming up and how to join on rally.`);
  const banner = c?.page?.banner_path ? publicUrl("media", c.page.banner_path) : null;
  const vid = embed(c?.page?.video_url);
  const share = async () => {
    try { if (navigator.share) { await navigator.share({ url: shortUrl }); return; } await navigator.clipboard.writeText(shortUrl); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* closed */ }
  };
  if (gone && !b) return <SiteShell head={<header className="pagehead small"><h1>club not found</h1><p>it may have moved. see <Go to={`/clubs/${k}`}>every club at {short}</Go>.</p></header>}><div /></SiteShell>;
  // a page with a look of its own is the whole page here too: its cover, then what it says
  const pg = c?.page ? noStrip(c.page as OrgPage) : undefined, look = vibeOf(pg);
  const navs = pg ? navTabs(pg) : [], join = sharer ? `/join?r=${sharer}` : "/join";
  const cta = (pg?.sections ?? []).find((x) => x.kind === "buttons")?.items?.find((i) => i.a.trim() && linkFor(i.b)), firstPic = (pg?.sections ?? []).find((x) => x.kind === "photos")?.items?.find((i) => i.img && !ownClip(i.img))?.img ?? faceOf(c?.logo_path);
  return (
    <>
      <Head>
        <title>{`${short} ${name} · ${name} at ${built?.name ?? short}`}</title>
        <meta name="description" content={desc} />
        <link rel="canonical" href={url} />
        <meta property="og:title" content={`${name} at ${short}`} />
        <meta property="og:description" content={desc} />
        <meta property="og:url" content={url} />
        <meta property="og:image" content={banner ?? "https://rallyu.app/site/og.jpg"} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ "@context": "https://schema.org", "@type": "Organization", name, description: desc, url,
          parentOrganization: { "@type": "CollegeOrUniversity", name: built?.name ?? short }, ...(c?.logo_path ? { logo: publicUrl("media", c.logo_path) } : {}) }) }} />
      </Head>
      <SiteShell bare tone="kraft" head={<p style={{ padding: "0 0 22px", fontFamily: "Figtree_700Bold, Figtree, sans-serif" }}><Go to={`/clubs/${k}`}>{short} clubs</Go></p>}>
        <style dangerouslySetInnerHTML={{ __html: CSS }} />
        {look && c && pg ? (
          <VibePage page={pg} id={c.id}>
            <CoverPage page={pg} name={name} line={tagline} photo={firstPic} logo={c.logo_path} tall={winH} nav={navs.map((n) => ({ id: n.id, title: n.title, on: n.id === (pageTab ?? navs[0].id), go: () => setPageTab(n.id) }))}
              button={cta ? { label: cta.a, onPress: () => { logOrgClick(c.id, cta.a, "web"); window.open(linkFor(cta.b)!, "_blank", "noopener"); } } : { label: "join on rally", onPress: () => { location.href = join; } }}>
              {sharedBy ? <p className="sharedby">{sharedBy.avatar_path ? <img src={publicUrl("avatars", sharedBy.avatar_path)!} alt="" /> : null}<span><b>{sharedBy.first}</b> shared this with you</span></p> : null}
              <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
                <Button small kind="ink" label="join on rally" onPress={() => { location.href = join; }} />
                <Button small kind="ink" icon="share" label={copied ? "link copied" : "share"} onPress={share} />
              </View>
              {about ? <T size={18} asis style={{ lineHeight: 27 }}>{about}</T> : null}
              <View {...({ dataSet: { pageblocks: "1" } } as object)} style={{ scrollMarginTop: 90 } as object}><OrgPageBlocks org={{ id: c.id, name }} page={pg} tab={pageTab ?? navs[0].id} onTab={setPageTab} events={((c.events ?? []) as WebEv[]).filter((e) => new Date(e.starts_at).getTime() > Date.now() - 108e5) as never} editable={false} onSave={async () => {}} onJoin={() => { location.href = join; }} /></View>
              {c.unclaimed ? <Plain><View style={{ backgroundColor: "#FFFDF6", padding: 16, alignSelf: "flex-start", maxWidth: 420, width: "100%" }}><p style={{ fontSize: 13, margin: "0 0 8px", color: fx.inkSoft }}>managed by rally</p><ClubForm club={c} school={c.school} label="i run this club" /></View></Plain> : null}
            </CoverPage>
          </VibePage>
        ) : (
        <div className="wrap" style={{ paddingTop: 34, paddingBottom: 90 }}>
          <div className="club-hero" style={{ background: heroWash(name) }}>
            {c?.page?.banner_path ? <HeroBanners paths={[c.page.banner_path, ...(((c.page as OrgPage).banners) ?? [])]} /> : null}
            <div className="in">
              <span className="badge" style={{ background: c?.color || fx.pink }}>{c?.logo_path ? <img src={publicUrl("media", c.logo_path)!} alt="" /> : initials(name)}</span>
              <div><h1>{name}</h1><p style={{ marginTop: 8, fontSize: 18 }}>{[tagline || catLabel(category), short].filter(Boolean).join(" · ")}</p>{c?.parent ? <p style={{ marginTop: 6, fontSize: 16 }}>a committee of <Go to={`/clubs/${k}/${c.parent.slug}`}>{c.parent.name}</Go></p> : null}</div>
            </div>
          </div>
          {sharedBy ? <p className="sharedby">{sharedBy.avatar_path ? <img src={publicUrl("avatars", sharedBy.avatar_path)!} alt="" /> : null}<span><b>{sharedBy.first}</b> shared this with you</span></p> : null}
          <div className="club-grid">
            <div>
              {about ? <p className="club-about">{about}</p> : <p className="club-about" style={{ color: fx.inkSoft }}>{name} is a student organization at {built?.name ?? short}. its officers haven't written about it yet.</p>}
              {vid ? <div className="club-sec"><iframe title={`${name} video`} src={vid} style={{ width: "100%", aspectRatio: "16 / 9", border: 0, borderRadius: rad.lg }} allow="encrypted-media; picture-in-picture" allowFullScreen /></div>
                : c?.page?.video_path ? <div className="club-sec"><video src={publicUrl("media", c.page.video_path)!} controls playsInline style={{ width: "100%", borderRadius: rad.lg }} /></div> : null}
              {/* the page the club built in the app: its blocks, and its sub-pages as tabs */}
              {c?.page ? <div className="club-sec"><ClubBlocks page={noStrip(c.page as OrgPage)} name={name} eventsCount={(c as any)?.events_count ?? 0} joinHref={sharer ? `/join?r=${sharer}` : "/join"} hours={hours} orgId={c.id} events={(c?.events ?? []) as WebEv[]} /></div> : null}
              {/* weekly hours, when the page has no block for them */}
              {hours.length && !((c?.page as OrgPage)?.sections ?? []).some((x) => x.kind === "hours") ? <div className="club-sec blk" style={{ ["--acc" as any]: accentOf((c?.page as OrgPage)?.accent) }}><style dangerouslySetInnerHTML={{ __html: BLOCK_CSS }} /><h2>every week</h2><HoursList hours={hours} /></div> : null}
              {/* a calendar of what the club's been up to and what's next, unless its page already has one */}
              {(c?.events ?? []).length > 0 && !((c?.page as OrgPage)?.hide ?? []).includes("calendar") && !((c?.page as OrgPage)?.sections ?? []).some((x) => x.kind === "events") ? (
                <div className="club-sec"><h2>calendar</h2><style dangerouslySetInnerHTML={{ __html: BLOCK_CSS }} /><WebCal events={(c?.events ?? []) as WebEv[]} joinHref={sharer ? `/join?r=${sharer}` : "/join"} /></div>
              ) : null}
              {c?.committees?.length ? (
                <div className="club-sec"><h2>committees</h2>
                  {c.committees.map((x) => <Go key={x.slug} to={`/clubs/${k}/${x.slug}`} className="ev"><span className="ph" /><span><span className="cn">{x.name}</span><span className="cm">{x.tagline || `part of ${name}`}</span></span></Go>)}
                </div>
              ) : null}
              {c?.page?.gallery?.length ? <div className="club-sec"><h2>photos</h2><div className="gal">{c.page.gallery.map((g) => <img key={g} src={publicUrl("media", g)!} alt="" loading="lazy" />)}</div></div> : null}
            </div>
            <aside>
              {c?.page?.cta_label && safe(c.page.cta_url) ? <a className="btn" href={safe(c.page.cta_url)!} target="_blank" rel="noopener noreferrer" onClick={() => logOrgClick(c.id, c.page.cta_label!, "web")}>{c.page.cta_label}</a> : null}
              <Go to={sharer ? `/join?r=${sharer}` : "/join"} className={c?.page?.cta_label && safe(c.page.cta_url) ? "btn paper" : "btn"}>join on rally</Go>
              <button type="button" className="btn paper" onClick={share}>{copied ? "link copied" : "share this club"}</button>
              {c?.members ? <p style={{ fontSize: 15, color: fx.inkSoft }}>{c.members} {c.members === 1 ? "member" : "members"} on rally</p> : null}
              {c?.page?.instagram && /^[A-Za-z0-9._]{1,30}$/.test(c.page.instagram) ? <a className="lnk" href={`https://instagram.com/${c.page.instagram}`} target="_blank" rel="noopener noreferrer" onClick={() => logOrgClick(c.id, "instagram", "web")}>instagram · @{c.page.instagram}</a> : null}
              {c?.unclaimed || (!c && b?.unclaimed) ? <p style={{ fontSize: 13, color: fx.inkFaint }}>managed by rally</p> : null}
              {c?.unclaimed ? <ClubForm club={c} school={c.school} label="i run this club" /> : null}
              {c?.source_url ? <a href={c.source_url} target="_blank" rel="noopener noreferrer" style={{ fontSize: 13, color: fx.inkFaint }}>also in the school's club directory</a> : null}
            </aside>
          </div>
        </div>)}
      </SiteShell>
    </>
  );
}

/** Every school's club directory: pick your school. */
export function AllClubs() {
  const [q, setQ] = useState("");
  const term = q.trim().toLowerCase();
  const month = Date.now() - 31 * 864e5;
  const list = BUILT.filter((s) => !term || `${s.short} ${s.name} ${s.city ?? ""}`.toLowerCase().includes(term));
  return (
    <>
      <Head><title>college clubs, by school · rally</title><meta name="description" content="Find every club, team and fraternity at your school: what each one does, when it meets and how to join. Pick your school on rally." /><link rel="canonical" href="https://rallyu.app/clubs" /></Head>
      <SiteShell tone="denim" head={<header className="pagehead tall"><h1><Rise>find your people.</Rise></h1><p>every club at your school, starting with the ones on rally.</p></header>}
        pins={[{ at: { left: "4%", bottom: "6%", width: "min(40%, 230px)" }, r: -6, dx: -60, dy: 30, dr: -15, body: <Flyer name="jam" /> }, { at: { right: "4%", bottom: "9%", width: "min(42%, 240px)" }, r: 5, dx: 60, dy: -40, dr: 15, body: <Flyer name="ski" tape="b" /> }]}>
        <style dangerouslySetInnerHTML={{ __html: CSS }} />
        <div className="wrap" style={{ paddingTop: 56, paddingBottom: 100 }}>
          <div className="dirtools"><input type="search" aria-label="Search schools" placeholder="search for your school" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <ul className="rows0">
            {list.map((s) => {
              const on = s.clubs.filter((c) => !c.unclaimed).length;
              const fresh = s.added ? new Date(s.added).getTime() > month : false;
              return (
                <li key={s.short}>
                  <Go to={`/clubs/${schoolKey(s.short)}`} label={`${s.name} clubs`}>
                    <b>{s.short}</b>
                    <span>{s.name}{fresh ? " · new" : ""}<br />{[s.city, s.clubs.length ? `${s.clubs.length} clubs` : "clubs joining now", on ? `${on} on rally` : null].filter(Boolean).join(" · ")}</span>
                    <Chev />
                  </Go>
                </li>
              );
            })}
          </ul>
          {!list.length ? <p style={{ fontSize: 18, color: fx.inkSoft }}>no school matches "{q}". <Go to="/join">ask for rally at your school</Go></p> : null}
        </div>
      </SiteShell>
    </>
  );
}

/** A school's Greek life, its own page so "frats at rpi" finds it. */
export function GreekPage({ school }: { school: string }) {
  const built = builtSchool(school);
  const [liveData, setLiveData] = useState<{ clubs: DirClub[] } | null>(null);
  useEffect(() => { supabase.rpc("public_club_directory", { short: school }).then(({ data }) => { if (data) setLiveData(data as never); }, () => {}); }, [school]);
  const k = schoolKey(school);
  const short = built?.short ?? school.toUpperCase();
  const all = ((liveData?.clubs ?? built?.clubs ?? []) as DirClub[]).filter(isGreek);
  const frat = all.filter((c) => !isSorority(c));
  const soro = all.filter(isSorority);
  const title = `Fraternities and sororities at ${short} · Greek life at ${built?.name ?? short}`;
  const desc = `Every fraternity and sorority at ${built?.name ?? short}: what each chapter is about, its philanthropy, and how rush works. ${all.length ? all.length + " chapters." : ""}`;
  const sec = (h: string, list: DirClub[]) => list.length ? (
    <section className="catsec" aria-label={h}>
      <h2 className="cath">{h}<span>{list.length}</span></h2>
      <div className="cards">{list.map((c) => <Card key={c.slug} c={c} k={k} />)}</div>
    </section>
  ) : null;
  return (
    <>
      <Head>
        <title>{title}</title>
        <meta name="description" content={desc} />
        <link rel="canonical" href={`https://rallyu.app/clubs/${k}/greek-life`} />
        <meta property="og:title" content={`Greek life at ${short}`} />
        <meta property="og:description" content={desc} />
      </Head>
      <SiteShell head={<header className="pagehead small"><h1>fraternities & sororities at {short}</h1><p>every chapter at {built?.name ?? short}. rush sign-ups, events and bid day all happen in rally.</p></header>}>
        <style dangerouslySetInnerHTML={{ __html: CSS }} />
        <div className="wrap" style={{ paddingTop: 56, paddingBottom: 100, maxWidth: 1180 }}>
          {sec("fraternities", frat)}
          {sec("sororities", soro)}
          {!all.length ? <p style={{ fontSize: 18, color: fx.inkSoft }}>no chapters listed yet.</p> : null}
          <p style={{ marginTop: 30 }}><Go to={`/clubs/${k}`}>every club at {short}</Go></p>
        </div>
      </SiteShell>
    </>
  );
}
