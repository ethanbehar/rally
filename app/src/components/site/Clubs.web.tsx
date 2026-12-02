// The public club directory for a school, and each club's own page, on the website. Every page is prebuilt from the
// data fetched at build time (so search engines see the names), then refreshed live in the browser.
import Head from "expo-router/head";
import { useEffect, useMemo, useState } from "react";
import { publicUrl, supabase } from "@/lib/supabase";
import { when } from "@/lib/format";
import SITE from "@/generated/site.json";
import { Go, SiteShell } from "./SiteChrome.web";

type Built = { short: string; name: string; city: string | null; clubs: { slug: string; name: string; tagline: string | null; about: string | null; category: string; unclaimed: boolean }[] };
const BUILT = SITE as unknown as Built[];
export const builtSchool = (k: string) => BUILT.find((s) => s.short.toLowerCase() === String(k).toLowerCase()) ?? null;
export const builtSchools = () => BUILT;

const CAT: Record<string, string> = { sports: "sports", arts: "arts & music", tech: "tech & engineering", career: "academic & career", culture: "culture & faith", greek: "fraternities & sororities", service: "service", games: "games", campus: "student government", media: "media", interest: "interest" };
const catLabel = (c: string) => CAT[c] ?? c;
const initials = (n: string) => n.replace(/[^A-Za-z0-9 ]/g, "").split(/\s+/).filter((w) => !/^(of|the|and|at|for|rpi|rensselaer)$/i.test(w)).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || n[0];

const CSS = `
.rs .dirtools { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; margin-bottom: 26px; }
.rs .dirtools input { flex: 1 1 260px; height: 50px; border-radius: 14px; border: 2px solid var(--ink); padding: 0 16px; font: inherit; font-size: 17px; background: var(--card); color: var(--ink); }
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
.rs .club-hero { position: relative; border-radius: 22px; overflow: hidden; min-height: 220px; display: flex; align-items: flex-end; padding: 24px; margin-bottom: 30px; }
.rs .club-hero img.bn { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.rs .club-hero::after { content: ""; position: absolute; inset: 0; background: linear-gradient(transparent 35%, rgba(40,24,12,0.55)); }
.rs .club-hero .in { position: relative; z-index: 1; display: flex; gap: 18px; align-items: flex-end; color: #fffdf6; }
.rs .club-hero .badge { width: 84px; height: 84px; border-radius: 22px; font-size: 28px; color: var(--ink); border: 4px solid #fffdf6; }
.rs .club-hero h1 { font-size: clamp(36px, 5vw, 60px); color: #fffdf6; }
.rs .club-grid { display: grid; grid-template-columns: minmax(0, 1fr) 300px; gap: 48px; align-items: start; }
.rs .club-grid aside { position: sticky; top: 20px; display: flex; flex-direction: column; gap: 12px; padding: 20px; border-radius: 20px; background: var(--card); border: 1px solid #e8dccd; }
.rs .club-about { font-size: 19px; line-height: 1.6; color: #4E4440; white-space: pre-wrap; }
.rs .club-sec { margin-top: 40px; }
.rs .club-sec h2 { font-size: 30px; margin-bottom: 14px; letter-spacing: -0.02em; }
.rs .ev { display: grid; grid-template-columns: 64px minmax(0, 1fr); gap: 14px; align-items: center; padding: 10px 0; border-bottom: 1px solid #e3d6c8; text-decoration: none; }
.rs .ev img, .rs .ev .ph { width: 64px; height: 64px; border-radius: 12px; object-fit: cover; background: var(--kraft); }
.rs .gal { display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 10px; }
.rs .gal img { width: 100%; aspect-ratio: 1; object-fit: cover; border-radius: 12px; }
.rs .lnk { display: block; padding: 12px 14px; border-radius: 12px; border: 2px solid rgba(78,68,64,0.2); text-decoration: none; font-family: Figtree_700Bold, Figtree, sans-serif; margin-bottom: 8px; }
.rs .unclaimed { padding: 18px; border-radius: 18px; border: 2px dashed rgba(78,68,64,0.35); }
@media (max-width: 860px) { .rs .club-grid { grid-template-columns: 1fr; } .rs .club-grid aside { position: static; } .rs .cr { display: none; } .rs .clubrow { grid-template-columns: 52px minmax(0, 1fr); } }
`;

