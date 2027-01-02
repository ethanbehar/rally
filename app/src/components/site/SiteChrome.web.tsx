// The website's frame on the web: nav and footer around every public page.
import { useSiteScroll } from "@/lib/siteScroll";
import { router } from "expo-router";
import { useRef, useState, type MouseEvent, type ReactNode } from "react";
import { Pins, Torn, useDrift, useOpening, useReveals, type Pin } from "./motion.web";
import { SITE_CSS } from "./siteStyle";

export const COMPANY = "Sidetask LLC";
export const ADDRESS = ["595 New Loudon Rd", "Box 114", "Latham, NY 12110"];
export const CONTACT = "hello@rallyu.app";

/** A link that moves within the site without a full page load, and still works as a normal link. */
export function Go({ to, className, children, label }: { to: string; className?: string; children: ReactNode; label?: string }) {
  const onClick = (e: MouseEvent) => { if (to.startsWith("mailto:") || e.metaKey || e.ctrlKey) return; e.preventDefault(); router.push(to as never); };
  return <a href={to} className={className} onClick={onClick} aria-label={label}>{children}</a>;
}

/** The duck goes to the front page. That's "/", except for someone signed in: there "/" is the app, so they get the same
 *  page at /welcome. Already on it: back to the top. */
const home = (e: MouseEvent) => {
  if (e.metaKey || e.ctrlKey) return;
  e.preventDefault();
  let to = "/"; try { if (Object.keys(localStorage).some((k) => /^sb-.*-auth-token$/.test(k))) to = "/welcome"; } catch { /* private mode */ }
  if (location.pathname === to) window.scrollTo({ top: 0, behavior: "smooth" }); else router.push(to as never);
};

const LINKS: [string, string][] = [["/features", "what it does"], ["/clubs", "clubs"], ["/for-orgs", "for officers"], ["/your-page", "make a page"], ["/schools", "schools"], ["/about", "about"]];
export function Nav() {
  const [open, setOpen] = useState(false);
  return (
    <nav className="nav" aria-label="rally">
      <a href="/" className="brand" aria-label="rally home" onClick={home}><img src="/goose.png" alt="" /><span>rally</span></a>
      {LINKS.map(([to, label]) => <Go key={to} to={to} className="l">{label}</Go>)}
      <Go to="/sign-in" className="btn small">sign in</Go>
      {/* on a phone the links fold into a menu */}
      <button type="button" className="menu" aria-expanded={open} aria-label="Menu" onClick={() => setOpen(!open)}>
        <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden><path d={open ? "M6 6l12 12M18 6L6 18" : "M4 7h16M4 12h16M4 17h16"} stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" fill="none" /></svg>
      </button>
      {open ? <div className="drop">{LINKS.map(([to, label]) => <Go key={to} to={to}>{label}</Go>)}<Go to="/join">bring rally to your school</Go></div> : null}
    </nav>
  );
}

const END: [string, string][] = [["/features", "what it does"], ["/clubs", "clubs"], ["/for-orgs", "for officers"], ["/your-page", "make a page"], ["/schools", "schools"], ["/visit", "look around"], ["/about", "about"], ["/safety", "safety"], ["/support", "help"], ["/contact", "contact"], ["/privacy", "privacy"], ["/terms", "terms"]];
export function Footer() {
  return (
    <footer className="end">
      <div className="wrap">
        <nav aria-label="More">{END.map(([to, l]) => <Go key={to} to={to}>{l}</Go>)}</nav>
        <small>rally is owned and operated by {COMPANY}, {ADDRESS.join(", ")}. {CONTACT}<br />© {new Date().getFullYear()} {COMPANY}</small>
      </div>
    </footer>
  );
}

export type Tone = "kraft" | "ox" | "denim" | "wheat" | "ink";
/** A whole public page: a wall of coloured paper with the headline (and anything pinned to it), then the page. */
export function SiteShell({ children, head, tone = "kraft", pins, bare }: { children?: ReactNode; head?: ReactNode; tone?: Tone; pins?: Pin[]; bare?: boolean }) {
  const root = useRef<HTMLDivElement>(null), wall = useRef<HTMLDivElement>(null);
  useSiteScroll(); useOpening(root); useReveals(root); useDrift(wall);
  return (
    <div className="rs" ref={root}>
      <style dangerouslySetInnerHTML={{ __html: SITE_CSS }} />
      <div className={`top ${tone}`} ref={wall}>
        <div className="grain" aria-hidden />
        <div className="wrap"><Nav />{head}</div>
        {pins ? <Pins pins={pins} /> : null}
      </div>
      <div className="sheet0">{bare ? null : <Torn />}{children}</div>
      <Footer />
    </div>
  );
}