type DirClub = { id?: string; slug: string; name: string; tagline: string | null; category: string; logo_path?: string | null; color?: string | null; members?: number; unclaimed: boolean };

/** Every club at a school, A to Z, with search and kinds. */
export function ClubDirectory({ school }: { school: string }) {
  const built = builtSchool(school);
  const [live, setLive] = useState<{ school: { short: string; name: string; city: string | null }; clubs: DirClub[] } | null>(null);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  useEffect(() => { supabase.rpc("public_club_directory", { short: school }).then(({ data }) => { if (data) setLive(data as never); }, () => {}); }, [school]);
  const sch = live?.school ?? (built ? { short: built.short, name: built.name, city: built.city } : null);
  const clubs: DirClub[] = live?.clubs ?? built?.clubs ?? [];
  const cats = useMemo(() => [...new Set(clubs.map((c) => c.category))].sort((a, b) => catLabel(a).localeCompare(catLabel(b))), [clubs]);
  const term = q.trim().toLowerCase();
  const shown = clubs.filter((c) => (!cat || c.category === cat) && (!term || `${c.name} ${c.tagline ?? ""} ${catLabel(c.category)}`.toLowerCase().includes(term)));
  const groups = new Map<string, DirClub[]>();
  for (const c of shown) { const L = /[a-z]/i.test(c.name[0]) ? c.name[0].toUpperCase() : "#"; groups.set(L, [...(groups.get(L) ?? []), c]); }
  const k = school.toLowerCase();
  const short = sch?.short ?? school.toUpperCase();
  const title = `${short} clubs and organizations · every club at ${sch?.name ?? short}`;
  const desc = `All ${clubs.length || ""} clubs and student organizations at ${sch?.name ?? short}: sports, arts, tech, culture, Greek life and more. See what each club does, when they meet and what's coming up, on Rally.`;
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
      <SiteShell head={<header className="pagehead"><h1>{short} clubs</h1><p>{clubs.length ? `all ${clubs.length} clubs and organizations at ${sch?.name ?? short}, in one place. find one, see what it does, and share its page.` : `the club directory for ${sch?.name ?? short}. clubs show up here as they join rally.`}</p></header>}>
        <style dangerouslySetInnerHTML={{ __html: CSS }} />
        <div className="wrap" style={{ paddingTop: 48, paddingBottom: 90, maxWidth: 960 }}>
          <div className="dirtools">
            <input type="search" aria-label={`Search ${short} clubs`} placeholder={`search ${clubs.length || ""} clubs`} value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          {cats.length > 1 ? (
            <div className="cats" role="group" aria-label="Kinds of clubs">
              <button type="button" aria-pressed={!cat} onClick={() => setCat("")}>all</button>
              {cats.map((x) => <button key={x} type="button" aria-pressed={cat === x} onClick={() => setCat(cat === x ? "" : x)}>{catLabel(x)}</button>)}
            </div>
          ) : null}
          {!clubs.length ? (
            <div className="unclaimed"><p style={{ fontSize: 18 }}>no clubs here yet. officers: start your club's page in the rally app with your school email, and it shows up here for everyone.</p><p style={{ marginTop: 14 }}><Go to="/sign-in" className="btn small">start your club's page</Go></p></div>
          ) : !shown.length ? <p style={{ fontSize: 18, color: "#6b5d55" }}>no club matches "{q}". try a shorter word.</p> : [...groups.entries()].map(([L, list]) => (
            <section key={L} aria-label={L}>
              <p className="letter" aria-hidden>{L}</p>
              {list.map((c) => (
                <Go key={c.slug} to={`/clubs/${k}/${c.slug}`} className="clubrow">
                  <span className="badge" style={{ background: c.color || "#ffd5d8" }}>{c.logo_path ? <img src={publicUrl("media", c.logo_path)!} alt="" loading="lazy" /> : initials(c.name)}</span>
                  <span><span className="cn">{c.name}</span><span className="cm">{c.tagline || catLabel(c.category)}</span></span>
                  <span className="cr">{c.members ? `${c.members} on rally` : c.unclaimed ? "" : ""}</span>
                </Go>
              ))}
            </section>
          ))}
          <p style={{ marginTop: 48, color: "#6b5d55" }}>missing a club, or is one of these yours? officers can claim their club's page in the rally app. <a href="mailto:hello@rallyu.app?subject=Our club on Rally">tell us</a></p>
        </div>
      </SiteShell>
    </>
  );
}

type Club = { id: string; slug: string; name: string; tagline: string | null; about: string | null; category: string; logo_path: string | null; color: string | null; unclaimed: boolean; source_url: string | null;
  page: { banner_path?: string; cta_label?: string; cta_url?: string; video_url?: string; video_path?: string; links?: { label: string; url: string }[]; gallery?: string[] };
  school: string; school_name: string; city: string | null; members: number; events: { id: string; title: string; starts_at: string; location_name: string | null; cover_path: string | null }[] };

const embed = (u?: string) => { if (!u) return null; const y = /(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]{6,})/.exec(u); if (y) return `https://www.youtube-nocookie.com/embed/${y[1]}`; const v = /vimeo\.com\/(\d+)/.exec(u); if (v) return `https://player.vimeo.com/video/${v[1]}`; return null; };
const safe = (u?: string) => (u && /^https?:\/\//i.test(u) ? u : null);

/** One club's page: what its officers designed in the app, what's coming up, and a link to share. */
export function ClubPage({ school, slug }: { school: string; slug: string }) {
  const built = builtSchool(school);
  const b = built?.clubs.find((c) => c.slug === slug);
  const [c, setC] = useState<Club | null>(null);
  const [gone, setGone] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => { supabase.rpc("public_club", { short: school, club: slug }).then(({ data }) => { if (data) setC(data as Club); else setGone(true); }, () => {}); }, [school, slug]);
  const k = school.toLowerCase();
  const name = c?.name ?? b?.name ?? slug.replace(/-/g, " ");
  const short = c?.school ?? built?.short ?? school.toUpperCase();
  const tagline = c?.tagline ?? b?.tagline ?? null;
  const about = c?.about ?? b?.about ?? null;
  const category = c?.category ?? b?.category ?? "";
  const url = `https://rallyu.app/clubs/${k}/${slug}`;
  const desc = (tagline ? `${tagline}. ` : "") + (about ? about.slice(0, 140) : `${name} is a student organization at ${built?.name ?? short}. See what it does, what's coming up and how to join on Rally.`);
  const banner = c?.page?.banner_path ? publicUrl("media", c.page.banner_path) : null;
  const vid = embed(c?.page?.video_url);
  const share = async () => {
    try { if ((navigator as any).share) { await (navigator as any).share({ title: `${name} · ${short}`, url }); return; } await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* closed */ }
  };
  if (gone && !b) return <SiteShell head={<header className="pagehead"><h1>club not found</h1><p>it may have moved. see <Go to={`/clubs/${k}`}>every club at {short}</Go>.</p></header>}><div /></SiteShell>;
  return (
    <>
      <Head>
        <title>{`${name} · ${short} clubs`}</title>
        <meta name="description" content={desc} />
        <link rel="canonical" href={url} />
        <meta property="og:title" content={`${name} at ${short}`} />
        <meta property="og:description" content={desc} />
        <meta property="og:url" content={url} />
        <meta property="og:image" content={banner ?? "https://rallyu.app/site/og.jpg"} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ "@context": "https://schema.org", "@type": "Organization", name, description: desc, url,
          parentOrganization: { "@type": "CollegeOrUniversity", name: built?.name ?? short }, ...(c?.logo_path ? { logo: publicUrl("media", c.logo_path) } : {}) }) }} />
      </Head>
      <SiteShell head={<p style={{ padding: "0 0 26px", fontFamily: "Figtree_700Bold, Figtree, sans-serif" }}><Go to={`/clubs/${k}`}>{short} clubs</Go></p>}>
        <style dangerouslySetInnerHTML={{ __html: CSS }} />
        <div className="wrap" style={{ paddingTop: 34, paddingBottom: 90 }}>
          <div className="club-hero" style={{ background: c?.color || "#c8878b" }}>
            {banner ? <img className="bn" src={banner} alt="" /> : null}
            <div className="in">
              <span className="badge" style={{ background: c?.color || "#ffd5d8" }}>{c?.logo_path ? <img src={publicUrl("media", c.logo_path)!} alt="" /> : initials(name)}</span>
              <div><h1>{name}</h1><p style={{ marginTop: 8, fontSize: 18 }}>{[tagline || catLabel(category), short].filter(Boolean).join(" · ")}</p></div>
            </div>
          </div>
          <div className="club-grid">
            <div>
              {about ? <p className="club-about">{about}</p> : <p className="club-about" style={{ color: "#6b5d55" }}>{name} is a student organization at {built?.name ?? short}. its officers haven't written about it yet.</p>}
              {vid ? <div className="club-sec"><iframe title={`${name} video`} src={vid} style={{ width: "100%", aspectRatio: "16 / 9", border: 0, borderRadius: 16 }} allow="encrypted-media; picture-in-picture" allowFullScreen /></div>
                : c?.page?.video_path ? <div className="club-sec"><video src={publicUrl("media", c.page.video_path)!} controls playsInline style={{ width: "100%", borderRadius: 16 }} /></div> : null}
              {c?.events?.length ? (
                <div className="club-sec"><h2>coming up</h2>
                  {c.events.map((e) => (
                    <Go key={e.id} to={`/e/${e.id}`} className="ev">
                      {e.cover_path ? <img src={publicUrl("media", e.cover_path)!} alt="" loading="lazy" /> : <span className="ph" />}
                      <span><span className="cn">{e.title}</span><span className="cm">{when(e.starts_at)}{e.location_name ? ` · ${e.location_name}` : ""}</span></span>
                    </Go>
                  ))}
                </div>
              ) : null}
              {c?.page?.gallery?.length ? <div className="club-sec"><h2>photos</h2><div className="gal">{c.page.gallery.map((g) => <img key={g} src={publicUrl("media", g)!} alt="" loading="lazy" />)}</div></div> : null}
            </div>
            <aside>
              {c?.page?.cta_label && safe(c.page.cta_url) ? <a className="btn" href={safe(c.page.cta_url)!} target="_blank" rel="noopener noreferrer">{c.page.cta_label}</a> : null}
              <Go to={`/join`} className={c?.page?.cta_label ? "btn paper" : "btn"}>join on rally</Go>
              <button type="button" className="btn paper" onClick={share}>{copied ? "link copied" : "share this club"}</button>
              {c?.members ? <p style={{ fontSize: 15, color: "#6b5d55" }}>{c.members} {c.members === 1 ? "member" : "members"} on rally</p> : null}
              {(c?.page?.links ?? []).filter((l) => safe(l.url)).map((l) => <a key={l.url} className="lnk" href={l.url} target="_blank" rel="noopener noreferrer">{l.label}</a>)}
              {c?.unclaimed || (!c && b?.unclaimed) ? (
                <div className="unclaimed"><p style={{ fontFamily: "Figtree_700Bold, Figtree, sans-serif" }}>run this club?</p><p style={{ fontSize: 15, color: "#6b5d55", marginTop: 4 }}>claim this page to add your logo, about, events and photos. <a href={`mailto:hello@rallyu.app?subject=${encodeURIComponent(`Claim ${name} on Rally`)}`}>ask for a claim code</a></p></div>
              ) : null}
              {c?.source_url ? <a href={c.source_url} target="_blank" rel="noopener noreferrer" style={{ fontSize: 13, color: "#7a6d66" }}>also listed in the Union's directory</a> : null}
            </aside>
          </div>
        </div>
      </SiteShell>
    </>
  );
}

/** Every school's club directory. */
export function AllClubs() {
  return (
    <>
      <Head><title>college club directories · Rally</title><meta name="description" content="Every club and student organization at the schools on Rally, in one searchable directory per campus." /><link rel="canonical" href="https://rallyu.app/clubs" /></Head>
      <SiteShell head={<header className="pagehead"><h1>club directories</h1><p>every club at every school on rally, with a page anyone can open and share.</p></header>}>
        <style dangerouslySetInnerHTML={{ __html: CSS }} />
        <div className="wrap" style={{ paddingTop: 48, paddingBottom: 90, maxWidth: 900 }}>
          <ul className="slist">
            {BUILT.map((s) => (
              <li key={s.short}><b>{s.short}</b><span className="nm">{s.name}<span className="meta">{s.clubs.length ? `${s.clubs.length} clubs` : "clubs joining now"}</span></span><Go to={`/clubs/${s.short.toLowerCase()}`} className="st">see the clubs</Go></li>
            ))}
          </ul>
        </div>
      </SiteShell>
    </>
  );
}
